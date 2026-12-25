import { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { MotionConfig, motion } from 'motion/react';
import { AppProvider } from './context/AppContext';
import ErrorBoundary from './components/shared/ErrorBoundary';
import LandingPreloader from './components/hero/LandingPreloader';
import { syncBackendSession } from './services/authSession';
import lokSahayIcon from './assets/lok-sahay-icon.png';
import lokSahayWordmark from './assets/lok-sahay-wordmark.png';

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
      aria-label="Loading Lok Sahay"
      className="fixed inset-0 z-[80] flex flex-col items-center justify-center bg-[#0B2545] text-white px-6 select-none"
    >
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="flex items-center gap-3.5 bg-white px-5 py-3 rounded-2xl shadow-xl">
          <img src={lokSahayIcon} alt="" className="h-10 w-auto object-contain" />
          <div className="h-7 w-px bg-slate-300" />
          <img src={lokSahayWordmark} alt="" className="h-7 w-auto object-contain" />
        </div>
        <div className="space-y-2.5 w-64 sm:w-80">
          <p className="text-xs font-sans font-semibold uppercase tracking-[0.18em] text-orange-200">
            Lok Sahay • Civic Redressal Desk
          </p>
          <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 2.0, ease: [0.37, 0, 0.63, 1] }}
              className="h-full w-full origin-center bg-gradient-to-r from-[#EA580C] via-white to-[#10B981] will-change-transform"
            />
          </div>
        </div>
      </div>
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
        <LandingPreloader />
        <BrowserRouter>
          <ErrorBoundary>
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
          </ErrorBoundary>
        </BrowserRouter>
      </AppProvider>
    </MotionConfig>
  );
}
