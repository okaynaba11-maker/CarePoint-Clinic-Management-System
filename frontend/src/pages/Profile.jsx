import { useEffect, useState } from 'react';
import { Save, UserRound } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { useAuthStore } from '../store/authStore';
import { Alert, Field, Loading, PageTitle } from '../components/Common';

const empty = { first_name: '', last_name: '', birth_date: '', sex: '', phone: '', email: '', address: '' };
export default function Profile() {
  const [form, setForm] = useState(empty);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const user = useAuthStore((state) => state.user);
  const refreshUser = useAuthStore((state) => state.setAuth);
  const token = useAuthStore((state) => state.token);
  useEffect(() => { api.get('/patient/profile').then((response) => setForm(response.data)).catch((err) => setError(errorMessage(err))).finally(() => setLoading(false)); }, []);
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const submit = async (event) => {
    event.preventDefault(); setSaving(true); setError(''); setSuccess('');
    try {
      const response = await api.put('/patient/profile', { firstName: form.first_name, lastName: form.last_name, birthDate: form.birth_date, sex: form.sex, phone: form.phone, email: form.email, address: form.address });
      setForm(response.data);
      refreshUser({ token, user: { ...user, name: `${response.data.first_name} ${response.data.last_name}`, email: response.data.email } });
      setSuccess('Your profile has been updated.');
    } catch (err) { setError(errorMessage(err)); }
    finally { setSaving(false); }
  };
  return <>
    <PageTitle eyebrow="Patient portal" title="My profile" description="Keep your contact details up to date so the clinic can reach you about your appointment."/>
    <Alert>{error}</Alert><Alert type="success">{success}</Alert>
    {loading ? <Loading label="Loading your profile..."/> : <div className="max-w-3xl"><form onSubmit={submit} className="card space-y-5 p-5 sm:p-7"><div className="flex items-center gap-3 border-b border-stone-100 pb-5"><div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-700"><UserRound size={22}/></div><div><p className="font-bold text-stone-900">{form.first_name} {form.last_name}</p><p className="text-xs text-stone-500">Patient ID: {form.patient_no || '—'}</p></div></div>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="First name" required><input className="field" required value={form.first_name} onChange={(e) => update('first_name', e.target.value)}/></Field><Field label="Last name" required><input className="field" required value={form.last_name} onChange={(e) => update('last_name', e.target.value)}/></Field><Field label="Email address" required><input className="field" type="email" required value={form.email} onChange={(e) => update('email', e.target.value)}/></Field><Field label="Contact number" required><input className="field" required value={form.phone} onChange={(e) => update('phone', e.target.value)}/></Field><Field label="Birth date"><input className="field" type="date" max={new Date().toLocaleDateString('en-CA')} value={form.birth_date || ''} onChange={(e) => update('birth_date', e.target.value)}/></Field><Field label="Sex"><select className="field" value={form.sex || ''} onChange={(e) => update('sex', e.target.value)}><option value="">Prefer not to say</option><option>Female</option><option>Male</option><option>Prefer not to say</option></select></Field><div className="sm:col-span-2"><Field label="Address"><input className="field" value={form.address || ''} onChange={(e) => update('address', e.target.value)}/></Field></div></div>
      <div className="flex justify-end border-t border-stone-100 pt-4"><button disabled={saving} className="btn-primary"><Save size={16}/>{saving ? 'Saving...' : 'Save profile'}</button></div>
    </form></div>}
  </>;
}
