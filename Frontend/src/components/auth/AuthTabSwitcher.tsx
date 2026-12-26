import type { KeyboardEvent, RefObject } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Building2, Users } from 'lucide-react';
import { AUTH_EASE, type AuthTab } from './authTypes';

interface AuthTabSwitcherProps {
  activeTab: AuthTab;
  onChange: (tab: AuthTab) => void;
  citizenLabel: string;
  authorityLabel: string;
  groupLabel: string;
  disabled?: boolean;
  citizenTabRef: RefObject<HTMLButtonElement | null>;
  authorityTabRef: RefObject<HTMLButtonElement | null>;
}

export default function AuthTabSwitcher({
  activeTab,
  onChange,
  citizenLabel,
  authorityLabel,
  groupLabel,
  disabled = false,
  citizenTabRef,
  authorityTabRef,
}: AuthTabSwitcherProps) {
  const prefersReduced = useReducedMotion();

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    let next: AuthTab | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      next = activeTab === 'citizen' ? 'authority' : 'citizen';
    } else if (e.key === 'Home') {
      next = 'citizen';
    } else if (e.key === 'End') {
      next = 'authority';
    }
    if (!next) return;
    e.preventDefault();
    onChange(next);
    if (next === 'citizen') {
      citizenTabRef.current?.focus();
    } else {
      authorityTabRef.current?.focus();
    }
  };

  const tabs: Array<{
    id: AuthTab;
    label: string;
    Icon: typeof Users;
    ref: RefObject<HTMLButtonElement | null>;
  }> = [
    { id: 'citizen', label: citizenLabel, Icon: Users, ref: citizenTabRef },
    { id: 'authority', label: authorityLabel, Icon: Building2, ref: authorityTabRef },
  ];

  return (
    <div
      role="tablist"
      aria-label={groupLabel}
      className="relative mx-auto grid grid-cols-2 w-full max-w-[300px] rounded-xl bg-[#F1F5F9] border border-slate-200/80 shadow-[inset_0_1px_2px_rgba(11,37,69,0.06)]"
    >
      {tabs.map(({ id, label, Icon, ref }) => {
        const isActive = activeTab === id;
        return (
          <button
            key={id}
            ref={ref}
            id={`auth-tab-${id}`}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-controls={`auth-panel-${id}`}
            tabIndex={isActive ? 0 : -1}
            disabled={disabled}
            onKeyDown={handleKeyDown}
            onClick={() => {
              if (!isActive && !disabled) onChange(id);
            }}
            className={`relative z-10 min-h-[44px] px-4 py-2 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-semibold whitespace-nowrap transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/60 focus-visible:ring-offset-1 ${
              isActive
                ? 'text-white'
                : 'text-[#0B2545] hover:text-[#C2410C]'
            } ${disabled ? 'cursor-not-allowed opacity-80' : 'cursor-pointer'}`}
          >
            {isActive && (
              <motion.span
                layoutId="auth-segmented-active-pill"
                aria-hidden="true"
                transition={
                  prefersReduced
                    ? { duration: 0 }
                    : { duration: 0.22, ease: AUTH_EASE }
                }
                className="absolute inset-0 -z-10 rounded-xl bg-[#C2410C] shadow-[0_2px_8px_rgba(194,65,12,0.28)]"
              />
            )}
            <Icon className="w-4 h-4 shrink-0" strokeWidth={2} aria-hidden="true" />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
