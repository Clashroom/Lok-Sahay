import { Suspense, lazy, useEffect, useState, type ReactNode } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { AppProvider } from './context/AppContext';
import { ENABLE_BACKEND_API } from './config/siteConfig';
import { clearWorkspace, loadDirectory, loadWorkspace } from './services/dataRepo';
import { getSession, subscribeSession, syncBackendSession } from './services/authSession';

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

function WorkspaceGate({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [session, setSession] = useState(getSession);
  const path = session?.role === 'citizen' && pathname.startsWith('/citizen')
    ? 'citizen/grievances'
    : session && session.role !== 'citizen' && /^\/(admin|officer)/.test(pathname)
      ? 'officer/workspace' : '';
  const key = path ? pathname + ':' + session?.user_id : '';

  useEffect(() => subscribeSession(setSession), []);
  if (!ENABLE_BACKEND_API || !path) return children;
  return <WorkspaceLoader key={key} path={path}>{children}</WorkspaceLoader>;
}

function WorkspaceLoader({ path, children }: { path: string; children: ReactNode }) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  useEffect(() => {
    const controller = new AbortController();
    loadWorkspace(path, controller.signal)
      .then(() => { if (!controller.signal.aborted) setStatus('ready'); })
      .catch(() => { if (!controller.signal.aborted) setStatus('failed'); });
    return () => {
      controller.abort();
      clearWorkspace();
    };
  }, [path]);
  if (status === 'failed') return <BackendError />;
  return status === 'ready' ? children : <RouteLoadingFallback />;
}

function BackendError() {
  return <main className="p-12 text-center" role="alert">
    Unable to load portal data. Check the local backend and PostgreSQL.{' '}
    <button className="underline" onClick={() => location.reload()}>Retry</button>
  </main>;
}

let startup: Promise<unknown> | undefined;
export default function App() {
  const [ready, setReady] = useState(!ENABLE_BACKEND_API);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!ENABLE_BACKEND_API) return;
    startup ??= Promise.all([loadDirectory(), syncBackendSession()]);
    startup.then(() => setReady(true)).catch(() => setFailed(true));
  }, []);
  if (failed) return <BackendError />;
  if (!ready) return <RouteLoadingFallback />;

  return (
    <MotionConfig reducedMotion="user">
      <AppProvider>
        <BrowserRouter>
          <WorkspaceGate>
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
          </WorkspaceGate>
        </BrowserRouter>
      </AppProvider>
    </MotionConfig>
  );
}
