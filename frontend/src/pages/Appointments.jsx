import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarDays, Check, Pencil, Plus, Search, Stethoscope, XCircle, RefreshCw } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { useAuthStore } from '../store/authStore';
import { Alert, EmptyState, Field, Loading, Modal, PageTitle, StatusBadge, formatDate, formatTime } from '../components/Common';

const emptyForm = { patientId: '', doctorId: '', appointmentDate: '', appointmentTime: '09:00', reason: '' };
export default function Appointments() {
  const user = useAuthStore((state) => state.user);
  const navigate = useNavigate();
  const isAdmin = user?.role === 'admin';
  const isDoctor = user?.role === 'doctor';
  const isPatient = user?.role === 'patient';
  const [appointments, setAppointments] = useState([]);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const appointmentResponse = await api.get('/appointments');
      setAppointments(appointmentResponse.data);
      if (isAdmin) {
        const [patientResponse, doctorResponse] = await Promise.all([api.get('/patients'), api.get('/doctors')]);
        setPatients(patientResponse.data); setDoctors(doctorResponse.data);
      }
      setError('');
    } catch (err) { setError(errorMessage(err)); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);
  const filtered = useMemo(() => appointments.filter((item) => {
    const text = `${item.patient_name} ${item.doctor_name} ${item.patient_no} ${item.reason}`.toLowerCase();
    return text.includes(query.toLowerCase()) && (statusFilter === 'all' || item.status === statusFilter);
  }), [appointments, query, statusFilter]);

  const openNew = () => { setEditing(null); setForm({ ...emptyForm, appointmentDate: new Date().toLocaleDateString('en-CA') }); setError(''); setModal(true); };
  const openEdit = (item) => { setEditing(item); setForm({ patientId: String(item.patient_id), doctorId: String(item.doctor_id), appointmentDate: item.appointment_date, appointmentTime: item.appointment_time, reason: item.reason }); setError(''); setModal(true); };
  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const submit = async (event) => {
    event.preventDefault(); setSaving(true); setError(''); setSuccess('');
    const payload = { ...form, patientId: Number(form.patientId), doctorId: Number(form.doctorId) };
    try {
      if (editing) await api.put(`/appointments/${editing.id}`, payload); else await api.post('/appointments', payload);
      setModal(false); setSuccess(editing ? 'Appointment updated successfully.' : 'Appointment booked and confirmed.'); await load();
    } catch (err) { setError(errorMessage(err)); }
    finally { setSaving(false); }
  };
  const updateStatus = async (item, status) => {
    const label = status.replace('_', ' ');
    const subject = isPatient ? 'your appointment' : `the appointment for ${item.patient_name}`;
    if (status === 'cancelled' && !window.confirm(`Cancel ${subject}?`)) return;
    setError(''); setSuccess('');
    try { await api.patch(`/appointments/${item.id}/status`, { status }); setSuccess(`Appointment marked as ${label}.`); await load(); }
    catch (err) { setError(errorMessage(err)); }
  };

  return <>
    <PageTitle title={isAdmin ? 'Appointment management' : isDoctor ? 'Assigned appointments' : 'My appointments'} description={isAdmin ? 'Book visits, review patient requests, and manage appointment statuses.' : isDoctor ? 'Review your assigned patients and update visit progress.' : 'Track your appointment requests, confirmations, and completed visits.'} action={isAdmin ? <button onClick={openNew} className="btn-primary"><Plus size={17}/>Book appointment</button> : isPatient ? <Link to="/doctors" className="btn-primary"><Plus size={17}/>Book appointment</Link> : null}/>
    <Alert>{error}</Alert><Alert type="success">{success}</Alert>
    <section className="card overflow-hidden"><div className="flex flex-col gap-3 border-b border-stone-100 p-4 md:flex-row md:items-center md:justify-between"><div><h2 className="font-bold text-stone-900">{isAdmin ? 'Clinic appointments' : isDoctor ? 'Assigned visits' : 'Your bookings'} <span className="ml-1 rounded-full bg-stone-100 px-2 py-0.5 text-xs text-stone-500">{filtered.length}</span></h2><p className="mt-1 text-xs text-stone-400">{isAdmin ? 'Patient requests start as Pending and need clinic confirmation.' : isDoctor ? 'You can start a visit and record a consultation for your assigned appointments.' : 'Pending requests are waiting for clinic confirmation. You may reschedule or cancel open bookings.'}</p></div><div className="flex flex-col gap-2 sm:flex-row"><div className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"/><input className="field pl-9 sm:w-56" placeholder="Search appointments..." value={query} onChange={(e) => setQuery(e.target.value)}/></div><select className="field sm:w-40" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}><option value="all">All statuses</option><option value="pending">Pending</option><option value="confirmed">Confirmed</option><option value="in_progress">In progress</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option><option value="no_show">No show</option></select></div></div>
      {loading ? <Loading/> : filtered.length === 0 ? <EmptyState title="No appointments found" description={isPatient ? 'Browse the doctor directory to request an appointment.' : 'Try changing your search or status filter.'}/> : <div className="overflow-x-auto"><table className="w-full min-w-[900px]"><thead><tr className="table-head"><th className="px-5 py-3">{isPatient ? 'Booking' : 'Patient'}</th><th className="px-4 py-3">Doctor</th><th className="px-4 py-3">Date & time</th><th className="px-4 py-3">Reason</th><th className="px-4 py-3">Status</th><th className="px-5 py-3 text-right">Actions</th></tr></thead><tbody>{filtered.map((item) => <tr key={item.id} className="border-t border-stone-100 hover:bg-stone-50/60"><td className="table-cell"><p className="font-bold text-stone-800">{isPatient ? `Appointment #${item.id}` : item.patient_name}</p><p className="text-xs text-stone-400">{isPatient ? item.patient_name : `${item.patient_no} · #${item.id}`}</p></td><td className="table-cell"><p className="font-semibold text-stone-700">{item.doctor_name}</p><p className="text-xs text-stone-400">{item.specialization}</p></td><td className="table-cell"><p className="font-semibold">{formatDate(item.appointment_date)}</p><p className="text-xs text-stone-400">{formatTime(item.appointment_time)}</p></td><td className="table-cell max-w-[200px] truncate">{item.reason}</td><td className="table-cell"><StatusBadge status={item.status}/></td><td className="table-cell"><div className="flex justify-end gap-1.5">
        {isAdmin && ['pending','confirmed'].includes(item.status) && <><button onClick={() => openEdit(item)} className="rounded-lg p-2 text-stone-400 hover:bg-brand-50 hover:text-brand-700" title="Reschedule"><Pencil size={16}/></button>{item.status === 'pending' && <button onClick={() => updateStatus(item, 'confirmed')} className="rounded-lg p-2 text-emerald-600 hover:bg-emerald-50" title="Confirm"><Check size={17}/></button>}<button onClick={() => updateStatus(item, 'cancelled')} className="rounded-lg p-2 text-rose-500 hover:bg-rose-50" title="Cancel"><XCircle size={17}/></button></>}
        {isDoctor && item.status === 'confirmed' && <button onClick={() => updateStatus(item, 'in_progress')} className="btn-secondary !px-2.5 !py-2 !text-xs">Start visit</button>}
        {isDoctor && item.status === 'in_progress' && <button onClick={() => navigate(`/consultations?appointmentId=${item.id}`)} className="btn-primary !px-2.5 !py-2 !text-xs"><Stethoscope size={14}/>Consult</button>}
        {isPatient && ['confirmed','pending'].includes(item.status) && <><button onClick={() => navigate(`/doctors?reschedule=${item.id}`)} className="rounded-lg p-2 text-stone-400 hover:bg-brand-50 hover:text-brand-700" title="Reschedule"><RefreshCw size={16}/></button><button onClick={() => updateStatus(item, 'cancelled')} className="rounded-lg p-2 text-rose-500 hover:bg-rose-50" title="Cancel appointment"><XCircle size={17}/></button></>}
        {((isPatient || isDoctor) && ['completed','cancelled','no_show'].includes(item.status)) && <span className="px-2 py-2 text-xs text-stone-400">Closed</span>}
        {isAdmin && !['pending','confirmed'].includes(item.status) && <span className="px-2 py-2 text-xs text-stone-400">No actions</span>}
      </div></td></tr>)}</tbody></table></div>}
    </section>
    {isPatient && <p className="mt-4 rounded-xl border border-blue-100 bg-blue-50 p-4 text-xs leading-5 text-blue-800">Appointments you request are saved as <strong>Pending</strong>. Clinic staff will review and confirm the request. You can reschedule or cancel a pending or confirmed booking.</p>}
    <Modal open={modal} onClose={() => setModal(false)} title={editing ? 'Reschedule appointment' : 'Book a clinic appointment'} wide>
      <form onSubmit={submit} className="space-y-4"><Alert>{error}</Alert><div className="grid gap-4 sm:grid-cols-2"><Field label="Patient" required><select className="field" required value={form.patientId} onChange={(e) => set('patientId', e.target.value)}><option value="">Select patient</option>{patients.map((p) => <option key={p.id} value={p.id}>{p.first_name} {p.last_name} · {p.patient_no}</option>)}</select></Field><Field label="Doctor" required><select className="field" required value={form.doctorId} onChange={(e) => set('doctorId', e.target.value)}><option value="">Select doctor</option>{doctors.map((d) => <option key={d.id} value={d.id}>{d.name} · {d.specialization}</option>)}</select></Field><Field label="Appointment date" required><input className="field" type="date" min={new Date().toLocaleDateString('en-CA')} required value={form.appointmentDate} onChange={(e) => set('appointmentDate', e.target.value)}/></Field><Field label="Appointment time" required><input className="field" type="time" required value={form.appointmentTime} onChange={(e) => set('appointmentTime', e.target.value)}/></Field><div className="sm:col-span-2"><Field label="Reason for visit" required><textarea className="field min-h-20 resize-y" required maxLength={300} value={form.reason} onChange={(e) => set('reason', e.target.value)} placeholder="Briefly describe the reason for the appointment"/></Field></div></div>
        <div className="rounded-xl border border-blue-100 bg-blue-50 px-3.5 py-3 text-xs leading-5 text-blue-800"><strong>Availability check:</strong> The system verifies the doctor's registered working hours and prevents double-booking the same doctor and time slot. Use the Doctor schedules page to review available hours.</div>
        <div className="flex justify-end gap-2 border-t border-stone-100 pt-4"><button type="button" className="btn-secondary" onClick={() => setModal(false)}>Cancel</button><button className="btn-primary" disabled={saving}>{saving ? 'Saving...' : editing ? 'Save changes' : 'Book appointment'}</button></div>
      </form>
    </Modal>
  </>;
}
