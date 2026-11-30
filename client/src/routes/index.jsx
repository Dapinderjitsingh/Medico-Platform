import { Routes, Route, Navigate } from 'react-router-dom';
import { Suspense, lazy } from 'react';
import Spinner from '../components/ui/Spinner.jsx';
import ProtectedRoute from './ProtectedRoute.jsx';
import RoleRoute from './RoleRoute.jsx';
import DashboardLayout from '../layouts/DashboardLayout.jsx';
import PublicLayout from '../layouts/PublicLayout.jsx';
import AuthLayout from '../layouts/AuthLayout.jsx';
import { ROLES } from '../lib/constants.js';
import { useAuth } from '../hooks/useAuth.js';

// Pages are lazy-loaded so each route's code lands in its own chunk instead of
// one multi-megabyte bundle — the Suspense boundary below was already wired up
// for this, it just wasn't being used yet.

// Auth pages
const LoginPage = lazy(() => import('../features/auth/pages/LoginPage.jsx'));
const RegisterPage = lazy(() => import('../features/auth/pages/RegisterPage.jsx'));
const ForgotPasswordPage = lazy(() => import('../features/auth/pages/ForgotPasswordPage.jsx'));
const ResetPasswordPage = lazy(() => import('../features/auth/pages/ResetPasswordPage.jsx'));
const VerifyEmailPage = lazy(() => import('../features/auth/pages/VerifyEmailPage.jsx'));
const OAuthCallback = lazy(() => import('../features/auth/pages/OAuthCallback.jsx'));

// Public pages
const LandingPage = lazy(() => import('../features/public/pages/LandingPage.jsx'));
const DoctorSearchPage = lazy(() => import('../features/public/pages/DoctorSearchPage.jsx'));
const DoctorPublicProfilePage = lazy(() => import('../features/public/pages/DoctorPublicProfilePage.jsx'));

// Patient pages
const PatientDashboard = lazy(() => import('../features/patient/pages/PatientDashboard.jsx'));
const AppointmentHistory = lazy(() => import('../features/patient/pages/AppointmentHistory.jsx'));
const MedicalReports = lazy(() => import('../features/patient/pages/MedicalReports.jsx'));
const PatientProfile = lazy(() => import('../features/patient/pages/PatientProfile.jsx'));
const PatientPrescriptions = lazy(() => import('../features/patient/pages/PatientPrescriptions.jsx'));

// Doctor pages
const DoctorDashboard = lazy(() => import('../features/doctor/pages/DoctorDashboard.jsx'));
const ManageAppointments = lazy(() => import('../features/doctor/pages/ManageAppointments.jsx'));
const ManageSchedule = lazy(() => import('../features/doctor/pages/ManageSchedule.jsx'));
const DoctorProfilePage = lazy(() => import('../features/doctor/pages/DoctorProfilePage.jsx'));
const WritePrescription = lazy(() => import('../features/doctor/pages/WritePrescription.jsx'));

// Appointment pages
const BookAppointment = lazy(() => import('../features/appointment/pages/BookAppointment.jsx'));
const AppointmentDetail = lazy(() => import('../features/appointment/pages/AppointmentDetail.jsx'));

// Admin pages
const AdminDashboard = lazy(() => import('../features/admin/pages/AdminDashboard.jsx'));
const ManageDoctors = lazy(() => import('../features/admin/pages/ManageDoctors.jsx'));
const ManagePatients = lazy(() => import('../features/admin/pages/ManagePatients.jsx'));
const AdminAppointments = lazy(() => import('../features/admin/pages/AdminAppointments.jsx'));
const Analytics = lazy(() => import('../features/admin/pages/Analytics.jsx'));

// Notification
const NotificationsPage = lazy(() => import('../features/notification/pages/NotificationsPage.jsx'));

// AI pages
const SymptomChecker = lazy(() => import('../features/ai/pages/SymptomChecker.jsx'));
const PrescriptionAnalyzer = lazy(() => import('../features/ai/pages/PrescriptionAnalyzer.jsx'));

const Loading = () => (
  <div className="flex items-center justify-center min-h-screen">
    <Spinner size="lg" />
  </div>
);

// Smart dashboard redirect based on role
function DashboardRedirect() {
  const { role } = useAuth();
  if (role === ROLES.DOCTOR) return <Navigate to="/doctor/dashboard" replace />;
  if (role === ROLES.ADMIN) return <Navigate to="/admin/dashboard" replace />;
  return <PatientDashboard />;
}

export default function AppRoutes() {
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        {/* Public routes */}
        <Route path="/" element={<PublicLayout><LandingPage /></PublicLayout>} />
        <Route path="/doctors" element={<PublicLayout><DoctorSearchPage /></PublicLayout>} />
        <Route path="/doctors/:id" element={<PublicLayout><DoctorPublicProfilePage /></PublicLayout>} />
        <Route path="/unauthorized" element={
          <div className="flex items-center justify-center min-h-screen">
            <div className="text-center"><h1 className="text-4xl font-bold text-danger mb-2">403</h1><p className="text-neutral">Access Denied</p></div>
          </div>
        } />

        {/* Auth routes */}
        <Route path="/login" element={<AuthLayout title="Welcome back" subtitle="Sign in to your MediBook account"><LoginPage /></AuthLayout>} />
        <Route path="/register" element={<AuthLayout title="Create account" subtitle="Join MediBook today"><RegisterPage /></AuthLayout>} />
        <Route path="/forgot-password" element={<AuthLayout title="Forgot password" subtitle="We'll send you a reset link"><ForgotPasswordPage /></AuthLayout>} />
        <Route path="/reset-password/:token" element={<AuthLayout title="Reset password"><ResetPasswordPage /></AuthLayout>} />
        <Route path="/verify-email/:token" element={<AuthLayout title="Verify email"><VerifyEmailPage /></AuthLayout>} />
        <Route path="/oauth-callback" element={<OAuthCallback />} />

        {/* Patient dashboard — nested routes share DashboardLayout */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <RoleRoute roles={[ROLES.PATIENT]}>
                <DashboardLayout />
              </RoleRoute>
            </ProtectedRoute>
          }
        >
          <Route index element={<DashboardRedirect />} />
          <Route path="appointments" element={<AppointmentHistory />} />
          <Route path="appointments/:id" element={<AppointmentDetail />} />
          <Route path="prescriptions" element={<PatientPrescriptions />} />
          <Route path="medical-reports" element={<MedicalReports />} />
          <Route path="profile" element={<PatientProfile />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="book/:doctorId" element={<BookAppointment />} />
          <Route path="ai/symptom-checker" element={<SymptomChecker />} />
          <Route path="ai/analyzer" element={<PrescriptionAnalyzer />} />
        </Route>

        {/* Doctor dashboard — nested routes */}
        <Route
          path="/doctor"
          element={
            <ProtectedRoute>
              <RoleRoute roles={[ROLES.DOCTOR]}>
                <DashboardLayout />
              </RoleRoute>
            </ProtectedRoute>
          }
        >
          <Route path="dashboard" element={<DoctorDashboard />} />
          <Route path="appointments" element={<ManageAppointments />} />
          <Route path="appointments/:id" element={<WritePrescription />} />
          <Route path="schedule" element={<ManageSchedule />} />
          <Route path="profile" element={<DoctorProfilePage />} />
          <Route path="notifications" element={<NotificationsPage />} />
        </Route>

        {/* Admin dashboard — nested routes */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute>
              <RoleRoute roles={[ROLES.ADMIN]}>
                <DashboardLayout />
              </RoleRoute>
            </ProtectedRoute>
          }
        >
          <Route path="dashboard" element={<AdminDashboard />} />
          <Route path="doctors" element={<ManageDoctors />} />
          <Route path="patients" element={<ManagePatients />} />
          <Route path="appointments" element={<AdminAppointments />} />
          <Route path="analytics" element={<Analytics />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="profile" element={<PatientProfile />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
