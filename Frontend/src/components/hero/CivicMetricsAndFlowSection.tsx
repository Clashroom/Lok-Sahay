import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  GitBranch,
  MessageSquareText,
  Mic,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import FeatureSection, {
  type FeatureSectionItem,
} from '@/components/ui/feature-section';
import { ShieldGovIcon } from '@/components/icons/GovIcons';
import { useApp } from '@/context/AppContext';
import { CIVIC_EASE, CIVIC_VIEWPORT } from '@/lib/motion';
import type { LandingPipelineStep } from '@/config/landingConfig';

function VisualFrame({ children }: { children: ReactNode }) {
  return (
    <div className="size-full p-3 sm:p-5 flex items-stretch justify-stretch">
      <div className="w-full h-full rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-6 shadow-sm flex flex-col justify-between gap-4">
        {children}
      </div>
    </div>
  );
}

const INTAKE_MODES = [
  {
    id: 'chat',
    icon: MessageSquareText,
    label: 'Guided Chat',
    summary: 'Conversational intake with instant ward detection',
  },
  {
    id: 'voice',
    icon: Mic,
    label: 'Voice Note',
    summary: 'Speak naturally in English, हिन्दी, or मराठी',
  },
  {
    id: 'form',
    icon: FileText,
    label: '3-Step Form',
    summary: 'Structured filing with photo & locality attachment',
  },
] as const;

function StepVisual({
  step,
  index,
}: {
  step: LandingPipelineStep;
  index: number;
}) {
  const [intakeMode, setIntakeMode] = useState<'chat' | 'voice' | 'form'>('chat');
  const [closureChoice, setClosureChoice] = useState<'confirm' | 'reopen'>('confirm');

  const activeModeObj =
    INTAKE_MODES.find((m) => m.id === intakeMode) ?? INTAKE_MODES[0];

  const footerCta = (
    <div className="pt-3 border-t border-slate-100 flex flex-col items-stretch sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
      <span className="text-xs font-medium text-slate-500 sm:truncate">
        {step.guarantee}
      </span>
      <Link
        to={step.actionTo}
        className="group/cta w-full sm:w-auto shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0B2545] hover:bg-[#C2410C] text-white px-4 py-2.5 sm:py-2 text-xs font-semibold transition-colors duration-200"
      >
        <span>{step.actionLabel}</span>
        <ArrowRight className="size-3.5 transition-transform duration-200 group-hover/cta:translate-x-0.5" />
      </Link>
    </div>
  );

  // Step 01: Citizen Intake (Plain typographic labels, no pill badges)
  if (step.id === 'intake' || index === 0) {
    return (
      <VisualFrame>
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <span className="font-mono text-xs font-bold tracking-wide text-[#0B2545]">
            STEP {step.stepNo} • {step.shortTitle}
          </span>
          <span className="text-xs font-semibold text-[#047857]">
            PII Protected
          </span>
        </div>

        <div className="space-y-3 my-auto py-1 sm:py-2">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-2.5">
            {INTAKE_MODES.map(({ id, icon: Icon, label }) => {
              const isSelected = intakeMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setIntakeMode(id)}
                  aria-pressed={isSelected}
                  className={
                    isSelected
                      ? 'min-h-[44px] flex flex-row sm:flex-col items-center justify-start sm:justify-center gap-2.5 sm:gap-1.5 rounded-xl bg-[#0B2545] px-3.5 py-2.5 sm:py-3 text-xs font-semibold text-white shadow-xs transition-all duration-150 cursor-pointer'
                      : 'min-h-[44px] flex flex-row sm:flex-col items-center justify-start sm:justify-center gap-2.5 sm:gap-1.5 rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5 sm:py-3 text-xs font-medium text-slate-600 hover:bg-orange-50/60 hover:border-[#C2410C]/40 hover:text-[#0B2545] transition-all duration-150 cursor-pointer'
                  }
                >
                  <Icon className="size-4 shrink-0" aria-hidden />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <div className="rounded-xl bg-orange-50/70 border border-orange-200/70 px-3.5 sm:px-4 py-2.5 sm:py-3 flex flex-col items-start sm:flex-row sm:items-center justify-between gap-1 sm:gap-2 text-xs">
            <span className="font-semibold text-[#0B2545] sm:truncate">
              {activeModeObj.summary}
            </span>
            <span className="font-bold text-[#C2410C] shrink-0">
              EN • हिन्दी • मराठी
            </span>
          </div>
        </div>

        {footerCta}
      </VisualFrame>
    );
  }

  // Step 02: AI Routing & Policy (Plain typographic labels, no pill badges)
  if (step.id === 'triage' || index === 1) {
    return (
      <VisualFrame>
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <span className="font-mono text-xs font-bold tracking-wide text-[#0B2545]">
            STEP {step.stepNo} • {step.shortTitle}
          </span>
          <span className="text-xs font-semibold text-[#C2410C]">
            Policy RAG
          </span>
        </div>

        <div className="space-y-2.5 my-auto py-2">
          {[
            { label: 'Department & Taluka Tag', value: '94% Match', bar: '94%', color: 'bg-[#047857]' },
            { label: 'Duplicate Incident Cluster', value: 'Verified', bar: '100%', color: 'bg-[#0B2545]' },
            { label: 'Human Review Guardrail', value: '<75% Auto', bar: '75%', color: 'bg-[#EA580C]' },
          ].map((row) => (
            <div key={row.label} className="rounded-xl bg-slate-50 border border-slate-200/70 px-3.5 py-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#0B2545]">{row.label}</span>
                <span className="font-mono text-[11px] font-bold text-slate-600">
                  {row.value}
                </span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div className={`h-full rounded-full ${row.color}`} style={{ width: row.bar }} />
              </div>
            </div>
          ))}
        </div>

        {footerCta}
      </VisualFrame>
    );
  }

  // Step 03: Department SLA (Plain typographic status labels, no pill badges)
  if (step.id === 'action' || index === 2) {
    return (
      <VisualFrame>
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <span className="font-mono text-xs font-bold tracking-wide text-[#0B2545]">
            STEP {step.stepNo} • {step.shortTitle}
          </span>
          <span className="text-xs font-semibold text-[#0B2545]">
            Live SLA Clock
          </span>
        </div>

        <div className="space-y-2.5 my-auto py-2">
          {[
            { label: 'Nodal Officer Assigned', badge: 'Completed', tone: 'bg-[#047857]', textTone: 'text-[#047857]' },
            { label: 'Precedent & Field Inspection', badge: 'In Progress', tone: 'bg-[#EA580C]', textTone: 'text-[#C2410C]' },
            { label: 'Auto-Escalation Watchdog', badge: 'Armed', tone: 'bg-[#0B2545]', textTone: 'text-[#0B2545]' },
          ].map((item) => (
            <div
              key={item.label}
              className="flex items-center justify-between rounded-xl bg-slate-50 border border-slate-200/70 px-3.5 py-2.5 text-xs"
            >
              <span className="flex items-center gap-2.5 font-semibold text-[#0B2545]">
                <span className={`size-2 rounded-full ${item.tone}`} />
                {item.label}
              </span>
              <span className={`font-mono text-[11px] font-bold ${item.textTone}`}>
                {item.badge}
              </span>
            </div>
          ))}
        </div>

        {footerCta}
      </VisualFrame>
    );
  }

  // Step 04: Citizen Confirmation (Interactive buttons, plain typographic header labels)
  return (
    <VisualFrame>
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <span className="font-mono text-xs font-bold tracking-wide text-[#0B2545]">
          STEP {step.stepNo} • {step.shortTitle}
        </span>
        <span className="text-xs font-semibold text-[#047857]">
          Citizen Lock
        </span>
      </div>

      <div className="my-auto py-2 space-y-3">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <p className="text-xs font-bold text-[#0B2545]">
            {closureChoice === 'confirm'
              ? 'Ready for Citizen Closure Verification'
              : 'Escalated to Executive Engineer Review'}
          </p>
          <p className="text-xs text-slate-600 mt-1 leading-relaxed">
            {closureChoice === 'confirm'
              ? 'Officers post resolution evidence & notes. Tickets remain open until you verify the work.'
              : 'Reopening flags the ticket for senior officer inspection with full audit history preserved.'}
          </p>
          <div className="mt-3.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <button
              type="button"
              onClick={() => setClosureChoice('confirm')}
              aria-pressed={closureChoice === 'confirm'}
              className={
                closureChoice === 'confirm'
                  ? 'inline-flex flex-1 min-h-[40px] items-center justify-center rounded-xl bg-[#047857] px-3 py-2.5 text-xs font-semibold text-white shadow-xs transition-all cursor-pointer'
                  : 'inline-flex flex-1 min-h-[40px] items-center justify-center rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-[#0B2545] hover:border-[#047857] transition-all cursor-pointer'
              }
            >
              Confirm Closure
            </button>
            <button
              type="button"
              onClick={() => setClosureChoice('reopen')}
              aria-pressed={closureChoice === 'reopen'}
              className={
                closureChoice === 'reopen'
                  ? 'inline-flex flex-1 min-h-[40px] items-center justify-center rounded-xl bg-[#C2410C] px-3 py-2.5 text-xs font-semibold text-white shadow-xs transition-all cursor-pointer'
                  : 'inline-flex flex-1 min-h-[40px] items-center justify-center rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-[#0B2545] hover:border-[#C2410C] transition-all cursor-pointer'
              }
            >
              Reopen Ticket
            </button>
          </div>
        </div>
      </div>

      {footerCta}
    </VisualFrame>
  );
}

const STEP_ICONS = [MessageSquareText, GitBranch, Clock, CheckCircle2] as const;

export default function CivicMetricsAndFlowSection() {
  const { t } = useApp();
  const { hero } = t;
  const prefersReduced = useReducedMotion();

  const features: FeatureSectionItem[] = hero.pipelineSteps.map((step, index) => {
    const Icon = STEP_ICONS[index] ?? CheckCircle2;
    return {
      id: step.id,
      title: `${step.stepNo}. ${step.shortTitle}`,
      description: (
        <>
          <span className="block text-[#0B2545] font-semibold mb-1">
            {step.title}
          </span>
          <span className="text-slate-600">{step.description}</span>
        </>
      ),
      icon: <Icon aria-hidden />,
      visual: <StepVisual step={step} index={index} />,
    };
  });

  return (
    <section
      aria-labelledby="civic-flow-heading"
      className="w-full px-4 sm:px-6 lg:px-10 xl:px-12 py-8 sm:py-12 bg-white border-t border-slate-200/80"
    >
      <div className="max-w-6xl mx-auto space-y-8 sm:space-y-9">
        {/* Centered Lok Sahay Section Header with Animated Divider Lines */}
        <motion.div
          initial={prefersReduced ? false : { y: 10 }}
          whileInView={{ y: 0 }}
          viewport={CIVIC_VIEWPORT}
          transition={{ duration: 0.5, ease: CIVIC_EASE }}
          className="text-center max-w-2xl mx-auto"
        >
          <div className="flex items-center justify-center">
            <motion.div
              initial={prefersReduced ? false : { scaleX: 0 }}
              whileInView={{ scaleX: 1 }}
              viewport={CIVIC_VIEWPORT}
              transition={{ duration: 0.6, ease: CIVIC_EASE }}
              className="hidden sm:block h-[1px] bg-slate-300 w-20 rounded-full origin-right shrink-0"
            />
            <div className="sm:mx-5 flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2.5 text-center">
              <ShieldGovIcon className="w-6 h-6 text-[#C2410C] shrink-0" />
              <h2
                id="civic-flow-heading"
                className="text-xl sm:text-3xl font-bold tracking-tight text-[#0B2545] md:whitespace-nowrap text-balance"
              >
                {hero.pipelineHeading}
              </h2>
            </div>
            <motion.div
              initial={prefersReduced ? false : { scaleX: 0 }}
              whileInView={{ scaleX: 1 }}
              viewport={CIVIC_VIEWPORT}
              transition={{ duration: 0.6, ease: CIVIC_EASE }}
              className="hidden sm:block h-[1px] bg-slate-300 w-20 rounded-full origin-left shrink-0"
            />
          </div>
          <p className="mt-2.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
            {hero.pipelineSubheading}
          </p>
        </motion.div>

        <FeatureSection
          features={features}
          interval={8000}
          visualClassName="h-auto lg:h-[23.5rem]"
        />
      </div>
    </section>
  );
}
