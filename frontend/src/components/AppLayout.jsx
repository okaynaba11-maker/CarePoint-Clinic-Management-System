import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Activity, CalendarDays, ClipboardList, Clock3, LayoutDashboard, LogOut, Menu, Stethoscope, Users, UserRound, X, Search } from 'lucide-react';
import { useState } from 'react';
import { useAuthStore } from '../store/authStore';

const navItems = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['admin', 'doctor', 'patient'] },
  { to: '/patients', label: 'Patients', icon: Users, roles: ['admin', 'doctor'] },
  { to: '/appointments', label: 'Appointments', icon: CalendarDays, roles: ['admin', 'doctor', 'patient'] },
  { to: '/schedule', label: 'Doctor schedules', icon: Clock3, roles: ['admin', 'doctor'] },
  { to: '/consultations', label: 'Consultations', icon: ClipboardList, roles: ['admin', 'doctor'], },
  { to: '/doctors', label: 'Find a doctor', icon: Search, roles: ['patient'] },
  { to: '/consultations', label: 'Medical history', icon: ClipboardList, roles: ['patient'] },
  { to: '/profile', label: 'My profile', icon: UserRound, roles: ['patient'] }
];

const roleLabel = (role) => role === 'admin' ? 'Receptionist / Admin' : role === 'doctor' ? 'Doctor' : 'Patient';

function SidebarContent({ user, onNavigate, onLogout }) {
  return <div className="flex h-full flex-col">
    <div className="flex items-center gap-3 px-5 py-6"><div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-600 text-white"><Activity size={22}/></div><div><p className="text-lg font-extrabold tracking-tight text-stone-900">CarePoint</p><p className="text-[10px] font-semibold uppercase tracking-[.18em] text-stone-400">Clinic management</p></div></div>
    <div className="mx-4 mb-4 rounded-xl bg-brand-50 px-3 py-3"><p className="text-[10px] font-bold uppercase tracking-widest text-brand-600">Signed in as</p><p className="mt-1 truncate text-sm font-bold text-stone-800">{user?.name}</p><p className="text-xs text-stone-500">{roleLabel(user?.role)}</p></div>
    <nav className="flex-1 space-y-1 px-3">{navItems.filter((item) => item.roles.includes(user?.role)).map((item, index) => {
      const Icon = item.icon;
      return <NavLink key={`${item.to}-${item.label}`} to={item.to} end={item.to === '/consultations' && user?.role === 'patient'} onClick={onNavigate} className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-semibold transition ${isActive && (item.label !== 'Consultations' || item.roles.includes(user?.role)) ? 'bg-brand-600 text-white shadow-md shadow-brand-600/15' : 'text-stone-500 hover:bg-stone-100 hover:text-stone-900'}`}><Icon size={18}/>{item.label}</NavLink>;
    })}</nav>
    <div className="border-t border-stone-100 p-3"><button onClick={onLogout} className="flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-semibold text-stone-500 hover:bg-rose-50 hover:text-rose-700"><LogOut size={18}/>Sign out</button></div>
  </div>;
}

export default function AppLayout() {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const handleLogout = () => { logout(); navigate('/login', { replace: true }); };
  return <div className="min-h-screen bg-[#faf8f7]">
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-stone-100 bg-white lg:block"><SidebarContent user={user} onLogout={handleLogout}/></aside>
    {mobileOpen && <div className="fixed inset-0 z-50 lg:hidden"><button className="absolute inset-0 bg-stone-900/40" onClick={() => setMobileOpen(false)} aria-label="Close menu"/><aside className="absolute inset-y-0 left-0 w-72 bg-white shadow-2xl"><div className="flex justify-end px-3 pt-3"><button onClick={() => setMobileOpen(false)} className="rounded-lg p-2 text-stone-400 hover:bg-stone-100" aria-label="Close menu"><X size={19}/></button></div><SidebarContent user={user} onNavigate={() => setMobileOpen(false)} onLogout={handleLogout}/></aside></div>}
    <main className="min-h-screen lg:pl-64"><header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-stone-100 bg-white/90 px-4 backdrop-blur sm:px-7"><div className="flex items-center gap-3"><button onClick={() => setMobileOpen(true)} className="rounded-lg p-2 text-stone-500 hover:bg-stone-100 lg:hidden" aria-label="Open navigation"><Menu size={20}/></button><div><p className="text-sm font-bold text-stone-800">CarePoint Clinic</p><p className="hidden text-xs text-stone-400 sm:block">{user?.role === 'patient' ? 'Patient portal' : 'Clinic operations workspace'}</p></div></div><div className="flex items-center gap-3"><div className="hidden text-right sm:block"><p className="text-xs font-bold text-stone-800">{user?.name}</p><p className="text-[11px] text-stone-400">{roleLabel(user?.role)}</p></div><div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-100 text-xs font-extrabold text-brand-700">{user?.name?.split(' ').map((part) => part[0]).slice(0, 2).join('')}</div></div></header>
      <div className="mx-auto max-w-[1440px] p-4 sm:p-7"><Outlet/></div>
      <footer className="border-t border-stone-100 px-7 py-5 text-center text-[11px] text-stone-400">CarePoint Clinic Management System · DCIT 26 Final Laboratory Demonstration</footer>
    </main>
  </div>;
}
