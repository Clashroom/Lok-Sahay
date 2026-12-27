import { ENABLE_BACKEND_API } from '../../config/siteConfig';
import { getSession } from '../../services/authSession';
import SystemHealth from '../../components/admin/SystemHealth';
import { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CIVIC_EASE } from '../../lib/motion';
import { AnimatedMeterBar } from '../../components/shared/CivicMotion';
import {
  MagnifyingGlassIcon,
  InformationCircleIcon,
} from '@heroicons/react/24/outline';
import OfficerLayout from '../../components/layout/OfficerLayout';
import {
  AgentTimeline,
  AiSuggestionLabel,
  ConfidenceMeter,
  EmptyState,
  EvidenceCard,
  PolicyBadge,
  RequireRole,
  type AgentTimelineStep,
} from '../../components/shared';
import {
  getCaseExplainability,
  getDemoScenarioIds, getHistoryCases,
  getEvalMetrics,
  getSeedMeta,
} from '../../services/dataRepo';

export default function AdminTracesPage() {
  const records = useMemo(() => getHistoryCases(), []);
  const scenarios = useMemo(() => getDemoScenarioIds(), []);
  const evalMetrics = useMemo(() => getEvalMetrics(), []);
  const seedMeta = useMemo(() => getSeedMeta(), []);
  const isAdmin = getSession()?.role === 'admin';

  const [selectedId, setSelectedId] = useState<string>(ENABLE_BACKEND_API ? records[0]?.grievance_id ?? '' : scenarios.sensitive);
  const [searchInput, setSearchInput] = useState<string>(ENABLE_BACKEND_API ? records[0]?.grievance_id ?? '' : scenarios.sensitive);
  const prefersReduced = useReducedMotion();

  const explainability = useMemo(() => getCaseExplainability(selectedId), [selectedId]);

  const scenarioButtons = ENABLE_BACKEND_API ? records.map(r => ({ id: r.grievance_id, label: r.subcategory })) : [
    { id: scenarios.sensitive, label: 'Sensitive + Protected' },
    { id: scenarios.routine, label: 'Routine Water Supply' },
    { id: scenarios.duplicateCluster, label: 'Duplicate Cluster' },
    { id: scenarios.slaBreach, label: 'SLA Breach' },
    { id: scenarios.resolved, label: 'Resolved Closure Gate' },
  ];

  const timelineSteps: AgentTimelineStep[] = useMemo(() => {
    if (!explainability) return [];
    return explainability.agent_steps.map((s, idx) => ({
      id: `${explainability.grievance_id}-step-${idx}`,
      agentName: s.actor,
      action: s.step,
      status: s.status === 'gated' ? 'blocked' : 'completed',
      durationMs: ENABLE_BACKEND_API ? undefined : s.latency_ms,
      rationale: s.summary,
      outputLabel: s.status === 'gated' ? 'Mandatory Human Review' : 'Completed',
    }));
  }, [explainability]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchInput.trim();
    if (trimmed) {
      setSelectedId(trimmed);
    }
  };

  return (
    <RequireRole allowedRoles={['admin', 'officer']}>
      <OfficerLayout
        title="Case Evaluation & Workflow"
        subtitle="Policy compliance and recorded case actions"
      >
        {isAdmin && <SystemHealth />}

        {/* Evaluation Metrics Grid — Numbers aligned to the right */}
        <section aria-label="Evaluation Metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs font-semibold text-slate-700">Human Review Compliance</p>
                <p className="text-xs text-slate-500 tabular-nums">
                  {evalMetrics.sensitive_ai_auto_closed_count} auto-closed (of {evalMetrics.sensitive_cases})
                </p>
              </div>
              <p className="text-2xl font-extrabold text-emerald-800 tabular-nums shrink-0">
                {evalMetrics.human_review_compliance_pct}%
              </p>
            </div>
            <AnimatedMeterBar
              percent={evalMetrics.human_review_compliance_pct}
              barClassName="bg-emerald-600"
              heightClassName="h-1.5"
            />
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs font-semibold text-slate-700">SLA Within Target</p>
                <p className="text-xs text-slate-500 tabular-nums">
                  Avg resolution: {evalMetrics.avg_resolution_days}d
                </p>
              </div>
              <p className="text-2xl font-extrabold text-[#0B2545] tabular-nums shrink-0">
                {evalMetrics.sla_within_target_pct}%
              </p>
            </div>
            <AnimatedMeterBar
              percent={evalMetrics.sla_within_target_pct}
              barClassName="bg-[#0B2545]"
              heightClassName="h-1.5"
            />
          </div>

          {!ENABLE_BACKEND_API && <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs font-semibold text-slate-700">Category Accuracy</p>
                <p className="text-xs text-slate-500">
                  Priority precision: {evalMetrics.priority_precision_demo_pct}%
                </p>
              </div>
              <p className="text-2xl font-extrabold text-[#0B2545] tabular-nums shrink-0">
                {evalMetrics.category_accuracy_demo_pct}%
              </p>
            </div>
            <AnimatedMeterBar
              percent={evalMetrics.category_accuracy_demo_pct}
              barClassName="bg-[#1D4ED8]"
              heightClassName="h-1.5"
            />
          </div>}

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs flex items-center justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <p className="text-xs font-semibold text-slate-700">Dataset Volume</p>
              <p className="text-xs text-slate-500 tabular-nums">
                {evalMetrics.open_cases} open • {evalMetrics.active_incidents_count} incidents
              </p>
            </div>
            <p className="text-3xl font-extrabold text-[#0B2545] tabular-nums shrink-0">
              {evalMetrics.total_cases}
            </p>
          </div>
        </section>

        {/* Sample Trace Selector */}
        <section
          aria-label="Sample Trace Selector"
          className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor="sample-scenario-select"
                className="text-xs font-bold uppercase tracking-wide text-slate-600 mr-1"
              >
                Grievance:
              </label>
              <select
                id="sample-scenario-select"
                value={
                  scenarioButtons.some((btn) => btn.id === selectedId) ? selectedId : ''
                }
                onChange={(e) => {
                  const nextId = e.target.value;
                  if (nextId) {
                    setSelectedId(nextId);
                    setSearchInput(nextId);
                  }
                }}
                className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm font-semibold text-slate-800 bg-white focus:border-[#0B2545]"
              >
                {!scenarioButtons.some((btn) => btn.id === selectedId) && (
                  <option value="">Custom Case ({selectedId})</option>
                )}
                {scenarioButtons.map((btn) => (
                  <option key={btn.id} value={btn.id}>
                    {btn.label} ({btn.id})
                  </option>
                ))}
              </select>
            </div>

            <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
              <div className="relative">
                <MagnifyingGlassIcon
                  className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Enter Grievance ID..."
                  aria-label="Lookup Grievance ID for sample trace"
                  className="min-h-[44px] pl-9 pr-3 py-2 rounded-xl border border-slate-300 font-mono text-xs sm:text-sm text-slate-900 focus:border-[#0B2545]"
                />
              </div>
              <button
                type="submit"
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
              >
                Inspect Trace
              </button>
            </form>
          </div>
        </section>

        {/* Trace Detail */}
        <AnimatePresence mode="wait">
          {!explainability ? (
            <motion.div
              key="empty"
              initial={prefersReduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: CIVIC_EASE }}
            >
              <EmptyState
                title="Case trace not found"
                description="No matching grievance found."
                actionLabel={ENABLE_BACKEND_API ? undefined : 'Load Sensitive Sample'}
                onAction={() => {
                  setSelectedId(scenarios.sensitive);
                  setSearchInput(scenarios.sensitive);
                }}
              />
            </motion.div>
          ) : (
            <motion.div
              key={explainability.grievance_id}
              initial={prefersReduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
              transition={{ duration: 0.24, ease: CIVIC_EASE }}
              className="space-y-5"
            >
            {/* Explainability Header Card */}
            <section
              aria-label="Case Trace Summary"
              className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 shadow-2xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-extrabold text-[#0B2545]">
                      {explainability.grievance_id}
                    </span>
                    {!ENABLE_BACKEND_API && <AiSuggestionLabel text="Sample Trace • AI suggestion" />}
                    <PolicyBadge
                      sensitive={explainability.policy_flags.sensitive}
                      identityHiding={explainability.policy_flags.identity_hiding}
                      needsReview={!explainability.policy_flags.auto_resolution_allowed}
                      compact
                    />
                  </div>
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                    {explainability.category_id}: {explainability.subcategory} ({explainability.category})
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-700">
                    Recommended Dept: <strong>{explainability.recommended_department_name}</strong> (
                    <span className="font-mono">{explainability.recommended_department_id}</span>) •
                    Priority: <strong>{explainability.recommended_priority}</strong>
                  </p>
                </div>

                <div className="w-full sm:w-56">
                  {!ENABLE_BACKEND_API && <ConfidenceMeter
                    confidence={explainability.confidence_score}
                    label="Sample Classifier Confidence"
                  />}
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
                <p className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                  Routing rationale
                </p>
                <p className="text-sm text-slate-800">{explainability.rationale}</p>
                {explainability.matched_keywords.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-xs font-semibold text-slate-600">Matched tokens:</span>
                    {explainability.matched_keywords.map((kw) => (
                      <span
                        key={kw}
                        className="px-2 py-0.5 rounded-md bg-white border border-slate-200 font-mono text-xs text-slate-700"
                      >
                        {kw}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Agent Timeline */}
            <AgentTimeline
              steps={timelineSteps}
              title="Case history"
              sampleNotice="Recorded actions"
              defaultExpanded
            />

            {/* Supporting Historical Evidence */}
            <section aria-label="Sample Historical Evidence" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[#0B2545]">
                  Similar cases
                </h3>
                <span className="text-xs text-slate-600">
                  Based on category and keyword overlap
                </span>
              </div>

              {explainability.similar_cases.length === 0 ? (
                <EmptyState
                  title="No similar historical precedents"
                  description="No matching grievances exceeded the similarity threshold for this case."
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {explainability.similar_cases.map((sim) => (
                    <EvidenceCard
                      key={sim.grievance_id}
                      caseId={sim.grievance_id}
                      title={sim.subcategory}
                      category={sim.category_id}
                      location={sim.broad_location_taluka}
                      status={sim.status}
                      similarityScore={sim.similarity_score}
                      summary={sim.resolution_text}
                      to={`/officer/cases/${encodeURIComponent(sim.grievance_id)}`}
                    />
                  ))}
                </div>
              )}
            </section>
          </motion.div>
        )}
        </AnimatePresence>

        {/* Seed Integrity Summary & Synthetic Evaluation Disclaimer (Bottom of Page) */}
        <div className="space-y-3">
          <section
            aria-label="Seed Integrity Summary"
            className="rounded-2xl border border-slate-200 bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-700"
          >
            <span>
              <strong>Data source:</strong> {seedMeta.counts.categories} categories •{' '}
              {seedMeta.counts.departments} departments • {seedMeta.counts.history} history rows •{' '}
              {seedMeta.counts.talukas} talukas
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800">
              <span className="w-2 h-2 rounded-full bg-emerald-600" aria-hidden="true" />
              Policy Anomalies: {seedMeta.policyAnomalyCount}
            </span>
          </section>

          <section
            aria-label="Synthetic Evaluation Notice"
            className="rounded-2xl border border-blue-200 bg-blue-50 p-4 flex items-start gap-3"
          >
            <InformationCircleIcon className="w-5 h-5 text-[#0B2545] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-xs sm:text-sm text-[#0B2545] space-y-1">
              <p className="font-bold">
                Case data source
              </p>
              <p className="text-slate-700">{evalMetrics.data_origin_note}</p>
            </div>
          </section>
        </div>
      </OfficerLayout>
    </RequireRole>
  );
}
