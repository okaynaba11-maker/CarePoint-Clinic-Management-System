import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Activity, ArrowLeft, ArrowRight, HeartPulse } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { useAuthStore } from '../store/authStore';
import { Alert } from '../components/Common';

const initial = { firstName: '', lastName: '', email: '', phone: '', birthDate: '', sex: '', address: '', password: '', confirmPassword: '' };

export default function Register() {
  const [form, setForm] = useState(initial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const setAuth = useAuthStore((state) => state.setAuth);
  const navigate = useNavigate();
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (form.password !== form.confirmPassword) return setError('Your password confirmation does not match.');
    if (form.password.length < 8) return setError('Password must be at least 8 characters long.');
    setLoading(true);
    try {
      const { confirmPassword, ...payload } = form;
      const response = await api.post('/auth/register', payload);
      setAuth(response.data);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(errorMessage(err, 'Unable to create your account. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  return <div className="min-h-screen bg-[#faf8f7] lg:grid lg:grid-cols-[.9fr_1.1fr]">
    <section className="relative hidden overflow-hidden bg-[#813b3b] px-12 py-12 text-white lg:flex lg:flex-col lg:justify-between xl:px-20">
      <div className="absolute -right-28 -top-28 h-96 w-96 rounded-full border border-white/10"/><div className="absolute -bottom-40 -left-24 h-[30rem] w-[30rem] rounded-full border border-white/10"/>
      <div className="relative flex items-center gap-3"><div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15"><Activity size={23}/></div><div><p className="text-xl font-extrabold">CarePoint</p><p className="text-[10px] uppercase tracking-[.22em] text-white/60">Clinic management</p></div></div>
      <div className="relative max-w-xl"><div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs text-white/80"><HeartPulse size={14}/> Your health, organized</div><h1 className="text-5xl font-extrabold leading-[1.12] tracking-tight xl:text-6xl">Care starts with an appointment.</h1><p className="mt-6 max-w-lg text-base leading-7 text-white/70">Create your patient account to explore doctors, check available schedules, and manage your clinic appointments online.</p></div>
      <p className="relative text-xs text-white/45">CarePoint · Patient Portal</p>
    </section>
    <section className="flex min-h-screen items-center justify-center px-5 py-10 sm:px-10"><div className="w-full max-w-2xl">
      <Link to="/login" className="mb-7 inline-flex items-center gap-2 text-sm font-semibold text-stone-500 hover:text-brand-700"><ArrowLeft size={16}/> Back to sign in</Link>
      <p className="text-xs font-bold uppercase tracking-[.18em] text-brand-600">Patient registration</p><h2 className="mt-2 text-3xl font-extrabold tracking-tight text-stone-900">Create your account</h2><p className="mt-2 text-sm text-stone-500">Register once to book visits and keep track of your appointments.</p>
      <div className="mt-6"><Alert>{error}</Alert></div>
      <form onSubmit={submit} className="mt-4 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block"><span className="field-label">First name *</span><input className="field" required maxLength={60} value={form.firstName} onChange={(e) => update('firstName', e.target.value)} autoComplete="given-name"/></label>
          <label className="block"><span className="field-label">Last name *</span><input className="field" required maxLength={60} value={form.lastName} onChange={(e) => update('lastName', e.target.value)} autoComplete="family-name"/></label>
          <label className="block"><span className="field-label">Email address *</span><input className="field" type="email" required autoComplete="email" value={form.email} onChange={(e) => update('email', e.target.value)}/></label>
          <label className="block"><span className="field-label">Contact number *</span><input className="field" required maxLength={30} autoComplete="tel" placeholder="09XX XXX XXXX" value={form.phone} onChange={(e) => update('phone', e.target.value)}/></label>
          <label className="block"><span className="field-label">Birth date</span><input className="field" type="date" max={new Date().toLocaleDateString('en-CA')} value={form.birthDate} onChange={(e) => update('birthDate', e.target.value)}/></label>
          <label className="block"><span className="field-label">Sex</span><select className="field" value={form.sex} onChange={(e) => update('sex', e.target.value)}><option value="">Prefer not to say</option><option>Female</option><option>Male</option><option>Prefer not to say</option></select></label>
          <label className="block sm:col-span-2"><span className="field-label">Address</span><input className="field" maxLength={180} autoComplete="street-address" placeholder="Barangay, Municipality, Province" value={form.address} onChange={(e) => update('address', e.target.value)}/></label>
          <label className="block"><span className="field-label">Password *</span><input className="field" type="password" minLength={8} required autoComplete="new-password" value={form.password} onChange={(e) => update('password', e.target.value)} placeholder="At least 8 characters"/></label>
          <label className="block"><span className="field-label">Confirm password *</span><input className="field" type="password" minLength={8} required autoComplete="new-password" value={form.confirmPassword} onChange={(e) => update('confirmPassword', e.target.value)}/></label>
        </div>
        <p className="rounded-xl bg-amber-50 px-3.5 py-3 text-xs leading-5 text-amber-800">Your account will be created as a Patient. Appointment requests are subject to clinic confirmation.</p>
        <button type="submit" disabled={loading} className="btn-primary w-full py-3">{loading ? 'Creating account...' : 'Create patient account'}<ArrowRight size={17}/></button>
      </form>
      <p className="mt-6 text-center text-[11px] text-stone-400">Academic demonstration only. Use fictional patient information.</p>
    </div></section>
  </div>;
}
