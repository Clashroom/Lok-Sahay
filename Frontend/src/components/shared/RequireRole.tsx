import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { ShieldCheckIcon, LockClosedIcon } from '@heroicons/react/24/outline';
import { CIVIC_SPRING } from '../../lib/motion';
import { getSession, subscribeSession } from '../../services/authSession';
import { useApp } from '../../context/AppContext';
import type { UserRole, UserSession } from '../../types/domain';
import TopGovBar from '../common/TopGovBar';
import MainNavbar from '../common/MainNavbar';
import BottomFooterStrip from '../common/BottomFooterStrip';

export interface RequireRoleProps {
  allowedRoles: UserRole[];
  children: ReactNode;
}

export default function RequireRole({ allowedRoles, children }: RequireRoleProps) {
  const { openModal } = useApp();
  const [session, setSession] = useState<UserSession | null>(() => getSession());
  const prefersReduced = useReducedMotion();

  useEffect(() => subscribeSession((next) => setSession(next)), []);

  if (session && session.authenticated && allowedRoles.includes(session.role)) {
    return <>{children}</>;
  }

  const isWrongRole = Boolean(session && session.authenticated && !allowedRoles.includes(session.role));

  const isCitizenOnly =
    allowedRoles.length === 1 && allowedRoles[0] === 'citizen';

  const headingText = isWrongRole
    ? isCitizenOnly
      ? 'Citizen Session Required'
      : 'Authorized Officer Access Required'
    : isCitizenOnly
      ? 'Citizen Sign-In Required'
      : 'Officer / Admin Sign-In Required';

  const bodyText = isWrongRole
    ? isCitizenOnly
      ? 'Your current session is not a citizen account. Sign out or sign in with a Citizen credential to access the Citizen Dashboard.'
      : 'Your current session does not have permission for this console. Sign in with an Officer or Admin account to continue.'
    : isCitizenOnly
      ? 'Sign in with your citizen mobile number and OTP to inspect your grievances, SLA deadlines, and closure confirmations.'
      : 'This governance console is restricted to authorized municipal duty officers and nodal administrators. Sign in to inspect cases, clusters, and policy controls.';

  const ctaText = isCitizenOnly ? 'Sign In as Citizen' : 'Sign In as Officer / Admin';
  const backText = isCitizenOnly ? 'Back to Home' : 'Back to Citizen Portal';

  return (
    <div className="min-h-screen bg-[#F7F9FC] flex flex-col font-sans text-slate-900">
      <TopGovBar />
      <MainNavbar />

      <main
        id="main-content"
        className="flex-1 w-full max-w-2xl mx-auto px-4 sm:px-6 py-12 sm:py-16 flex items-center justify-center"
      >
        <motion.section
          aria-labelledby="require-role-heading"
          initial={prefersReduced ? false : { opacity: 0, y: 12, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={CIVIC_SPRING}
          className="w-full rounded-2xl border border-slate-200 bg-white shadow-sm p-6 sm:p-8 text-center space-y-5"
        >
          <div className="mx-auto w-14 h-14 rounded-2xl bg-[#0B2545] text-white flex items-center justify-center">
            {isWrongRole ? (
              <LockClosedIcon className="w-7 h-7 text-orange-300" aria-hidden="true" />
            ) : (
              <ShieldCheckIcon className="w-7 h-7 text-orange-300" aria-hidden="true" />
            )}
          </div>

          <div className="space-y-2">
            <h1 id="require-role-heading" className="text-xl sm:text-2xl font-extrabold text-[#0B2545]">
              {headingText}
            </h1>
            <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
              {bodyText}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => openModal('login')}
              className="min-h-[44px] inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-sm font-bold shadow-sm transition-colors cursor-pointer"
            >
              {ctaText}
            </button>
            <Link
              to="/"
              className="min-h-[44px] inline-flex items-center justify-center px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0B2545] text-sm font-semibold transition-colors"
            >
              {backText}
            </Link>
          </div>
        </motion.section>
      </main>

      <BottomFooterStrip />
    </div>
  );
}
