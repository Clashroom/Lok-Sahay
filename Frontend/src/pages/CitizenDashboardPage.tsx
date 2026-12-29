import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FilePenLine,
  FileSearch,
  Lock,
  LogOut,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import CitizenLayout, { type CitizenSection } from '../components/layout/CitizenLayout';
import RequireRole from '../components/shared/RequireRole';
import StatusBadge from '../components/shared/StatusBadge';
import { CITIZEN_DASHBOARD_STRINGS } from '../components/citizen/citizenI18n';
import {
  buildTrackerTimeline,
  computeTrackerCaseMetrics,
  TRACKER_STRINGS,
} from '../components/tracker/trackerI18n';
import { useApp, type Language } from '../context/AppContext';
import { API_BASE_URL, ENABLE_BACKEND_API } from '../config/siteConfig';
import { LANDING_ROUTES } from '../config/landingConfig';
import { CIVIC_EASE, CIVIC_SPRING } from '../lib/motion';
import {
  CITIZEN_PREVIEW_ACCOUNTS,
  getSession,
  logout,
  subscribeSession,
} from '../services/authSession';
import {
  getCaseById,
  getCategoryById,
  getDemoScenarioIds,
  getDepartmentById,
  getHistoryCases,
  submitCitizenClosure,
  submitCitizenFeedback,
} from '../services/dataRepo';
import { getLocalizedDept, getLocalizedTime } from '../services/grievanceStore';
import {
  activateSavedUserDraft,
  deleteUserDraftEntry,
  listSavedUserDrafts,
  type SavedIntakeDraft,
} from '../hooks/useIntakeDraft';
import type { CaseStatus, HistoryCaseRow, UserSession } from '../types/domain';

type CitizenTab = 'all' | 'active' | 'needs_action' | 'closed';

const ACTIVE_STATUSES = new Set<CaseStatus>([
  'Submitted',
  'Received',
  'Assigned',
  'In Progress',
  'Reopened',
]);

const CLOSED_STATUSES = new Set<CaseStatus>(['Closed']);

const PRIORITY_STYLE: Record<string, string> = {
  CRITICAL: 'bg-red-50 text-red-800 border-red-200',
  HIGH: 'bg-orange-50 text-[#9A3412] border-orange-200',
  MEDIUM: 'bg-amber-50 text-amber-900 border-amber-200',
  LOW: 'bg-slate-100 text-slate-700 border-slate-200',
};

const SECTION_COPY: Record<
  Language,
  {
    profileTitle: string;
    profileSubtitle: string;
    verifiedBadge: string;
    accountDetails: string;
    addressLabel: string;
    roleLabel: string;
    citizenRoleValue: string;
    signOutBtn: string;
    needsActionTitle: string;
    needsActionSubtitle: string;
    needsActionEmptyTitle: string;
    needsActionEmptyDesc: string;
    viewAllBtn: string;
    draftsTitle: string;
    draftsSubtitle: string;
    draftsEmptyTitle: string;
    draftsEmptyDesc: string;
    resumeDraftBtn: string;
    deleteDraftLabel: string;
    privacyDraftNote: string;
    langTag: Record<Language, string>;
  }
> = {
  en: {
    profileTitle: 'Citizen Profile',
    profileSubtitle: 'Your verified civic identity details and quick workspace actions.',
    verifiedBadge: 'Verified Citizen Session',
    accountDetails: 'Identity & Contact Details',
    addressLabel: 'Ward / Address',
    roleLabel: 'Account Role',
    citizenRoleValue: 'Citizen',
    signOutBtn: 'Sign Out',
    needsActionTitle: 'Needs Action',
    needsActionSubtitle:
      'Resolved grievances awaiting your closure confirmation or reopen feedback.',
    needsActionEmptyTitle: 'Nothing awaits your action',
    needsActionEmptyDesc:
      'All resolved grievances have already been confirmed. Check My Grievances for active cases.',
    viewAllBtn: 'View My Grievances',
    draftsTitle: 'Saved Drafts',
    draftsSubtitle: 'Resume a masked grievance draft saved under your account.',
    draftsEmptyTitle: 'No saved drafts yet',
    draftsEmptyDesc:
      'Use "Save Draft" while filing a grievance to continue from here anytime.',
    resumeDraftBtn: 'Resume Draft',
    deleteDraftLabel: 'Delete draft',
    privacyDraftNote: 'Only non-sensitive, masked drafts are stored in this browser.',
    langTag: { en: 'EN', hi: 'हिन्दी', mr: 'मराठी' },
  },
  hi: {
    profileTitle: 'नागरिक प्रोफ़ाइल',
    profileSubtitle: 'आपकी सत्यापित नागरिक पहचान और त्वरित कार्य विकल्प।',
    verifiedBadge: 'सत्यापित नागरिक सत्र',
    accountDetails: 'पहचान व संपर्क विवरण',
    addressLabel: 'वार्ड / पता',
    roleLabel: 'खाता भूमिका',
    citizenRoleValue: 'नागरिक',
    signOutBtn: 'साइन आउट',
    needsActionTitle: 'कार्रवाई अपेक्षित',
    needsActionSubtitle: 'निवारित शिकायतें जो आपकी पुष्टि या पुनः खोलने की प्रतीक्षा में हैं।',
    needsActionEmptyTitle: 'कोई कार्रवाई लंबित नहीं है',
    needsActionEmptyDesc:
      'सभी निवारित शिकायतों की पुष्टि हो चुकी है। सक्रिय मामले देखने के लिए मेरी शिकायतें खोलें।',
    viewAllBtn: 'मेरी शिकायतें देखें',
    draftsTitle: 'सहेजे गए ड्राफ्ट',
    draftsSubtitle: 'अपने खाते में सहेजे गए मास्क्ड शिकायत ड्राफ्ट को यहीं से आगे बढ़ाएँ।',
    draftsEmptyTitle: 'अभी कोई सहेजा गया ड्राफ्ट नहीं है',
    draftsEmptyDesc: 'शिकायत भरते समय "ड्राफ्ट सहेजें" चुनें ताकि आप बाद में यहाँ से जारी रख सकें।',
    resumeDraftBtn: 'ड्राफ्ट जारी रखें',
    deleteDraftLabel: 'ड्राफ्ट हटाएँ',
    privacyDraftNote: 'इस ब्राउज़र में केवल सुरक्षित और मास्क्ड ड्राफ्ट सहेजे जाते हैं।',
    langTag: { en: 'EN', hi: 'हिन्दी', mr: 'मराठी' },
  },
  mr: {
    profileTitle: 'नागरिक प्रोफाइल',
    profileSubtitle: 'तुमची सत्यापित नागरी ओळख आणि जलद पर्याय.',
    verifiedBadge: 'सत्यापित नागरिक सत्र',
    accountDetails: 'ओळख व संपर्क तपशील',
    addressLabel: 'प्रभाग / पत्ता',
    roleLabel: 'खाते भूमिका',
    citizenRoleValue: 'नागरिक',
    signOutBtn: 'साइन आउट',
    needsActionTitle: 'कारवाई अपेक्षित',
    needsActionSubtitle: 'निकाली निघालेल्या तक्रारी ज्या तुमच्या खात्रीची वाट पाहत आहेत.',
    needsActionEmptyTitle: 'सध्या कोणतीही कारवाई प्रलंबित नाही',
    needsActionEmptyDesc:
      'सर्व निकाली तक्रारींची पुष्टी पूर्ण झाली आहे. सक्रिय तक्रारी पाहण्यासाठी माझ्या तक्रारी उघडा.',
    viewAllBtn: 'माझ्या तक्रारी पहा',
    draftsTitle: 'जतन केलेले मसुदे',
    draftsSubtitle: 'तुमच्या खात्यात जतन केलेला मास्क्ड तक्रार मसुदा पुन्हा उघडा.',
    draftsEmptyTitle: 'अद्याप कोणताही जतन केलेला मसुदा नाही',
    draftsEmptyDesc: 'तक्रार भरताना "मसुदा जतन करा" वापरा म्हणजे तो नंतर येथून उघडता येईल।',
    resumeDraftBtn: 'मसुदा पुन्हा उघडा',
    deleteDraftLabel: 'मसुदा हटवा',
    privacyDraftNote: 'या ब्राउझरमध्ये फक्त सुरक्षित आणि मास्क्ड मसुदे जतन केले जातात.',
    langTag: { en: 'EN', hi: 'हिन्दी', mr: 'मराठी' },
  },
};

function getStageIndex(status: CaseStatus): number {
  if (status === 'Submitted' || status === 'Received') return 0;
  if (status === 'Assigned') return 1;
  if (status === 'In Progress' || status === 'Reopened') return 2;
  if (status === 'Resolved') return 2;
  return 3;
}

function formatDraftDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '';
  }
}

export default function CitizenDashboardPage() {
  const { language, t } = useApp();
  const navigate = useNavigate();
  const cs = CITIZEN_DASHBOARD_STRINGS[language];
  const sc = SECTION_COPY[language];
  const trackerExtra = TRACKER_STRINGS[language];
  const prefersReduced = useReducedMotion();

  const [session, setSession] = useState<UserSession | null>(() => getSession());
  const [activeSection, setActiveSection] = useState<CitizenSection>('grievances');
  const visibleActiveSection =
    activeSection === 'drafts' && session?.role !== 'citizen' ? 'grievances' : activeSection;
  const [tab, setTab] = useState<CitizenTab>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [storeVersion, setStoreVersion] = useState(0);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  const [ratingScore, setRatingScore] = useState<number>(8);
  const [ratingSavedId, setRatingSavedId] = useState<string | null>(null);
  const [backendCases, setBackendCases] = useState<HistoryCaseRow[]>([]);
  const [backendSyncStatus, setBackendSyncStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [backendSyncRetry, setBackendSyncRetry] = useState(0);
  const [savedDrafts, setSavedDrafts] = useState<SavedIntakeDraft[]>(() => {
    const initial = getSession();
    return initial?.user_id ? listSavedUserDrafts(initial.user_id) : [];
  });
  const inspectorRef = useRef<HTMLElement>(null);

  const selectCaseWithScroll = (grievanceId: string | null) => {
    setSelectedId(grievanceId);
    setReopenOpen(false);
    if (grievanceId && typeof window !== 'undefined' && window.innerWidth < 1024) {
      window.requestAnimationFrame(() => {
        inspectorRef.current?.scrollIntoView({
          behavior: prefersReduced ? 'auto' : 'smooth',
          block: 'start',
        });
      });
    }
  };

  useEffect(() => {
    document.title = `${cs.pageTitle} | ${t.common.portalName}`;
  }, [cs.pageTitle, t.common.portalName]);

  useEffect(
    () =>
      subscribeSession((next) => {
        setSession(next);
        setSavedDrafts(next?.user_id ? listSavedUserDrafts(next.user_id) : []);
      }),
    [],
  );

  useEffect(() => {
    if (!ENABLE_BACKEND_API || !session || session.role !== 'citizen') {
      setBackendCases([]);
      setBackendSyncStatus('idle');
      return;
    }
    let cancelled = false;
    setBackendSyncStatus('loading');
    setBackendCases([]);
    void fetch(`${API_BASE_URL}/citizen/grievances`, { credentials: 'same-origin' })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<{ data?: { grievances?: HistoryCaseRow[] } }>;
      })
      .then((payload) => {
        if (!cancelled) {
          setBackendCases(payload?.data?.grievances ?? []);
          setBackendSyncStatus('success');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBackendCases([]);
          setBackendSyncStatus('error');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [session, backendSyncRetry]);

  const workspaceCases = useMemo<HistoryCaseRow[]>(() => {
    void storeVersion;
    const all = getHistoryCases();
    const demoIds = getDemoScenarioIds();
    const showcaseOrder = [demoIds.resolved, demoIds.routine, demoIds.sensitive];

    const seen = new Set<string>();
    const list: HistoryCaseRow[] = [];

    // 1. Use server records as the source of truth for filed grievances.
    for (const row of backendCases) {
      const key = row.grievance_id.toUpperCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(row);
      }
    }

    // 2. Include local submissions that have not synced to the backend.
    for (const row of all) {
      if (row.data_origin === 'CITIZEN_SESSION_SUBMISSION') {
        const grievanceId = row.grievance_id ?? (row as { id?: string }).id;
        if (!grievanceId) continue;
        const key = String(grievanceId).toUpperCase();
        if (!seen.has(key)) {
          seen.add(key);
          list.push({ ...row, grievance_id: String(grievanceId) });
        }
      }
    }

    // 3. Include a local ticket referenced in the current session.
    const linkedIds = session?.ticket_ref ? [session.ticket_ref] : [];
    for (const id of linkedIds) {
      if (typeof id !== 'string' || !id.trim()) continue;
      const key = id.toUpperCase();
      if (seen.has(key)) continue;
      const found = getCaseById(key);
      if (found) {
        seen.add(key);
        list.push(found);
      }
    }

    for (const id of showcaseOrder) {
      const key = id.toUpperCase();
      if (seen.has(key)) continue;
      const found = getCaseById(key);
      if (found) {
        seen.add(key);
        list.push(found);
      }
    }

    return list;
  }, [storeVersion, session, backendCases]);

  const kpis = useMemo(() => {
    let active = 0;
    let needsAction = 0;
    let closed = 0;
    for (const row of workspaceCases) {
      if (row.status === 'Resolved') needsAction += 1;
      else if (CLOSED_STATUSES.has(row.status)) closed += 1;
      else if (ACTIVE_STATUSES.has(row.status)) active += 1;
    }
    return {
      total: workspaceCases.length,
      active,
      needsAction,
      closed,
    };
  }, [workspaceCases]);

  const effectiveTab: CitizenTab = visibleActiveSection === 'needs_action' ? 'needs_action' : tab;

  const filteredCases = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workspaceCases.filter((row) => {
      if (effectiveTab === 'active' && !ACTIVE_STATUSES.has(row.status)) return false;
      if (effectiveTab === 'needs_action' && row.status !== 'Resolved') return false;
      if (effectiveTab === 'closed' && !CLOSED_STATUSES.has(row.status)) return false;
      if (!q) return true;
      const dept = getDepartmentById(row.department_id)?.department_name ?? '';
      return [
        row.grievance_id,
        row.category,
        row.subcategory,
        row.broad_location_taluka,
        row.broad_location_locality,
        row.complaint_text,
        dept,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [workspaceCases, effectiveTab, search]);

  const selectedCase = useMemo(() => {
    void storeVersion;
    if (!selectedId) return null;
    return getCaseById(selectedId) ?? workspaceCases.find((r) => r.grievance_id === selectedId) ?? null;
  }, [selectedId, workspaceCases, storeVersion]);

  const firstActionItem = useMemo(
    () => workspaceCases.find((r) => r.status === 'Resolved') ?? null,
    [workspaceCases],
  );

  const selectedMetrics = useMemo(() => {
    if (!selectedCase) return null;
    const cat = getCategoryById(selectedCase.category_id);
    const dept = getDepartmentById(selectedCase.department_id);
    const locDept = getLocalizedDept(
      dept?.department_name || selectedCase.department_id || '',
      language,
    );
    const role = selectedCase.assigned_officer || cat?.default_assignee || locDept;
    const events = buildTrackerTimeline(selectedCase, locDept, role, trackerExtra);
    const metrics = computeTrackerCaseMetrics(selectedCase, events);
    return { cat, dept, locDept, role, metrics };
  }, [selectedCase, language, trackerExtra]);

  const getLocalizedStatus = (status: CaseStatus): string => {
    if (status === 'Submitted') return trackerExtra.submittedStatus;
    return t.tracker.statuses[status] ?? status;
  };

  const getSlaTag = (row: HistoryCaseRow): { text: string; toneClass: string } => {
    if (row.status === 'Resolved' || row.status === 'Closed') {
      return { text: cs.completedLabel, toneClass: 'text-[#047857]' };
    }
    const events = buildTrackerTimeline(row, row.department_id, row.assigned_officer ?? '', trackerExtra);
    const m = computeTrackerCaseMetrics(row, events);
    if (m.daysRemaining < 0) {
      return {
        text: cs.overdueLabel(Math.abs(m.daysRemaining)),
        toneClass: 'text-red-700',
      };
    }
    if (m.daysRemaining === 0) {
      return { text: cs.dueTodayLabel, toneClass: 'text-[#C2410C]' };
    }
    return { text: cs.daysLeftLabel(m.daysRemaining), toneClass: 'text-slate-700' };
  };

  const handleConfirmResolved = async (id: string) => {
    const updated = await submitCitizenClosure(id, true);
    if (updated) {
      setStoreVersion((v) => v + 1);
      setReopenOpen(false);
    }
  };

  const handleReopenSubmit = async (id: string) => {
    const updated = await submitCitizenClosure(id, false, reopenReason.trim());
    if (updated) {
      setStoreVersion((v) => v + 1);
      setReopenReason('');
      setReopenOpen(false);
    }
  };

  const handleQuickRate = async (id: string) => {
    const updated = await submitCitizenFeedback(id, ratingScore, '');
    if (updated) {
      setStoreVersion((v) => v + 1);
      setRatingSavedId(id);
    }
  };

  const citizenProfile = useMemo(() => {
    const rawName = (session?.display_name ?? '').trim();
    const parenMatch = rawName.match(/^(.*?)\s*\((\d{4,10})\)\s*$/);
    const extractedPhone = parenMatch?.[2] ?? '';
    const cleanName = (parenMatch?.[1] ?? rawName) || cs.headingDefault;

    if (ENABLE_BACKEND_API) {
      const latest = workspaceCases[0];
      return {
        name: cs.headingDefault,
        aadhaarMasked: session?.aadhaar_masked ?? '-',
        mobileMasked: session?.mobile_masked ?? '-',
        addressLine: latest
          ? [latest.broad_location_locality, latest.broad_location_taluka].filter(Boolean).join(', ')
          : '-',
      };
    }
    const previewAcct =
      CITIZEN_PREVIEW_ACCOUNTS.find(
        (acct) =>
          (extractedPhone && acct.mobile === extractedPhone) ||
          (session?.ticket_ref && acct.ticketRef === session.ticket_ref) ||
          cleanName.toLowerCase().includes(acct.display_name.toLowerCase()),
      ) ?? CITIZEN_PREVIEW_ACCOUNTS[0];

    const digits = extractedPhone || previewAcct?.mobile || '';
    const mobileMasked =
      session?.mobile_masked ??
      (digits.length >= 4 ? `XXXXXX${digits.slice(-4)}` : previewAcct?.mobileMasked ?? 'XXXXXX3210');

    const aadhaarMasked =
      session?.aadhaar_masked ?? previewAcct?.aadhaarMasked ?? 'XXXX-XXXX-4812';

    const primaryCase = workspaceCases[0];
    const area = primaryCase?.broad_location_locality || previewAcct?.area || 'Vazirabad';
    const taluka = primaryCase?.broad_location_taluka || previewAcct?.taluka || 'Nanded';
    const district = cs.districtSuffix;
    const addressLine = session?.address_line
      ? session.address_line.replace(/,\s*Nanded\s*$/i, `, ${district}`)
      : `${area}, ${taluka}, ${district}`;

    return {
      name: cleanName,
      aadhaarMasked,
      mobileMasked,
      addressLine,
    };
  }, [session, workspaceCases, cs.headingDefault, cs.districtSuffix]);

  const filterTabs: Array<{ id: CitizenTab; label: string; count: number }> = [
    { id: 'all', label: cs.tabs.all, count: kpis.total },
    { id: 'active', label: cs.tabs.active, count: kpis.active },
    { id: 'needs_action', label: cs.tabs.needsAction, count: kpis.needsAction },
    { id: 'closed', label: cs.tabs.closed, count: kpis.closed },
  ];

  const findingText =
    kpis.total === 0
      ? cs.emptyTitle
      : kpis.needsAction > 0
        ? cs.actionFinding(kpis.needsAction)
        : kpis.active > 0
          ? cs.allOnTrackFinding(kpis.active)
          : cs.idleFinding;

  const handleSelectSection = (section: CitizenSection) => {
    if (section === 'drafts' && session?.role !== 'citizen') return;
    setActiveSection(section);
    if (section === 'drafts') {
      setSavedDrafts(session?.user_id ? listSavedUserDrafts(session.user_id) : []);
    }
    if (section === 'needs_action' && firstActionItem) {
      setSelectedId(firstActionItem.grievance_id);
      setReopenOpen(false);
    }
  };

  const handleResumeDraft = (draft: SavedIntakeDraft) => {
    if (!session?.user_id) return;
    if (!activateSavedUserDraft(draft, session.user_id)) return;
    navigate(LANDING_ROUTES.intake);
  };

  const handleDeleteDraft = (draftId: string) => {
    if (!session?.user_id) return;
    setSavedDrafts(deleteUserDraftEntry(session.user_id, draftId));
  };

  const headerMeta =
    visibleActiveSection === 'profile'
      ? { title: sc.profileTitle, subtitle: sc.profileSubtitle }
      : visibleActiveSection === 'needs_action'
        ? { title: sc.needsActionTitle, subtitle: sc.needsActionSubtitle }
        : visibleActiveSection === 'drafts'
          ? { title: sc.draftsTitle, subtitle: sc.draftsSubtitle }
          : {
              title: citizenProfile.name,
              subtitle: findingText,
            };

  const headerActions = (
    <>
      <Link
        to={LANDING_ROUTES.tracker}
        className="min-h-[44px] inline-flex items-center justify-center px-3.5 sm:px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0B2545] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
      >
        {cs.trackByIdBtn}
      </Link>
      <Link
        to={LANDING_ROUTES.intake}
        className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0B2545] hover:bg-[#C2410C] text-white text-xs sm:text-sm font-bold transition-colors shadow-2xs whitespace-nowrap"
      >
        <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{cs.fileNewBtn}</span>
      </Link>
    </>
  );

  const renderMasterDetailWorkspace = (hideFilterTabs = false) => (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Ledger (7 columns) */}
      <section
        aria-label="Your grievances list"
        className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 overflow-hidden"
      >
        {/* Toolbar */}
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {!hideFilterTabs ? (
            <div role="tablist" aria-label="Filter grievances" className="flex flex-wrap gap-1.5">
              {filterTabs.map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTab(item.id)}
                    className={`relative min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      active ? 'text-white' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="citizen-filter-pill"
                        transition={CIVIC_SPRING}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-lg bg-[#0B2545]"
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-1.5">
                      <span>{item.label}</span>
                      <span
                        className={`font-mono text-[11px] ${
                          active ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {item.count}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-xs font-semibold text-slate-700">
              {kpis.needsAction} {cs.tabs.needsAction}
            </p>
          )}

          <div className="relative w-full sm:w-64">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={cs.searchPlaceholder}
              aria-label={cs.searchPlaceholder}
              className="w-full min-h-[44px] sm:min-h-[38px] pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-xs text-slate-900 placeholder:text-slate-400/80 focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
            />
          </div>
        </div>

        {ENABLE_BACKEND_API && session?.role === 'citizen' && backendSyncStatus === 'loading' && (
          <div
            role="status"
            aria-live="polite"
            className="px-4 py-2 bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600 flex items-center gap-2"
          >
            <span className="w-3 h-3 rounded-full border-2 border-[#0B2545] border-t-transparent animate-spin motion-reduce:animate-none shrink-0" />
            <span>Syncing your latest grievances…</span>
          </div>
        )}

        {ENABLE_BACKEND_API && session?.role === 'citizen' && backendSyncStatus === 'error' && (
          <div
            role="alert"
            className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2"
          >
            <span className="font-medium">
              Could not refresh grievances from the server. Showing available local records.
            </span>
            <button
              type="button"
              onClick={() => {
                setBackendSyncStatus('loading');
                setBackendSyncRetry((n) => n + 1);
              }}
              className="min-h-[32px] px-3 py-1 rounded-lg bg-white border border-amber-300 hover:border-[#C2410C] text-[#0B2545] font-bold transition-colors cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* List */}
        {filteredCases.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-bold text-[#0B2545]">
              {hideFilterTabs ? sc.needsActionEmptyTitle : cs.emptyTitle}
            </p>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              {hideFilterTabs ? sc.needsActionEmptyDesc : cs.emptyDesc}
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              {hideFilterTabs ? (
                <button
                  type="button"
                  onClick={() => handleSelectSection('grievances')}
                  className="min-h-[40px] px-4 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#0B2545] hover:bg-slate-50 cursor-pointer"
                >
                  {sc.viewAllBtn}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setTab('all');
                    setSearch('');
                  }}
                  className="min-h-[40px] px-4 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#0B2545] hover:bg-slate-50 cursor-pointer"
                >
                  {cs.emptyAction}
                </button>
              )}
              <Link
                to={LANDING_ROUTES.intake}
                className="min-h-[40px] inline-flex items-center px-4 py-1.5 rounded-lg bg-[#0B2545] text-white text-xs font-semibold hover:bg-[#C2410C]"
              >
                {cs.fileNewBtn}
              </Link>
            </div>
          </div>
        ) : (
          <ul className="divide-y divide-slate-200">
            {filteredCases.map((row) => {
              const isSelected = selectedCase?.grievance_id === row.grievance_id;
              const deptName = getLocalizedDept(
                getDepartmentById(row.department_id)?.department_name || row.department_id || '',
                language,
              );
              const slaInfo = getSlaTag(row);
              const isProtected = Boolean(row.sensitive || row.identity_hiding);

              return (
                <li key={row.grievance_id}>
                  <button
                    type="button"
                    onClick={() => selectCaseWithScroll(isSelected ? null : row.grievance_id)}
                    aria-pressed={isSelected}
                    className={`relative w-full text-left px-4 sm:px-5 py-3.5 sm:py-4 transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 ${
                      isSelected ? 'bg-slate-50/90' : 'bg-white hover:bg-slate-50/60'
                    }`}
                  >
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-0 left-0 w-[3px] bg-[#0B2545]"
                      />
                    )}

                    <div className="min-w-0 space-y-1 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold tabular-nums text-xs sm:text-sm text-[#0B2545]">
                          {row.grievance_id}
                        </span>
                        <StatusBadge
                          status={row.status}
                          label={getLocalizedStatus(row.status)}
                          size="sm"
                        />
                        {isProtected && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800">
                            <Lock className="w-3 h-3" aria-hidden="true" />
                            {cs.protectedTag}
                          </span>
                        )}
                      </div>

                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {row.category} — {row.subcategory}
                      </p>

                      <p className="text-xs text-slate-600 line-clamp-1">{row.complaint_text}</p>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500 pt-0.5">
                        <span>{deptName}</span>
                        <span aria-hidden="true">•</span>
                        <span>
                          {isProtected
                            ? trackerExtra.protectedLocationHidden
                            : `${row.broad_location_locality}, ${row.broad_location_taluka}`}
                        </span>
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
                      <span
                        className={`font-mono text-xs font-bold tabular-nums ${slaInfo.toneClass}`}
                      >
                        {slaInfo.text}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {getLocalizedTime(row.submission_date, language)}
                      </span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Right Focus Inspector (5 columns) */}
      <aside
        ref={inspectorRef}
        id="citizen-case-inspector"
        className="lg:col-span-5 lg:sticky lg:top-[88px] scroll-mt-20"
      >
        <AnimatePresence mode="wait">
          {!selectedCase || !selectedMetrics ? (
            <motion.div
              key="citizen-standby"
              initial={prefersReduced ? false : { opacity: 0, scale: 0.985 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={prefersReduced ? undefined : { opacity: 0, scale: 0.985 }}
              transition={{ duration: 0.2, ease: CIVIC_EASE }}
              className="bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-4"
            >
              <div className="relative mx-auto w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200 text-[#0B2545] flex items-center justify-center">
                <FileSearch className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-sans text-base font-bold text-[#0B2545]">
                  {cs.inspectPromptTitle}
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed max-w-xs mx-auto">
                  {cs.inspectPromptDesc}
                </p>
              </div>
              {firstActionItem && (
                <button
                  type="button"
                  onClick={() => setSelectedId(firstActionItem.grievance_id)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#C2410C]/40 bg-orange-50/70 hover:bg-orange-100/70 text-[#9A3412] text-xs font-bold transition-colors cursor-pointer"
                >
                  <span>{cs.inspectActionBtn}</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </motion.div>
          ) : (
            <motion.section
              key={selectedCase.grievance_id}
              aria-label={`Details for ${selectedCase.grievance_id}`}
              initial={prefersReduced ? false : { opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={prefersReduced ? undefined : { opacity: 0, y: 8, scale: 0.98 }}
              transition={CIVIC_SPRING}
              className="relative bg-white rounded-2xl border border-slate-300 overflow-hidden"
            >
              <motion.div
                initial={prefersReduced ? false : { scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.4, ease: CIVIC_EASE }}
                style={{ originX: 0 }}
                className="h-0.5 w-full bg-[#0B2545]"
                aria-hidden="true"
              />

              <div className="p-4 sm:p-5 space-y-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold tabular-nums text-[#0B2545]">
                        {selectedCase.grievance_id}
                      </span>
                      <StatusBadge
                        status={selectedCase.status}
                        label={getLocalizedStatus(selectedCase.status)}
                        size="sm"
                      />
                    </div>
                    <h2 className="font-sans text-base sm:text-lg font-bold text-[#0B2545] leading-snug">
                      {selectedCase.category} — {selectedCase.subcategory}
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(null);
                      setReopenOpen(false);
                    }}
                    aria-label={cs.closeInspector}
                    className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-full border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                {/* 4-Step Civic Progress Rail */}
                <div className="space-y-1.5 border-y border-slate-200 py-2.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                    {cs.stepsTitle}
                  </span>
                  <div className="grid grid-cols-4 gap-2">
                    {cs.steps.map((stepLabel, idx) => {
                      const currentIdx = getStageIndex(selectedCase.status);
                      const reached = idx <= currentIdx;
                      const isClosed = selectedCase.status === 'Closed';
                      const barColor = !reached
                        ? 'bg-slate-200'
                        : isClosed
                          ? 'bg-[#047857]'
                          : idx === currentIdx
                            ? 'bg-[#C2410C]'
                            : 'bg-[#0B2545]';

                      return (
                        <div key={stepLabel} className="space-y-1.5">
                          <div className={`h-1.5 rounded-full transition-colors ${barColor}`} />
                          <span
                            className={`block text-[11px] leading-tight ${
                              reached ? 'font-semibold text-[#0B2545]' : 'text-slate-400'
                            }`}
                          >
                            {stepLabel}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                  {selectedCase.complaint_text}
                </p>

                <dl className="grid grid-cols-2 gap-3 text-xs border-t border-slate-200 pt-3.5">
                  <div>
                    <dt className="text-slate-500">{cs.assignedDeptLabel}</dt>
                    <dd className="font-semibold text-[#0B2545] mt-0.5 m-0">
                      {selectedMetrics.locDept}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">{cs.locationLabel}</dt>
                    <dd className="font-semibold text-[#0B2545] mt-0.5 m-0">
                      {selectedCase.sensitive || selectedCase.identity_hiding
                        ? trackerExtra.protectedLocationHidden
                        : `${selectedCase.broad_location_locality}, ${selectedCase.broad_location_taluka}`}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-slate-500">{cs.assignedOfficerLabel}</dt>
                    <dd className="font-medium text-slate-800 mt-0.5 m-0">
                      {selectedMetrics.role}
                    </dd>
                  </div>
                </dl>

                {selectedCase.resolution_text && (
                  <div className="border-l-2 border-[#047857] pl-3 text-xs text-slate-700">
                    {selectedCase.resolution_text}
                  </div>
                )}

                <div className="border-t border-slate-200 pt-4 space-y-3">
                  {selectedCase.status === 'Resolved' && !reopenOpen && (
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => handleConfirmResolved(selectedCase.grievance_id)}
                        className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#047857] hover:bg-emerald-800 text-white text-xs font-bold transition-colors cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        <span>{cs.confirmResolvedBtn}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setReopenOpen(true)}
                        className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-rose-300 bg-white hover:bg-rose-50 text-rose-800 text-xs font-bold transition-colors cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{cs.reopenBtn}</span>
                      </button>
                    </div>
                  )}

                  {selectedCase.status === 'Resolved' && reopenOpen && (
                    <div className="space-y-2">
                      <textarea
                        rows={2}
                        value={reopenReason}
                        onChange={(e) => setReopenReason(e.target.value)}
                        placeholder={cs.reopenPlaceholder}
                        className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleReopenSubmit(selectedCase.grievance_id)}
                          disabled={!reopenReason.trim()}
                          className="flex-1 min-h-[40px] px-3 py-1.5 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                        >
                          {cs.reopenSubmitBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReopenOpen(false);
                            setReopenReason('');
                          }}
                          className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          {cs.reopenCancelBtn}
                        </button>
                      </div>
                    </div>
                  )}

                  {selectedCase.status === 'Closed' && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#0B2545]">{cs.ratingPrompt}</span>
                        <span className="font-mono font-bold text-[#C2410C]">{ratingScore}/10</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min={1}
                          max={10}
                          value={ratingScore}
                          onChange={(e) => setRatingScore(Number(e.target.value))}
                          aria-label={cs.ratingPrompt}
                          className="flex-1 accent-[#0B2545]"
                        />
                        <button
                          type="button"
                          onClick={() => handleQuickRate(selectedCase.grievance_id)}
                          className="min-h-[36px] px-3 py-1 rounded-lg bg-[#0B2545] hover:bg-[#C2410C] text-white text-xs font-bold cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                      {(ratingSavedId === selectedCase.grievance_id ||
                        selectedCase.citizen_feedback !== 'Not yet provided') && (
                        <p className="text-[11px] font-semibold text-[#047857]">
                          {selectedCase.citizen_feedback !== 'Not yet provided'
                            ? `${cs.ratingSaved} (${selectedCase.citizen_feedback})`
                            : cs.ratingSaved}
                        </p>
                      )}
                    </div>
                  )}

                  {selectedCase.status !== 'Resolved' && selectedCase.status !== 'Closed' && (
                    <p className="text-xs text-slate-500 leading-relaxed">{cs.reopenHint}</p>
                  )}

                  <Link
                    to={`${LANDING_ROUTES.tracker}?id=${encodeURIComponent(selectedCase.grievance_id)}`}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:border-[#0B2545] text-[#0B2545] text-xs font-bold transition-colors"
                  >
                    <span>{cs.openFullTracker}</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </aside>
    </div>
  );

  return (
    <RequireRole allowedRoles={['citizen']}>
      <CitizenLayout
        session={session}
        activeSection={visibleActiveSection}
        onSelectSection={handleSelectSection}
        needsActionCount={kpis.needsAction}
        draftsCount={savedDrafts.length}
        title={headerMeta.title}
        subtitle={headerMeta.subtitle}
        actions={headerActions}
      >
        {/* Profile View */}
        {visibleActiveSection === 'profile' && (
          <div className="max-w-3xl space-y-5">
            <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-12 h-12 rounded-2xl bg-[#0B2545] text-orange-300 flex items-center justify-center shrink-0">
                    <UserRound className="w-6 h-6" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-lg font-extrabold text-[#0B2545] truncate">
                      {citizenProfile.name}
                    </h2>
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#047857] mt-0.5">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      {sc.verifiedBadge}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    logout();
                    navigate('/');
                  }}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-red-200 bg-red-50/70 hover:bg-red-100/70 text-red-700 text-sm font-semibold transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{sc.signOutBtn}</span>
                </button>
              </div>

              <div className="p-6 space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {sc.accountDetails}
                </h3>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <dt className="text-xs font-medium text-slate-500">{cs.aadhaarLabel}</dt>
                    <dd className="mt-1 font-mono text-sm font-bold text-[#0B2545] tabular-nums">
                      {citizenProfile.aadhaarMasked}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <dt className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                      {cs.mobileLabel}
                    </dt>
                    <dd className="mt-1 font-mono text-sm font-bold text-[#0B2545] tabular-nums">
                      {citizenProfile.mobileMasked}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <dt className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#C2410C]" aria-hidden="true" />
                      {sc.addressLabel}
                    </dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-800">
                      {citizenProfile.addressLine}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <dt className="text-xs font-medium text-slate-500">{sc.roleLabel}</dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-800">
                      {sc.citizenRoleValue}
                    </dd>
                  </div>
                </dl>
              </div>
            </section>

            {/* Quick Summary Row */}
            <section className={`bg-white rounded-2xl border border-slate-200 grid grid-cols-2 ${
              session?.role === 'citizen' ? 'sm:grid-cols-4' : 'sm:grid-cols-3'
            } overflow-hidden`}>
              <div className="px-4 py-3.5 border-b border-r border-slate-200 sm:border-b-0">
                <span className="text-xs font-medium text-slate-600 block">{cs.kpiTotalLabel}</span>
                <strong className="text-xl font-mono font-bold tabular-nums text-[#0B2545] mt-1 block">
                  {kpis.total}
                </strong>
              </div>
              <div className="px-4 py-3.5 border-b border-slate-200 sm:border-b-0 sm:border-r">
                <span className="text-xs font-medium text-slate-600 block">{cs.kpiActiveLabel}</span>
                <strong className="text-xl font-mono font-bold tabular-nums text-[#0B2545] mt-1 block">
                  {kpis.active}
                </strong>
              </div>
              <div className="px-4 py-3.5 border-r border-slate-200">
                <span className="text-xs font-medium text-slate-600 block">
                  {cs.kpiNeedsActionLabel}
                </span>
                <strong
                  className={`text-xl font-mono font-bold tabular-nums mt-1 block ${
                    kpis.needsAction > 0 ? 'text-[#C2410C]' : 'text-slate-400'
                  }`}
                >
                  {kpis.needsAction}
                </strong>
              </div>
              {session?.role === 'citizen' && (
                <div className="px-4 py-3.5">
                  <span className="text-xs font-medium text-slate-600 block">{sc.draftsTitle}</span>
                  <strong className="text-xl font-mono font-bold tabular-nums text-[#0B2545] mt-1 block">
                    {savedDrafts.length}
                  </strong>
                </div>
              )}
            </section>
          </div>
        )}

        {/* My Grievances View */}
        {visibleActiveSection === 'grievances' && (
          <>
            <section
              aria-label="Citizen grievance metrics"
              className="bg-white rounded-2xl border border-slate-200 grid grid-cols-2 lg:grid-cols-4 overflow-hidden"
            >
              <div className="px-4 py-3 sm:px-5 space-y-0.5 border-b border-r border-slate-200 lg:border-b-0">
                <span className="text-xs font-medium text-slate-600 block">{cs.kpiTotalLabel}</span>
                <strong className="text-2xl font-mono font-bold tabular-nums text-[#0B2545] block leading-none pt-1">
                  {kpis.total}
                </strong>
                <span className="text-[11px] text-slate-500 block">{cs.kpiTotalSub}</span>
              </div>

              <div className="px-4 py-3 sm:px-5 space-y-0.5 border-b border-slate-200 lg:border-b-0 lg:border-r">
                <span className="text-xs font-medium text-slate-600 block">{cs.kpiActiveLabel}</span>
                <strong className="text-2xl font-mono font-bold tabular-nums text-[#0B2545] block leading-none pt-1">
                  {kpis.active}
                </strong>
                <span className="text-[11px] text-slate-500 block">{cs.kpiActiveSub}</span>
              </div>

              <div className="px-4 py-3 sm:px-5 space-y-0.5 border-r border-slate-200">
                <span className="text-xs font-medium text-slate-600 block">
                  {cs.kpiNeedsActionLabel}
                </span>
                <strong
                  className={`text-2xl font-mono font-bold tabular-nums block leading-none pt-1 ${
                    kpis.needsAction > 0 ? 'text-[#C2410C]' : 'text-slate-400'
                  }`}
                >
                  {kpis.needsAction}
                </strong>
                <span className="text-[11px] text-slate-500 block">{cs.kpiNeedsActionSub}</span>
              </div>

              <div className="px-4 py-3 sm:px-5 space-y-0.5">
                <span className="text-xs font-medium text-slate-600 block">{cs.kpiClosedLabel}</span>
                <strong className="text-2xl font-mono font-bold tabular-nums text-[#047857] block leading-none pt-1">
                  {kpis.closed}
                </strong>
                <span className="text-[11px] text-slate-500 block">{cs.kpiClosedSub}</span>
              </div>
            </section>

            {renderMasterDetailWorkspace(false)}
          </>
        )}

        {/* Needs Action View */}
        {visibleActiveSection === 'needs_action' && renderMasterDetailWorkspace(true)}

        {/* Drafts View */}
        {visibleActiveSection === 'drafts' && session?.role === 'citizen' && (
          <section className="space-y-4">
            {savedDrafts.length === 0 ? (
              <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-3">
                <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-50 border border-slate-200 text-[#0B2545] flex items-center justify-center">
                  <FilePenLine className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-base font-bold text-[#0B2545]">{sc.draftsEmptyTitle}</h2>
                  <p className="text-xs text-slate-600 max-w-sm mx-auto leading-relaxed">
                    {sc.draftsEmptyDesc}
                  </p>
                </div>
                <Link
                  to={LANDING_ROUTES.intake}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0B2545] hover:bg-[#C2410C] text-white text-xs sm:text-sm font-bold transition-colors"
                >
                  <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{cs.fileNewBtn}</span>
                </Link>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {savedDrafts.map((draft) => {
                    const cat = draft.categoryId ? getCategoryById(draft.categoryId) : undefined;
                    const locText = [draft.locality, draft.taluka].filter(Boolean).join(', ');
                    return (
                      <article
                        key={draft.id}
                        className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
                      >
                        <div className="space-y-2 min-w-0">
                          <div className="flex items-start justify-between gap-3">
                            <h2 className="text-sm font-bold text-[#0B2545] truncate">
                              {draft.title}
                            </h2>
                            <button
                              type="button"
                              aria-label={`${sc.deleteDraftLabel}: ${draft.title}`}
                              title={sc.deleteDraftLabel}
                              onClick={() => handleDeleteDraft(draft.id)}
                              className="min-w-[44px] min-h-[44px] -mt-2 -mr-2 inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-red-700 hover:bg-red-50 transition-colors shrink-0 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>

                          {draft.description.trim() && (
                            <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                              {draft.description}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] pt-1">
                            {cat && (
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 font-semibold text-[#0B2545]">
                                {cat.category_id}
                              </span>
                            )}
                            <span
                              className={`px-2 py-0.5 rounded-md border font-semibold ${
                                PRIORITY_STYLE[draft.priority] ?? PRIORITY_STYLE.MEDIUM
                              }`}
                            >
                              {draft.priority}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 font-medium text-slate-600">
                              {sc.langTag[draft.detectedLanguage] ?? 'EN'}
                            </span>
                            {locText && (
                              <span className="inline-flex items-center gap-1 text-slate-600 ml-0.5">
                                <MapPin className="w-3 h-3 text-[#C2410C] shrink-0" aria-hidden="true" />
                                <span className="truncate max-w-[160px]">{locText}</span>
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100">
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 font-mono">
                            <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                            {formatDraftDate(draft.updatedAt)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleResumeDraft(draft)}
                            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-bold transition-colors cursor-pointer"
                          >
                            <span>{sc.resumeDraftBtn}</span>
                            <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
                <p className="text-xs text-slate-500">{sc.privacyDraftNote}</p>
              </>
            )}
          </section>
        )}
      </CitizenLayout>
    </RequireRole>
  );
}
