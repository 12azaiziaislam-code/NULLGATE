import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { I18nProvider } from './lib/i18n';
import { LandingPage } from './pages/LandingPage';
import { ProfilePage } from './pages/ProfilePage';

const AdminLoginPage = lazy(() =>
  import('./pages/admin/AdminLoginPage').then((m) => ({ default: m.AdminLoginPage }))
);
const AdminLayout = lazy(() =>
  import('./pages/admin/AdminLayout').then((m) => ({ default: m.AdminLayout }))
);
const AdminUsersPage = lazy(() =>
  import('./pages/admin/AdminUsersPage').then((m) => ({ default: m.AdminUsersPage }))
);
const AdminCodesPage = lazy(() =>
  import('./pages/admin/AdminCodesPage').then((m) => ({ default: m.AdminCodesPage }))
);
const AdminSourcesPage = lazy(() =>
  import('./pages/admin/AdminSourcesPage').then((m) => ({ default: m.AdminSourcesPage }))
);
const AdminServersPage = lazy(() =>
  import('./pages/admin/AdminServersPage').then((m) => ({ default: m.AdminServersPage }))
);
const AdminSettingsPage = lazy(() =>
  import('./pages/admin/AdminSettingsPage').then((m) => ({ default: m.AdminSettingsPage }))
);

function RouteFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#040609]">
      <Loader2 className="h-5 w-5 animate-spin text-[#00E5FF]" />
    </div>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <BrowserRouter>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            {/* Public & User Portal */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/profile" element={<ProfilePage />} />

            {/* Admin Mission Control */}
            <Route path="/admin/login" element={<AdminLoginPage />} />
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<Navigate to="/admin/users" replace />} />
              <Route path="users" element={<AdminUsersPage />} />
              <Route path="codes" element={<AdminCodesPage />} />
              <Route path="sources" element={<AdminSourcesPage />} />
              <Route path="servers" element={<AdminServersPage />} />
              <Route path="settings" element={<AdminSettingsPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </I18nProvider>
  );
}
