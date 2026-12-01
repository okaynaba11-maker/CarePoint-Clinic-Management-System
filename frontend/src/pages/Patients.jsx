import { useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, UserRound, Users } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { useAuthStore } from '../store/authStore';
import { Alert, EmptyState, Field, Loading, Modal, PageTitle } from '../components/Common';

const blank = { firstName: '', lastName: '', birthDate: '', sex: '', phone: '', email: '', address: '' };
export default function Patients() {
  const user = useAuthStore((state) => state.user);
  const isAdmin = user?.role === 'admin';
  const [patients, setPatients] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(blank);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = async () => { setLoading(true); try { const res = await api.get('/patients', { params: { search } }); setPatients(res.data); setError(''); } catch (err) { setError(errorMessage(err)); } finally { setLoading(false); } };
  useEffect(() => { const timer = setTimeout(load, 250); return () => clearTimeout(timer); }, [search]);
  const openNew = () => { setEditing(null); setForm(blank); setError(''); setModal(true); };
  const openEdit = (patient) => { setEditing(patient); setForm({ firstName: patient.first_name, lastName: patient.last_name, birthDate: patient.birth_date || '', sex: patient.sex || '', phone: patient.phone || '', email: patient.email || '', address: patient.address || '' }); setError(''); setModal(true); };
  const change = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const submit = async (event) => {
    event.preventDefault(); setSaving(true); setError(''); setSuccess('');
    try {
      if (editing) await api.put(`/patients/${editing.id}`, form); else await api.post('/patients', form);
      setModal(false); setSuccess(editing ? 'Patient record updated successfully.' : 'Patient registered successfully.'); await load();
    } catch (err) { setError(errorMessage(err)); } finally { setSaving(false); }
  };
  const remove = async (patient) => {
    if (!window.confirm(`Delete ${patient.first_name} ${patient.last_name}? Patient records with appointment history cannot be deleted.`)) return;
    setError(''); setSuccess(''); try { await api.delete(`/patients/${patient.id}`); setSuccess('Patient record deleted.'); await load(); } catch (err) { setError(errorMessage(err)); }
  };
  const visiblePatients = useMemo(() => patients, [patients]);

  return <>
    <PageTitle title="Patient records" description="Register, search, and maintain patient information in the clinic database." action={isAdmin ? <button onClick={openNew} className="btn-primary"><Plus size={17}/>Register patient</button> : null}/>
    <Alert>{error}</Alert><Alert type="success">{success}</Alert>
    <section className="card overflow-hidden"><div className="flex flex-col gap-3 border-b border-stone-100 p-4 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="font-bold text-stone-900">All patients <span className="ml-1 rounded-full bg-stone-100 px-2 py-0.5 text-xs text-stone-500">{visiblePatients.length}</span></h2><p className="mt-1 text-xs text-stone-400">{isAdmin ? 'You can add, edit, and maintain patient records.' : 'Read-only access to patient details for clinical reference.'}</p></div><div className="relative w-full sm:max-w-xs"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"/><input className="field pl-9" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, ID, or phone..."/></div></div>
      {loading ? <Loading/> : visiblePatients.length === 0 ? <EmptyState title="No patient records found" description="Try a different search or register a new patient."/> : <div className="overflow-x-auto"><table className="w-full min-w-[760px]"><thead><tr className="table-head"><th className="px-5 py-3">Patient</th><th className="px-4 py-3">Patient ID</th><th className="px-4 py-3">Contact</th><th className="px-4 py-3">Sex</th><th className="px-4 py-3">Birth date</th>{isAdmin && <th className="px-5 py-3 text-right">Actions</th>}</tr></thead><tbody>{visiblePatients.map((patient) => <tr key={patient.id} className="border-t border-stone-100 hover:bg-stone-50/60"><td className="table-cell"><div className="flex items-center gap-3"><div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-50 text-brand-600"><UserRound size={17}/></div><div><p className="font-bold text-stone-800">{patient.first_name} {patient.last_name}</p><p className="text-xs text-stone-400">{patient.email || 'No email provided'}</p></div></div></td><td className="table-cell font-semibold text-stone-600">{patient.patient_no}</td><td className="table-cell">{patient.phone}</td><td className="table-cell">{patient.sex || '—'}</td><td className="table-cell">{patient.birth_date || '—'}</td>{isAdmin && <td className="table-cell"><div className="flex justify-end gap-2"><button className="rounded-lg p-2 text-stone-400 hover:bg-brand-50 hover:text-brand-700" onClick={() => openEdit(patient)} aria-label="Edit patient"><Pencil size={16}/></button><button className="rounded-lg p-2 text-stone-400 hover:bg-rose-50 hover:text-rose-700" onClick={() => remove(patient)} aria-label="Delete patient"><Trash2 size={16}/></button></div></td>}</tr>)}</tbody></table></div>}
    </section>
    <Modal open={modal} onClose={() => setModal(false)} title={editing ? 'Update patient record' : 'Register new patient'} wide>
      <form onSubmit={submit} className="space-y-4"><Alert>{error}</Alert><div className="grid gap-4 sm:grid-cols-2"><Field label="First name" required><input className="field" required value={form.firstName} onChange={(e) => change('firstName', e.target.value)}/></Field><Field label="Last name" required><input className="field" required value={form.lastName} onChange={(e) => change('lastName', e.target.value)}/></Field><Field label="Birth date"><input className="field" type="date" max={new Date().toISOString().slice(0,10)} value={form.birthDate} onChange={(e) => change('birthDate', e.target.value)}/></Field><Field label="Sex"><select className="field" value={form.sex} onChange={(e) => change('sex', e.target.value)}><option value="">Select</option><option>Female</option><option>Male</option><option>Prefer not to say</option></select></Field><Field label="Contact number" required><input className="field" required value={form.phone} onChange={(e) => change('phone', e.target.value)} placeholder="09XX XXX XXXX"/></Field><Field label="Email address"><input className="field" type="email" value={form.email} onChange={(e) => change('email', e.target.value)}/></Field><div className="sm:col-span-2"><Field label="Address"><input className="field" value={form.address} onChange={(e) => change('address', e.target.value)}/></Field></div></div><div className="flex justify-end gap-2 border-t border-stone-100 pt-4"><button type="button" className="btn-secondary" onClick={() => setModal(false)}>Cancel</button><button className="btn-primary" disabled={saving}>{saving ? 'Saving...' : editing ? 'Save changes' : 'Register patient'}</button></div></form>
    </Modal>
  </>;
}
