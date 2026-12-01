import pg from 'pg';
import bcrypt from 'bcryptjs';

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required. Add your Neon PostgreSQL connection string to backend/.env.');
}

// Neon pooled connection strings are recommended for application traffic.
// Keep the connection string private; never expose it in frontend code.
export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: Number(process.env.PG_POOL_MAX || 5),
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 15_000,
  enableChannelBinding: true,
  allowExitOnIdle: false
});

pool.on('error', (error) => {
  console.error('Unexpected PostgreSQL pool error:', error);
});

const isoDate = (offset = 0) => {
  const date = new Date(Date.now() + offset * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(date);
};

async function ensureDoctor({ name, specialization, email, phone }) {
  await pool.query(
    `INSERT INTO doctors (name, specialization, email, phone)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (email) DO NOTHING`,
    [name, specialization, email, phone]
  );

  const result = await pool.query('SELECT id, name, email FROM doctors WHERE lower(email) = lower($1)', [email]);
  return result.rows[0];
}

async function ensureUser({ name, email, password, role, doctorId = null, patientId = null }) {
  await pool.query(
    `INSERT INTO users (name, email, password_hash, role, doctor_id, patient_id)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (email) DO NOTHING`,
    [name, email, bcrypt.hashSync(password, 10), role, doctorId, patientId]
  );
}

export async function initDb() {
  // Tables are created in dependency order so foreign keys can be applied safely.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS doctors (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      specialization TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS patients (
      id SERIAL PRIMARY KEY,
      patient_no TEXT NOT NULL UNIQUE,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      birth_date TEXT DEFAULT '',
      sex TEXT DEFAULT '',
      phone TEXT NOT NULL,
      email TEXT DEFAULT '',
      address TEXT DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'doctor', 'patient')),
      doctor_id INTEGER REFERENCES doctors(id) ON DELETE SET NULL,
      patient_id INTEGER REFERENCES patients(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS schedules (
      id SERIAL PRIMARY KEY,
      doctor_id INTEGER NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
      day_of_week INTEGER NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      is_available BOOLEAN NOT NULL DEFAULT TRUE,
      CONSTRAINT schedules_doctor_day_time_unique UNIQUE (doctor_id, day_of_week, start_time, end_time)
    );

    CREATE TABLE IF NOT EXISTS appointments (
      id SERIAL PRIMARY KEY,
      patient_id INTEGER NOT NULL REFERENCES patients(id),
      doctor_id INTEGER NOT NULL REFERENCES doctors(id),
      appointment_date TEXT NOT NULL,
      appointment_time TEXT NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'confirmed', 'cancelled', 'in_progress', 'completed', 'no_show')),
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS consultations (
      id SERIAL PRIMARY KEY,
      appointment_id INTEGER NOT NULL UNIQUE REFERENCES appointments(id) ON DELETE CASCADE,
      patient_id INTEGER NOT NULL REFERENCES patients(id),
      doctor_id INTEGER NOT NULL REFERENCES doctors(id),
      diagnosis TEXT NOT NULL,
      notes TEXT DEFAULT '',
      prescription TEXT DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_appointments_doctor_date
      ON appointments (doctor_id, appointment_date, appointment_time);
    CREATE INDEX IF NOT EXISTS idx_appointments_patient_date
      ON appointments (patient_id, appointment_date);
    CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users (lower(email));
  `);

  // Seed the two clinic doctors if they do not exist yet.
  const maria = await ensureDoctor({
    name: 'Dr. Maria Santos',
    specialization: 'Family Medicine',
    email: 'maria.santos@clinic.test',
    phone: '0917 100 2001'
  });
  const adrian = await ensureDoctor({
    name: 'Dr. Adrian Reyes',
    specialization: 'Pediatrics',
    email: 'adrian.reyes@clinic.test',
    phone: '0917 100 2002'
  });

  await ensureUser({
    name: 'Clinic Receptionist',
    email: 'admin@clinic.test',
    password: 'Clinic123!',
    role: 'admin'
  });
  await ensureUser({
    name: maria.name,
    email: 'doctor@clinic.test',
    password: 'Clinic123!',
    role: 'doctor',
    doctorId: maria.id
  });
  await ensureUser({
    name: adrian.name,
    email: 'doctor2@clinic.test',
    password: 'Clinic123!',
    role: 'doctor',
    doctorId: adrian.id
  });

  const patientCount = await pool.query('SELECT COUNT(*)::int AS total FROM patients');
  if (patientCount.rows[0].total === 0) {
    const samplePatients = [
      ['P-1001', 'Juan', 'Dela Cruz', '1998-05-14', 'Male', '0917 555 0101', 'juan@example.test', 'Tanza, Cavite'],
      ['P-1002', 'Ana', 'Reyes', '2004-11-02', 'Female', '0917 555 0102', 'ana@example.test', 'Trece Martires, Cavite'],
      ['P-1003', 'Miguel', 'Garcia', '2016-03-21', 'Male', '0917 555 0103', 'parent@example.test', 'Naic, Cavite']
    ];
    for (const patient of samplePatients) {
      await pool.query(
        `INSERT INTO patients (patient_no, first_name, last_name, birth_date, sex, phone, email, address)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (patient_no) DO NOTHING`,
        patient
      );
    }
  }

  // Ensure a usable Patient demo account exists and is linked to its own patient record.
  const demoPatientEmail = 'patient@clinic.test';
  const existingPatientUser = await pool.query('SELECT id FROM users WHERE lower(email) = lower($1)', [demoPatientEmail]);
  if (existingPatientUser.rowCount === 0) {
    let patientResult = await pool.query('SELECT * FROM patients WHERE lower(email) = lower($1) LIMIT 1', [demoPatientEmail]);
    let patient = patientResult.rows[0];

    if (!patient) {
      const patientNo = `P-${Date.now().toString().slice(-7)}`;
      const inserted = await pool.query(
        `INSERT INTO patients (patient_no, first_name, last_name, birth_date, sex, phone, email, address)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [patientNo, 'Alex', 'Rivera', '2000-06-15', 'Prefer not to say', '0917 555 0199', demoPatientEmail, 'Tanza, Cavite']
      );
      patient = inserted.rows[0];
    }

    await ensureUser({
      name: `${patient.first_name} ${patient.last_name}`,
      email: demoPatientEmail,
      password: 'Clinic123!',
      role: 'patient',
      patientId: patient.id
    });
  }

  // Add the standard weekly schedule for each doctor only when they have no schedule yet.
  for (const doctor of [maria, adrian]) {
    const scheduleCount = await pool.query('SELECT COUNT(*)::int AS total FROM schedules WHERE doctor_id = $1', [doctor.id]);
    if (scheduleCount.rows[0].total === 0) {
      for (let day = 1; day <= 5; day += 1) {
        await pool.query(
          `INSERT INTO schedules (doctor_id, day_of_week, start_time, end_time, is_available)
           VALUES ($1, $2, $3, $4, TRUE)
           ON CONFLICT (doctor_id, day_of_week, start_time, end_time) DO NOTHING`,
          [doctor.id, day, '09:00', '17:00']
        );
      }
      await pool.query(
        `INSERT INTO schedules (doctor_id, day_of_week, start_time, end_time, is_available)
         VALUES ($1, 6, '09:00', '13:00', TRUE)
         ON CONFLICT (doctor_id, day_of_week, start_time, end_time) DO NOTHING`,
        [doctor.id]
      );
    }
  }

  // Seed sample appointments only when the database has no appointments.
  const appointmentCount = await pool.query('SELECT COUNT(*)::int AS total FROM appointments');
  if (appointmentCount.rows[0].total === 0) {
    const patientsResult = await pool.query('SELECT id FROM patients ORDER BY id');
    const doctorsResult = await pool.query('SELECT id FROM doctors ORDER BY id');
    const adminResult = await pool.query("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1");

    if (patientsResult.rows.length >= 2 && doctorsResult.rows.length >= 2 && adminResult.rows[0]) {
      await pool.query(
        `INSERT INTO appointments
          (patient_id, doctor_id, appointment_date, appointment_time, reason, status, created_by)
         VALUES ($1, $2, $3, $4, $5, 'confirmed', $6),
                ($7, $8, $9, $10, $11, 'confirmed', $6)`,
        [
          patientsResult.rows[0].id, doctorsResult.rows[0].id, isoDate(1), '09:00', 'General check-up', adminResult.rows[0].id,
          patientsResult.rows[1].id, doctorsResult.rows[1].id, isoDate(2), '10:00', 'Routine consultation'
        ]
      );
    }
  }

  console.log('PostgreSQL schema is ready.');
}

export function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    doctorId: user.doctor_id ?? null,
    patientId: user.patient_id ?? null
  };
}
