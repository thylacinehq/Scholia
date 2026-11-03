import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';

// Super Admin
import SuperAdminLogin from './pages/super-admin/SuperAdminLogin';
import SuperAdminLayout from './pages/super-admin/SuperAdminLayout';
import SuperAdminDashboard from './pages/super-admin/SuperAdminDashboard';
import SuperAdminTenants from './pages/super-admin/SuperAdminTenants';
import SuperAdminEmailSettings from './pages/super-admin/SuperAdminEmailSettings';
import SuperAdminAIProviders from './pages/super-admin/SuperAdminAIProviders';
import SuperAdminAuditLog from './pages/super-admin/SuperAdminAuditLog';
import SuperAdminPlatformAnalytics from './pages/super-admin/SuperAdminPlatformAnalytics';
import SuperAdminBilling from './pages/super-admin/SuperAdminBilling';
import SuperAdminZoomSettings from './pages/super-admin/SuperAdminZoomSettings';
import SuperAdminGoogleMeetSettings from './pages/super-admin/SuperAdminGoogleMeetSettings';

// Public / Auth
import LandingPage from './pages/app/LandingPage';
import LoginPage from './pages/app/LoginPage';
import OnboardingPage from './pages/app/OnboardingPage';
import ResetPasswordPage from './pages/app/ResetPasswordPage';
import FormPage from './pages/FormPage';

// App
import AppLayout from './pages/app/AppLayout';
import ZoomConnectedPage from './pages/app/ZoomConnectedPage';
import GoogleMeetConnectedPage from './pages/app/GoogleMeetConnectedPage';

import { useSuperAdminStore } from './stores/superAdminStore';
import { useAuthStore } from './stores/authStore';

function SuperAdminGuard({ children }: { children: React.ReactNode }) {
  const { token } = useSuperAdminStore();
  if (!token) return <Navigate to="/super-admin/login" replace />;
  return <>{children}</>;
}

function AppGuard({ children }: { children: React.ReactNode }) {
  const { token } = useAuthStore();
  if (!token) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <BrowserRouter>
      <Toaster
        position="top-right"
        toastOptions={{
          style: { background: '#1e293b', color: '#f1f5f9', border: '1px solid #334155' },
          success: { iconTheme: { primary: '#10b981', secondary: '#f1f5f9' } },
          error: { iconTheme: { primary: '#ef4444', secondary: '#f1f5f9' } },
        }}
      />
      <Routes>
        {/* Public */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/onboarding" element={<OnboardingPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        {/* Public form page — no auth */}
        <Route path="/f/:slug" element={<FormPage />} />

        {/* Super Admin */}
        <Route path="/super-admin/login" element={<SuperAdminLogin />} />
        <Route path="/super-admin" element={
          <SuperAdminGuard><SuperAdminLayout /></SuperAdminGuard>
        }>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<SuperAdminDashboard />} />
          <Route path="tenants" element={<SuperAdminTenants />} />
          <Route path="email-settings" element={<SuperAdminEmailSettings />} />
          <Route path="ai-providers" element={<SuperAdminAIProviders />} />
          <Route path="audit" element={<SuperAdminAuditLog />} />
          <Route path="platform-analytics" element={<SuperAdminPlatformAnalytics />} />
          <Route path="billing" element={<SuperAdminBilling />} />
          <Route path="zoom-settings" element={<SuperAdminZoomSettings />} />
          <Route path="google-meet-settings" element={<SuperAdminGoogleMeetSettings />} />
        </Route>

        {/* Zoom OAuth redirect */}
        <Route path="/zoom-connected" element={<ZoomConnectedPage />} />

        {/* Google Meet OAuth redirect */}
        <Route path="/google-meet-connected" element={<GoogleMeetConnectedPage />} />

        {/* Main App */}
        <Route path="/app/*" element={
          <AppGuard><AppLayout /></AppGuard>
        } />
      </Routes>
    </BrowserRouter>
  );
}
