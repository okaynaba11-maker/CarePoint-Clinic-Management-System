
import { Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import {
  Activity,
  CalendarCheck,
  CalendarClock,
  ClipboardCheck,
  Plus,
  Users,
  UserRound,
  ArrowUpRight,
  Search,
  FileHeart,
  UserCog
} from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { useAuthStore } from '../store/authStore';
import {
  Alert,
  EmptyState,
  Loading,
  PageTitle,
  StatCard,
  StatusBadge,
  formatDate,
  formatTime
} from '../components/Common';

export default function Dashboard() {
  const user = useAuthStore((state) => state.user);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/dashboard')
      .then((res) => setData(res.data))
      .catch((err) => setError(errorMessage(err)));
  }, []);

  const isAdmin = user?.role === 'admin';
  const isDoctor = user?.role === 'doctor';
  const isPatient = user?.role === 'patient';

  const roleDescription = isAdmin
    ? 'Here is what is happening across your clinic today.'
    : isDoctor
      ? 'Review your patient schedule and consultation activity.'
      : 'Find a doctor, request an appointment, and keep track of your clinic visits.';

  const recentTitle = isAdmin
    ? 'Recent appointments'
    : isDoctor
      ? 'Your assigned appointments'
      : 'Your recent bookings';

  const quickLinks = isAdmin
    ? [
        {
          to: '/patients',
          label: 'Manage patient records',
          icon: Users,
          desc: 'Register or update a patient'
        },
        {
          to: '/appointments',
          label: 'Manage appointments',
          icon: CalendarCheck,
          desc: 'Review, confirm, or reschedule visits'
        },
        {
          to: '/schedule',
          label: 'Doctor schedules',
          icon: CalendarClock,
          desc: 'Manage clinic availability'
        }
      ]
    : isDoctor
      ? [
          {
            to: '/appointments',
            label: 'View appointments',
            icon: CalendarCheck,
            desc: 'Check your assigned patients'
          },
          {
            to: '/consultations',
            label: 'Consultation records',
            icon: ClipboardCheck,
            desc: 'Review saved consultations'
          },
          {
            to: '/schedule',
            label: 'My schedule',
            icon: CalendarClock,
            desc: 'Check your working hours'
          }
        ]
      : [
          {
            to: '/doctors',
            label: 'Find a doctor',
            icon: Search,
            desc: 'Browse specialties and available times'
          },
          {
            to: '/appointments',
            label: 'My appointments',
            icon: CalendarCheck,
            desc: 'Track booking requests and confirmations'
          },
          {
            to: '/profile',
            label: 'Update my profile',
            icon: UserCog,
            desc: 'Keep your contact information current'
          },
          {
            to: '/consultations',
            label: 'Medical history',
            icon: FileHeart,
            desc: 'Review saved consultation summaries'
          }
        ];

  return (
    <>
      <PageTitle
        eyebrow={isPatient ? 'Patient portal' : 'Overview'}
        title={
          isDoctor
            ? 'Good day, Doc!'
            : `Good day, ${user?.name?.split(' ')[0] || 'there'}`
        }
        description={roleDescription}
        action={
          isAdmin ? (
            <Link to="/appointments" className="btn-primary">
              <Plus size={17} />
              New appointment
            </Link>
          ) : isPatient ? (
            <Link to="/doctors" className="btn-primary">
              <Plus size={17} />
              Book an appointment
            </Link>
          ) : (
            <Link to="/appointments" className="btn-secondary">
              View my schedule
              <ArrowUpRight size={16} />
            </Link>
          )
        }
      />

      <Alert>{error}</Alert>

      {!data ? (
        <Loading />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {isAdmin ? (
              <>
                <StatCard
                  label="Registered patients"
                  value={data.stats.patients}
                  hint="Patient records"
                  icon={Users}
                  tone="rose"
                />
                <StatCard
                  label="Active doctors"
                  value={data.stats.doctors}
                  hint="Available in the clinic"
                  icon={UserRound}
                  tone="blue"
                />
                <StatCard
                  label="Today's appointments"
                  value={data.stats.appointmentsToday}
                  hint="Excluding cancelled bookings"
                  icon={CalendarCheck}
                  tone="green"
                />
                <StatCard
                  label="Pending requests"
                  value={data.stats.pending}
                  hint="Awaiting clinic confirmation"
                  icon={CalendarClock}
                  tone="amber"
                />
              </>
            ) : isDoctor ? (
              <>
                <StatCard
                  label="Today's appointments"
                  value={data.stats.todayAppointments}
                  hint="Your schedule today"
                  icon={CalendarCheck}
                  tone="rose"
                />
                <StatCard
                  label="Upcoming appointments"
                  value={data.stats.upcoming}
                  hint="Pending and confirmed"
                  icon={CalendarClock}
                  tone="blue"
                />
                <StatCard
                  label="Completed visits"
                  value={data.stats.completed}
                  hint="Your recorded consultations"
                  icon={ClipboardCheck}
                  tone="green"
                />
                <StatCard
                  label="Your role"
                  value="Doctor"
                  hint="Clinical workspace"
                  icon={Activity}
                  tone="amber"
                />
              </>
            ) : (
              <>
                <StatCard
                  label="My appointments"
                  value={data.stats.total}
                  hint="All booking records"
                  icon={CalendarCheck}
                  tone="rose"
                />
                <StatCard
                  label="Upcoming visits"
                  value={data.stats.upcoming}
                  hint="Pending and confirmed"
                  icon={CalendarClock}
                  tone="blue"
                />
                <StatCard
                  label="Completed visits"
                  value={data.stats.completed}
                  hint="Saved consultation records"
                  icon={ClipboardCheck}
                  tone="green"
                />
                <StatCard
                  label="Account type"
                  value="Patient"
                  hint="Patient portal"
                  icon={UserRound}
                  tone="amber"
                />
              </>
            )}
          </div>

          <div className="mt-7 grid gap-5 xl:grid-cols-[1.5fr_.8fr]">
            <section className="card overflow-hidden">
              <div className="flex items-center justify-between border-b border-stone-100 px-5 py-4">
                <div>
                  <h2 className="font-bold text-stone-900">
                    {recentTitle}
                  </h2>
                  <p className="mt-0.5 text-xs text-stone-400">
                    {isPatient
                      ? 'Your appointment history and request status'
                      : 'Latest scheduled clinic visits'}
                  </p>
                </div>

                <Link
                  to="/appointments"
                  className="text-xs font-bold text-brand-600 hover:text-brand-800"
                >
                  View all
                </Link>
              </div>

              {data.recent?.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[540px]">
                    <thead>
                      <tr className="table-head">
                        <th className="px-5 py-3">
                          {isPatient ? 'Doctor' : 'Patient'}
                        </th>
                        <th className="px-4 py-3">
                          Date & time
                        </th>
                        {(isAdmin || isPatient) && (
                          <th className="px-4 py-3">
                            {isPatient ? 'Visit reason' : 'Doctor'}
                          </th>
                        )}
                        <th className="px-5 py-3">
                          Status
                        </th>
                      </tr>
                    </thead>

                    <tbody>
                      {data.recent.map((item) => (
                        <tr
                          key={item.id}
                          className="border-t border-stone-100"
                        >
                          <td className="table-cell">
                            <p className="font-semibold text-stone-800">
                              {isPatient
                                ? item.doctor_name
                                : item.patient_name}
                            </p>
                            <p className="text-xs text-stone-400">
                              Appointment #{item.id}
                            </p>
                          </td>

                          <td className="table-cell">
                            <p>{formatDate(item.appointment_date)}</p>
                            <p className="text-xs text-stone-400">
                              {formatTime(item.appointment_time)}
                            </p>
                          </td>

                          {(isAdmin || isPatient) && (
                            <td className="table-cell">
                              {isPatient
                                ? item.reason
                                : item.doctor_name}
                            </td>
                          )}

                          <td className="table-cell">
                            <StatusBadge status={item.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState
                  title="No appointments yet"
                  description={
                    isPatient
                      ? 'Browse available doctors to request your first appointment.'
                      : 'Appointments will appear here after they are scheduled.'
                  }
                />
              )}
            </section>

            <section className="card p-5">
              <h2 className="font-bold text-stone-900">
                Quick access
              </h2>
              <p className="mt-1 text-xs text-stone-400">
                Frequently used sections for your account
              </p>

              <div className="mt-4 space-y-2">
                {quickLinks.map((item) => {
                  const Icon = item.icon;

                  return (
                    <Link
                      to={item.to}
                      key={item.to}
                      className="flex items-center gap-3 rounded-xl border border-stone-100 p-3 transition hover:border-brand-200 hover:bg-brand-50/50"
                    >
                      <div className="rounded-xl bg-brand-50 p-2.5 text-brand-600">
                        <Icon size={18} />
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-stone-800">
                          {item.label}
                        </p>
                        <p className="text-xs text-stone-400">
                          {item.desc}
                        </p>
                      </div>

                      <ArrowUpRight
                        size={16}
                        className="text-stone-300"
                      />
                    </Link>
                  );
                })}
              </div>

              <div className="mt-5 rounded-xl bg-stone-50 p-4">
                <p className="text-xs font-bold text-stone-700">
                  {isPatient ? 'Booking reminder' : 'Workflow reminder'}
                </p>
                <p className="mt-1 text-xs leading-5 text-stone-500">
                  {isPatient
                    ? 'Appointment requests remain pending until clinic staff confirm them. You can cancel or reschedule eligible bookings from My appointments.'
                    : 'Only authorized users can perform role-specific actions. Patient and appointment updates are saved through the clinic API.'}
                </p>
              </div>
            </section>
          </div>
        </>
      )}
    </>
  );
}
