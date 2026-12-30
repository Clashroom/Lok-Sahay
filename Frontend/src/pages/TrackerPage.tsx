import { liveRead } from '../services/liveRead';
import PolicyQuestions, { type PolicyAnswers } from '../components/shared/PolicyQuestions';
import { ENABLE_BACKEND_API } from '../config/siteConfig';
import { api, ApiError, isTransientNetworkError } from '../services/api';
import { subscribeSession } from '../services/authSession';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CIVIC_EASE, CIVIC_SPRING } from '../lib/motion';
import TopGovBar from '../components/common/TopGovBar';
import MainNavbar from '../components/common/MainNavbar';
import BottomFooterStrip from '../components/common/BottomFooterStrip';
import LanguageChoiceModal from '../components/common/LanguageChoiceModal';
import { useApp } from '../context/AppContext';
import { TRACKER_SETTINGS } from '../config/trackerConfig';
import { getLocalizedDept } from '../services/grievanceStore';
import {
  getCaseById,
  getCategoryById,
  getDemoScenarioIds,
  getTrackerDemoCaseById,
  getDepartmentById,
  getIncidentById,
  submitCitizenClosure,
  submitCitizenFeedback,
} from '../services/dataRepo';
import type { CaseStatus, HistoryCaseRow } from '../types/domain';
import { SkeletonCard } from '../components/shared/Skeleton';
import InfoRequests from '../components/shared/InfoRequests';
import { notificationText } from '../components/common/notificationText';
import { infoRequestsFor } from '../services/caseWorkflowExtras';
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
  const [isLoading, setIsLoading] = useState(ENABLE_BACKEND_API && !!trimmedQueryParam);
  const [storeVersion, setStoreVersion] = useState<number>(0);

  const [ticket, setTicket] = useState<{ grievance: HistoryCaseRow; owner: boolean; anonymous?: boolean } | null>(null);
  const [policyAnswers, setPolicyAnswers] = useState<PolicyAnswers>({});
  const [policyError, setPolicyError] = useState('');
  useEffect(() => { setPolicyAnswers({}); setPolicyError(''); }, [trimmedQueryParam]);
  const [lookupError, setLookupError] = useState('');
  useEffect(() => {
    if (!ENABLE_BACKEND_API || !trimmedQueryParam) return;
    let active = true;
    const stop = liveRead(() => api<NonNullable<typeof ticket>>('track?id=' + encodeURIComponent(trimmedQueryParam))
      .then(result => {
        if (active) { setTicket(result); setLookupError(''); }
      })
      .catch(error => {
        if (!active) return;
        // A 404 can be an access denial. Never replace it with a local record.
        if (isTransientNetworkError(error) && !(error instanceof ApiError && [401, 403, 404].includes(error.status))) {
          setLookupError('Tracker unavailable. Retrying automatically.');
          throw error;
        }
        setTicket(null);
        setLookupError(error instanceof ApiError && error.status === 404 ? '' : 'Tracker unavailable. Please retry.');
      })
      .finally(() => { if (active) setIsLoading(false); }));
    return () => { active = false; stop(); };
  }, [trimmedQueryParam, storeVersion]);
  useEffect(() => subscribeSession(() => {
    setTicket(null);
    setStoreVersion(v => v + 1);
  }), []);

  const quickChips = useMemo<Array<{ grievance_id: string; status: HistoryCaseRow['status'] }>>(() => {
    void storeVersion;
    if (ENABLE_BACKEND_API) return [];
    const demoIds = getDemoScenarioIds();
    const demoOrder: Array<{ id: string; fallbackStatus: HistoryCaseRow['status'] }> = [
      { id: demoIds.resolved, fallbackStatus: 'Resolved' },
      { id: demoIds.duplicateCluster, fallbackStatus: 'Assigned' },
      { id: demoIds.routine, fallbackStatus: 'In Progress' },
    ];
    return demoOrder.map(({ id, fallbackStatus }) => {
      const upper = id.toUpperCase();
      const found = getCaseById(upper) ?? getTrackerDemoCaseById(upper);
      return {
        grievance_id: found?.grievance_id ?? upper,
        status: found?.status ?? fallbackStatus,
      };
    });
  }, [storeVersion]);

  const activeRecord = useMemo<HistoryCaseRow | null>(() => {
    void storeVersion;
    if (emptySubmitted || !trimmedQueryParam) {
      return null;
    }
    return ENABLE_BACKEND_API ? ticket?.grievance ?? null : getCaseById(trimmedQueryParam);
  }, [emptySubmitted, trimmedQueryParam, storeVersion, ticket]);

  const notFoundQuery =
    !lookupError && !emptySubmitted && trimmedQueryParam && !activeRecord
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

    if (ENABLE_BACKEND_API) {
      setIsLoading(true);
      if (trimmedQueryParam === normalized) setStoreVersion(v => v + 1);
      else onNavigateTicket(normalized);
      return;
    }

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
    if (ENABLE_BACKEND_API) { onNavigateTicket(''); return; }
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

  const handleConfirmClosure = async () => {
    if (!activeRecord) return;
    const updated = await submitCitizenClosure(activeRecord.grievance_id, true);
    if (updated) {
      setStoreVersion((v) => v + 1);
    }
  };

  const handleReopenTicket = async (reason: string) => {
    if (!activeRecord) return;
    const updated = await submitCitizenClosure(activeRecord.grievance_id, false, reason.trim(), activeRecord.sla_cycle);
    if (updated) {
      setStoreVersion((v) => v + 1);
    }
  };

  const handleReportTicket = async (reason: string) => {
    if (!activeRecord) return;
    const updated = await submitCitizenClosure(activeRecord.grievance_id, false, reason.trim(), activeRecord.sla_cycle, true);
    if (updated) {
      setStoreVersion((v) => v + 1);
    }
  };

  const handleSubmitFeedback = async (score: number, comment: string): Promise<boolean> => {
    if (!activeRecord) return false;
    const updated = await submitCitizenFeedback(activeRecord.grievance_id, score, comment);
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
    ? getLocalizedDept(deptRow?.department_name || activeRecord.department_id || '', language)
    : '';

  const assignedUnitRole =
    activeRecord?.assigned_officer || categoryRow?.default_assignee || localizedDepartment;

  const localizedUrgency = activeRecord
    ? t.intake.urgencyOptions[priorityToUrgencyKey(activeRecord.priority)]?.label ||
      activeRecord.priority
    : '';

  const timelineEvents = activeRecord
    ? buildTrackerTimeline(activeRecord, localizedDepartment, assignedUnitRole, extra)
    : [];

  const metrics = activeRecord ? computeTrackerCaseMetrics(activeRecord, timelineEvents) : null;
  // Receipt-only filings have no account inbox. Keep the pending notice on the unlocked tracker.
  const pendingRequest = activeRecord && (!ENABLE_BACKEND_API || ticket?.owner) &&
    activeRecord.status !== 'Resolved' && activeRecord.status !== 'Closed'
    ? infoRequestsFor(activeRecord).find(note => !note.replyId) : undefined;

  return (
    <main
      id="main-content"
      className="w-full max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-10 xl:px-12 py-5 sm:py-8 space-y-5 sm:space-y-6 flex-1"
    >
      {lookupError && <p role="alert">{lookupError}</p>}
      {ticket?.owner && activeRecord && !!activeRecord.follow_up?.length && (
        <section className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-3">
          <p className="text-sm">{activeRecord.policy_version} · Your report is filed. Please complete these details.</p>
          <PolicyQuestions questions={activeRecord.follow_up} answers={policyAnswers} onChange={setPolicyAnswers} />
          {policyError && <p role="alert">{policyError}</p>}
          <button className="rounded-lg bg-slate-900 px-4 py-2 text-sm text-white" onClick={async () => {
            try {
              const { landmark, ...answers } = policyAnswers;
              const result = await api<{ grievance: HistoryCaseRow }>('grievances/action', {
                id: activeRecord.grievance_id, action: 'CITIZEN_POLICY_REPLY', answers, landmark,
              });
              setTicket({ ...ticket, owner: true, grievance: result.grievance });
              setPolicyAnswers({});
            } catch (error) { setPolicyError(error instanceof Error ? error.message : 'Please retry.'); }
          }}>Save answers</button>
        </section>
      )}
      {pendingRequest && (
        <div role="status" className="rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm font-semibold text-orange-900">
          <a href={'#info-' + pendingRequest.id} className="underline underline-offset-4">
            {notificationText(language, 'REQUEST_INFO')} →
          </a>
        </div>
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
              : 'lg:col-span-12 max-w-xl mx-auto w-full'
          } space-y-6`}
        >
          <TrackerStatusPanel
            anonymousLabel={ticket?.anonymous ? tracker.anonymousBadge : undefined}
            onAccessChange={() => {
              setTicket(null);
              setIsLoading(true);
              setStoreVersion(v => v + 1);
            }}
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
            owner={!ENABLE_BACKEND_API || !!ticket?.owner}
            onConfirmClosure={handleConfirmClosure}
            onReopenTicket={handleReopenTicket}
            onReportTicket={handleReportTicket}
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
                  {(!ENABLE_BACKEND_API || ticket?.owner) && (
                    <InfoRequests row={activeRecord} onReply={updated => {
                      if (ENABLE_BACKEND_API && ticket?.owner) setTicket({ ...ticket, grievance: updated });
                      setStoreVersion(v => v + 1);
                    }} />
                  )}
                  {ENABLE_BACKEND_API && ticket?.owner && activeRecord.resolution_photos?.length ? (
                    <section
                      aria-labelledby="resolution-photos-heading"
                      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
                    >
                      <div>
                        <h2 id="resolution-photos-heading" className="text-base font-extrabold text-[#0B2545]">
                          Resolution photos
                        </h2>
                        <p className="mt-1 text-sm text-slate-600">
                          Field photos attached by the officer. Select a photo to open or download it in its original format.
                        </p>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {activeRecord.resolution_photos.map(photo => {
                          const photoUrl = `/api/track/photo?id=${encodeURIComponent(photo.id)}`;
                          return (
                            <a
                              key={photo.id}
                              href={photoUrl}
                              download={photo.name}
                              className="group overflow-hidden rounded-xl border border-slate-200 bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B2545]"
                            >
                              <img
                                src={photoUrl}
                                alt={`Officer resolution photo ${photo.name}`}
                                loading="lazy"
                                className="h-52 w-full object-contain bg-slate-100"
                              />
                              <span className="block truncate px-3 py-2 text-sm font-semibold text-[#0B2545] group-hover:underline">
                                {photo.name}
                              </span>
                            </a>
                          );
                        })}
                      </div>
                    </section>
                  ) : null}
                  {(!ENABLE_BACKEND_API || ticket?.owner) && <TrackerFeedbackCard
                    key={`${activeRecord.grievance_id}-${activeRecord.status}`}
                    record={activeRecord}
                    language={language}
                    extra={extra}
                    onSubmitFeedback={handleSubmitFeedback}
                  />}

                  <TrackerTimeline
                    events={timelineEvents}
                    metrics={metrics}
                    language={language}
                    extra={extra}
                    grievanceId={activeRecord.grievance_id}
                    primaryDepartment={localizedDepartment}
                    parallelBranches={activeRecord.parallel_branches}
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
          className="border-t border-slate-200 pt-4 sm:pt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 text-xs"
        >
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap">
            Demo Cases:
          </span>
          <div className="flex flex-wrap items-center gap-x-4 sm:gap-x-5 gap-y-1.5">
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
                    {getLocalizedStatus(item.status)}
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
