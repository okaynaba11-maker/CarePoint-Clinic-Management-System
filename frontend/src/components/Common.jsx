import { X, LoaderCircle, Search, AlertCircle, CheckCircle2 } from 'lucide-react';

export function PageTitle({ eyebrow, title, description, action }) {
  return <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
    <div><p className="mb-1 text-xs font-bold uppercase tracking-[.16em] text-brand-600">{eyebrow || 'CarePoint Clinic'}</p><h1 className="text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">{title}</h1>{description && <p className="mt-1.5 max-w-2xl text-sm text-stone-500">{description}</p>}</div>
    {action}
  </div>;
}

export function Modal({ open, onClose, title, children, wide = false }) {
  if (!open) return null;
  return <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-stone-900/45 p-3 backdrop-blur-[2px]" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div className={`my-auto w-full ${wide ? 'max-w-2xl' : 'max-w-lg'} rounded-2xl bg-white shadow-2xl`}>
      <div className="flex items-center justify-between border-b border-stone-100 px-5 py-4"><h2 className="font-bold text-stone-900">{title}</h2><button onClick={onClose} className="rounded-lg p-2 text-stone-400 hover:bg-stone-100 hover:text-stone-700" aria-label="Close"><X size={18}/></button></div>
      <div className="p-5">{children}</div>
    </div>
  </div>;
}

export function StatCard({ label, value, hint, icon: Icon, tone = 'rose' }) {
  const tones = { rose: 'bg-brand-50 text-brand-700', blue: 'bg-blue-50 text-blue-700', green: 'bg-emerald-50 text-emerald-700', amber: 'bg-amber-50 text-amber-700' };
  return <div className="card p-5"><div className="flex items-start justify-between"><div><p className="text-sm font-medium text-stone-500">{label}</p><p className="mt-2 text-3xl font-bold tracking-tight text-stone-900">{value ?? '—'}</p>{hint && <p className="mt-1 text-xs text-stone-400">{hint}</p>}</div><div className={`rounded-xl p-3 ${tones[tone] || tones.rose}`}><Icon size={20}/></div></div></div>;
}

export function StatusBadge({ status }) {
  const styles = { pending: 'bg-amber-50 text-amber-700', confirmed: 'bg-blue-50 text-blue-700', cancelled: 'bg-rose-50 text-rose-700', in_progress: 'bg-violet-50 text-violet-700', completed: 'bg-emerald-50 text-emerald-700', no_show: 'bg-stone-100 text-stone-600' };
  const labels = { in_progress: 'In progress', no_show: 'No show' };
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold capitalize ${styles[status] || 'bg-stone-100 text-stone-600'}`}>{labels[status] || status || 'Unknown'}</span>;
}

export function Alert({ type = 'error', children, onClose }) {
  if (!children) return null;
  const success = type === 'success';
  return <div className={`mb-4 flex items-start gap-2 rounded-xl border px-3.5 py-3 text-sm ${success ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-800'}`}><span className="mt-0.5">{success ? <CheckCircle2 size={16}/> : <AlertCircle size={16}/>}</span><span className="flex-1">{children}</span>{onClose && <button onClick={onClose} aria-label="Dismiss"><X size={15}/></button>}</div>;
}

export function Loading({ label = 'Loading information...' }) { return <div className="flex items-center justify-center gap-2 py-12 text-sm text-stone-500"><LoaderCircle className="animate-spin" size={18}/>{label}</div>; }

export function EmptyState({ title, description }) { return <div className="py-12 text-center"><div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600"><Search size={20}/></div><p className="font-semibold text-stone-800">{title}</p><p className="mt-1 text-sm text-stone-500">{description}</p></div>; }

export function Field({ label, required, children, hint }) { return <label className="block"><span className="field-label">{label}{required && <span className="ml-1 text-brand-600">*</span>}</span>{children}{hint && <span className="mt-1 block text-xs text-stone-400">{hint}</span>}</label>; }

export function formatDate(date) {
  if (!date) return '—';
  return new Date(`${date}T00:00:00`).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
}
export function formatTime(time) {
  if (!time) return '—';
  const [hour, minute] = time.split(':').map(Number);
  const date = new Date(); date.setHours(hour, minute, 0, 0);
  return date.toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' });
}
