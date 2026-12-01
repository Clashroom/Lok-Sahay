import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  BuildingOffice2Icon,
  CalendarDaysIcon,
  XCircleIcon,
} from '@heroicons/react/24/outline';
import TopGovBar from '../components/common/TopGovBar';
import MainNavbar from '../components/common/MainNavbar';
import BottomFooterStrip from '../components/common/BottomFooterStrip';
import { useApp } from '../context/AppContext';
import { TRACKER_SETTINGS } from '../config/trackerConfig';
import {
  getAllGrievances,
  getGrievanceById,
  getLocalizedDept,
  getLocalizedSlaText,
  getLocalizedTime,
  updateGrievanceClosure,
  type GrievanceRecord,
  type GrievanceStatus,
  type TimelineStep,
} from '../services/grievanceStore';
import {
  AlertTriangleGovIcon,
  ArrowLeftGovIcon,
  AttachmentGovIcon,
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

function getStatusBadgeClasses(status: GrievanceStatus): string {
  switch (status) {
    case 'Closed':
    case 'Resolved':
      return 'bg-emerald-50 text-emerald-900 border-emerald-300';
    case 'Reopened':
      return 'bg-rose-50 text-rose-900 border-rose-300';
    case 'In Progress':
      return 'bg-amber-50 text-amber-900 border-amber-300';
    case 'Assigned':
    case 'Received':
    default:
      return 'bg-blue-50 text-[#0B2545] border-blue-300';
  }
}

function getUrgencyBadgeClasses(urgency: GrievanceRecord['urgency']): string {
  switch (urgency) {
    case 'Critical':
      return 'bg-rose-50 text-rose-900 border-rose-300';
    case 'High':
      return 'bg-orange-50 text-[#9A3412] border-orange-300';
    case 'Medium':
      return 'bg-amber-50 text-amber-900 border-amber-300';
    case 'Low':
    default:
      return 'bg-slate-100 text-slate-800 border-slate-300';
  }
}

function renderStatusIcon(status: GrievanceStatus) {
  switch (status) {
    case 'Closed':
    case 'Resolved':
      return <CheckCircleGovIcon className="w-4 h-4 text-emerald-700 shrink-0" />;
    case 'Reopened':
      return <RefreshGovIcon className="w-4 h-4 text-rose-700 shrink-0" />;
    case 'In Progress':
    case 'Assigned':
    case 'Received':
    default:
      return <ClockGovIcon className="w-4 h-4 text-amber-700 shrink-0" />;
  }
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

  const trimmedQueryParam = queryParamId !== null ? queryParamId.trim() : null;
  const isEmptyQueryParam = trimmedQueryParam === '';

  const [searchInput, setSearchInput] = useState<string>(
    trimmedQueryParam !== null ? trimmedQueryParam : TRACKER_SETTINGS.defaultShowcaseId
  );
  const [emptySubmitted, setEmptySubmitted] = useState<boolean>(isEmptyQueryParam);
  const [closureComment, setClosureComment] = useState<string>('');
  const [storeVersion, setStoreVersion] = useState<number>(0);

  const allGrievances = useMemo(() => {
    void storeVersion;
    return getAllGrievances();
  }, [storeVersion]);

  const activeRecord = useMemo<GrievanceRecord | null>(() => {
    void storeVersion;
    if (emptySubmitted) {
      return null;
    }
    if (trimmedQueryParam !== null) {
      if (!trimmedQueryParam) {
        return null;
      }
      return getGrievanceById(trimmedQueryParam);
    }
    return getGrievanceById(TRACKER_SETTINGS.defaultShowcaseId) ?? allGrievances[0] ?? null;
  }, [emptySubmitted, trimmedQueryParam, allGrievances, storeVersion]);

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
    const updated = updateGrievanceClosure(activeRecord.id, resolved, closureComment);
    if (updated) {
      setStoreVersion((v) => v + 1);
      setClosureComment('');
    }
  };

  const getLocalizedStepTitle = (step: TimelineStep): string => {
    if (language === 'hi') return step.titleHi || step.title;
    if (language === 'mr') return step.titleMr || step.title;
    return step.title;
  };

  const getLocalizedStepDetail = (step: TimelineStep): string => {
    if (language === 'hi') return step.detailHi || step.detail;
    if (language === 'mr') return step.detailMr || step.detail;
    return step.detail;
  };

  const localizedCategory = activeRecord
    ? t.intake.categories[activeRecord.category] || activeRecord.category
    : '';

  const localizedUrgency = activeRecord
    ? t.intake.urgencyOptions[activeRecord.urgency]?.label || activeRecord.urgency
    : '';

  const localizedDepartment = activeRecord
    ? getLocalizedDept(activeRecord.deptKey || activeRecord.assignedDept, language)
    : '';

  const localizedSla = activeRecord
    ? getLocalizedSlaText(activeRecord.slaText, language)
    : '';

  const localizedFiledOn = activeRecord
    ? getLocalizedTime(activeRecord.createdAt, language)
    : '';

  const recentChips = allGrievances.slice(0, TRACKER_SETTINGS.maxRecentChips);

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
            <span className="text-slate-400" aria-hidden="true">/</span>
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

        {/* Clickable Recent & Saved Ticket Chips (max 3 per Working Memory limit) */}
        {recentChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
              {tracker.recentTicketsLabel}:
            </span>
            {recentChips.map((item) => {
              const isSelected = activeRecord?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectChip(item.id)}
                  className={`min-h-[44px] inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-mono font-bold tabular-nums border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#0B2545] text-white border-[#0B2545]'
                      : 'bg-slate-50 text-slate-800 border-slate-300 hover:border-[#0B2545] hover:text-[#0B2545]'
                  }`}
                >
                  <span>{item.id}</span>
                  <span
                    className={`text-xs font-sans font-semibold px-2 py-0.5 rounded-md ${
                      isSelected
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200/80 text-slate-700'
                    }`}
                  >
                    {tracker.statuses[item.status]}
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

      {/* Active Ticket Details, Timeline & Citizen Closure Gate (Flat Single-Card Surface with Hairline Dividers) */}
      {activeRecord && (
        <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden divide-y divide-slate-200">
          {/* Band 1: Ticket Reference, Category, Status, Urgency & SLA */}
          <div className="p-4 sm:p-6 flex flex-col md:flex-row md:items-start md:justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                  {tracker.referenceLabel}
                </span>
                {activeRecord.anonymous && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-[#0B2545] border border-slate-300">
                    <ShieldGovIcon className="w-3.5 h-3.5 text-[#C2410C]" />
                    <span>{tracker.anonymousBadge}</span>
                  </span>
                )}
              </div>

              <h2 className="text-xl sm:text-2xl font-mono font-black tabular-nums text-[#0B2545] break-all">
                {activeRecord.id}
              </h2>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs sm:text-sm text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <TagGovIcon className="w-4 h-4 text-[#C2410C] shrink-0" />
                  <span>
                    {tracker.categoryLabel}:{' '}
                    <strong className="text-slate-900">{localizedCategory}</strong>
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDaysIcon className="w-4 h-4 text-slate-600 shrink-0" />
                  <span>
                    {tracker.filedOnLabel}:{' '}
                    <strong className="text-slate-900">{localizedFiledOn}</strong>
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
                <span>{tracker.statuses[activeRecord.status]}</span>
              </span>

              <span
                className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${getUrgencyBadgeClasses(
                  activeRecord.urgency
                )}`}
              >
                {tracker.urgencyLabel}: {localizedUrgency}
              </span>

              <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-900 text-xs font-mono font-bold tabular-nums border border-emerald-300">
                {tracker.slaLabel}: {localizedSla}
              </span>
            </div>
          </div>

          {/* Band 2: Flat Location & Assigned Department Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200 bg-slate-50/50">
            <div className="p-4 sm:px-6 space-y-1">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <MapPinGovIcon className="w-4 h-4 text-[#C2410C] shrink-0" />
                <span>{tracker.locationLabel}</span>
              </span>
              <p className="text-sm font-semibold text-slate-900">
                {activeRecord.district} • {activeRecord.ward}
              </p>
              {activeRecord.landmark && (
                <p className="text-xs sm:text-sm text-slate-600">{activeRecord.landmark}</p>
              )}
            </div>

            <div className="p-4 sm:px-6 space-y-1">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <BuildingOffice2Icon className="w-4 h-4 text-[#0B2545] shrink-0" />
                <span>{tracker.departmentLabel}</span>
              </span>
              <p className="text-sm font-semibold text-slate-900">
                {localizedDepartment}
              </p>
              <p className="text-xs sm:text-sm text-slate-600 flex items-center gap-1.5">
                <UserGovIcon className="w-4 h-4 text-slate-600 shrink-0" />
                <span>
                  {tracker.officerLabel}: {activeRecord.officerName}
                </span>
              </p>
            </div>
          </div>

          {/* Band 3: Complaint Summary & Attachments */}
          <div className="p-4 sm:p-6 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
              <DocumentGovIcon className="w-4 h-4 text-[#0B2545] shrink-0" />
              <span>{tracker.descriptionLabel}</span>
            </div>
            <p className="text-sm text-slate-800 leading-relaxed">
              {activeRecord.description}
            </p>

            {activeRecord.attachmentNames.length > 0 && (
              <div className="pt-2 flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-600 inline-flex items-center gap-1.5">
                  <AttachmentGovIcon className="w-4 h-4 shrink-0" />
                  <span>{tracker.attachmentsLabel}:</span>
                </span>
                {activeRecord.attachmentNames.map((fileName, idx) => (
                  <span
                    key={`${fileName}-${idx}`}
                    className="px-2.5 py-1 rounded-md bg-slate-100 border border-slate-300 text-xs font-mono text-slate-800"
                  >
                    {fileName}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Band 4: Resolution Progress Timeline */}
          <div className="p-4 sm:p-6 space-y-4">
            <h3 className="text-base font-bold text-[#0B2545]">
              {tracker.timelineTitle}
            </h3>

            <div className="relative pl-7 space-y-5 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
              {activeRecord.timelineSteps.map((step, index) => {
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

                    <div className="flex-1 min-w-0 space-y-0.5">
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

            {/* State A: Pending Field Resolution ('Received' | 'Assigned' | 'In Progress') */}
            {(activeRecord.status === 'Received' ||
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
                  {activeRecord.closureFeedback?.timestamp && (
                    <span className="text-xs font-mono tabular-nums text-emerald-900">
                      {getLocalizedTime(activeRecord.closureFeedback.timestamp, language)}
                    </span>
                  )}
                </div>
                <p className="text-xs sm:text-sm text-emerald-900 leading-relaxed">
                  {tracker.closureGate.closedBannerDesc}
                </p>
                {activeRecord.closureFeedback?.comment && (
                  <p className="text-xs sm:text-sm font-medium text-emerald-950 pt-1">
                    <strong>{tracker.closureGate.citizenCommentLabel}:</strong>{' '}
                    {activeRecord.closureFeedback.comment}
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
                  {activeRecord.closureFeedback?.timestamp && (
                    <span className="text-xs font-mono tabular-nums text-rose-900">
                      {getLocalizedTime(activeRecord.closureFeedback.timestamp, language)}
                    </span>
                  )}
                </div>
                <p className="text-xs sm:text-sm text-rose-900 leading-relaxed">
                  {tracker.closureGate.reopenedBannerDesc}
                </p>
                {activeRecord.closureFeedback?.comment && (
                  <p className="text-xs sm:text-sm font-medium text-rose-950 pt-1">
                    <strong>{tracker.closureGate.citizenCommentLabel}:</strong>{' '}
                    {activeRecord.closureFeedback.comment}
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
