import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { db, publicUser } from './db.js';

const app = express();
const PORT = Number(process.env.PORT || 4000);
const JWT_SECRET = process.env.JWT_SECRET || 'development-only-change-this-secret';
const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',').map((v) => v.trim());

app.use(cors({ origin: (origin, callback) => {
  if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) return callback(null, true);
  return callback(new Error('Origin is not allowed by CORS.'));
} }));
app.use(express.json({ limit: '1mb' }));

const asyncHandler = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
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
  if (!req.user || !roles.includes(req.user.role)) return res.status(403).json({ message: 'You do not have permission to perform this action.' });
  return next();
};
const validDate = (value) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!match) return false;
  const [, year, month, day] = match;
  const parsed = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  return parsed.getUTCFullYear() === Number(year) && parsed.getUTCMonth() === Number(month) - 1 && parsed.getUTCDate() === Number(day);
};
const validTime = (value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value || ''));
const appointmentDetails = (id) => db.prepare(`
  SELECT a.*, p.patient_no, p.first_name || ' ' || p.last_name AS patient_name,
         p.phone AS patient_phone, d.name AS doctor_name, d.specialization
  FROM appointments a JOIN patients p ON p.id = a.patient_id JOIN doctors d ON d.id = a.doctor_id
  WHERE a.id = ?`).get(id);
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
const manilaTime = () => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Manila', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());

app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'clinic-management-api' }));

app.post('/api/auth/login', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!email || !password) return res.status(400).json({ message: 'Email and password are required.' });
  const user = db.prepare('SELECT * FROM users WHERE lower(email) = ?').get(email);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) return res.status(401).json({ message: 'Incorrect email or password.' });
  const safeUser = publicUser(user);
  const token = jwt.sign(safeUser, JWT_SECRET, { expiresIn: '8h' });
  return res.json({ token, user: safeUser });
});

app.post('/api/auth/register', (req, res) => {
  const { firstName, lastName, email, phone, password, birthDate = '', sex = '', address = '' } = req.body || {};
  const cleanFirst = String(firstName || '').trim();
  const cleanLast = String(lastName || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPhone = String(phone || '').trim();
  if (!cleanFirst || !cleanLast || !cleanEmail || !cleanPhone || !String(password || '')) {
    return res.status(400).json({ message: 'Complete all required registration fields.' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return res.status(400).json({ message: 'Enter a valid email address.' });
  if (String(password).length < 8) return res.status(400).json({ message: 'Password must be at least 8 characters long.' });
  if (birthDate && (!validDate(birthDate) || birthDate > today())) return res.status(400).json({ message: 'Enter a valid birth date.' });
  if (db.prepare('SELECT id FROM users WHERE lower(email)=?').get(cleanEmail)) return res.status(409).json({ message: 'An account with this email already exists.' });
  const patientNo = `P-${Date.now().toString().slice(-7)}`;
  const createAccount = db.transaction(() => {
    const patientResult = db.prepare(`INSERT INTO patients (patient_no, first_name, last_name, birth_date, sex, phone, email, address)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(patientNo, cleanFirst, cleanLast, birthDate, String(sex || ''), cleanPhone, cleanEmail, String(address || '').trim());
    const patientId = Number(patientResult.lastInsertRowid);
    const userResult = db.prepare(`INSERT INTO users (name, email, password_hash, role, patient_id)
      VALUES (?, ?, ?, 'patient', ?)`).run(`${cleanFirst} ${cleanLast}`, cleanEmail, bcrypt.hashSync(String(password), 10), patientId);
    return db.prepare('SELECT * FROM users WHERE id=?').get(userResult.lastInsertRowid);
  });
  const user = createAccount();
  const safeUser = publicUser(user);
  const token = jwt.sign(safeUser, JWT_SECRET, { expiresIn: '8h' });
  return res.status(201).json({ token, user: safeUser });
});

app.get('/api/auth/me', authRequired, (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(401).json({ message: 'Account no longer exists.' });
  return res.json({ user: publicUser(user) });
});

app.get('/api/dashboard', authRequired, (req, res) => {
  if (req.user.role === 'admin') {
    const patients = db.prepare('SELECT COUNT(*) AS total FROM patients').get().total;
    const doctors = db.prepare('SELECT COUNT(*) AS total FROM doctors').get().total;
    const appointmentsToday = db.prepare('SELECT COUNT(*) AS total FROM appointments WHERE appointment_date = ? AND status != ?').get(today(), 'cancelled').total;
    const pending = db.prepare("SELECT COUNT(*) AS total FROM appointments WHERE status = 'pending' AND appointment_date >= ?").get(today()).total;
    const recent = db.prepare(`SELECT a.id, a.appointment_date, a.appointment_time, a.status, a.reason, p.first_name || ' ' || p.last_name AS patient_name,
      d.name AS doctor_name FROM appointments a JOIN patients p ON p.id=a.patient_id JOIN doctors d ON d.id=a.doctor_id
      ORDER BY a.appointment_date DESC, a.appointment_time DESC LIMIT 6`).all();
    return res.json({ role: 'admin', stats: { patients, doctors, appointmentsToday, pending }, recent });
  }
  if (req.user.role === 'doctor') {
    const doctorId = req.user.doctorId;
    const todayAppointments = db.prepare('SELECT COUNT(*) AS total FROM appointments WHERE doctor_id = ? AND appointment_date = ? AND status != ?').get(doctorId, today(), 'cancelled').total;
    const upcoming = db.prepare("SELECT COUNT(*) AS total FROM appointments WHERE doctor_id = ? AND appointment_date >= ? AND status IN ('pending','confirmed')").get(doctorId, today()).total;
    const completed = db.prepare("SELECT COUNT(*) AS total FROM appointments WHERE doctor_id = ? AND status = 'completed'").get(doctorId).total;
    const recent = db.prepare(`SELECT a.id, a.appointment_date, a.appointment_time, a.status, a.reason, p.first_name || ' ' || p.last_name AS patient_name,
      d.name AS doctor_name FROM appointments a JOIN patients p ON p.id=a.patient_id JOIN doctors d ON d.id=a.doctor_id
      WHERE a.doctor_id = ? ORDER BY a.appointment_date, a.appointment_time LIMIT 6`).all(doctorId);
    return res.json({ role: 'doctor', stats: { todayAppointments, upcoming, completed }, recent });
  }
  const patientId = req.user.patientId;
  const total = db.prepare('SELECT COUNT(*) AS total FROM appointments WHERE patient_id=?').get(patientId).total;
  const upcoming = db.prepare("SELECT COUNT(*) AS total FROM appointments WHERE patient_id=? AND appointment_date>=? AND status IN ('pending','confirmed')").get(patientId, today()).total;
  const completed = db.prepare("SELECT COUNT(*) AS total FROM appointments WHERE patient_id=? AND status='completed'").get(patientId).total;
  const recent = db.prepare(`SELECT a.id, a.appointment_date, a.appointment_time, a.status, a.reason, p.first_name || ' ' || p.last_name AS patient_name,
    d.name AS doctor_name FROM appointments a JOIN patients p ON p.id=a.patient_id JOIN doctors d ON d.id=a.doctor_id
    WHERE a.patient_id=? ORDER BY a.appointment_date DESC, a.appointment_time DESC LIMIT 6`).all(patientId);
  return res.json({ role: 'patient', stats: { total, upcoming, completed }, recent });
});

// Patient records: receptionists maintain records; doctors can only retrieve them.
app.get('/api/patients', authRequired, allowRoles('admin', 'doctor'), (req, res) => {
  const search = `%${String(req.query.search || '').trim()}%`;
  const rows = req.user.role === 'doctor'
    ? db.prepare(`SELECT DISTINCT p.* FROM patients p JOIN appointments a ON a.patient_id=p.id
        WHERE a.doctor_id=? AND (p.patient_no LIKE ? OR p.first_name LIKE ? OR p.last_name LIKE ? OR p.phone LIKE ?)
        ORDER BY p.last_name, p.first_name`).all(req.user.doctorId, search, search, search, search)
    : db.prepare(`SELECT * FROM patients WHERE patient_no LIKE ? OR first_name LIKE ? OR last_name LIKE ? OR phone LIKE ?
        ORDER BY last_name, first_name`).all(search, search, search, search);
  return res.json(rows);
});
app.post('/api/patients', authRequired, allowRoles('admin'), (req, res) => {
  const { firstName, lastName, phone, birthDate = '', sex = '', email = '', address = '' } = req.body || {};
  if (!String(firstName || '').trim() || !String(lastName || '').trim() || !String(phone || '').trim()) return res.status(400).json({ message: 'First name, last name, and contact number are required.' });
  if (birthDate && !validDate(birthDate)) return res.status(400).json({ message: 'Enter a valid birth date.' });
  const patientNo = `P-${Date.now().toString().slice(-7)}`;
  const result = db.prepare(`INSERT INTO patients (patient_no, first_name, last_name, birth_date, sex, phone, email, address)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(patientNo, String(firstName).trim(), String(lastName).trim(), birthDate, sex, String(phone).trim(), email, address);
  return res.status(201).json(db.prepare('SELECT * FROM patients WHERE id = ?').get(result.lastInsertRowid));
});
app.put('/api/patients/:id', authRequired, allowRoles('admin'), (req, res) => {
  const id = Number(req.params.id);
  const { firstName, lastName, phone, birthDate = '', sex = '', email = '', address = '' } = req.body || {};
  if (!Number.isInteger(id) || !db.prepare('SELECT id FROM patients WHERE id = ?').get(id)) return res.status(404).json({ message: 'Patient record not found.' });
  if (!String(firstName || '').trim() || !String(lastName || '').trim() || !String(phone || '').trim()) return res.status(400).json({ message: 'First name, last name, and contact number are required.' });
  if (birthDate && !validDate(birthDate)) return res.status(400).json({ message: 'Enter a valid birth date.' });
  const linkedUser = db.prepare('SELECT id FROM users WHERE patient_id=?').get(id);
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (linkedUser && !cleanEmail) return res.status(400).json({ message: 'A patient with a portal account must keep an email address.' });
  if (linkedUser && db.prepare('SELECT id FROM users WHERE lower(email)=? AND id!=?').get(cleanEmail, linkedUser.id)) return res.status(409).json({ message: 'That email address is already used by another account.' });
  const updatePatient = db.transaction(() => {
    db.prepare(`UPDATE patients SET first_name=?, last_name=?, birth_date=?, sex=?, phone=?, email=?, address=? WHERE id=?`)
      .run(String(firstName).trim(), String(lastName).trim(), birthDate, sex, String(phone).trim(), cleanEmail, address, id);
    if (linkedUser) db.prepare('UPDATE users SET name=?, email=? WHERE id=?').run(`${String(firstName).trim()} ${String(lastName).trim()}`, cleanEmail, linkedUser.id);
  });
  updatePatient();
  return res.json(db.prepare('SELECT * FROM patients WHERE id = ?').get(id));
});
app.delete('/api/patients/:id', authRequired, allowRoles('admin'), (req, res) => {
  const id = Number(req.params.id);
  if (!db.prepare('SELECT id FROM patients WHERE id = ?').get(id)) return res.status(404).json({ message: 'Patient record not found.' });
  const linked = db.prepare('SELECT COUNT(*) AS total FROM appointments WHERE patient_id = ?').get(id).total;
  if (linked) return res.status(409).json({ message: 'This patient has appointment history and cannot be deleted. Keep the record for clinic history.' });
  const hasPortalAccount = db.prepare('SELECT id FROM users WHERE patient_id=?').get(id);
  if (hasPortalAccount) return res.status(409).json({ message: 'This patient has an active portal account. Keep the profile so the account remains usable.' });
  db.prepare('DELETE FROM patients WHERE id = ?').run(id);
  return res.json({ message: 'Patient record deleted.' });
});

app.get('/api/patient/profile', authRequired, allowRoles('patient'), (req, res) => {
  const patient = db.prepare('SELECT id, patient_no, first_name, last_name, birth_date, sex, phone, email, address FROM patients WHERE id=?').get(req.user.patientId);
  if (!patient) return res.status(404).json({ message: 'Patient profile not found.' });
  return res.json(patient);
});
app.put('/api/patient/profile', authRequired, allowRoles('patient'), (req, res) => {
  const patientId = req.user.patientId;
  const { firstName, lastName, phone, birthDate = '', sex = '', email, address = '' } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!String(firstName || '').trim() || !String(lastName || '').trim() || !String(phone || '').trim() || !cleanEmail) return res.status(400).json({ message: 'Name, email, and contact number are required.' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return res.status(400).json({ message: 'Enter a valid email address.' });
  if (birthDate && (!validDate(birthDate) || birthDate > today())) return res.status(400).json({ message: 'Enter a valid birth date.' });
  const duplicate = db.prepare('SELECT id FROM users WHERE lower(email)=? AND id!=?').get(cleanEmail, req.user.id);
  if (duplicate) return res.status(409).json({ message: 'Another account already uses this email.' });
  const update = db.transaction(() => {
    db.prepare(`UPDATE patients SET first_name=?, last_name=?, birth_date=?, sex=?, phone=?, email=?, address=? WHERE id=?`)
      .run(String(firstName).trim(), String(lastName).trim(), birthDate, String(sex || ''), String(phone).trim(), cleanEmail, String(address || '').trim(), patientId);
    db.prepare('UPDATE users SET name=?, email=? WHERE id=?').run(`${String(firstName).trim()} ${String(lastName).trim()}`, cleanEmail, req.user.id);
  });
  update();
  return res.json(db.prepare('SELECT id, patient_no, first_name, last_name, birth_date, sex, phone, email, address FROM patients WHERE id=?').get(patientId));
});

app.get('/api/public/doctors', (_req, res) => {
  const doctors = db.prepare(`SELECT d.id, d.name, d.specialization, d.email, d.phone,
    COUNT(s.id) AS schedule_count FROM doctors d LEFT JOIN schedules s ON s.doctor_id=d.id AND s.is_available=1
    GROUP BY d.id ORDER BY d.name`).all();
  const doctorSchedules = db.prepare(`SELECT day_of_week, start_time, end_time FROM schedules
    WHERE doctor_id=? AND is_available=1 ORDER BY day_of_week, start_time`);
  return res.json(doctors.map((doctor) => ({ ...doctor, schedules: doctorSchedules.all(doctor.id) })));
});

app.get('/api/doctors', authRequired, allowRoles('admin'), (_req, res) => res.json(db.prepare('SELECT id, name, specialization, email, phone FROM doctors ORDER BY name').all()));

// Schedules are maintained by receptionists and visible to doctors.
app.get('/api/schedules', authRequired, allowRoles('admin', 'doctor'), (req, res) => {
  const sql = `SELECT s.*, d.name AS doctor_name, d.specialization FROM schedules s JOIN doctors d ON d.id=s.doctor_id`;
  const rows = req.user.role === 'doctor'
    ? db.prepare(`${sql} WHERE s.doctor_id = ? ORDER BY s.day_of_week, s.start_time`).all(req.user.doctorId)
    : db.prepare(`${sql} ORDER BY d.name, s.day_of_week, s.start_time`).all();
  return res.json(rows);
});
app.post('/api/schedules', authRequired, allowRoles('admin'), (req, res) => {
  const doctorId = Number(req.body?.doctorId);
  const day = Number(req.body?.dayOfWeek);
  const { startTime, endTime } = req.body || {};
  if (!db.prepare('SELECT id FROM doctors WHERE id=?').get(doctorId)) return res.status(400).json({ message: 'Select a valid doctor.' });
  if (!Number.isInteger(day) || day < 0 || day > 6 || !validTime(startTime) || !validTime(endTime) || startTime >= endTime) return res.status(400).json({ message: 'Enter a valid day and time range.' });
  try {
    const result = db.prepare('INSERT INTO schedules (doctor_id, day_of_week, start_time, end_time, is_available) VALUES (?, ?, ?, ?, 1)').run(doctorId, day, startTime, endTime);
    return res.status(201).json(db.prepare('SELECT s.*, d.name AS doctor_name, d.specialization FROM schedules s JOIN doctors d ON d.id=s.doctor_id WHERE s.id=?').get(result.lastInsertRowid));
  } catch (error) {
    if (String(error.message).includes('UNIQUE')) return res.status(409).json({ message: 'That schedule already exists.' });
    throw error;
  }
});
app.delete('/api/schedules/:id', authRequired, allowRoles('admin'), (req, res) => {
  const result = db.prepare('DELETE FROM schedules WHERE id=?').run(Number(req.params.id));
  if (!result.changes) return res.status(404).json({ message: 'Schedule not found.' });
  return res.json({ message: 'Schedule removed.' });
});

function checkDoctorAvailability(doctorId, date, time, ignoreId = null) {
  if (!validDate(date) || !validTime(time)) return { ok: false, message: 'Choose a valid appointment date and time.' };
  if (date < today() || (date === today() && time <= manilaTime())) return { ok: false, message: 'Appointments cannot be scheduled in the past.' };
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  const [hour, minute] = time.split(':').map(Number);
  const timeInMinutes = hour * 60 + minute;
  const schedules = db.prepare(`SELECT start_time, end_time FROM schedules WHERE doctor_id=? AND day_of_week=? AND is_available=1`).all(doctorId, day);
  const fitsPublishedSlot = schedules.some((schedule) => {
    const [startHour, startMinute] = schedule.start_time.split(':').map(Number);
    const [endHour, endMinute] = schedule.end_time.split(':').map(Number);
    const start = startHour * 60 + startMinute;
    const end = endHour * 60 + endMinute;
    return timeInMinutes >= start && timeInMinutes + 30 <= end && (timeInMinutes - start) % 30 === 0;
  });
  if (!fitsPublishedSlot) return { ok: false, message: 'The doctor is not available at the selected day and time. Choose one of the published 30-minute slots.' };
  const conflict = db.prepare(`SELECT id FROM appointments WHERE doctor_id=? AND appointment_date=? AND appointment_time=?
    AND status NOT IN ('cancelled','no_show') AND (? IS NULL OR id != ?) LIMIT 1`).get(doctorId, date, time, ignoreId, ignoreId);
  if (conflict) return { ok: false, message: 'This time slot is already booked. Please choose another time.' };
  return { ok: true };
}
app.get('/api/public/availability', (req, res) => {
  const doctorId = Number(req.query.doctorId);
  const date = String(req.query.date || '');
  if (!db.prepare('SELECT id FROM doctors WHERE id=?').get(doctorId)) return res.status(400).json({ message: 'Select a valid doctor.' });
  if (!validDate(date) || date < today()) return res.status(400).json({ message: 'Choose today or a future date.' });
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  const schedules = db.prepare('SELECT start_time, end_time FROM schedules WHERE doctor_id=? AND day_of_week=? AND is_available=1 ORDER BY start_time').all(doctorId, day);
  const booked = new Set(db.prepare(`SELECT appointment_time FROM appointments WHERE doctor_id=? AND appointment_date=? AND status NOT IN ('cancelled','no_show')`).all(doctorId, date).map((row) => row.appointment_time));
  const currentTime = date === today() ? manilaTime() : '00:00';
  const slots = [];
  for (const schedule of schedules) {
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
});

app.get('/api/appointments', authRequired, (req, res) => {
  const base = `SELECT a.*, p.patient_no, p.first_name || ' ' || p.last_name AS patient_name, p.phone AS patient_phone,
    d.name AS doctor_name, d.specialization FROM appointments a JOIN patients p ON p.id=a.patient_id JOIN doctors d ON d.id=a.doctor_id`;
  const rows = req.user.role === 'doctor'
    ? db.prepare(`${base} WHERE a.doctor_id=? ORDER BY a.appointment_date DESC, a.appointment_time`).all(req.user.doctorId)
    : req.user.role === 'patient'
      ? db.prepare(`${base} WHERE a.patient_id=? ORDER BY a.appointment_date DESC, a.appointment_time`).all(req.user.patientId)
      : db.prepare(`${base} ORDER BY a.appointment_date DESC, a.appointment_time`).all();
  return res.json(rows);
});
app.post('/api/appointments', authRequired, allowRoles('admin', 'patient'), (req, res) => {
  const patientId = req.user.role === 'patient' ? Number(req.user.patientId) : Number(req.body?.patientId);
  const doctorId = Number(req.body?.doctorId);
  const { appointmentDate, appointmentTime, reason } = req.body || {};
  if (!db.prepare('SELECT id FROM patients WHERE id=?').get(patientId)) return res.status(400).json({ message: 'Select a valid patient.' });
  if (!db.prepare('SELECT id FROM doctors WHERE id=?').get(doctorId)) return res.status(400).json({ message: 'Select a valid doctor.' });
  if (!String(reason || '').trim()) return res.status(400).json({ message: 'Please provide the reason for the visit.' });
  const availability = checkDoctorAvailability(doctorId, appointmentDate, appointmentTime);
  if (!availability.ok) return res.status(409).json({ message: availability.message });
  const status = req.user.role === 'patient' ? 'pending' : 'confirmed';
  const result = db.prepare(`INSERT INTO appointments (patient_id, doctor_id, appointment_date, appointment_time, reason, status, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?)`).run(patientId, doctorId, appointmentDate, appointmentTime, String(reason).trim(), status, req.user.id);
  return res.status(201).json(appointmentDetails(result.lastInsertRowid));
});
app.put('/api/appointments/:id', authRequired, allowRoles('admin', 'patient'), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM appointments WHERE id=?').get(id);
  if (!existing) return res.status(404).json({ message: 'Appointment not found.' });
  if (req.user.role === 'patient' && existing.patient_id !== req.user.patientId) return res.status(403).json({ message: 'You can only change your own appointment.' });
  if (['completed','cancelled','in_progress','no_show'].includes(existing.status)) return res.status(409).json({ message: 'This appointment can no longer be rescheduled.' });
  const patientId = req.user.role === 'patient' ? Number(req.user.patientId) : Number(req.body?.patientId);
  const doctorId = Number(req.body?.doctorId);
  const { appointmentDate, appointmentTime, reason } = req.body || {};
  if (!db.prepare('SELECT id FROM patients WHERE id=?').get(patientId) || !db.prepare('SELECT id FROM doctors WHERE id=?').get(doctorId)) return res.status(400).json({ message: 'Select a valid patient and doctor.' });
  if (!String(reason || '').trim()) return res.status(400).json({ message: 'Please provide the reason for the visit.' });
  const availability = checkDoctorAvailability(doctorId, appointmentDate, appointmentTime, id);
  if (!availability.ok) return res.status(409).json({ message: availability.message });
  const status = req.user.role === 'patient' ? 'pending' : existing.status;
  db.prepare(`UPDATE appointments SET patient_id=?, doctor_id=?, appointment_date=?, appointment_time=?, reason=?, status=? WHERE id=?`)
    .run(patientId, doctorId, appointmentDate, appointmentTime, String(reason).trim(), status, id);
  return res.json(appointmentDetails(id));
});
app.patch('/api/appointments/:id/status', authRequired, (req, res) => {
  const id = Number(req.params.id);
  const appointment = db.prepare('SELECT * FROM appointments WHERE id=?').get(id);
  if (!appointment) return res.status(404).json({ message: 'Appointment not found.' });
  if (req.user.role === 'doctor' && appointment.doctor_id !== req.user.doctorId) return res.status(403).json({ message: 'You can only update appointments assigned to you.' });
  if (req.user.role === 'patient' && appointment.patient_id !== req.user.patientId) return res.status(403).json({ message: 'You can only update your own appointment.' });
  const status = String(req.body?.status || '');
  const allowed = req.user.role === 'admin'
    ? ['confirmed','cancelled','no_show']
    : req.user.role === 'doctor'
      ? ['in_progress','no_show']
      : ['cancelled'];
  if (!allowed.includes(status)) return res.status(400).json({ message: 'That status change is not allowed for your account.' });
  if (['completed','cancelled','no_show'].includes(appointment.status)) return res.status(409).json({ message: 'This appointment is already closed.' });
  if (req.user.role === 'admin' && status === 'confirmed' && appointment.status !== 'pending') return res.status(409).json({ message: 'Only pending requests can be confirmed.' });
  if (req.user.role === 'admin' && status === 'cancelled' && !['pending','confirmed'].includes(appointment.status)) return res.status(409).json({ message: 'Only pending or confirmed appointments can be cancelled by the clinic.' });
  if (req.user.role === 'doctor' && status === 'in_progress' && appointment.status !== 'confirmed') return res.status(409).json({ message: 'This appointment must be confirmed by the clinic before the visit can start.' });
  if (req.user.role === 'doctor' && status === 'no_show' && !['confirmed','in_progress'].includes(appointment.status)) return res.status(409).json({ message: 'Only confirmed or in-progress visits can be marked as no-show.' });
  if (req.user.role === 'patient' && !['pending','confirmed'].includes(appointment.status)) return res.status(409).json({ message: 'Only pending or confirmed appointments can be cancelled.' });
  db.prepare('UPDATE appointments SET status=? WHERE id=?').run(status, id);
  return res.json(appointmentDetails(id));
});

app.get('/api/consultations', authRequired, (req, res) => {
  const base = `SELECT c.*, p.patient_no, p.first_name || ' ' || p.last_name AS patient_name, d.name AS doctor_name,
    a.appointment_date, a.appointment_time FROM consultations c JOIN patients p ON p.id=c.patient_id
    JOIN doctors d ON d.id=c.doctor_id JOIN appointments a ON a.id=c.appointment_id`;
  const rows = req.user.role === 'doctor'
    ? db.prepare(`${base} WHERE c.doctor_id=? ORDER BY c.created_at DESC`).all(req.user.doctorId)
    : req.user.role === 'patient'
      ? db.prepare(`${base} WHERE c.patient_id=? ORDER BY c.created_at DESC`).all(req.user.patientId)
      : db.prepare(`${base} ORDER BY c.created_at DESC`).all();
  return res.json(rows);
});
app.post('/api/consultations', authRequired, allowRoles('doctor'), (req, res) => {
  const appointmentId = Number(req.body?.appointmentId);
  const appointment = db.prepare('SELECT * FROM appointments WHERE id=?').get(appointmentId);
  if (!appointment || appointment.doctor_id !== req.user.doctorId) return res.status(404).json({ message: 'Assigned appointment not found.' });
  if (appointment.status !== 'in_progress') return res.status(409).json({ message: 'Start the confirmed appointment before recording a consultation.' });
  const { diagnosis, notes = '', prescription = '' } = req.body || {};
  if (!String(diagnosis || '').trim()) return res.status(400).json({ message: 'Diagnosis or assessment is required.' });
  const save = db.transaction(() => {
    db.prepare(`INSERT INTO consultations (appointment_id, patient_id, doctor_id, diagnosis, notes, prescription)
      VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(appointment_id) DO UPDATE SET diagnosis=excluded.diagnosis, notes=excluded.notes, prescription=excluded.prescription, created_at=CURRENT_TIMESTAMP`)
      .run(appointmentId, appointment.patient_id, appointment.doctor_id, String(diagnosis).trim(), String(notes).trim(), String(prescription).trim());
    db.prepare("UPDATE appointments SET status='completed' WHERE id=?").run(appointmentId);
  });
  save();
  const consultation = db.prepare(`SELECT c.*, p.first_name || ' ' || p.last_name AS patient_name, d.name AS doctor_name
    FROM consultations c JOIN patients p ON p.id=c.patient_id JOIN doctors d ON d.id=c.doctor_id WHERE c.appointment_id=?`).get(appointmentId);
  return res.status(201).json(consultation);
});

app.use((err, _req, res, _next) => {
  console.error(err);
  if (err.message === 'Origin is not allowed by CORS.') return res.status(403).json({ message: err.message });
  return res.status(500).json({ message: 'An unexpected server error occurred.' });
});

app.listen(PORT, () => {
  console.log(`Clinic API running at http://localhost:${PORT}`);
  console.log(`Database: ${process.env.DB_PATH || 'backend/data/clinic.db'}`);
});
