
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Eye,
  EyeOff,
  HeartPulse,
  ShieldCheck,
  Stethoscope
} from 'lucide-react';

import { api, errorMessage } from '../lib/api';
import { useAuthStore } from '../store/authStore';
import { Alert } from '../components/Common';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const setAuth = useAuthStore((state) => state.setAuth);
  const navigate = useNavigate();
  const location = useLocation();

  const submit = async (event) => {
    event.preventDefault();

    setError('');
    setLoading(true);

    try {
      const response = await api.post('/auth/login', {
        email,
        password
      });

      setAuth(response.data);

      navigate(
        location.state?.from?.pathname || '/dashboard',
        { replace: true }
      );
    } catch (err) {
      setError(
        errorMessage(
          err,
          'Unable to sign in. Check your connection and try again.'
        )
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#faf8f7] lg:grid lg:grid-cols-[1.05fr_.95fr]">

      {/* LEFT SIDE - BRANDING */}

      <section className="relative hidden overflow-hidden bg-[#813b3b] px-12 py-12 text-white lg:flex lg:flex-col lg:justify-between xl:px-20">

        <div className="absolute -right-28 -top-28 h-96 w-96 rounded-full border border-white/10" />

        <div className="absolute -bottom-40 -left-24 h-[30rem] w-[30rem] rounded-full border border-white/10" />

        {/* Logo */}

        <div className="relative flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15">
            <Activity size={23} />
          </div>

          <div>
            <p className="text-xl font-extrabold">CarePoint</p>
            <p className="text-[10px] uppercase tracking-[.22em] text-white/60">
              Clinic management
            </p>
          </div>
        </div>

        {/* Introduction */}

        <div className="relative max-w-xl">

          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs text-white/80">
            <HeartPulse size={14} />
            Better care starts with better coordination
          </div>

          <h1 className="text-5xl font-extrabold leading-[1.12] tracking-tight xl:text-6xl">
            A simpler way to care for your patients.
          </h1>

          <p className="mt-6 max-w-lg text-base leading-7 text-white/70">
            Manage patient records, appointments, doctor schedules,
            and consultation details in one organized clinic workspace.
          </p>

          {/* Features */}

          <div className="mt-10 grid grid-cols-2 gap-3">

            <div className="rounded-2xl border border-white/15 bg-white/10 p-4">
              <ShieldCheck size={20} />

              <p className="mt-3 text-sm font-bold">
                Role-based access
              </p>

              <p className="mt-1 text-xs text-white/60">
                Separate workflows for clinic staff and doctors.
              </p>
            </div>

            <div className="rounded-2xl border border-white/15 bg-white/10 p-4">
              <Stethoscope size={20} />

              <p className="mt-3 text-sm font-bold">
                Connected workflow
              </p>

              <p className="mt-1 text-xs text-white/60">
                From appointment booking to consultation.
              </p>
            </div>

          </div>
        </div>

        <p className="relative text-xs text-white/45">
          CarePoint · Clinic Management System
        </p>

      </section>

      {/* RIGHT SIDE - LOGIN FORM */}

      <section className="flex min-h-screen items-center justify-center px-5 py-10 sm:px-10">

        <div className="w-full max-w-md">

          {/* Mobile Logo */}

          <div className="mb-9 flex items-center gap-3 lg:hidden">

            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-600 text-white">
              <Activity size={22} />
            </div>

            <div>
              <p className="text-lg font-extrabold text-stone-900">
                CarePoint
              </p>

              <p className="text-[10px] uppercase tracking-[.18em] text-stone-400">
                Clinic management
              </p>
            </div>

          </div>

          {/* Heading */}

          <p className="text-xs font-bold uppercase tracking-[.18em] text-brand-600">
            Welcome back
          </p>

          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-stone-900">
            Sign in to your account
          </h2>

          <p className="mt-2 text-sm text-stone-500">
            Use your clinic account credentials to continue.
          </p>

          {/* Error Message */}

          <div className="mt-7">
            <Alert>{error}</Alert>
          </div>

          {/* Login Form */}

          <form onSubmit={submit} className="mt-5 space-y-5">

            {/* Email */}

            <label className="block">

              <span className="field-label">
                Email address
              </span>

              <input
                className="field"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@clinic.com"
              />

            </label>

            {/* Password */}

            <label className="block">

              <span className="field-label">
                Password
              </span>

              <span className="relative block">

                <input
                  className="field pr-12"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                />

                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
                  aria-label={
                    showPassword ? 'Hide password' : 'Show password'
                  }
                >
                  {showPassword
                    ? <EyeOff size={18} />
                    : <Eye size={18} />
                  }
                </button>

              </span>

            </label>

            {/* Sign In Button */}

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full py-3"
            >
              {loading ? 'Signing in...' : 'Sign in'}
              <ArrowRight size={17} />
            </button>

          </form>

          {/* Patient Registration */}

          <p className="mt-8 text-center text-sm text-stone-500">
            Are you a patient?{' '}
            <Link
              to="/register"
              className="font-bold text-brand-700 hover:text-brand-900"
            >
              Create an account
            </Link>
          </p>

          {/* Footer */}

          <p className="mt-8 text-center text-[11px] text-stone-400">
            For academic demonstration only. Use fictional patient information.
          </p>

        </div>

      </section>

    </div>
  );
}
