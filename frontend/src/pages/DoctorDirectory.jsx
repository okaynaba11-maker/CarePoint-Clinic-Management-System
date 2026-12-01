import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarDays, Clock3, MapPin, Search, Stethoscope, UserRound, CheckCircle2, ArrowRight } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { Alert, EmptyState, Field, Loading, PageTitle, formatDate, formatTime } from '../components/Common';

const today = () => new Date().toLocaleDateString('en-CA');
const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function DoctorDirectory() {
  const [params, setParams] = useSearchParams();
  const rescheduleId = params.get('reschedule');
  const [doctors, setDoctors] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [query, setQuery] = useState('');
  const [selectedDoctor, setSelectedDoctor] = useState('');
  const [date, setDate] = useState(today());
  const [slots, setSlots] = useState([]);
  const [selectedTime, setSelectedTime] = useState('');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [rescheduling, setRescheduling] = useState(null);

  useEffect(() => {
    const load = async () => {
      try {
        const requests = [api.get('/public/doctors')];
        if (rescheduleId) requests.push(api.get('/appointments'));
        const results = await Promise.all(requests);
        setDoctors(results[0].data);
        if (rescheduleId) {
          const existing = results[1].data.find((item) => String(item.id) === String(rescheduleId));
          if (!existing) throw new Error('The appointment could not be found in your account.');
          if (!['pending', 'confirmed'].includes(existing.status)) throw new Error('Only pending or confirmed appointments can be rescheduled.');
          setAppointments(results[1].data);
          setRescheduling(existing);
          setSelectedDoctor(String(existing.doctor_id));
          setDate(existing.appointment_date);
          setReason(existing.reason);
          setSelectedTime(existing.appointment_time);
        }
      } catch (err) { setError(errorMessage(err)); }
      finally { setLoading(false); }
    };
    load();
  }, [rescheduleId]);

  useEffect(() => {
    if (!selectedDoctor || !date) { setSlots([]); return; }
    let active = true;
    setLoadingSlots(true);
    api.get('/public/availability', { params: { doctorId: selectedDoctor, date } })
      .then((response) => { if (active) setSlots(response.data.slots || []); })
      .catch((err) => { if (active) setError(errorMessage(err)); })
      .finally(() => { if (active) setLoadingSlots(false); });
    return () => { active = false; };
  }, [selectedDoctor, date]);

  const filteredDoctors = useMemo(() => doctors.filter((doctor) => `${doctor.name} ${doctor.specialization}`.toLowerCase().includes(query.toLowerCase())), [doctors, query]);
  const activeDoctor = doctors.find((doctor) => String(doctor.id) === String(selectedDoctor));
  const availableSlots = useMemo(() => {
    const list = [...slots];
    if (rescheduling && String(rescheduling.doctor_id) === String(selectedDoctor) && rescheduling.appointment_date === date && !list.includes(rescheduling.appointment_time)) list.push(rescheduling.appointment_time);
    return list.sort();
  }, [slots, rescheduling, selectedDoctor, date]);

  const submit = async (event) => {
    event.preventDefault();
    if (!selectedDoctor || !selectedTime || !reason.trim()) return setError('Choose a doctor, available time, and reason for your visit.');
    setSaving(true); setError(''); setSuccess('');
    try {
      const payload = { doctorId: Number(selectedDoctor), appointmentDate: date, appointmentTime: selectedTime, reason: reason.trim() };
      if (rescheduling) await api.put(`/appointments/${rescheduling.id}`, payload);
      else await api.post('/appointments', payload);
      setSuccess(rescheduling ? 'Your reschedule request was submitted. The clinic will review the updated booking.' : 'Your appointment request was submitted. Please wait for clinic confirmation.');
      setRescheduling(null);
      setSelectedTime('');
      setReason('');
      if (rescheduleId) setParams({});
      const refreshed = await api.get('/public/availability', { params: { doctorId: selectedDoctor, date } });
      setSlots(refreshed.data.slots || []);
    } catch (err) { setError(errorMessage(err)); }
    finally { setSaving(false); }
  };

  return <>
    <PageTitle eyebrow="Patient portal" title={rescheduling ? 'Reschedule your visit' : 'Find a doctor'} description="Explore clinic doctors, review their working hours, and request an appointment at an available time."/>
    <Alert>{error}</Alert><Alert type="success">{success}</Alert>
    {loading ? <Loading label="Loading doctor directory..."/> : <div className="grid gap-5 xl:grid-cols-[1fr_390px]">
      <section className="space-y-4">
        <div className="relative"><Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400"/><input className="field pl-10" placeholder="Search doctor or specialization..." value={query} onChange={(e) => setQuery(e.target.value)}/></div>
        {filteredDoctors.length === 0 ? <div className="card"><EmptyState title="No doctors found" description="Try searching another name or specialization."/></div> : filteredDoctors.map((doctor) => <article key={doctor.id} className={`card p-5 transition ${String(selectedDoctor) === String(doctor.id) ? 'border-brand-300 ring-2 ring-brand-100' : ''}`}>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start"><div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-700"><Stethoscope size={25}/></div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h2 className="text-lg font-bold text-stone-900">{doctor.name}</h2><span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700">Active doctor</span></div><p className="mt-1 text-sm font-semibold text-brand-700">{doctor.specialization}</p><div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-500"><span className="inline-flex items-center gap-1.5"><UserRound size={13}/>{doctor.email}</span><span className="inline-flex items-center gap-1.5"><MapPin size={13}/>{doctor.phone}</span></div>
            <div className="mt-4"><p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-stone-400">Weekly clinic hours</p><div className="flex flex-wrap gap-1.5">{doctor.schedules?.length ? doctor.schedules.map((schedule, index) => <span key={`${schedule.day_of_week}-${index}`} className="rounded-lg bg-stone-50 px-2.5 py-1.5 text-[11px] text-stone-600"><strong>{days[schedule.day_of_week].slice(0,3)}</strong> {formatTime(schedule.start_time)}–{formatTime(schedule.end_time)}</span>) : <span className="text-xs text-stone-400">No published schedule</span>}</div></div>
          </div><button onClick={() => { setSelectedDoctor(String(doctor.id)); setSelectedTime(''); }} className={`shrink-0 rounded-xl px-4 py-2.5 text-sm font-semibold ${String(selectedDoctor) === String(doctor.id) ? 'bg-brand-600 text-white' : 'border border-stone-200 text-stone-700 hover:bg-brand-50'}`}>{String(selectedDoctor) === String(doctor.id) ? 'Selected' : 'View availability'}</button></div>
        </article>)}
      </section>
      <aside className="h-fit xl:sticky xl:top-24"><section className="card overflow-hidden"><div className="bg-[#813b3b] p-5 text-white"><p className="text-xs font-bold uppercase tracking-[.16em] text-white/65">Appointment request</p><h2 className="mt-1 text-xl font-extrabold">{rescheduling ? 'Update booking' : 'Choose your visit'}</h2><p className="mt-1 text-xs text-white/70">Requests are reviewed by clinic staff before confirmation.</p></div><form onSubmit={submit} className="space-y-4 p-5">
          <Field label="Selected doctor" required><select className="field" required value={selectedDoctor} onChange={(e) => { setSelectedDoctor(e.target.value); setSelectedTime(''); }}><option value="">Select a doctor</option>{doctors.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.name} — {doctor.specialization}</option>)}</select></Field>
          <Field label="Appointment date" required><input className="field" type="date" min={today()} required value={date} onChange={(e) => { setDate(e.target.value); setSelectedTime(''); }}/></Field>
          <div><div className="mb-2 flex items-center justify-between"><span className="field-label !mb-0">Available time slots *</span>{loadingSlots && <span className="text-[11px] text-stone-400">Checking...</span>}</div>
            {!selectedDoctor || !date ? <p className="rounded-xl bg-stone-50 p-3 text-xs text-stone-500">Select a doctor and date to see available times.</p> : loadingSlots ? <p className="rounded-xl bg-stone-50 p-3 text-xs text-stone-500">Checking doctor availability...</p> : availableSlots.length ? <div className="grid grid-cols-3 gap-2">{availableSlots.map((slot) => <button key={slot} type="button" onClick={() => setSelectedTime(slot)} className={`rounded-xl border px-2 py-2 text-xs font-semibold ${selectedTime === slot ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-stone-200 text-stone-600 hover:border-brand-300'}`}>{formatTime(slot)}</button>)}</div> : <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">No available slots for this date. Please choose another date.</p>}
          </div>
          <Field label="Reason for visit" required><textarea className="field min-h-20 resize-y" required maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Example: General check-up, headache, follow-up..."/></Field>
          {activeDoctor && <div className="rounded-xl bg-brand-50 p-3 text-xs leading-5 text-brand-800"><p className="font-bold">Booking summary</p><p className="mt-1">{activeDoctor.name}</p><p>{formatDate(date)} {selectedTime ? `at ${formatTime(selectedTime)}` : '· Choose a time'}</p></div>}
          <button type="submit" disabled={saving || !selectedTime || loadingSlots} className="btn-primary w-full py-3">{saving ? 'Submitting...' : rescheduling ? 'Submit reschedule request' : 'Request appointment'}<ArrowRight size={16}/></button>
          <p className="text-[11px] leading-5 text-stone-400">A booking is not final until the receptionist confirms it. The clinic may contact you using your registered phone number.</p>
        </form></section></aside>
    </div>}
  </>;
}
