import { WorkspaceVersion } from './context/WorkspaceVersion';
import { liveRead } from './services/liveRead';
import { ApiError } from './services/api';
import { Suspense, lazy, useEffect, useState, type ReactNode } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { MotionConfig, motion } from 'motion/react';
import { AppProvider } from './context/AppContext';
import ErrorBoundary from './components/shared/ErrorBoundary';
import { Skeleton, SkeletonCard, SkeletonTable } from './components/shared/Skeleton';
import LandingPreloader from './components/hero/LandingPreloader';
import { ENABLE_BACKEND_API } from './config/siteConfig';
import { clearWorkspace, loadDirectory, loadWorkspace, refreshWorkspace } from './services/dataRepo';
import { getSession, subscribeSession, syncBackendSession } from './services/authSession';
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
const CCIDPage = lazy(() => import('./pages/officer/CCIDPage'));
const AdminCCIDPage = lazy(() => import('./pages/admin/AdminCCIDPage'));
const AlertsPage = lazy(() => import('./pages/officer/AlertsPage'));
const ProfileDetailsPage = lazy(() => import('./pages/officer/ProfileDetailsPage'));
const ChangePasswordPage = lazy(() => import('./pages/officer/ChangePasswordPage'));
const AdminActionNeededPage = lazy(() => import('./pages/admin/AdminActionNeededPage'));
// const AdminAgentPage = lazy(() => import('./pages/admin/AdminAgentPage'));
const AdminPolicyPage = lazy(() => import('./pages/admin/AdminPolicyPage'));
const AdminAuditPage = lazy(() => import('./pages/admin/AdminAuditPage'));
const AdminTracesPage = lazy(() => import('./pages/admin/AdminTracesPage'));
const PostalDeskPage = lazy(() => import('./pages/PostalDeskPage'));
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

function WorkspaceSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading dashboard workspace"
      className="min-h-screen bg-[#F7F9FC] p-4 sm:p-6 lg:p-8 space-y-6"
    >
      <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="space-y-2 w-64">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <Skeleton className="h-10 w-32 rounded-xl" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </div>
      <SkeletonTable rows={6} />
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
  // Key by workspace path + user (NOT pathname) so switching incidents/cases never remounts or flashes the loader.
  const key = path ? path + ':' + session?.user_id : '';

  useEffect(() => subscribeSession(setSession), []);
  if (!ENABLE_BACKEND_API || !path) return children;
  return <WorkspaceLoader key={key} path={path}>{children}</WorkspaceLoader>;
}

function WorkspaceLoader({ path, children }: { path: string; children: ReactNode }) {
  const { pathname } = useLocation();
  const dashboard = /^\/(citizen(?:\/dashboard)?|officer(?:\/(?:review|alerts|incidents))?|admin(?:\/action-needed)?)\/?$/.test(pathname);
  const [version, setVersion] = useState(0);
  const [stale, setStale] = useState(false);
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
  useEffect(() => {
    if (!dashboard || status !== 'ready') return;
    const controller = new AbortController();
    const stop = liveRead(async () => {
      try {
        if (await refreshWorkspace(path, controller.signal)) setVersion(v => v + 1);
        if (!controller.signal.aborted) setStale(false);
      } catch (error) {
        if (!controller.signal.aborted) setStale(true);
        if (!controller.signal.aborted && error instanceof ApiError && [401, 403].includes(error.status)) {
          clearWorkspace();
          setStatus('failed');
        }
        throw error;
      }
    }, 30000, false);
    return () => { controller.abort(); stop(); };
  }, [dashboard, status, path]);
  if (status === 'failed') return <BackendError />;
  return status === 'ready' ? <WorkspaceVersion.Provider value={version}>
    {dashboard && stale && <p role="status" className="bg-amber-50 p-2 text-center">Showing the last available data. Retrying automatically.</p>}
    {children}
  </WorkspaceVersion.Provider> : <WorkspaceSkeleton />;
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
    startup ??= Promise.allSettled([loadDirectory(), syncBackendSession()]).then((results) => {
      const [dirResult, sessionResult] = results;
      if (dirResult.status === 'rejected' && sessionResult.status === 'rejected') {
        throw dirResult.reason;
      }
    });
    startup.then(() => setReady(true)).catch(() => setFailed(true));
  }, []);
  if (failed) return <BackendError />;
  if (!ready) return <RouteLoadingFallback />;

  return (
    <MotionConfig reducedMotion="user">
      <AppProvider>
        <LandingPreloader />
        <BrowserRouter>
          <ErrorBoundary>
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
                <Route path="/officer/ccid" element={<CCIDPage />} />
                <Route path="/officer/profile" element={<ProfileDetailsPage />} />
                <Route path="/officer/change-password" element={<ChangePasswordPage />} />

                <Route path="/admin" element={<AdminActionNeededPage />} />
                <Route path="/admin/action-needed" element={<AdminActionNeededPage />} />
                {/* <Route path="/admin/agent" element={<AdminAgentPage />} /> */}
                <Route path="/admin/policy" element={<AdminPolicyPage />} />
                <Route path="/admin/ccid" element={<AdminCCIDPage />} />
                <Route path="/admin/audit" element={<AdminAuditPage />} />
                <Route path="/admin/traces" element={<AdminTracesPage />} />
                <Route path="/admin/profile" element={<ProfileDetailsPage />} />
                <Route path="/admin/change-password" element={<ChangePasswordPage />} />

                <Route path="/postal" element={<PostalDeskPage />} />

                <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </Suspense>
            </WorkspaceGate>
          </ErrorBoundary>
        </BrowserRouter>
      </AppProvider>
    </MotionConfig>
  );
}
