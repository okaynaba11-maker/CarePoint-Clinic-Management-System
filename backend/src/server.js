import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { pool, initDb, publicUser } from './db.js';

const app = express();
const PORT = Number(process.env.PORT || 4000);
const JWT_SECRET = process.env.JWT_SECRET || 'development-only-change-this-secret';
const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error('Origin is not allowed by CORS.'));
  }
}));
app.use(express.json({ limit: '1mb' }));

const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};

const authRequired = (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'Please log in to continue.' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    return next();
  } catch {
    return res.status(401).json({ message: 'Your session has expired. Please log in again.' });
  }
};

const allowRoles = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return res.status(403).json({ message: 'You do not have permission to perform this action.' });
  }
  return next();
};

const validDate = (value) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!match) return false;
  const [, year, month, day] = match;
  const parsed = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  return parsed.getUTCFullYear() === Number(year)
    && parsed.getUTCMonth() === Number(month) - 1
    && parsed.getUTCDate() === Number(day);
};

const validTime = (value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value || ''));
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
const manilaTime = () => new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Manila', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
}).format(new Date());

async function appointmentDetails(id) {
  const result = await pool.query(
    `SELECT a.*, p.patient_no,
            p.first_name || ' ' || p.last_name AS patient_name,
            p.phone AS patient_phone,
            d.name AS doctor_name,
            d.specialization
     FROM appointments a
     JOIN patients p ON p.id = a.patient_id
     JOIN doctors d ON d.id = a.doctor_id
     WHERE a.id = $1`,
    [id]
  );
  return result.rows[0] || null;
}

async function checkDoctorAvailability(doctorId, date, time, ignoreId = null) {
  if (!validDate(date) || !validTime(time)) {
    return { ok: false, message: 'Choose a valid appointment date and time.' };
  }
  if (date < today() || (date === today() && time <= manilaTime())) {
    return { ok: false, message: 'Appointments cannot be scheduled in the past.' };
  }

  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  const [hour, minute] = time.split(':').map(Number);
  const timeInMinutes = hour * 60 + minute;
  const schedulesResult = await pool.query(
    `SELECT start_time, end_time
     FROM schedules
     WHERE doctor_id = $1 AND day_of_week = $2 AND is_available = TRUE`,
    [doctorId, day]
  );

  const fitsPublishedSlot = schedulesResult.rows.some((schedule) => {
    const [startHour, startMinute] = schedule.start_time.split(':').map(Number);
    const [endHour, endMinute] = schedule.end_time.split(':').map(Number);
    const start = startHour * 60 + startMinute;
    const end = endHour * 60 + endMinute;
    return timeInMinutes >= start
      && timeInMinutes + 30 <= end
      && (timeInMinutes - start) % 30 === 0;
  });

  if (!fitsPublishedSlot) {
    return {
      ok: false,
      message: 'The doctor is not available at the selected day and time. Choose one of the published 30-minute slots.'
    };
  }

  const conflict = await pool.query(
    `SELECT id
     FROM appointments
     WHERE doctor_id = $1
       AND appointment_date = $2
       AND appointment_time = $3
       AND status NOT IN ('cancelled', 'no_show')
       AND ($4::integer IS NULL OR id <> $4)
     LIMIT 1`,
    [doctorId, date, time, ignoreId]
  );

  if (conflict.rowCount > 0) {
    return { ok: false, message: 'This time slot is already booked. Please choose another time.' };
  }
  return { ok: true };
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'clinic-management-api' });
});

// Authentication
app.post('/api/auth/login', asyncHandler(async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!email || !password) return res.status(400).json({ message: 'Email and password are required.' });

  const result = await pool.query('SELECT * FROM users WHERE lower(email) = $1 LIMIT 1', [email]);
  const user = result.rows[0];
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ message: 'Incorrect email or password.' });
  }

  const safeUser = publicUser(user);
  const token = jwt.sign(safeUser, JWT_SECRET, { expiresIn: '8h' });
  return res.json({ token, user: safeUser });
}));

app.post('/api/auth/register', asyncHandler(async (req, res) => {
  const {
    firstName, lastName, email, phone,
    password, birthDate = '', sex = '', address = ''
  } = req.body || {};

  const cleanFirst = String(firstName || '').trim();
  const cleanLast = String(lastName || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPhone = String(phone || '').trim();

  if (!cleanFirst || !cleanLast || !cleanEmail || !cleanPhone || !String(password || '')) {
    return res.status(400).json({ message: 'Complete all required registration fields.' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return res.status(400).json({ message: 'Enter a valid email address.' });
  }
  if (String(password).length < 8) {
    return res.status(400).json({ message: 'Password must be at least 8 characters long.' });
  }
  if (birthDate && (!validDate(birthDate) || birthDate > today())) {
    return res.status(400).json({ message: 'Enter a valid birth date.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const duplicate = await client.query('SELECT id FROM users WHERE lower(email) = $1 LIMIT 1', [cleanEmail]);
    if (duplicate.rowCount > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    const patientNo = `P-${Date.now().toString().slice(-7)}`;
    const patientResult = await client.query(
      `INSERT INTO patients (patient_no, first_name, last_name, birth_date, sex, phone, email, address)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id`,
      [patientNo, cleanFirst, cleanLast, birthDate, String(sex || ''), cleanPhone, cleanEmail, String(address || '').trim()]
    );
    const patientId = patientResult.rows[0].id;

    const userResult = await client.query(
      `INSERT INTO users (name, email, password_hash, role, patient_id)
       VALUES ($1, $2, $3, 'patient', $4)
       RETURNING *`,
      [`${cleanFirst} ${cleanLast}`, cleanEmail, bcrypt.hashSync(String(password), 10), patientId]
    );

    await client.query('COMMIT');
    const safeUser = publicUser(userResult.rows[0]);
    const token = jwt.sign(safeUser, JWT_SECRET, { expiresIn: '8h' });
    return res.status(201).json({ token, user: safeUser });
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23505') {
      return res.status(409).json({ message: 'An account with this email or patient number already exists.' });
    }
    throw error;
  } finally {
    client.release();
  }
}));

app.get('/api/auth/me', authRequired, asyncHandler(async (req, res) => {
  const result = await pool.query('SELECT * FROM users WHERE id = $1', [req.user.id]);
  const user = result.rows[0];
  if (!user) return res.status(401).json({ message: 'Account no longer exists.' });
  return res.json({ user: publicUser(user) });
}));

// Role-specific dashboard data
app.get('/api/dashboard', authRequired, asyncHandler(async (req, res) => {
  if (req.user.role === 'admin') {
    const [patients, doctors, appointmentsToday, pending, recent] = await Promise.all([
      pool.query('SELECT COUNT(*)::int AS total FROM patients'),
      pool.query('SELECT COUNT(*)::int AS total FROM doctors'),
      pool.query("SELECT COUNT(*)::int AS total FROM appointments WHERE appointment_date = $1 AND status <> 'cancelled'", [today()]),
      pool.query("SELECT COUNT(*)::int AS total FROM appointments WHERE status = 'pending' AND appointment_date >= $1", [today()]),
      pool.query(
        `SELECT a.id, a.appointment_date, a.appointment_time, a.status, a.reason,
                p.first_name || ' ' || p.last_name AS patient_name,
                d.name AS doctor_name
         FROM appointments a
         JOIN patients p ON p.id = a.patient_id
         JOIN doctors d ON d.id = a.doctor_id
         ORDER BY a.appointment_date DESC, a.appointment_time DESC
         LIMIT 6`
      )
    ]);
    return res.json({
      role: 'admin',
      stats: {
        patients: patients.rows[0].total,
        doctors: doctors.rows[0].total,
        appointmentsToday: appointmentsToday.rows[0].total,
        pending: pending.rows[0].total
      },
      recent: recent.rows
    });
  }

  if (req.user.role === 'doctor') {
    const doctorId = req.user.doctorId;
    const [todayAppointments, upcoming, completed, recent] = await Promise.all([
      pool.query("SELECT COUNT(*)::int AS total FROM appointments WHERE doctor_id = $1 AND appointment_date = $2 AND status <> 'cancelled'", [doctorId, today()]),
      pool.query("SELECT COUNT(*)::int AS total FROM appointments WHERE doctor_id = $1 AND appointment_date >= $2 AND status IN ('pending', 'confirmed')", [doctorId, today()]),
      pool.query("SELECT COUNT(*)::int AS total FROM appointments WHERE doctor_id = $1 AND status = 'completed'", [doctorId]),
      pool.query(
        `SELECT a.id, a.appointment_date, a.appointment_time, a.status, a.reason,
                p.first_name || ' ' || p.last_name AS patient_name,
                d.name AS doctor_name
         FROM appointments a
         JOIN patients p ON p.id = a.patient_id
         JOIN doctors d ON d.id = a.doctor_id
         WHERE a.doctor_id = $1
         ORDER BY a.appointment_date, a.appointment_time
         LIMIT 6`,
        [doctorId]
      )
    ]);
    return res.json({
      role: 'doctor',
      stats: {
        todayAppointments: todayAppointments.rows[0].total,
        upcoming: upcoming.rows[0].total,
        completed: completed.rows[0].total
      },
      recent: recent.rows
    });
  }

  const patientId = req.user.patientId;
  const [total, upcoming, completed, recent] = await Promise.all([
    pool.query('SELECT COUNT(*)::int AS total FROM appointments WHERE patient_id = $1', [patientId]),
    pool.query("SELECT COUNT(*)::int AS total FROM appointments WHERE patient_id = $1 AND appointment_date >= $2 AND status IN ('pending', 'confirmed')", [patientId, today()]),
    pool.query("SELECT COUNT(*)::int AS total FROM appointments WHERE patient_id = $1 AND status = 'completed'", [patientId]),
    pool.query(
      `SELECT a.id, a.appointment_date, a.appointment_time, a.status, a.reason,
              p.first_name || ' ' || p.last_name AS patient_name,
              d.name AS doctor_name
       FROM appointments a
       JOIN patients p ON p.id = a.patient_id
       JOIN doctors d ON d.id = a.doctor_id
       WHERE a.patient_id = $1
       ORDER BY a.appointment_date DESC, a.appointment_time DESC
       LIMIT 6`,
      [patientId]
    )
  ]);
  return res.json({
    role: 'patient',
    stats: {
      total: total.rows[0].total,
      upcoming: upcoming.rows[0].total,
      completed: completed.rows[0].total
    },
    recent: recent.rows
  });
}));

// Patient records: receptionists maintain records; doctors can only retrieve assigned patients.
app.get('/api/patients', authRequired, allowRoles('admin', 'doctor'), asyncHandler(async (req, res) => {
  const search = `%${String(req.query.search || '').trim()}%`;
  const result = req.user.role === 'doctor'
    ? await pool.query(
      `SELECT DISTINCT p.*
       FROM patients p
       JOIN appointments a ON a.patient_id = p.id
       WHERE a.doctor_id = $1
         AND (p.patient_no ILIKE $2 OR p.first_name ILIKE $2 OR p.last_name ILIKE $2 OR p.phone ILIKE $2)
       ORDER BY p.last_name, p.first_name`,
      [req.user.doctorId, search]
    )
    : await pool.query(
      `SELECT * FROM patients
       WHERE patient_no ILIKE $1 OR first_name ILIKE $1 OR last_name ILIKE $1 OR phone ILIKE $1
       ORDER BY last_name, first_name`,
      [search]
    );
  return res.json(result.rows);
}));

app.post('/api/patients', authRequired, allowRoles('admin'), asyncHandler(async (req, res) => {
  const { firstName, lastName, phone, birthDate = '', sex = '', email = '', address = '' } = req.body || {};
  if (!String(firstName || '').trim() || !String(lastName || '').trim() || !String(phone || '').trim()) {
    return res.status(400).json({ message: 'First name, last name, and contact number are required.' });
  }
  if (birthDate && !validDate(birthDate)) return res.status(400).json({ message: 'Enter a valid birth date.' });

  const patientNo = `P-${Date.now().toString().slice(-7)}`;
  const result = await pool.query(
    `INSERT INTO patients (patient_no, first_name, last_name, birth_date, sex, phone, email, address)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
    [patientNo, String(firstName).trim(), String(lastName).trim(), birthDate, sex, String(phone).trim(), email, address]
  );
  return res.status(201).json(result.rows[0]);
}));

app.put('/api/patients/:id', authRequired, allowRoles('admin'), asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { firstName, lastName, phone, birthDate = '', sex = '', email = '', address = '' } = req.body || {};
  if (!Number.isInteger(id)) return res.status(404).json({ message: 'Patient record not found.' });
  const existing = await pool.query('SELECT id FROM patients WHERE id = $1', [id]);
  if (!existing.rowCount) return res.status(404).json({ message: 'Patient record not found.' });
  if (!String(firstName || '').trim() || !String(lastName || '').trim() || !String(phone || '').trim()) {
    return res.status(400).json({ message: 'First name, last name, and contact number are required.' });
  }
  if (birthDate && !validDate(birthDate)) return res.status(400).json({ message: 'Enter a valid birth date.' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const linkedUser = await client.query('SELECT id FROM users WHERE patient_id = $1', [id]);
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (linkedUser.rowCount && !cleanEmail) {
      await client.query('ROLLBACK');
      return res.status(400).json({ message: 'A patient with a portal account must keep an email address.' });
    }
    if (linkedUser.rowCount) {
      const duplicate = await client.query('SELECT id FROM users WHERE lower(email) = $1 AND id <> $2', [cleanEmail, linkedUser.rows[0].id]);
      if (duplicate.rowCount) {
        await client.query('ROLLBACK');
        return res.status(409).json({ message: 'That email address is already used by another account.' });
      }
    }

    const updated = await client.query(
      `UPDATE patients
       SET first_name = $1, last_name = $2, birth_date = $3, sex = $4,
           phone = $5, email = $6, address = $7
       WHERE id = $8
       RETURNING *`,
      [String(firstName).trim(), String(lastName).trim(), birthDate, sex, String(phone).trim(), cleanEmail, address, id]
    );
    if (linkedUser.rowCount) {
      await client.query(
        'UPDATE users SET name = $1, email = $2 WHERE id = $3',
        [`${String(firstName).trim()} ${String(lastName).trim()}`, cleanEmail, linkedUser.rows[0].id]
      );
    }
    await client.query('COMMIT');
    return res.json(updated.rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23505') return res.status(409).json({ message: 'That email address is already used by another account.' });
    throw error;
  } finally {
    client.release();
  }
}));

app.delete('/api/patients/:id', authRequired, allowRoles('admin'), asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const patient = await pool.query('SELECT id FROM patients WHERE id = $1', [id]);
  if (!patient.rowCount) return res.status(404).json({ message: 'Patient record not found.' });

  const linked = await pool.query('SELECT COUNT(*)::int AS total FROM appointments WHERE patient_id = $1', [id]);
  if (linked.rows[0].total) {
    return res.status(409).json({ message: 'This patient has appointment history and cannot be deleted. Keep the record for clinic history.' });
  }
  const hasPortalAccount = await pool.query('SELECT id FROM users WHERE patient_id = $1', [id]);
  if (hasPortalAccount.rowCount) {
    return res.status(409).json({ message: 'This patient has an active portal account. Keep the profile so the account remains usable.' });
  }
  await pool.query('DELETE FROM patients WHERE id = $1', [id]);
  return res.json({ message: 'Patient record deleted.' });
}));

// Patient self-service profile
app.get('/api/patient/profile', authRequired, allowRoles('patient'), asyncHandler(async (req, res) => {
  const result = await pool.query(
    `SELECT id, patient_no, first_name, last_name, birth_date, sex, phone, email, address
     FROM patients WHERE id = $1`,
    [req.user.patientId]
  );
  if (!result.rowCount) return res.status(404).json({ message: 'Patient profile not found.' });
  return res.json(result.rows[0]);
}));

app.put('/api/patient/profile', authRequired, allowRoles('patient'), asyncHandler(async (req, res) => {
  const patientId = req.user.patientId;
  const { firstName, lastName, phone, birthDate = '', sex = '', email, address = '' } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!String(firstName || '').trim() || !String(lastName || '').trim() || !String(phone || '').trim() || !cleanEmail) {
    return res.status(400).json({ message: 'Name, email, and contact number are required.' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return res.status(400).json({ message: 'Enter a valid email address.' });
  if (birthDate && (!validDate(birthDate) || birthDate > today())) return res.status(400).json({ message: 'Enter a valid birth date.' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const duplicate = await client.query('SELECT id FROM users WHERE lower(email) = $1 AND id <> $2', [cleanEmail, req.user.id]);
    if (duplicate.rowCount) {
      await client.query('ROLLBACK');
      return res.status(409).json({ message: 'Another account already uses this email.' });
    }
    await client.query(
      `UPDATE patients
       SET first_name = $1, last_name = $2, birth_date = $3, sex = $4,
           phone = $5, email = $6, address = $7
       WHERE id = $8`,
      [String(firstName).trim(), String(lastName).trim(), birthDate, String(sex || ''), String(phone).trim(), cleanEmail, String(address || '').trim(), patientId]
    );
    await client.query(
      'UPDATE users SET name = $1, email = $2 WHERE id = $3',
      [`${String(firstName).trim()} ${String(lastName).trim()}`, cleanEmail, req.user.id]
    );
    await client.query('COMMIT');
    const patient = await pool.query(
      `SELECT id, patient_no, first_name, last_name, birth_date, sex, phone, email, address
       FROM patients WHERE id = $1`,
      [patientId]
    );
    return res.json(patient.rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23505') return res.status(409).json({ message: 'Another account already uses this email.' });
    throw error;
  } finally {
    client.release();
  }
}));

// Public doctor directory and availability
app.get('/api/public/doctors', asyncHandler(async (_req, res) => {
  const doctorsResult = await pool.query(
    `SELECT d.id, d.name, d.specialization, d.email, d.phone,
            COUNT(s.id)::int AS schedule_count
     FROM doctors d
     LEFT JOIN schedules s ON s.doctor_id = d.id AND s.is_available = TRUE
     GROUP BY d.id
     ORDER BY d.name`
  );
  const schedulesResult = await pool.query(
    `SELECT doctor_id, day_of_week, start_time, end_time
     FROM schedules
     WHERE is_available = TRUE
     ORDER BY day_of_week, start_time`
  );
  const byDoctor = new Map();
  for (const schedule of schedulesResult.rows) {
    if (!byDoctor.has(schedule.doctor_id)) byDoctor.set(schedule.doctor_id, []);
    byDoctor.get(schedule.doctor_id).push({
      day_of_week: schedule.day_of_week,
      start_time: schedule.start_time,
      end_time: schedule.end_time
    });
  }
  return res.json(doctorsResult.rows.map((doctor) => ({
    ...doctor,
    schedules: byDoctor.get(doctor.id) || []
  })));
}));

app.get('/api/doctors', authRequired, allowRoles('admin'), asyncHandler(async (_req, res) => {
  const result = await pool.query('SELECT id, name, specialization, email, phone FROM doctors ORDER BY name');
  return res.json(result.rows);
}));

// Schedules are maintained by receptionists and visible to doctors.
app.get('/api/schedules', authRequired, allowRoles('admin', 'doctor'), asyncHandler(async (req, res) => {
  const base = `SELECT s.*, d.name AS doctor_name, d.specialization
                FROM schedules s JOIN doctors d ON d.id = s.doctor_id`;
  const result = req.user.role === 'doctor'
    ? await pool.query(`${base} WHERE s.doctor_id = $1 ORDER BY s.day_of_week, s.start_time`, [req.user.doctorId])
    : await pool.query(`${base} ORDER BY d.name, s.day_of_week, s.start_time`);
  return res.json(result.rows);
}));

app.post('/api/schedules', authRequired, allowRoles('admin'), asyncHandler(async (req, res) => {
  const doctorId = Number(req.body?.doctorId);
  const day = Number(req.body?.dayOfWeek);
  const { startTime, endTime } = req.body || {};
  const doctor = await pool.query('SELECT id FROM doctors WHERE id = $1', [doctorId]);
  if (!doctor.rowCount) return res.status(400).json({ message: 'Select a valid doctor.' });
  if (!Number.isInteger(day) || day < 0 || day > 6 || !validTime(startTime) || !validTime(endTime) || startTime >= endTime) {
    return res.status(400).json({ message: 'Enter a valid day and time range.' });
  }
  try {
    const result = await pool.query(
      `INSERT INTO schedules (doctor_id, day_of_week, start_time, end_time, is_available)
       VALUES ($1, $2, $3, $4, TRUE)
       RETURNING *`,
      [doctorId, day, startTime, endTime]
    );
    const details = await pool.query(
      `SELECT s.*, d.name AS doctor_name, d.specialization
       FROM schedules s JOIN doctors d ON d.id = s.doctor_id
       WHERE s.id = $1`,
      [result.rows[0].id]
    );
    return res.status(201).json(details.rows[0]);
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ message: 'That schedule already exists.' });
    throw error;
  }
}));

app.delete('/api/schedules/:id', authRequired, allowRoles('admin'), asyncHandler(async (req, res) => {
  const result = await pool.query('DELETE FROM schedules WHERE id = $1', [Number(req.params.id)]);
  if (!result.rowCount) return res.status(404).json({ message: 'Schedule not found.' });
  return res.json({ message: 'Schedule removed.' });
}));

app.get('/api/public/availability', asyncHandler(async (req, res) => {
  const doctorId = Number(req.query.doctorId);
  const date = String(req.query.date || '');
  const doctor = await pool.query('SELECT id FROM doctors WHERE id = $1', [doctorId]);
  if (!doctor.rowCount) return res.status(400).json({ message: 'Select a valid doctor.' });
  if (!validDate(date) || date < today()) return res.status(400).json({ message: 'Choose today or a future date.' });

  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  const [schedulesResult, bookedResult] = await Promise.all([
    pool.query(
      `SELECT start_time, end_time FROM schedules
       WHERE doctor_id = $1 AND day_of_week = $2 AND is_available = TRUE
       ORDER BY start_time`,
      [doctorId, day]
    ),
    pool.query(
      `SELECT appointment_time FROM appointments
       WHERE doctor_id = $1 AND appointment_date = $2
         AND status NOT IN ('cancelled', 'no_show')`,
      [doctorId, date]
    )
  ]);

  const booked = new Set(bookedResult.rows.map((row) => row.appointment_time));
  const currentTime = date === today() ? manilaTime() : '00:00';
  const slots = [];

  for (const schedule of schedulesResult.rows) {
    const [startHour, startMinute] = schedule.start_time.split(':').map(Number);
    const [endHour, endMinute] = schedule.end_time.split(':').map(Number);
    const start = startHour * 60 + startMinute;
    const end = endHour * 60 + endMinute;
    for (let minute = start; minute + 30 <= end; minute += 30) {
      const time = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
      if (!booked.has(time) && time > currentTime) slots.push(time);
    }
  }
  return res.json({ doctorId, date, slots });
}));

// Appointments
app.get('/api/appointments', authRequired, asyncHandler(async (req, res) => {
  const base = `SELECT a.*, p.patient_no,
                       p.first_name || ' ' || p.last_name AS patient_name,
                       p.phone AS patient_phone,
                       d.name AS doctor_name,
                       d.specialization
                FROM appointments a
                JOIN patients p ON p.id = a.patient_id
                JOIN doctors d ON d.id = a.doctor_id`;
  const result = req.user.role === 'doctor'
    ? await pool.query(`${base} WHERE a.doctor_id = $1 ORDER BY a.appointment_date DESC, a.appointment_time`, [req.user.doctorId])
    : req.user.role === 'patient'
      ? await pool.query(`${base} WHERE a.patient_id = $1 ORDER BY a.appointment_date DESC, a.appointment_time`, [req.user.patientId])
      : await pool.query(`${base} ORDER BY a.appointment_date DESC, a.appointment_time`);
  return res.json(result.rows);
}));

app.post('/api/appointments', authRequired, allowRoles('admin', 'patient'), asyncHandler(async (req, res) => {
  const patientId = req.user.role === 'patient' ? Number(req.user.patientId) : Number(req.body?.patientId);
  const doctorId = Number(req.body?.doctorId);
  const { appointmentDate, appointmentTime, reason } = req.body || {};

  const [patient, doctor] = await Promise.all([
    pool.query('SELECT id FROM patients WHERE id = $1', [patientId]),
    pool.query('SELECT id FROM doctors WHERE id = $1', [doctorId])
  ]);
  if (!patient.rowCount) return res.status(400).json({ message: 'Select a valid patient.' });
  if (!doctor.rowCount) return res.status(400).json({ message: 'Select a valid doctor.' });
  if (!String(reason || '').trim()) return res.status(400).json({ message: 'Please provide the reason for the visit.' });

  const availability = await checkDoctorAvailability(doctorId, appointmentDate, appointmentTime);
  if (!availability.ok) return res.status(409).json({ message: availability.message });

  const status = req.user.role === 'patient' ? 'pending' : 'confirmed';
  const result = await pool.query(
    `INSERT INTO appointments
      (patient_id, doctor_id, appointment_date, appointment_time, reason, status, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id`,
    [patientId, doctorId, appointmentDate, appointmentTime, String(reason).trim(), status, req.user.id]
  );
  return res.status(201).json(await appointmentDetails(result.rows[0].id));
}));

app.put('/api/appointments/:id', authRequired, allowRoles('admin', 'patient'), asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existingResult = await pool.query('SELECT * FROM appointments WHERE id = $1', [id]);
  const existing = existingResult.rows[0];
  if (!existing) return res.status(404).json({ message: 'Appointment not found.' });
  if (req.user.role === 'patient' && existing.patient_id !== req.user.patientId) {
    return res.status(403).json({ message: 'You can only change your own appointment.' });
  }
  if (['completed', 'cancelled', 'in_progress', 'no_show'].includes(existing.status)) {
    return res.status(409).json({ message: 'This appointment can no longer be rescheduled.' });
  }

  const patientId = req.user.role === 'patient' ? Number(req.user.patientId) : Number(req.body?.patientId);
  const doctorId = Number(req.body?.doctorId);
  const { appointmentDate, appointmentTime, reason } = req.body || {};
  const [patient, doctor] = await Promise.all([
    pool.query('SELECT id FROM patients WHERE id = $1', [patientId]),
    pool.query('SELECT id FROM doctors WHERE id = $1', [doctorId])
  ]);
  if (!patient.rowCount || !doctor.rowCount) {
    return res.status(400).json({ message: 'Select a valid patient and doctor.' });
  }
  if (!String(reason || '').trim()) return res.status(400).json({ message: 'Please provide the reason for the visit.' });

  const availability = await checkDoctorAvailability(doctorId, appointmentDate, appointmentTime, id);
  if (!availability.ok) return res.status(409).json({ message: availability.message });

  const status = req.user.role === 'patient' ? 'pending' : existing.status;
  await pool.query(
    `UPDATE appointments
     SET patient_id = $1, doctor_id = $2, appointment_date = $3,
         appointment_time = $4, reason = $5, status = $6
     WHERE id = $7`,
    [patientId, doctorId, appointmentDate, appointmentTime, String(reason).trim(), status, id]
  );
  return res.json(await appointmentDetails(id));
}));

app.patch('/api/appointments/:id/status', authRequired, asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const appointmentResult = await pool.query('SELECT * FROM appointments WHERE id = $1', [id]);
  const appointment = appointmentResult.rows[0];
  if (!appointment) return res.status(404).json({ message: 'Appointment not found.' });
  if (req.user.role === 'doctor' && appointment.doctor_id !== req.user.doctorId) {
    return res.status(403).json({ message: 'You can only update appointments assigned to you.' });
  }
  if (req.user.role === 'patient' && appointment.patient_id !== req.user.patientId) {
    return res.status(403).json({ message: 'You can only update your own appointment.' });
  }

  const status = String(req.body?.status || '');
  const allowed = req.user.role === 'admin'
    ? ['confirmed', 'cancelled', 'no_show']
    : req.user.role === 'doctor'
      ? ['in_progress', 'no_show']
      : ['cancelled'];
  if (!allowed.includes(status)) {
    return res.status(400).json({ message: 'That status change is not allowed for your account.' });
  }
  if (['completed', 'cancelled', 'no_show'].includes(appointment.status)) {
    return res.status(409).json({ message: 'This appointment is already closed.' });
  }
  if (req.user.role === 'admin' && status === 'confirmed' && appointment.status !== 'pending') {
    return res.status(409).json({ message: 'Only pending requests can be confirmed.' });
  }
  if (req.user.role === 'admin' && status === 'cancelled' && !['pending', 'confirmed'].includes(appointment.status)) {
    return res.status(409).json({ message: 'Only pending or confirmed appointments can be cancelled by the clinic.' });
  }
  if (req.user.role === 'doctor' && status === 'in_progress' && appointment.status !== 'confirmed') {
    return res.status(409).json({ message: 'This appointment must be confirmed by the clinic before the visit can start.' });
  }
  if (req.user.role === 'doctor' && status === 'no_show' && !['confirmed', 'in_progress'].includes(appointment.status)) {
    return res.status(409).json({ message: 'Only confirmed or in-progress visits can be marked as no-show.' });
  }
  if (req.user.role === 'patient' && !['pending', 'confirmed'].includes(appointment.status)) {
    return res.status(409).json({ message: 'Only pending or confirmed appointments can be cancelled.' });
  }

  await pool.query('UPDATE appointments SET status = $1 WHERE id = $2', [status, id]);
  return res.json(await appointmentDetails(id));
}));

// Consultation history
app.get('/api/consultations', authRequired, asyncHandler(async (req, res) => {
  const base = `SELECT c.*, p.patient_no,
                       p.first_name || ' ' || p.last_name AS patient_name,
                       d.name AS doctor_name,
                       a.appointment_date,
                       a.appointment_time
                FROM consultations c
                JOIN patients p ON p.id = c.patient_id
                JOIN doctors d ON d.id = c.doctor_id
                JOIN appointments a ON a.id = c.appointment_id`;
  const result = req.user.role === 'doctor'
    ? await pool.query(`${base} WHERE c.doctor_id = $1 ORDER BY c.created_at DESC`, [req.user.doctorId])
    : req.user.role === 'patient'
      ? await pool.query(`${base} WHERE c.patient_id = $1 ORDER BY c.created_at DESC`, [req.user.patientId])
      : await pool.query(`${base} ORDER BY c.created_at DESC`);
  return res.json(result.rows);
}));

app.post('/api/consultations', authRequired, allowRoles('doctor'), asyncHandler(async (req, res) => {
  const appointmentId = Number(req.body?.appointmentId);
  const appointmentResult = await pool.query('SELECT * FROM appointments WHERE id = $1', [appointmentId]);
  const appointment = appointmentResult.rows[0];
  if (!appointment || appointment.doctor_id !== req.user.doctorId) {
    return res.status(404).json({ message: 'Assigned appointment not found.' });
  }
  if (appointment.status !== 'in_progress') {
    return res.status(409).json({ message: 'Start the confirmed appointment before recording a consultation.' });
  }

  const { diagnosis, notes = '', prescription = '' } = req.body || {};
  if (!String(diagnosis || '').trim()) return res.status(400).json({ message: 'Diagnosis or assessment is required.' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO consultations (appointment_id, patient_id, doctor_id, diagnosis, notes, prescription)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (appointment_id)
       DO UPDATE SET diagnosis = EXCLUDED.diagnosis,
                     notes = EXCLUDED.notes,
                     prescription = EXCLUDED.prescription,
                     created_at = CURRENT_TIMESTAMP`,
      [appointmentId, appointment.patient_id, appointment.doctor_id, String(diagnosis).trim(), String(notes).trim(), String(prescription).trim()]
    );
    await client.query("UPDATE appointments SET status = 'completed' WHERE id = $1", [appointmentId]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  const consultation = await pool.query(
    `SELECT c.*, p.first_name || ' ' || p.last_name AS patient_name, d.name AS doctor_name
     FROM consultations c
     JOIN patients p ON p.id = c.patient_id
     JOIN doctors d ON d.id = c.doctor_id
     WHERE c.appointment_id = $1`,
    [appointmentId]
  );
  return res.status(201).json(consultation.rows[0]);
}));

app.use((err, _req, res, _next) => {
  console.error(err);
  if (err.message === 'Origin is not allowed by CORS.') {
    return res.status(403).json({ message: err.message });
  }
  return res.status(500).json({ message: 'An unexpected server error occurred.' });
});

// Initialize the Neon schema and seed demo data before accepting requests.
try {
  await initDb();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Clinic API running at http://localhost:${PORT}`);
    console.log('Database: Neon PostgreSQL');
  });
} catch (error) {
  console.error('Unable to initialize PostgreSQL database:', error);
  process.exit(1);
}
