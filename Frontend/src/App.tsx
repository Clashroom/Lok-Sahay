import { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { AppProvider } from './context/AppContext';
import LandingPage from './pages/LandingPage';
import IntakePage from './pages/IntakePage';
import TrackerPage from './pages/TrackerPage';
import AboutPage from './pages/AboutPage';
import OfficerDashboardPage from './pages/officer/OfficerDashboardPage';
import ReviewQueuePage from './pages/officer/ReviewQueuePage';
import CaseDetailPage from './pages/officer/CaseDetailPage';
import IncidentsPage from './pages/officer/IncidentsPage';
import AlertsPage from './pages/officer/AlertsPage';
import AdminPolicyPage from './pages/admin/AdminPolicyPage';
import AdminAuditPage from './pages/admin/AdminAuditPage';
import AdminTracesPage from './pages/admin/AdminTracesPage';
import NotFoundPage from './pages/NotFoundPage';
import { useEffect } from 'react';
import { syncBackendSession } from './services/authSession';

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
