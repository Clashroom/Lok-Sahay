import { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { AppProvider } from './context/AppContext';
import { syncBackendSession } from './services/authSession';

const LandingPage = lazy(() => import('./pages/LandingPage'));
const CitizenDashboardPage = lazy(() => import('./pages/CitizenDashboardPage'));
const IntakePage = lazy(() => import('./pages/IntakePage'));
const TrackerPage = lazy(() => import('./pages/TrackerPage'));
const AboutPage = lazy(() => import('./pages/AboutPage'));
const OfficerDashboardPage = lazy(() => import('./pages/officer/OfficerDashboardPage'));
const ReviewQueuePage = lazy(() => import('./pages/officer/ReviewQueuePage'));
const CaseDetailPage = lazy(() => import('./pages/officer/CaseDetailPage'));
const IncidentsPage = lazy(() => import('./pages/officer/IncidentsPage'));
const AlertsPage = lazy(() => import('./pages/officer/AlertsPage'));
const AdminPolicyPage = lazy(() => import('./pages/admin/AdminPolicyPage'));
const AdminAuditPage = lazy(() => import('./pages/admin/AdminAuditPage'));
const AdminTracesPage = lazy(() => import('./pages/admin/AdminTracesPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

function RouteLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-screen bg-[#F7F9FC] flex items-center justify-center p-6 text-sm font-semibold text-[#0B2545]"
    >
      Loading portal…
    </div>
  );
}

export default function App() {
  useEffect(() => {
    void syncBackendSession();
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <AppProvider>
        <BrowserRouter>
          <Suspense fallback={<RouteLoadingFallback />}>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/citizen" element={<CitizenDashboardPage />} />
              <Route path="/citizen/dashboard" element={<CitizenDashboardPage />} />
              <Route path="/intake" element={<IntakePage />} />
              <Route path="/tracker" element={<TrackerPage />} />
              <Route path="/about" element={<AboutPage />} />

              <Route path="/officer" element={<OfficerDashboardPage />} />
              <Route path="/officer/review" element={<ReviewQueuePage />} />
              <Route path="/officer/cases/:id" element={<CaseDetailPage />} />
              <Route path="/officer/incidents" element={<IncidentsPage />} />
              <Route path="/officer/incidents/:id" element={<IncidentsPage />} />
              <Route path="/officer/alerts" element={<AlertsPage />} />

              <Route path="/admin/policy" element={<AdminPolicyPage />} />
              <Route path="/admin/audit" element={<AdminAuditPage />} />
              <Route path="/admin/traces" element={<AdminTracesPage />} />

              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AppProvider>
    </MotionConfig>
  );
}
