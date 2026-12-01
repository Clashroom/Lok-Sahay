import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  BuildingOffice2Icon,
  CalendarDaysIcon,
  InformationCircleIcon,
  XCircleIcon,
} from '@heroicons/react/24/outline';
import TopGovBar from '../components/common/TopGovBar';
import MainNavbar from '../components/common/MainNavbar';
import BottomFooterStrip from '../components/common/BottomFooterStrip';
import { useApp, type Language } from '../context/AppContext';
import { TRACKER_SETTINGS } from '../config/trackerConfig';
import {
  getAllGrievances,
  getLocalizedDept,
  getLocalizedTime,
} from '../services/grievanceStore';
import {
  getCaseById,
  getCategoryById,
  getDemoScenarioIds,
  getDepartmentById,
  getIncidentById,
  submitCitizenClosure,
} from '../services/dataRepo';
import { addDaysToIso, diffDaysFromToday } from '../services/demoClock';
import type {
  CaseStatus,
  CaseTimelineEvent,
  HistoryCaseRow,
  PriorityLevel,
} from '../types/domain';
import {
  AlertTriangleGovIcon,
  ArrowLeftGovIcon,
  CheckCircleGovIcon,
  ClockGovIcon,
  DocumentGovIcon,
  MapPinGovIcon,
  PencilEditGovIcon,
  RefreshGovIcon,
  SearchGovIcon,
  ShieldGovIcon,
  TagGovIcon,
  UserGovIcon,
} from '../components/icons/GovIcons';

interface TrackerI18nExtras {
  submittedStatus: string;
  dueDateLabel: string;
  demoSlaTag: string;
  demoSlaHint: string;
  daysTotalUnit: string;
  daysLeftSuffix: string;
  overduePrefix: string;
  dueTodayLabel: string;
  roleLabel: string;
  portalNotificationNote: string;
  protectedTitle: string;
  protectedDesc: string;
  protectedLocationHidden: string;
  clusterBanner: (otherCount: number) => string;
  syntheticNote: string;
  sessionNote: string;
  stepReceivedTitle: string;
  stepReceivedDetail: string;
  stepAssignedTitle: string;
  stepAssignedDetail: (dept: string, role: string) => string;
  stepInProgressTitle: string;
  stepInProgressDetail: string;
  stepResolvedTitle: string;
  stepResolvedDetailFallback: string;
  stepPendingClosureTitle: string;
  stepPendingClosureDetail: string;
  stepAwaitingCitizenTitle: string;
  stepAwaitingCitizenDetail: string;
  stepClosedTitle: string;
  stepReopenedTitle: string;
}

const TRACKER_EXTRAS: Record<Language, TrackerI18nExtras> = {
  en: {
    submittedStatus: 'Submitted',
    dueDateLabel: 'Target Due Date',
    demoSlaTag: 'Demo SLA',
    demoSlaHint:
      'Demo SLA shows an estimated resolution window using simulated local portal dates.',
    daysTotalUnit: 'd target',
    daysLeftSuffix: 'd remaining',
    overduePrefix: 'Overdue by',
    dueTodayLabel: 'Due today',
    roleLabel: 'Responsible Role',
    portalNotificationNote: 'Update sent through the portal',
    protectedTitle: 'Protected Filing (Identity Hidden)',
    protectedDesc:
      'Opened via tracking code only. Complainant identity, phone number, and personal landmarks are shielded.',
    protectedLocationHidden: 'Specific landmark protected for privacy',
    clusterBanner: (otherCount: number) =>
      `Your report is linked with ${otherCount} other ${
        otherCount === 1 ? 'report' : 'reports'
      } about the same issue.`,
    syntheticNote: 'Synthetic demo record',
    sessionNote: 'Citizen session ticket',
    stepReceivedTitle: 'Grievance Received & Registered',
    stepReceivedDetail: 'Logged in Lok Sahay citizen portal and routed for departmental triage.',
    stepAssignedTitle: 'Assigned to Department',
    stepAssignedDetail: (dept, role) => `Routed to ${dept} • Role: ${role}`,
    stepInProgressTitle: 'Department Review & Field Action In Progress',
    stepInProgressDetail: 'Assigned team is inspecting and executing field redressal.',
    stepResolvedTitle: 'Field Resolution Logged by Officer',
    stepResolvedDetailFallback: 'Department marked field action complete.',
    stepPendingClosureTitle: 'Closure & Citizen Confirmation',
    stepPendingClosureDetail:
      'Pending field resolution • Citizen confirmation gate unlocks after department marks Resolved.',
    stepAwaitingCitizenTitle: 'Awaiting Citizen Closure Confirmation',
    stepAwaitingCitizenDetail:
      'Please confirm below whether the issue was resolved satisfactorily.',
    stepClosedTitle: 'Closed by Citizen Confirmation',
    stepReopenedTitle: 'Reopened & Escalated to Executive Engineer',
  },
  hi: {
    submittedStatus: 'दर्ज',
    dueDateLabel: 'लक्ष्य नियत तिथि',
    demoSlaTag: 'डेमो SLA',
    demoSlaHint:
      'डेमो SLA सिम्युलेटेड पोर्टल तिथियों के आधार पर अनुमानित समाधान समयसीमा दर्शाता है।',
    daysTotalUnit: 'दिन लक्ष्य',
    daysLeftSuffix: 'दिन शेष',
    overduePrefix: 'समयसीमा से अधिक:',
    dueTodayLabel: 'आज नियत',
    roleLabel: 'जिम्मेदार पद',
    portalNotificationNote: 'पोर्टल के माध्यम से सूचना भेजी गई',
    protectedTitle: 'संरक्षित शिकायत (पहचान गोपनीय)',
    protectedDesc:
      'केवल ट्रैकिंग कोड द्वारा खोली गई। शिकायतकर्ता की पहचान, मोबाइल नंबर और निजी विवरण सुरक्षित रखे गए हैं।',
    protectedLocationHidden: 'गोपनीयता हेतु सटीक स्थल चिह्न छिपाया गया है',
    clusterBanner: (otherCount: number) =>
      `आपकी शिकायत इसी समस्या से जुड़ी ${otherCount} अन्य शिकायतों के साथ संबद्ध है।`,
    syntheticNote: 'सिंथेटिक डेमो रिकॉर्ड',
    sessionNote: 'नागरिक सत्र टिकट',
    stepReceivedTitle: 'शिकायत प्राप्त एवं पंजीकृत',
    stepReceivedDetail: 'लोक सहाय पोर्टल पर दर्ज की गई और विभागीय वर्गीकरण हेतु भेजी गई।',
    stepAssignedTitle: 'संबंधित विभाग को आवंटित',
    stepAssignedDetail: (dept, role) => `${dept} को सौंपा गया • पद: ${role}`,
    stepInProgressTitle: 'विभागीय समीक्षा एवं क्षेत्रीय कार्रवाई प्रगति पर',
    stepInProgressDetail: 'नामित दल स्थल निरीक्षण और निवारण कार्य कर रहा है।',
    stepResolvedTitle: 'अधिकारी द्वारा समाधान दर्ज',
    stepResolvedDetailFallback: 'विभाग ने क्षेत्रीय कार्य पूर्ण होने की सूचना दर्ज की है।',
    stepPendingClosureTitle: 'निवारण एवं नागरिक पुष्टि',
    stepPendingClosureDetail:
      'विभागीय कार्य पूर्ण होने की प्रतीक्षा • समाधान चिह्नित होने के बाद पुष्टि विकल्प सक्रिय होगा।',
    stepAwaitingCitizenTitle: 'नागरिक समापन पुष्टि की प्रतीक्षा',
    stepAwaitingCitizenDetail: 'कृपया नीचे पुष्टि करें कि क्या समस्या का संतोषजनक समाधान हो गया है।',
    stepClosedTitle: 'नागरिक पुष्टि के बाद शिकायत बंद',
    stepReopenedTitle: 'शिकायत पुनः खोली गई एवं कार्यपालन यंत्री को अग्रेषित',
  },
  mr: {
    submittedStatus: 'दाखल',
    dueDateLabel: 'नियोजित अंतिम दिनांक',
    demoSlaTag: 'डेमो SLA',
    demoSlaHint:
      'डेमो SLA सिम्युलेटेड पोर्टल दिनांकावर आधारित अंदाजे निवारण मुदत दर्शवतो.',
    daysTotalUnit: 'दिवस लक्ष्य',
    daysLeftSuffix: 'दिवस शिल्लक',
    overduePrefix: 'मुदतीपेक्षा जास्त:',
    dueTodayLabel: 'आज अंतिम दिनांक',
    roleLabel: 'जबाबदार पद',
    portalNotificationNote: 'पोर्टलद्वारे अद्यतन पाठवले गेले',
    protectedTitle: 'संरक्षित तक्रार (ओळख गोपनीय)',
    protectedDesc:
      'केवळ ट्रॅकिंग कोडद्वारे उघडलेली. तक्रारदाराची ओळख, संपर्क व वैयक्तिक तपशील पूर्णपणे गोपनीय ठेवले आहेत.',
    protectedLocationHidden: 'गोपनीयतेसाठी नेमके ठिकाण लपवले आहे',
    clusterBanner: (otherCount: number) =>
      `तुमची तक्रार याच समस्येशी संबंधित इतर ${otherCount} तक्रारींशी जोडलेली आहे.`,
    syntheticNote: 'सिंथेटिक डेमो नोंद',
    sessionNote: 'नागरिक सत्र तिकीट',
    stepReceivedTitle: 'तक्रार प्राप्त व नोंदणीकृत',
    stepReceivedDetail: 'लोक सहाय पोर्टलवर नोंदवली व विभागीय वर्गवारीसाठी पाठवली.',
    stepAssignedTitle: 'संबंधित विभागाकडे नियुक्त',
    stepAssignedDetail: (dept, role) => `${dept} कडे सोपवले • पद: ${role}`,
    stepInProgressTitle: 'विभागीय तपासणी व क्षेत्रीय कार्यवाही सुरू',
    stepInProgressDetail: 'नियुक्त पथक प्रत्यक्ष तपासणी व निवारण काम करत आहे.',
    stepResolvedTitle: 'अधिकाऱ्याकडून निवारण नोंद पूर्ण',
    stepResolvedDetailFallback: 'विभागाने क्षेत्रीय काम पूर्ण झाल्याची नोंद केली आहे.',
    stepPendingClosureTitle: 'निवारण व नागरिक पडताळणी',
    stepPendingClosureDetail:
      'विभागीय कार्यवाही प्रलंबित • काम पूर्ण झाल्यावर नागरिक पडताळणी सुरू होईल.',
    stepAwaitingCitizenTitle: 'नागरिक समाप्ती पुष्टीची प्रतीक्षा',
    stepAwaitingCitizenDetail: 'तुमच्या तक्रारीचे समाधानकारक निवारण झाले का याची खाली खात्री करा.',
    stepClosedTitle: 'नागरिकांच्या संमतीने तक्रार बंद',
    stepReopenedTitle: 'तक्रार पुन्हा सुरू व कार्यकारी अभियंत्यांकडे वर्ग',
  },
};

function getStatusBadgeClasses(status: CaseStatus): string {
  switch (status) {
    case 'Closed':
    case 'Resolved':
      return 'bg-emerald-50 text-emerald-900 border-emerald-300';
    case 'Reopened':
      return 'bg-rose-50 text-rose-900 border-rose-300';
    case 'In Progress':
      return 'bg-amber-50 text-amber-900 border-amber-300';
    case 'Submitted':
    case 'Assigned':
    case 'Received':
    default:
      return 'bg-blue-50 text-[#0B2545] border-blue-300';
  }
}

function getUrgencyBadgeClasses(priority: PriorityLevel): string {
  switch (priority) {
    case 'CRITICAL':
      return 'bg-rose-50 text-rose-900 border-rose-300';
    case 'HIGH':
      return 'bg-orange-50 text-[#9A3412] border-orange-300';
    case 'MEDIUM':
      return 'bg-amber-50 text-amber-900 border-amber-300';
    case 'LOW':
    default:
      return 'bg-slate-100 text-slate-800 border-slate-300';
  }
}

function renderStatusIcon(status: CaseStatus) {
  switch (status) {
    case 'Closed':
    case 'Resolved':
      return <CheckCircleGovIcon className="w-4 h-4 text-emerald-700 shrink-0" />;
    case 'Reopened':
      return <RefreshGovIcon className="w-4 h-4 text-rose-700 shrink-0" />;
    case 'In Progress':
    case 'Assigned':
    case 'Received':
    case 'Submitted':
    default:
      return <ClockGovIcon className="w-4 h-4 text-amber-700 shrink-0" />;
  }
}

function priorityToUrgencyKey(priority: PriorityLevel): 'Low' | 'Medium' | 'High' | 'Critical' {
  switch (priority) {
    case 'CRITICAL':
      return 'Critical';
    case 'HIGH':
      return 'High';
    case 'MEDIUM':
      return 'Medium';
    case 'LOW':
    default:
      return 'Low';
  }
}

function buildTrackerTimeline(
  record: HistoryCaseRow,
  deptName: string,
  roleName: string,
  extra: TrackerI18nExtras
): CaseTimelineEvent[] {
  if (
    record.data_origin === 'CITIZEN_SESSION_SUBMISSION' &&
    record.timeline_events &&
    record.timeline_events.length > 0
  ) {
    return record.timeline_events.map((evt, idx) => ({
      ...evt,
      channelNote:
        evt.channelNote ??
        (idx === 0 || evt.status === 'completed' ? extra.portalNotificationNote : undefined),
    }));
  }

  const baseEvents: CaseTimelineEvent[] = [];
  const isPostAssign =
    record.status === 'In Progress' ||
    record.status === 'Resolved' ||
    record.status === 'Closed' ||
    record.status === 'Reopened';
  const isPostProgress =
    record.status === 'Resolved' ||
    record.status === 'Closed' ||
    record.status === 'Reopened';

  baseEvents.push({
    id: 'base-received',
    timestamp: record.submission_date,
    actor: 'Lok Sahay Portal',
    title: extra.stepReceivedTitle,
    detail: extra.stepReceivedDetail,
    status: 'completed',
    channelNote: extra.portalNotificationNote,
  });

  baseEvents.push({
    id: 'base-assigned',
    timestamp: record.submission_date,
    actor: deptName,
    title: extra.stepAssignedTitle,
    detail: extra.stepAssignedDetail(deptName, roleName),
    status: record.status === 'Submitted' || record.status === 'Received' ? 'active' : 'completed',
    channelNote:
      record.status === 'Submitted' || record.status === 'Received'
        ? undefined
        : extra.portalNotificationNote,
  });

  baseEvents.push({
    id: 'base-progress',
    timestamp: isPostProgress ? record.resolution_date ?? record.submission_date : record.submission_date,
    actor: roleName,
    title: extra.stepInProgressTitle,
    detail: extra.stepInProgressDetail,
    status: isPostProgress ? 'completed' : isPostAssign ? 'active' : 'pending',
  });

  if (record.status === 'Resolved') {
    baseEvents.push({
      id: 'base-resolved',
      timestamp: record.resolution_date ?? record.submission_date,
      actor: 'HUMAN_OFFICER',
      title: extra.stepResolvedTitle,
      detail: record.resolution_text || extra.stepResolvedDetailFallback,
      status: 'completed',
      channelNote: extra.portalNotificationNote,
    });
    baseEvents.push({
      id: 'base-awaiting-citizen',
      timestamp: 'Action Required',
      actor: 'Citizen Confirmation Gate',
      title: extra.stepAwaitingCitizenTitle,
      detail: extra.stepAwaitingCitizenDetail,
      status: 'active',
    });
  } else if (record.status === 'Closed') {
    baseEvents.push({
      id: 'base-resolved',
      timestamp: record.resolution_date ?? record.submission_date,
      actor: 'HUMAN_OFFICER',
      title: extra.stepResolvedTitle,
      detail: record.resolution_text || extra.stepResolvedDetailFallback,
      status: 'completed',
    });
    if (!record.timeline_events?.some((e) => e.id.startsWith('evt-closure'))) {
      baseEvents.push({
        id: 'base-closed',
        timestamp: record.closure_feedback?.timestamp ?? record.resolution_date ?? record.submission_date,
        actor: 'CITIZEN_CONFIRMED',
        title: extra.stepClosedTitle,
        detail: record.closure_feedback?.comment || extra.stepAwaitingCitizenDetail,
        status: 'completed',
        channelNote: extra.portalNotificationNote,
      });
    }
  } else if (record.status === 'Reopened') {
    if (!record.timeline_events?.some((e) => e.id.startsWith('evt-closure'))) {
      baseEvents.push({
        id: 'base-reopened',
        timestamp: record.closure_feedback?.timestamp ?? record.submission_date,
        actor: 'CITIZEN_CONFIRMED',
        title: extra.stepReopenedTitle,
        detail: record.closure_feedback?.comment || extra.stepInProgressDetail,
        status: 'active',
        channelNote: extra.portalNotificationNote,
      });
    }
  } else {
    baseEvents.push({
      id: 'base-pending-closure',
      timestamp: 'Pending',
      actor: 'Citizen Confirmation Gate',
      title: extra.stepPendingClosureTitle,
      detail: extra.stepPendingClosureDetail,
      status: 'pending',
    });
  }

  const extraEvents = (record.timeline_events ?? []).filter(
    (evt) => !baseEvents.some((base) => base.id === evt.id)
  );

  return [...baseEvents, ...extraEvents];
}

function TrackerContent({
  queryParamId,
  onNavigateTicket,
  onResetTicket,
}: {
  queryParamId: string | null;
  onNavigateTicket: (ticketId: string) => void;
  onResetTicket: () => void;
}) {
  const { language, t } = useApp();
  const { tracker } = t;
  const extra = TRACKER_EXTRAS[language];

  const trimmedQueryParam = queryParamId !== null ? queryParamId.trim() : null;
  const isEmptyQueryParam = trimmedQueryParam === '';

  const [searchInput, setSearchInput] = useState<string>(
    trimmedQueryParam !== null ? trimmedQueryParam : TRACKER_SETTINGS.defaultShowcaseId
  );
  const [emptySubmitted, setEmptySubmitted] = useState<boolean>(isEmptyQueryParam);
  const [closureComment, setClosureComment] = useState<string>('');
  const [storeVersion, setStoreVersion] = useState<number>(0);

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
      const upper = rec.id.toUpperCase();
      if (seen.has(upper)) continue;
      const found = getCaseById(upper);
      if (found) {
        seen.add(upper);
        list.push(found);
      }
      if (list.length >= TRACKER_SETTINGS.maxRecentChips) break;
    }

    const demoOrder = [
      demoIds.routine,
      demoIds.resolved,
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

    return list;
  }, [storeVersion]);

  const activeRecord = useMemo<HistoryCaseRow | null>(() => {
    void storeVersion;
    if (emptySubmitted) {
      return null;
    }
    if (trimmedQueryParam !== null) {
      if (!trimmedQueryParam) {
        return null;
      }
      return getCaseById(trimmedQueryParam);
    }
    return getCaseById(TRACKER_SETTINGS.defaultShowcaseId) ?? quickChips[0] ?? null;
  }, [emptySubmitted, trimmedQueryParam, quickChips, storeVersion]);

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

  const handleSearchSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = searchInput.trim();

    if (!trimmed) {
      setEmptySubmitted(true);
      return;
    }

    const normalized = trimmed.toUpperCase();
    setEmptySubmitted(false);
    setSearchInput(normalized);
    setStoreVersion((v) => v + 1);
    onNavigateTicket(normalized);
  };

  const handleResetToSample = () => {
    setEmptySubmitted(false);
    setClosureComment('');
    setSearchInput(TRACKER_SETTINGS.defaultShowcaseId);
    setStoreVersion((v) => v + 1);
    onResetTicket();
  };

  const handleSelectChip = (ticketId: string) => {
    setEmptySubmitted(false);
    setClosureComment('');
    setSearchInput(ticketId);
    setStoreVersion((v) => v + 1);
    onNavigateTicket(ticketId);
  };

  const handleClosureDecision = (resolved: boolean) => {
    if (!activeRecord) return;
    const updated = submitCitizenClosure(activeRecord.grievance_id, resolved, closureComment);
    if (updated) {
      setStoreVersion((v) => v + 1);
      setClosureComment('');
    }
  };

  const getLocalizedStatus = (status: CaseStatus): string => {
    if (status === 'Submitted') {
      return extra.submittedStatus;
    }
    return tracker.statuses[status] ?? status;
  };

  const getLocalizedStepTitle = (step: CaseTimelineEvent): string => {
    if (language === 'hi') return step.titleHi || step.title;
    if (language === 'mr') return step.titleMr || step.title;
    return step.title;
  };

  const getLocalizedStepDetail = (step: CaseTimelineEvent): string => {
    if (language === 'hi') return step.detailHi || step.detail;
    if (language === 'mr') return step.detailMr || step.detail;
    return step.detail;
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

  const defaultAssigneeRole = categoryRow?.default_assignee || activeRecord?.assigned_officer || localizedDepartment;

  const localizedUrgency = activeRecord
    ? t.intake.urgencyOptions[priorityToUrgencyKey(activeRecord.priority)]?.label ||
      activeRecord.priority
    : '';

  const dueDateIso = activeRecord
    ? addDaysToIso(activeRecord.submission_date, activeRecord.sla_days)
    : '';
  const daysRemaining = dueDateIso ? -diffDaysFromToday(dueDateIso) : 0;

  const slaSummaryText = activeRecord
    ? daysRemaining > 0
      ? `${activeRecord.sla_days}${extra.daysTotalUnit} • ${daysRemaining}${extra.daysLeftSuffix}`
      : daysRemaining === 0
      ? `${activeRecord.sla_days}${extra.daysTotalUnit} • ${extra.dueTodayLabel}`
      : `${activeRecord.sla_days}${extra.daysTotalUnit} • ${extra.overduePrefix} ${Math.abs(
          daysRemaining
        )}d`
    : '';

  const timelineEvents = activeRecord
    ? buildTrackerTimeline(activeRecord, localizedDepartment, defaultAssigneeRole, extra)
    : [];

  return (
    <main
      id="main-content"
      className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 flex-1"
    >
      {/* Breadcrumb & Page Header Bar */}
      <section className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="space-y-1.5 min-w-0">
          <nav aria-label={t.common.home} className="flex flex-wrap items-center gap-2 text-xs">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 min-h-[44px] pr-2 font-semibold text-slate-700 hover:text-[#0B2545] transition-colors"
            >
              <ArrowLeftGovIcon className="w-4 h-4 shrink-0" />
              <span>{t.common.home}</span>
            </Link>
            <span className="text-slate-600" aria-hidden="true">/</span>
            <span className="font-semibold text-[#C2410C]">{tracker.badge}</span>
          </nav>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B2545] tracking-tight">
            {tracker.title}
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl leading-relaxed">
            {tracker.subtitle}
          </p>
        </div>

        <Link
          to="/intake"
          className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B2545] hover:bg-[#16355C] text-white text-sm font-bold transition-colors shadow-xs shrink-0"
        >
          <PencilEditGovIcon className="w-4 h-4 shrink-0" />
          <span>{tracker.fileNewBtn.replace(/^\+\s*/, '')}</span>
        </Link>
      </section>

      {/* Ticket Search & Quick Selector Card */}
      <section
        aria-label={tracker.searchBtn}
        className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4"
      >
        <form
          onSubmit={handleSearchSubmit}
          noValidate
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
        >
          <div className="relative flex-1 min-w-0">
            <label htmlFor="ticket-search-input" className="sr-only">
              {tracker.searchPlaceholder}
            </label>
            <SearchGovIcon
              className="w-4 h-4 text-slate-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              id="ticket-search-input"
              type="text"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
              }}
              placeholder={tracker.searchPlaceholder}
              aria-invalid={Boolean(emptySubmitted || notFoundQuery)}
              className={`w-full min-h-[44px] pl-10 pr-4 py-2.5 bg-slate-50 border rounded-xl text-sm font-mono font-bold tabular-nums text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 transition-colors ${
                emptySubmitted
                  ? 'border-rose-500 focus:ring-rose-500/30 bg-rose-50/30'
                  : 'border-slate-300 focus:ring-[#0B2545]'
              }`}
            />
          </div>

          <button
            type="submit"
            className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-xl bg-[#0B2545] hover:bg-[#16355C] text-white text-sm font-bold transition-colors shadow-xs shrink-0 cursor-pointer"
          >
            {tracker.searchBtn}
          </button>
        </form>

        {/* Validation Error Banner for Empty Search */}
        {emptySubmitted && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 text-xs sm:text-sm font-medium"
          >
            <AlertTriangleGovIcon className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
            <span>{tracker.emptySearchError}</span>
          </div>
        )}

        {/* Clickable Recent & Demo Ticket Chips (<= 3 per Working Memory limit) */}
        {quickChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
              {tracker.recentTicketsLabel}:
            </span>
            {quickChips.map((item) => {
              const isSelected = activeRecord?.grievance_id === item.grievance_id;
              return (
                <button
                  key={item.grievance_id}
                  type="button"
                  onClick={() => handleSelectChip(item.grievance_id)}
                  className={`min-h-[44px] inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-mono font-bold tabular-nums border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#0B2545] text-white border-[#0B2545]'
                      : 'bg-slate-50 text-slate-800 border-slate-300 hover:border-[#0B2545] hover:text-[#0B2545]'
                  }`}
                >
                  <span>{item.grievance_id}</span>
                  <span
                    className={`text-xs font-sans font-semibold px-2 py-0.5 rounded-md ${
                      isSelected
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200/80 text-slate-700'
                    }`}
                  >
                    {getLocalizedStatus(item.status)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Empty / Not-Found State */}
      {!activeRecord && (
        <section
          role="alert"
          className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 sm:p-10 text-center space-y-5"
        >
          <div className="mx-auto w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center">
            <XCircleIcon className="w-7 h-7" />
          </div>

          <div className="space-y-2 max-w-lg mx-auto">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0B2545]">
              {tracker.notFoundTitle}
            </h2>
            {notFoundQuery && (
              <p className="inline-block px-3 py-1 rounded-lg bg-slate-100 border border-slate-300 font-mono text-xs font-bold tabular-nums text-slate-800">
                {notFoundQuery}
              </p>
            )}
            <p className="text-sm text-slate-600 leading-relaxed">
              {emptySubmitted ? tracker.emptySearchError : tracker.notFoundDesc}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleResetToSample}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B2545] hover:bg-[#16355C] text-white text-sm font-bold transition-colors cursor-pointer"
            >
              <RefreshGovIcon className="w-4 h-4 shrink-0" />
              <span>{tracker.resetSearchBtn}</span>
            </button>
            <Link
              to="/intake"
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-sm font-bold transition-colors"
            >
              <PencilEditGovIcon className="w-4 h-4 shrink-0" />
              <span>{tracker.fileNewBtn.replace(/^\+\s*/, '')}</span>
            </Link>
          </div>
        </section>
      )}

      {/* Active Ticket Details, Cluster Notice, Timeline & Citizen Closure Gate (Flat Single-Card Surface) */}
      {activeRecord && (
        <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden divide-y divide-slate-200">
          {/* Band 1: Ticket Reference, Category, Status, Priority & Demo SLA */}
          <div className="p-4 sm:p-6 flex flex-col md:flex-row md:items-start md:justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                  {tracker.referenceLabel}
                </span>
                {isProtected && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#0B2545] text-white">
                    <ShieldGovIcon className="w-3.5 h-3.5 text-amber-300" />
                    <span>{tracker.anonymousBadge}</span>
                  </span>
                )}
                <span className="text-xs font-medium text-slate-600">
                  •{' '}
                  {activeRecord.data_origin === 'CITIZEN_SESSION_SUBMISSION'
                    ? extra.sessionNote
                    : extra.syntheticNote}
                </span>
              </div>

              <h2 className="text-xl sm:text-2xl font-mono font-black tabular-nums text-[#0B2545] break-all">
                {activeRecord.grievance_id}
              </h2>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs sm:text-sm text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <TagGovIcon className="w-4 h-4 text-[#C2410C] shrink-0" />
                  <span>
                    {tracker.categoryLabel}:{' '}
                    <strong className="text-slate-900">
                      {activeRecord.category} — {activeRecord.subcategory}
                    </strong>
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDaysIcon className="w-4 h-4 text-slate-600 shrink-0" />
                  <span>
                    {tracker.filedOnLabel}:{' '}
                    <strong className="text-slate-900 font-mono tabular-nums">
                      {getLocalizedTime(activeRecord.submission_date, language)}
                    </strong>
                  </span>
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold border inline-flex items-center gap-1.5 ${getStatusBadgeClasses(
                  activeRecord.status
                )}`}
              >
                {renderStatusIcon(activeRecord.status)}
                <span>{getLocalizedStatus(activeRecord.status)}</span>
              </span>

              <span
                className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${getUrgencyBadgeClasses(
                  activeRecord.priority
                )}`}
              >
                {tracker.urgencyLabel}: {localizedUrgency}
              </span>

              <span
                title={extra.demoSlaHint}
                className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold tabular-nums border ${
                  daysRemaining < 0 &&
                  activeRecord.status !== 'Resolved' &&
                  activeRecord.status !== 'Closed'
                    ? 'bg-rose-50 text-rose-900 border-rose-300'
                    : 'bg-emerald-50 text-emerald-900 border-emerald-300'
                }`}
              >
                {extra.dueDateLabel}: {dueDateIso} ({extra.demoSlaTag})
              </span>
            </div>
          </div>

          {/* Optional Protected Identity Notice (when identity_hiding is active) */}
          {hideIdentityDetails && (
            <div className="px-4 sm:px-6 py-3.5 bg-slate-50 flex items-start gap-2.5">
              <ShieldGovIcon className="w-4 h-4 text-[#C2410C] shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm text-slate-800">
                <strong className="text-[#0B2545]">{extra.protectedTitle}:</strong>{' '}
                {extra.protectedDesc}
              </div>
            </div>
          )}

          {/* Optional Incident Cluster Notice (Privacy-Safe Count Only) */}
          {otherClusterCount > 0 && (
            <div
              role="status"
              className="px-4 sm:px-6 py-3.5 bg-blue-50/70 flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-[#0B2545]"
            >
              <InformationCircleIcon className="w-5 h-5 text-[#0B2545] shrink-0" />
              <span className="tabular-nums">{extra.clusterBanner(otherClusterCount)}</span>
            </div>
          )}

          {/* Band 2: Flat Location & Assigned Department / Role Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200 bg-slate-50/50">
            <div className="p-4 sm:px-6 space-y-1">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <MapPinGovIcon className="w-4 h-4 text-[#C2410C] shrink-0" />
                <span>{tracker.locationLabel}</span>
              </span>
              <p className="text-sm font-semibold text-slate-900">
                {activeRecord.broad_location_taluka} • {activeRecord.broad_location_locality}
              </p>
              {hideIdentityDetails ? (
                <p className="text-xs sm:text-sm text-slate-600">
                  {extra.protectedLocationHidden}
                </p>
              ) : (
                activeRecord.landmark && (
                  <p className="text-xs sm:text-sm text-slate-600">{activeRecord.landmark}</p>
                )
              )}
              <p className="text-xs font-mono tabular-nums text-slate-600 pt-0.5">
                {tracker.slaLabel}: {slaSummaryText} ({extra.demoSlaTag})
              </p>
              <p className="text-xs text-slate-600 leading-relaxed">
                {extra.demoSlaHint}
              </p>
            </div>

            <div className="p-4 sm:px-6 space-y-1">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <BuildingOffice2Icon className="w-4 h-4 text-[#0B2545] shrink-0" />
                <span>{tracker.departmentLabel}</span>
              </span>
              <p className="text-sm font-semibold text-slate-900">
                {localizedDepartment} ({activeRecord.department_id})
              </p>
              <p className="text-xs sm:text-sm text-slate-700 flex items-center gap-1.5">
                <UserGovIcon className="w-4 h-4 text-slate-600 shrink-0" />
                <span>
                  {extra.roleLabel}: <strong>{defaultAssigneeRole}</strong>
                </span>
              </p>
              {activeRecord.assigned_officer &&
                activeRecord.assigned_officer !== defaultAssigneeRole && (
                  <p className="text-xs text-slate-600">
                    {tracker.officerLabel}: {activeRecord.assigned_officer}
                  </p>
                )}
            </div>
          </div>

          {/* Band 3: Complaint Summary */}
          <div className="p-4 sm:p-6 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
              <DocumentGovIcon className="w-4 h-4 text-[#0B2545] shrink-0" />
              <span>{tracker.descriptionLabel}</span>
            </div>
            <p className="text-sm text-slate-800 leading-relaxed">
              {activeRecord.complaint_text}
            </p>
          </div>

          {/* Band 4: Resolution Progress Timeline */}
          <div className="p-4 sm:p-6 space-y-4">
            <h3 className="text-base font-bold text-[#0B2545]">{tracker.timelineTitle}</h3>

            <div className="relative pl-7 space-y-5 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
              {timelineEvents.map((step, index) => {
                const isCompleted = step.status === 'completed';
                const isActive = step.status === 'active';

                return (
                  <div key={step.id} className="relative flex items-start gap-3">
                    {isCompleted ? (
                      <div className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center -ml-7 ring-4 ring-white shrink-0 mt-0.5">
                        <CheckCircleGovIcon className="w-3.5 h-3.5 text-white" />
                      </div>
                    ) : isActive ? (
                      <div className="w-5 h-5 rounded-full bg-amber-600 text-white flex items-center justify-center -ml-7 ring-4 ring-white shrink-0 mt-0.5 animate-pulse">
                        <ClockGovIcon className="w-3.5 h-3.5 text-white" />
                      </div>
                    ) : (
                      <div
                        className="w-5 h-5 rounded-full bg-slate-100 border-2 border-slate-400 flex items-center justify-center -ml-7 ring-4 ring-white shrink-0 mt-0.5"
                        aria-hidden="true"
                      >
                        <span className="w-2 h-2 rounded-full bg-slate-500" />
                      </div>
                    )}

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                        <span
                          className={`text-sm font-bold ${
                            isActive
                              ? 'text-amber-900'
                              : isCompleted
                              ? 'text-slate-900'
                              : 'text-slate-600'
                          }`}
                        >
                          {index + 1}. {getLocalizedStepTitle(step)}
                        </span>
                        <span className="text-xs font-mono tabular-nums text-slate-600">
                          {getLocalizedTime(step.timestamp, language)}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                        {getLocalizedStepDetail(step)}
                      </p>
                      {step.channelNote && (
                        <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B2545] bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200">
                          <span>{step.channelNote}</span>
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Band 5: Status-Gated Citizen Closure Confirmation Gate */}
          <section
            aria-labelledby="closure-gate-heading"
            className={`p-4 sm:p-6 space-y-4 ${
              activeRecord.status === 'Resolved'
                ? 'bg-orange-50/70'
                : activeRecord.status === 'Closed'
                ? 'bg-emerald-50/70'
                : activeRecord.status === 'Reopened'
                ? 'bg-rose-50/70'
                : 'bg-slate-50/80'
            }`}
          >
            <h3
              id="closure-gate-heading"
              className="text-sm font-extrabold text-[#0B2545] uppercase tracking-wider"
            >
              {tracker.closureGate.title}
            </h3>

            {/* State A: Pending Field Resolution */}
            {(activeRecord.status === 'Submitted' ||
              activeRecord.status === 'Received' ||
              activeRecord.status === 'Assigned' ||
              activeRecord.status === 'In Progress') && (
              <div className="flex items-start gap-2.5">
                <ClockGovIcon className="w-5 h-5 text-[#0B2545] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-sm font-bold text-[#0B2545]">
                    {tracker.closureGate.closurePendingTitle}
                  </p>
                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                    {tracker.closureGate.closurePendingDesc}
                  </p>
                  <p className="text-xs font-semibold text-slate-600 pt-0.5">
                    {tracker.closureGate.closureStepPendingNote}
                  </p>
                </div>
              </div>
            )}

            {/* State B: Interactive Confirmation Controls (ONLY when status === 'Resolved') */}
            {activeRecord.status === 'Resolved' && (
              <div className="space-y-4">
                <div className="space-y-1">
                  <p className="text-sm sm:text-base font-bold text-slate-900">
                    {tracker.closureGate.promptQuestion}
                  </p>
                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                    {tracker.closureGate.promptHint}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="closure-comment-input"
                    className="block text-xs sm:text-sm font-bold text-slate-800"
                  >
                    {tracker.closureGate.commentLabel}
                  </label>
                  <input
                    id="closure-comment-input"
                    type="text"
                    value={closureComment}
                    onChange={(e) => setClosureComment(e.target.value)}
                    placeholder={tracker.closureGate.commentPlaceholder}
                    className="w-full min-h-[44px] px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                  />
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleClosureDecision(true)}
                    className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold transition-colors shadow-xs cursor-pointer"
                  >
                    <CheckCircleGovIcon className="w-4 h-4 shrink-0" />
                    <span>{tracker.closureGate.yesBtn}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleClosureDecision(false)}
                    className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-rose-50 border border-rose-400 text-rose-800 text-sm font-bold transition-colors shadow-xs cursor-pointer"
                  >
                    <RefreshGovIcon className="w-4 h-4 shrink-0" />
                    <span>{tracker.closureGate.noBtn}</span>
                  </button>
                </div>
              </div>
            )}

            {/* State C: Read-Only Outcome Banner when 'Closed' */}
            {activeRecord.status === 'Closed' && (
              <div role="status" className="text-emerald-950 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold">
                    <CheckCircleGovIcon className="w-5 h-5 text-emerald-700 shrink-0" />
                    <span>{tracker.closureGate.closedBannerTitle}</span>
                  </div>
                  {activeRecord.closure_feedback?.timestamp && (
                    <span className="text-xs font-mono tabular-nums text-emerald-900">
                      {getLocalizedTime(activeRecord.closure_feedback.timestamp, language)}
                    </span>
                  )}
                </div>
                <p className="text-xs sm:text-sm text-emerald-900 leading-relaxed">
                  {tracker.closureGate.closedBannerDesc}
                </p>
                {activeRecord.closure_feedback?.comment && (
                  <p className="text-xs sm:text-sm font-medium text-emerald-950 pt-1">
                    <strong>{tracker.closureGate.citizenCommentLabel}:</strong>{' '}
                    {activeRecord.closure_feedback.comment}
                  </p>
                )}
              </div>
            )}

            {/* State D: Read-Only Outcome Banner when 'Reopened' */}
            {activeRecord.status === 'Reopened' && (
              <div role="status" className="text-rose-950 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold">
                    <RefreshGovIcon className="w-5 h-5 text-rose-700 shrink-0" />
                    <span>{tracker.closureGate.reopenedBannerTitle}</span>
                  </div>
                  {activeRecord.closure_feedback?.timestamp && (
                    <span className="text-xs font-mono tabular-nums text-rose-900">
                      {getLocalizedTime(activeRecord.closure_feedback.timestamp, language)}
                    </span>
                  )}
                </div>
                <p className="text-xs sm:text-sm text-rose-900 leading-relaxed">
                  {tracker.closureGate.reopenedBannerDesc}
                </p>
                {activeRecord.closure_feedback?.comment && (
                  <p className="text-xs sm:text-sm font-medium text-rose-950 pt-1">
                    <strong>{tracker.closureGate.citizenCommentLabel}:</strong>{' '}
                    {activeRecord.closure_feedback.comment}
                  </p>
                )}
              </div>
            )}
          </section>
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
        onResetTicket={() => setSearchParams({})}
      />

      <BottomFooterStrip />
    </div>
  );
}
