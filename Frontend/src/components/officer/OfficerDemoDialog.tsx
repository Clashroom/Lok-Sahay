import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import { CIVIC_EASE } from '../../lib/motion';
import { useApp } from '../../context/AppContext';
import { officerTranslations } from '../../config/officerI18n';

export interface DemoScenarioIds {
  routine: string;
  sensitive: string;
  duplicateCluster: string;
  slaBreach: string;
  resolved: string;
}

export interface OfficerDemoDialogProps {
  open: boolean;
  onClose: () => void;
  scenarioIds: DemoScenarioIds;
}

export default function OfficerDemoDialog({
  open,
  onClose,
  scenarioIds,
}: OfficerDemoDialogProps) {
  const prefersReduced = useReducedMotion();
  const { language } = useApp();
  const dd = officerTranslations[language].demoDialog;
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      const timer = window.setTimeout(() => {
        dialogRef.current?.focus();
      }, 20);
      return () => window.clearTimeout(timer);
    } else if (previousFocusRef.current) {
      previousFocusRef.current.focus();
      previousFocusRef.current = null;
    }
  }, [open]);

  const scenarios = [
    {
      id: scenarioIds.routine,
      label: dd.routineLabel,
      dot: 'bg-emerald-500',
      pill: 'bg-emerald-50 text-emerald-900 border-emerald-200',
      tag: dd.routineTag,
    },
    {
      id: scenarioIds.sensitive,
      label: dd.sensitiveLabel,
      dot: 'bg-red-500',
      pill: 'bg-red-50 text-red-900 border-red-200',
      tag: dd.sensitiveTag,
    },
    {
      id: scenarioIds.duplicateCluster,
      label: dd.duplicateLabel,
      dot: 'bg-amber-500',
      pill: 'bg-amber-50 text-amber-950 border-amber-200',
      tag: dd.duplicateTag,
    },
    {
      id: scenarioIds.slaBreach,
      label: dd.slaBreachLabel,
      dot: 'bg-red-500',
      pill: 'bg-red-50 text-red-900 border-red-200',
      tag: dd.slaBreachTag,
    },
    {
      id: scenarioIds.resolved,
      label: dd.resolvedLabel,
      dot: 'bg-emerald-500',
      pill: 'bg-emerald-50 text-emerald-900 border-emerald-200',
      tag: dd.resolvedTag,
    },
  ];

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="demo-scenarios-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <motion.div
            initial={prefersReduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReduced ? undefined : { opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-900/45 backdrop-blur-[2px]"
            aria-hidden="true"
          />
          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            initial={prefersReduced ? false : { opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? undefined : { opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.2, ease: CIVIC_EASE }}
            className="relative z-10 w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden focus:outline-none"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50/70">
              <div>
                <h2
                  id="demo-scenarios-dialog-title"
                  className="text-base font-extrabold text-[#0B2545]"
                >
                  {dd.title}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {dd.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={dd.closeAria}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-[#0B2545] hover:bg-slate-200/60 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-2.5">
              {scenarios.map((item) => (
                <Link
                  key={item.id}
                  to={`/officer/cases/${item.id}`}
                  onClick={onClose}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white hover:border-[#C2410C]/50 hover:bg-orange-50/30 px-4 py-3 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#0B2545] truncate">{item.label}</p>
                    <p className="font-mono text-xs text-slate-600 mt-0.5">{item.id}</p>
                  </div>
                  <span
                    className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-xs font-semibold ${item.pill}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${item.dot}`} aria-hidden="true" />
                    <span>{item.tag}</span>
                  </span>
                </Link>
              ))}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
