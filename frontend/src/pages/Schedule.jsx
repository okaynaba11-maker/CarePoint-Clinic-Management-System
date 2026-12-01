import { useEffect, useState } from 'react';
import { CalendarClock, Plus, Trash2 } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { useAuthStore } from '../store/authStore';
import { Alert, EmptyState, Field, Loading, Modal, PageTitle, formatTime } from '../components/Common';

const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export default function Schedule() {
  const user = useAuthStore((state) => state.user);
  const isAdmin = user?.role === 'admin';
  const [schedules, setSchedules] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ doctorId: '', dayOfWeek: '1', startTime: '09:00', endTime: '17:00' });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);
  const load = async () => { setLoading(true); try { const [s, d] = await Promise.all([api.get('/schedules'), api.get('/doctors')]); setSchedules(s.data); setDoctors(d.data); setError(''); } catch (err) { setError(errorMessage(err)); } finally { setLoading(false); } };
  useEffect(() => { load(); }, []);
  const submit = async (event) => { event.preventDefault(); setSaving(true); setError(''); try { await api.post('/schedules', { ...form, doctorId: Number(form.doctorId), dayOfWeek: Number(form.dayOfWeek) }); setOpen(false); setSuccess('Doctor schedule added.'); await load(); } catch (err) { setError(errorMessage(err)); } finally { setSaving(false); } };
  const remove = async (item) => { if (!window.confirm(`Remove ${item.doctor_name}'s ${days[item.day_of_week]} schedule?`)) return; setError(''); try { await api.delete(`/schedules/${item.id}`); setSuccess('Schedule removed.'); await load(); } catch (err) { setError(errorMessage(err)); } };
  const grouped = schedules.reduce((acc, item) => { (acc[item.doctor_name] ||= []).push(item); return acc; }, {});
  return <>
    <PageTitle title={isAdmin ? 'Doctor schedules' : 'My working schedule'} description={isAdmin ? 'Maintain doctor working hours used by the appointment availability checker.' : 'Review your registered working hours and appointment availability.'} action={isAdmin ? <button className="btn-primary" onClick={() => { setForm({ doctorId: '', dayOfWeek: '1', startTime: '09:00', endTime: '17:00' }); setError(''); setOpen(true); }}><Plus size={17}/>Add schedule</button> : null}/>
    <Alert>{error}</Alert><Alert type="success">{success}</Alert>
    {loading ? <Loading/> : schedules.length === 0 ? <section className="card"><EmptyState title="No schedules available" description="Create a doctor schedule to allow appointment booking."/></section> : <div className="grid gap-5 xl:grid-cols-2">{Object.entries(grouped).map(([doctor, items]) => <section key={doctor} className="card overflow-hidden"><div className="flex items-center gap-3 border-b border-stone-100 px-5 py-4"><div className="rounded-xl bg-brand-50 p-2.5 text-brand-600"><CalendarClock size={19}/></div><div><h2 className="font-bold text-stone-900">{doctor}</h2><p className="text-xs text-stone-400">{items[0]?.specialization} · {items.length} schedule entries</p></div></div><div className="divide-y divide-stone-100">{items.sort((a,b)=>a.day_of_week-b.day_of_week).map((item) => <div key={item.id} className="flex items-center justify-between gap-4 px-5 py-4"><div><p className="text-sm font-bold text-stone-800">{days[item.day_of_week]}</p><p className="mt-0.5 text-xs text-stone-500">{formatTime(item.start_time)} – {formatTime(item.end_time)}</p></div><div className="flex items-center gap-3"><span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">Available</span>{isAdmin && <button onClick={() => remove(item)} className="rounded-lg p-2 text-stone-300 hover:bg-rose-50 hover:text-rose-600" title="Remove schedule"><Trash2 size={16}/></button>}</div></div>)}</div></section>)}</div>}
    <Modal open={open} onClose={() => setOpen(false)} title="Add doctor schedule"><form className="space-y-4" onSubmit={submit}><Alert>{error}</Alert><Field label="Doctor" required><select className="field" required value={form.doctorId} onChange={(e) => setForm({ ...form, doctorId: e.target.value })}><option value="">Select doctor</option>{doctors.map((d) => <option key={d.id} value={d.id}>{d.name} · {d.specialization}</option>)}</select></Field><Field label="Day of week" required><select className="field" value={form.dayOfWeek} onChange={(e) => setForm({ ...form, dayOfWeek: e.target.value })}>{days.map((day, i) => <option key={day} value={i}>{day}</option>)}</select></Field><div className="grid grid-cols-2 gap-3"><Field label="Start time" required><input className="field" type="time" required value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })}/></Field><Field label="End time" required><input className="field" type="time" required value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })}/></Field></div><div className="flex justify-end gap-2 border-t border-stone-100 pt-4"><button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button><button className="btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Add schedule'}</button></div></form></Modal>
  </>;
}
