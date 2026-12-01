import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import axiosInstance from '../../../lib/axios.js';
import SkeletonCard from '../../../components/ui/SkeletonCard.jsx';
import {
  FiUsers, FiCalendar, FiUserCheck, FiClock,
  FiActivity, FiBarChart2, FiRefreshCw,
} from 'react-icons/fi';

const StatCard = ({ label, value, icon: Icon, color }) => (
  <div className="bg-white rounded-xl border border-border p-5 hover:shadow-md hover:-translate-y-1 transition-all duration-200">
    <div className="flex items-center justify-between mb-4">
      <div className={`h-11 w-11 rounded-xl flex items-center justify-center ${color}`}>
        <Icon size={19} />
      </div>
    </div>
    <p className="text-3xl font-bold text-gray-900">
      {value ?? '—'}
    </p>
    <p className="text-sm text-neutral mt-1">{label}</p>
  </div>
);

const QuickLink = ({ to, icon: Icon, label, description, color }) => (
  <Link
    to={to}
    className="bg-white rounded-xl border border-border p-5 hover:shadow-md hover:-translate-y-1 transition-all duration-200 group"
  >
    <div className={`h-11 w-11 rounded-xl flex items-center justify-center mb-3 ${color}`}>
      <Icon size={19} />
    </div>
    <p className="font-semibold text-gray-900 group-hover:text-primary transition-colors">
      {label}
    </p>
    <p className="text-xs text-neutral mt-1">{description}</p>
  </Link>
);

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchStats = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const { data } = await axiosInstance.get('/admin/dashboard');
      setStats(data.data);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Unable to load dashboard statistics. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  return (
    <div className="space-y-8">

      {/* Header */}
      <div className="bg-gradient-to-r from-secondary via-secondary to-secondary/80 rounded-xl p-6 md:p-7 text-white shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-purple-200 text-xs font-semibold uppercase tracking-wider mb-2">
              Administration
            </p>
            <h1 className="text-2xl md:text-3xl font-bold">
              Admin Dashboard
            </h1>
            <p className="text-purple-100 text-sm mt-2">
              Monitor your platform and manage doctors, patients, and appointments.
            </p>
          </div>

          <button
            type="button"
            onClick={fetchStats}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-sm font-medium transition-colors disabled:opacity-60"
          >
            <FiRefreshCw
              size={15}
              className={loading ? 'animate-spin' : ''}
            />
            Refresh
          </button>
        </div>
      </div>

      {/* Statistics */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">
              Platform Overview
            </h2>
            <p className="text-xs text-neutral mt-1">
              A snapshot of your platform activity
            </p>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <SkeletonCard key={i} lines={1} />
            ))}
          </div>
        ) : error ? (
          <div className="bg-red-50 border border-red-200 rounded-xl p-5">
            <p className="text-sm font-medium text-red-700">{error}</p>
            <button
              type="button"
              onClick={fetchStats}
              className="mt-3 text-sm font-semibold text-red-700 hover:underline"
            >
              Try again
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="Total Users"
              value={stats?.totalUsers}
              icon={FiUsers}
              color="bg-primary/10 text-primary"
            />
            <StatCard
              label="Verified Doctors"
              value={stats?.totalDoctors}
              icon={FiUserCheck}
              color="bg-success/10 text-success"
            />
            <StatCard
              label="Pending Verifications"
              value={stats?.pendingVerifications}
              icon={FiClock}
              color="bg-warning/10 text-warning"
            />
            <StatCard
              label="Total Appointments"
              value={stats?.totalAppointments}
              icon={FiCalendar}
              color="bg-secondary/10 text-secondary"
            />
          </div>
        )}
      </section>

      {/* Today's Activity */}
      {!loading && !error && stats?.todayAppointments != null && (
        <div className="bg-primary/5 border border-primary/20 rounded-xl p-5 flex items-center gap-4">
          <div className="h-12 w-12 bg-primary/10 rounded-xl flex items-center justify-center flex-shrink-0">
            <FiActivity size={22} className="text-primary" />
          </div>
          <div>
            <p className="text-2xl font-bold text-gray-900">
              {stats.todayAppointments}
            </p>
            <p className="text-sm text-neutral">
              Appointments booked today
            </p>
          </div>
        </div>
      )}

      {/* Quick Actions */}
      <section>
        <div className="mb-4">
          <h2 className="text-lg font-semibold text-gray-900">
            Quick Actions
          </h2>
          <p className="text-xs text-neutral mt-1">
            Manage different areas of your platform
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <QuickLink
            to="/admin/doctors"
            icon={FiUserCheck}
            label="Manage Doctors"
            description="Verify, suspend, or add doctors"
            color="bg-primary/10 text-primary"
          />
          <QuickLink
            to="/admin/patients"
            icon={FiUsers}
            label="Manage Patients"
            description="View and manage patient accounts"
            color="bg-secondary/10 text-secondary"
          />
          <QuickLink
            to="/admin/appointments"
            icon={FiCalendar}
            label="All Appointments"
            description="Monitor and manage bookings"
            color="bg-warning/10 text-warning"
          />
          <QuickLink
            to="/admin/analytics"
            icon={FiBarChart2}
            label="Analytics"
            description="Revenue, growth, and trends"
            color="bg-success/10 text-success"
          />
        </div>
      </section>

      {/* Pending Verification Alert */}
      {!loading && !error && stats?.pendingVerifications > 0 && (
        <div className="bg-warning/5 border border-warning/30 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-warning/10 flex items-center justify-center flex-shrink-0">
              <FiClock size={20} className="text-warning" />
            </div>
            <div>
              <p className="font-semibold text-gray-900">
                {stats.pendingVerifications} doctor
                {stats.pendingVerifications > 1 ? 's' : ''} awaiting verification
              </p>
              <p className="text-sm text-neutral mt-0.5">
                Review their applications and license documents
              </p>
            </div>
          </div>

          <Link
            to="/admin/doctors?filter=unverified"
            className="text-sm font-semibold text-warning hover:underline whitespace-nowrap"
          >
            Review now →
          </Link>
        </div>
      )}
    </div>
  );
}