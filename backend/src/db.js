import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const configuredPath = process.env.DB_PATH || path.resolve(__dirname, '../data/clinic.db');
const dbPath = path.resolve(configuredPath);
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Core entities are created first because user accounts can be linked to a patient profile.
db.exec(`
  CREATE TABLE IF NOT EXISTS doctors (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    specialization TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS patients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_no TEXT NOT NULL UNIQUE,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    birth_date TEXT DEFAULT '',
    sex TEXT DEFAULT '',
    phone TEXT NOT NULL,
    email TEXT DEFAULT '',
    address TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);

const usersSql = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'").get()?.sql || '';
const createUsersSql = `CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('admin', 'doctor', 'patient')),
  doctor_id INTEGER REFERENCES doctors(id) ON DELETE SET NULL,
  patient_id INTEGER REFERENCES patients(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
)`;

if (!usersSql) {
  db.exec(createUsersSql);
} else {
  const userColumns = db.prepare('PRAGMA table_info(users)').all().map((column) => column.name);
  const needsRoleMigration = !usersSql.includes("'patient'") || !userColumns.includes('patient_id');
  if (needsRoleMigration) {
    // Rebuild the old users table while retaining existing Admin and Doctor accounts.
    // Foreign keys are restored immediately after the table swap.
    db.pragma('foreign_keys = OFF');
    try {
      db.exec(`
        BEGIN;
        DROP TABLE IF EXISTS users_new;
        CREATE TABLE users_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          email TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL CHECK(role IN ('admin', 'doctor', 'patient')),
          doctor_id INTEGER REFERENCES doctors(id) ON DELETE SET NULL,
          patient_id INTEGER REFERENCES patients(id) ON DELETE SET NULL,
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        INSERT INTO users_new (id, name, email, password_hash, role, doctor_id, created_at)
          SELECT id, name, email, password_hash, role, doctor_id, created_at FROM users;
        DROP TABLE users;
        ALTER TABLE users_new RENAME TO users;
        COMMIT;
      `);
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    } finally {
      db.pragma('foreign_keys = ON');
    }
  }
}

db.exec(`
  CREATE TABLE IF NOT EXISTS schedules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    doctor_id INTEGER NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
    day_of_week INTEGER NOT NULL CHECK(day_of_week BETWEEN 0 AND 6),
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    is_available INTEGER NOT NULL DEFAULT 1,
    UNIQUE(doctor_id, day_of_week, start_time, end_time)
  );
  CREATE TABLE IF NOT EXISTS appointments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_id INTEGER NOT NULL REFERENCES patients(id),
    doctor_id INTEGER NOT NULL REFERENCES doctors(id),
    appointment_date TEXT NOT NULL,
    appointment_time TEXT NOT NULL,
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','cancelled','in_progress','completed','no_show')),
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS consultations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    appointment_id INTEGER NOT NULL UNIQUE REFERENCES appointments(id) ON DELETE CASCADE,
    patient_id INTEGER NOT NULL REFERENCES patients(id),
    doctor_id INTEGER NOT NULL REFERENCES doctors(id),
    diagnosis TEXT NOT NULL,
    notes TEXT DEFAULT '',
    prescription TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_appointments_doctor_date ON appointments(doctor_id, appointment_date, appointment_time);
  CREATE INDEX IF NOT EXISTS idx_appointments_patient_date ON appointments(patient_id, appointment_date);
`);

const count = (table) => db.prepare(`SELECT COUNT(*) AS total FROM ${table}`).get().total;
const isoDate = (offset = 0) => {
  const date = new Date(Date.now() + offset * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(date);
};

if (count('doctors') === 0) {
  const insertDoctor = db.prepare('INSERT INTO doctors (name, specialization, email, phone) VALUES (?, ?, ?, ?)');
  insertDoctor.run('Dr. Maria Santos', 'Family Medicine', 'maria.santos@clinic.test', '0917 100 2001');
  insertDoctor.run('Dr. Adrian Reyes', 'Pediatrics', 'adrian.reyes@clinic.test', '0917 100 2002');
}

if (count('users') === 0) {
  const doctors = db.prepare('SELECT id, name FROM doctors ORDER BY id').all();
  const insertUser = db.prepare('INSERT INTO users (name, email, password_hash, role, doctor_id, patient_id) VALUES (?, ?, ?, ?, ?, ?)');
  insertUser.run('Clinic Receptionist', 'admin@clinic.test', bcrypt.hashSync('Clinic123!', 10), 'admin', null, null);
  doctors.forEach((doctor, index) => {
    const email = index === 0 ? 'doctor@clinic.test' : 'doctor2@clinic.test';
    insertUser.run(doctor.name, email, bcrypt.hashSync('Clinic123!', 10), 'doctor', doctor.id, null);
  });
}

if (count('schedules') === 0) {
  const doctors = db.prepare('SELECT id FROM doctors').all();
  const insertSchedule = db.prepare('INSERT INTO schedules (doctor_id, day_of_week, start_time, end_time, is_available) VALUES (?, ?, ?, ?, 1)');
  const seedSchedules = db.transaction(() => {
    for (const doctor of doctors) {
      for (let day = 1; day <= 5; day += 1) insertSchedule.run(doctor.id, day, '09:00', '17:00');
      insertSchedule.run(doctor.id, 6, '09:00', '13:00');
    }
  });
  seedSchedules();
}

if (count('patients') === 0) {
  const insertPatient = db.prepare(`INSERT INTO patients (patient_no, first_name, last_name, birth_date, sex, phone, email, address)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
  insertPatient.run('P-1001', 'Juan', 'Dela Cruz', '1998-05-14', 'Male', '0917 555 0101', 'juan@example.test', 'Tanza, Cavite');
  insertPatient.run('P-1002', 'Ana', 'Reyes', '2004-11-02', 'Female', '0917 555 0102', 'ana@example.test', 'Trece Martires, Cavite');
  insertPatient.run('P-1003', 'Miguel', 'Garcia', '2016-03-21', 'Male', '0917 555 0103', 'parent@example.test', 'Naic, Cavite');
}

if (count('appointments') === 0) {
  const patients = db.prepare('SELECT id FROM patients ORDER BY id').all();
  const doctors = db.prepare('SELECT id FROM doctors ORDER BY id').all();
  const admin = db.prepare("SELECT id FROM users WHERE role = 'admin'").get();
  const insertAppointment = db.prepare(`INSERT INTO appointments (patient_id, doctor_id, appointment_date, appointment_time, reason, status, created_by)
    VALUES (?, ?, ?, ?, ?, 'confirmed', ?)`);
  insertAppointment.run(patients[0].id, doctors[0].id, isoDate(1), '09:00', 'General check-up', admin.id);
  insertAppointment.run(patients[1].id, doctors[1].id, isoDate(2), '10:00', 'Routine consultation', admin.id);
}

// A ready-to-use patient demo account makes the third role easy to demonstrate.
const demoPatientEmail = 'patient@clinic.test';
if (!db.prepare('SELECT id FROM users WHERE lower(email)=?').get(demoPatientEmail)) {
  let patient = db.prepare("SELECT * FROM patients WHERE lower(email)='patient@clinic.test'").get();
  if (!patient) {
    const patientNo = `P-${Date.now().toString().slice(-7)}`;
    const inserted = db.prepare(`INSERT INTO patients (patient_no, first_name, last_name, birth_date, sex, phone, email, address)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(patientNo, 'Alex', 'Rivera', '2000-06-15', 'Prefer not to say', '0917 555 0199', demoPatientEmail, 'Tanza, Cavite');
    patient = db.prepare('SELECT * FROM patients WHERE id=?').get(inserted.lastInsertRowid);
  }
  db.prepare('INSERT INTO users (name, email, password_hash, role, patient_id) VALUES (?, ?, ?, ?, ?)')
    .run(`${patient.first_name} ${patient.last_name}`, demoPatientEmail, bcrypt.hashSync('Clinic123!', 10), 'patient', patient.id);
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
