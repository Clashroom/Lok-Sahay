import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CIVIC_EASE, CIVIC_SPRING } from '../lib/motion';
import TopGovBar from '../components/common/TopGovBar';
import MainNavbar from '../components/common/MainNavbar';
import BottomFooterStrip from '../components/common/BottomFooterStrip';
import LanguageChoiceModal from '../components/common/LanguageChoiceModal';
import { ENABLE_BACKEND_API } from '../config/siteConfig';
import { useApp } from '../context/AppContext';
import { TRACKER_SETTINGS } from '../config/trackerConfig';
import { getAllGrievances, getLocalizedDept } from '../services/grievanceStore';
import {
  getCaseById,
  getCategoryById,
  getDemoScenarioIds,
  getDepartmentById,
  getIncidentById,
  submitCitizenClosure,
  submitCitizenFeedback,
} from '../services/dataRepo';
import type { CaseStatus, HistoryCaseRow } from '../types/domain';
import { SkeletonCard } from '../components/shared/Skeleton';
import { getSession } from '../services/authSession';
import TrackerSidebar from '../components/tracker/TrackerSidebar';
import TrackerStatusPanel from '../components/tracker/TrackerStatusPanel';
import TrackerFeedbackCard from '../components/tracker/TrackerFeedbackCard';
import TrackerTimeline from '../components/tracker/TrackerTimeline';
import {
  buildTrackerTimeline,
  computeTrackerCaseMetrics,
  priorityToUrgencyKey,
  TRACKER_STRINGS,
} from '../components/tracker/trackerI18n';

function TrackerContent({
  queryParamId,
  onNavigateTicket,
}: {
  queryParamId: string | null;
  onNavigateTicket: (ticketId: string) => void;
}) {
  const { language, t } = useApp();
  const { tracker } = t;
  const extra = TRACKER_STRINGS[language];
  const prefersReduced = useReducedMotion();

  const trimmedQueryParam = queryParamId !== null ? queryParamId.trim() : null;

  const [searchInput, setSearchInput] = useState<string>(
    trimmedQueryParam ?? ''
  );
  const [emptySubmitted, setEmptySubmitted] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [storeVersion, setStoreVersion] = useState<number>(0);
  const [phoneGrievances, setPhoneGrievances] = useState<Array<{ id: string; status: string; submittedAt: string; categoryId: string }>>([]);

  useEffect(() => {
    const session = getSession();
    if (!ENABLE_BACKEND_API || !session || session.role !== 'citizen') {
      setPhoneGrievances([]);
      return;
    }
    void fetch('/api/citizen/grievances', { credentials: 'same-origin' })
      .then(async (response) => response.ok ? response.json() : null)
      .then((payload: { data?: { grievances?: Array<{ id: string; status: string; submittedAt: string; categoryId: string }> } } | null) => {
        setPhoneGrievances(payload?.data?.grievances ?? []);
      })
      .catch(() => setPhoneGrievances([]));
  }, []);

  const quickChips = useMemo<HistoryCaseRow[]>(() => {
    void storeVersion;
    const demoIds = getDemoScenarioIds();
    const seen = new Set<string>();
    const list: HistoryCaseRow[] = [];

    const citizenRecords = getAllGrievances().filter(
      (rec) =>
        rec.id.toUpperCase() !== demoIds.routine &&
        rec.id.toUpperCase() !== demoIds.resolved
    );
    for (const rec of citizenRecords) {
      if (list.length >= TRACKER_SETTINGS.maxRecentChips - 1) break;
      const upper = rec.id.toUpperCase();
      if (seen.has(upper)) continue;
      const found = getCaseById(upper);
      if (found) {
        seen.add(upper);
        list.push(found);
      }
    }

    const demoOrder = [
      demoIds.resolved,
      demoIds.routine,
      demoIds.sensitive,
      demoIds.duplicateCluster,
    ];
    for (const id of demoOrder) {
      if (list.length >= TRACKER_SETTINGS.maxRecentChips) break;
      const upper = id.toUpperCase();
      if (seen.has(upper)) continue;
      const found = getCaseById(upper);
      if (found) {
        seen.add(upper);
        list.push(found);
      }
    }

    return list.slice(0, TRACKER_SETTINGS.maxRecentChips);
  }, [storeVersion]);

  const activeRecord = useMemo<HistoryCaseRow | null>(() => {
    void storeVersion;
    if (emptySubmitted || !trimmedQueryParam) {
      return null;
    }
    return getCaseById(trimmedQueryParam);
  }, [emptySubmitted, trimmedQueryParam, storeVersion]);

  // Refetch open ticket state on window focus and every 30 seconds
  useEffect(() => {
    if (!activeRecord) return;
    const refreshTicket = () => {
      setStoreVersion((v) => v + 1);
    };
    window.addEventListener('focus', refreshTicket);
    const intervalId = window.setInterval(refreshTicket, 30_000);
    return () => {
      window.removeEventListener('focus', refreshTicket);
      window.clearInterval(intervalId);
    };
  }, [activeRecord]);

  const notFoundQuery =
    !emptySubmitted && trimmedQueryParam && !activeRecord
      ? trimmedQueryParam.toUpperCase()
      : null;

  const triggerTicketLoad = (nextAction: () => void) => {
    setIsLoading(true);
    window.setTimeout(() => {
      nextAction();
      setIsLoading(false);
    }, 180);
  };

  const handleSearchSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = searchInput.trim();

    if (!trimmed) {
      setEmptySubmitted(false);
      return;
    }

    const normalized = trimmed.toUpperCase();
    setEmptySubmitted(false);
    setSearchInput(normalized);

    // Validate before animating: wrong tracking IDs stay in place without triggering the 2-column expansion.
    const matchedRecord = getCaseById(normalized);
    if (!matchedRecord) {
      setStoreVersion((v) => v + 1);
      onNavigateTicket(normalized);
      return;
    }

    triggerTicketLoad(() => {
      setStoreVersion((v) => v + 1);
      onNavigateTicket(normalized);
    });
  };

  const handleResetToSample = () => {
    setEmptySubmitted(false);
    setSearchInput(TRACKER_SETTINGS.defaultShowcaseId);
    triggerTicketLoad(() => {
      setStoreVersion((v) => v + 1);
      onNavigateTicket(TRACKER_SETTINGS.defaultShowcaseId);
    });
  };

  const handleSelectChip = (ticketId: string) => {
    setEmptySubmitted(false);
    setSearchInput(ticketId);
    triggerTicketLoad(() => {
      setStoreVersion((v) => v + 1);
      onNavigateTicket(ticketId);
    });
  };

  const handleConfirmClosure = () => {
    if (!activeRecord) return;
    const updated = submitCitizenClosure(activeRecord.grievance_id, true);
    if (updated) {
      setStoreVersion((v) => v + 1);
    }
  };

  const handleReopenTicket = (reason: string) => {
    if (!activeRecord) return;
    const updated = submitCitizenClosure(activeRecord.grievance_id, false, reason);
    if (updated) {
      setStoreVersion((v) => v + 1);
    }
  };

  const handleSubmitFeedback = (score: number, comment: string): boolean => {
    if (!activeRecord) return false;
    const updated = submitCitizenFeedback(activeRecord.grievance_id, score, comment);
    if (updated) {
      setStoreVersion((v) => v + 1);
      return true;
    }
    return false;
  };

  const getLocalizedStatus = (status: CaseStatus): string => {
    if (status === 'Submitted') {
      return extra.submittedStatus;
    }
    return tracker.statuses[status] ?? status;
  };

  const categoryRow = activeRecord ? getCategoryById(activeRecord.category_id) : undefined;
  const deptRow = activeRecord ? getDepartmentById(activeRecord.department_id) : undefined;
  const linkedIncident =
    activeRecord?.incident_id ? getIncidentById(activeRecord.incident_id) : null;
  const otherClusterCount =
    linkedIncident && linkedIncident.status !== 'Split' && linkedIncident.member_ids.length > 1
      ? linkedIncident.member_ids.length - 1
      : 0;

  const isProtected = Boolean(
    activeRecord &&
      (activeRecord.identity_hiding || activeRecord.sensitive || categoryRow?.identity_hiding)
  );
  const hideIdentityDetails = Boolean(
    activeRecord && (activeRecord.identity_hiding || categoryRow?.identity_hiding)
  );

  const localizedDepartment = activeRecord
    ? getLocalizedDept(activeRecord.department_id || deptRow?.department_name || '', language)
    : '';

  const assignedUnitRole =
    categoryRow?.default_assignee || activeRecord?.assigned_officer || localizedDepartment;

  const localizedUrgency = activeRecord
    ? t.intake.urgencyOptions[priorityToUrgencyKey(activeRecord.priority)]?.label ||
      activeRecord.priority
    : '';

  const timelineEvents = activeRecord
    ? buildTrackerTimeline(activeRecord, localizedDepartment, assignedUnitRole, extra)
    : [];

  const metrics = activeRecord ? computeTrackerCaseMetrics(activeRecord, timelineEvents) : null;

  return (
    <main
      id="main-content"
      className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 xl:px-12 py-6 sm:py-8 space-y-6 flex-1"
    >
      {getSession()?.role === 'citizen' && (
        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5" aria-label="My grievances">
          <h2 className="text-sm font-bold text-[#0B2545]">My grievances for this phone number</h2>
          {phoneGrievances.length > 0 ? (
            <div className="mt-3 grid gap-2">
              {phoneGrievances.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigateTicket(item.id)}
                  className="min-h-[44px] w-full text-left rounded-lg border border-slate-200 px-3.5 py-2 hover:bg-slate-50"
                >
                  <span className="block text-xs font-bold text-[#0B2545]">{item.id}</span>
                  <span className="block text-xs text-slate-600">{item.status} • {item.categoryId}</span>
                </button>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-xs text-slate-600">No database-linked grievances found.</p>
          )}
        </section>
      )}

      {/* Two-Column Skeleton Layout with smooth idle-to-selected morph */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 xl:gap-8 items-start">
        {/* Left Column: Grievance Summary, Assigned Unit, Grievant Info */}
        <AnimatePresence mode="popLayout">
          {(activeRecord || isLoading) && (
            <motion.div
              key="tracker-sidebar-col"
              layout={!prefersReduced}
              initial={prefersReduced ? false : { opacity: 0, x: -24, scale: 0.97 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={prefersReduced ? undefined : { opacity: 0, x: -16, scale: 0.97 }}
              transition={CIVIC_SPRING}
              className="lg:col-span-4 space-y-6"
            >
              {isLoading ? (
                <SkeletonCard className="min-h-[360px]" />
              ) : (
                activeRecord &&
                metrics && (
                  <TrackerSidebar
                    record={activeRecord}
                    categoryRow={categoryRow}
                    deptRow={deptRow}
                    localizedDepartment={localizedDepartment}
                    assignedUnitRole={assignedUnitRole}
                    localizedStatus={getLocalizedStatus(activeRecord.status)}
                    localizedUrgency={localizedUrgency}
                    isProtected={isProtected}
                    hideIdentityDetails={hideIdentityDetails}
                    otherClusterCount={otherClusterCount}
                    metrics={metrics}
                    language={language}
                    extra={extra}
                    labels={{
                      referenceLabel: tracker.referenceLabel,
                      departmentLabel: tracker.departmentLabel,
                      officerLabel: tracker.officerLabel,
                      filedOnLabel: tracker.filedOnLabel,
                      locationLabel: tracker.locationLabel,
                    }}
                  />
                )
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Right Column: Grievance Tracker, Status + Action Panel, Feedback, Tracking History */}
        <motion.div
          layout={!prefersReduced}
          transition={CIVIC_SPRING}
          className={`${
            activeRecord || isLoading
              ? 'lg:col-span-8'
              : 'lg:col-span-12 max-w-3xl mx-auto w-full'
          } space-y-6`}
        >
          <TrackerStatusPanel
            searchInput={searchInput}
            onSearchInputChange={setSearchInput}
            onSearchSubmit={handleSearchSubmit}
            onResetToSample={handleResetToSample}
            activeRecord={activeRecord}
            emptySubmitted={emptySubmitted}
            notFoundQuery={notFoundQuery}
            isLoading={isLoading}
            localizedStatus={activeRecord ? getLocalizedStatus(activeRecord.status) : ''}
            metrics={metrics}
            language={language}
            extra={extra}
            onConfirmClosure={handleConfirmClosure}
            onReopenTicket={handleReopenTicket}
            labels={{
              searchBtn: tracker.searchBtn,
              searchPlaceholder: tracker.searchPlaceholder,
              emptySearchError: tracker.emptySearchError,
              notFoundTitle: tracker.notFoundTitle,
              notFoundDesc: tracker.notFoundDesc,
              resetSearchBtn: tracker.resetSearchBtn,
              fileNewBtn: tracker.fileNewBtn,
              recentTicketsLabel: tracker.recentTicketsLabel,
            }}
          />

          <AnimatePresence mode="wait">
            {isLoading ? (
              <motion.div
                key="tracker-cards-skeleton"
                initial={prefersReduced ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReduced ? undefined : { opacity: 0 }}
                transition={{ duration: 0.2, ease: CIVIC_EASE }}
                className="space-y-6"
              >
                <SkeletonCard />
                <SkeletonCard className="min-h-[280px]" />
              </motion.div>
            ) : (
              activeRecord &&
              metrics && (
                <motion.div
                  key={`tracker-cards-${activeRecord.grievance_id}`}
                  initial={prefersReduced ? false : { opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReduced ? undefined : { opacity: 0, y: -8 }}
                  transition={{ ...CIVIC_SPRING, delay: 0.06 }}
                  className="space-y-6"
                >
                  <TrackerFeedbackCard
                    key={`${activeRecord.grievance_id}-${activeRecord.status}`}
                    record={activeRecord}
                    language={language}
                    extra={extra}
                    onSubmitFeedback={handleSubmitFeedback}
                  />

                  <TrackerTimeline
                    events={timelineEvents}
                    metrics={metrics}
                    language={language}
                    extra={extra}
                  />
                </motion.div>
              )
            )}
          </AnimatePresence>
        </motion.div>
      </div>
      {/* Demo Cases Bar (at bottom of page before footer) */}
      {quickChips.length > 0 && (
        <section
          aria-label="Demo cases"
          className="border-t border-slate-200 pt-5 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap">
            Demo Cases:
          </span>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            {quickChips.map((item) => {
              const isSelected = activeRecord?.grievance_id === item.grievance_id;
              return (
                <button
                  key={item.grievance_id}
                  type="button"
                  onClick={() => handleSelectChip(item.grievance_id)}
                  className={`inline-flex items-center gap-1.5 py-1.5 min-h-[36px] font-mono text-xs tabular-nums whitespace-nowrap transition-colors duration-200 cursor-pointer border-b-2 ${
                    isSelected
                      ? 'font-bold text-[#0B2545] border-[#C2410C]'
                      : 'font-medium text-slate-600 border-transparent hover:text-[#C2410C] hover:border-[#C2410C]/40'
                  }`}
                >
                  <span>{item.grievance_id}</span>
                  <span className="text-[11px] font-sans font-normal text-slate-500">
                    ({getLocalizedStatus(item.status)})
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </main>
  );
}

export default function TrackerPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { t } = useApp();
  const queryParamId = searchParams.get('id');

  useEffect(() => {
    document.title = `${t.tracker.title} | ${t.common.portalName}`;
  }, [t.tracker.title, t.common.portalName]);

  return (
    <div className="min-h-screen bg-[#F7F9FC] flex flex-col font-sans text-slate-800">
      <TopGovBar />
      <MainNavbar />

      <TrackerContent
        key={queryParamId ?? '__default__'}
        queryParamId={queryParamId}
        onNavigateTicket={(ticketId) => setSearchParams({ id: ticketId })}
      />

      <BottomFooterStrip />
      <LanguageChoiceModal />
    </div>
  );
}
