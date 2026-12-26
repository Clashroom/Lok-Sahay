import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { AUTH_EASE, type AuthStatusMessageData } from './authTypes';

interface AuthStatusMessageProps {
  message: AuthStatusMessageData | null;
  className?: string;
}

const TONE_STYLES = {
  error: {
    container: 'bg-red-50 border-red-200 text-red-900',
    icon: AlertCircle,
    iconClass: 'text-red-600',
    role: 'alert' as const,
    ariaLive: 'assertive' as const,
  },
  success: {
    container: 'bg-emerald-50 border-emerald-200 text-emerald-900',
    icon: CheckCircle2,
    iconClass: 'text-emerald-600',
    role: 'status' as const,
    ariaLive: 'polite' as const,
  },
  info: {
    container: 'bg-sky-50 border-sky-200 text-sky-950',
    icon: Info,
    iconClass: 'text-[#0B2545]',
    role: 'status' as const,
    ariaLive: 'polite' as const,
  },
};

export default function AuthStatusMessage({ message, className = '' }: AuthStatusMessageProps) {
  const prefersReduced = useReducedMotion();

  return (
    <AnimatePresence initial={false}>
      {message && (
        <motion.div
          key={`${message.tone}-${message.text}`}
          initial={prefersReduced ? false : { opacity: 0, height: 0, y: -4 }}
          animate={{ opacity: 1, height: 'auto', y: 0 }}
          exit={prefersReduced ? undefined : { opacity: 0, height: 0, y: -4 }}
          transition={{ duration: 0.18, ease: AUTH_EASE }}
          className={`overflow-hidden ${className}`}
        >
          {(() => {
            const style = TONE_STYLES[message.tone];
            const Icon = style.icon;
            return (
              <div
                role={style.role}
                aria-live={style.ariaLive}
                className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs sm:text-[13px] font-medium leading-snug ${style.container}`}
              >
                <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${style.iconClass}`} aria-hidden="true" />
                <span>{message.text}</span>
              </div>
            );
          })()}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
