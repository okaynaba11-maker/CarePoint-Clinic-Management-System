import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import AppLayout from './components/AppLayout';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import Patients from './pages/Patients';
import Appointments from './pages/Appointments';
import Schedule from './pages/Schedule';
import Consultations from './pages/Consultations';
import DoctorDirectory from './pages/DoctorDirectory';
import Profile from './pages/Profile';
import { useAuthStore } from './store/authStore';

function LoginRoute() {
  const token = useAuthStore((state) => state.token);
  return token ? <Navigate to="/dashboard" replace/> : <Login/>;
}
function RegisterRoute() {
  const token = useAuthStore((state) => state.token);
  return token ? <Navigate to="/dashboard" replace/> : <Register/>;
}
function NotFound() {
  return <div className="flex min-h-[60vh] flex-col items-center justify-center text-center"><p className="text-5xl font-black text-brand-200">404</p><h1 className="mt-3 text-xl font-bold text-stone-900">Page not found</h1><p className="mt-1 text-sm text-stone-500">The page you requested does not exist.</p><a href="/dashboard" className="btn-primary mt-5">Back to dashboard</a></div>;
}

export default function App() {
  return <Routes>
    <Route path="/login" element={<LoginRoute/>}/>
    <Route path="/register" element={<RegisterRoute/>}/>
    <Route element={<ProtectedRoute/>}>
      <Route element={<AppLayout/>}>
        <Route index element={<Navigate to="/dashboard" replace/>}/>
        <Route path="dashboard" element={<Dashboard/>}/>
        <Route path="appointments" element={<Appointments/>}/>
        <Route path="consultations" element={<Consultations/>}/>
        <Route element={<ProtectedRoute roles={['admin', 'doctor']}/> }>
          <Route path="patients" element={<Patients/>}/>
          <Route path="schedule" element={<Schedule/>}/>
        </Route>
        <Route element={<ProtectedRoute roles={['patient']}/> }>
          <Route path="doctors" element={<DoctorDirectory/>}/>
          <Route path="profile" element={<Profile/>}/>
        </Route>
      </Route>
    </Route>
    <Route path="*" element={<NotFound/>}/>
  </Routes>;
}
