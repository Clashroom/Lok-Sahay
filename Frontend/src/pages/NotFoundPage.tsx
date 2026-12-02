import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import TopGovBar from '../components/common/TopGovBar';
import MainNavbar from '../components/common/MainNavbar';
import BottomFooterStrip from '../components/common/BottomFooterStrip';
import { useApp } from '../context/AppContext';
import { NOT_FOUND_ROUTES } from '../config/notFoundConfig';
import { CIVIC_EASE } from '../lib/motion';
import {
  AlertTriangleGovIcon,
  ArrowLeftGovIcon,
  PencilEditGovIcon,
  SearchGovIcon,
} from '../components/icons/GovIcons';

export default function NotFoundPage() {
  const { t } = useApp();
  const { notFound } = t;
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    document.title = `${notFound.code} - ${notFound.title} | ${t.common.portalName}`;
  }, [notFound.code, notFound.title, t.common.portalName]);

  return (
    <div className="min-h-screen bg-[#F7F9FC] flex flex-col font-sans text-slate-900">
      <TopGovBar />
      <MainNavbar />

      <main
        id="main-content"
        className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 flex items-center justify-center"
      >
        <motion.section
          aria-labelledby="not-found-heading"
          initial={prefersReduced ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: CIVIC_EASE }}
          className="relative overflow-hidden w-full bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-10 text-center space-y-6"
        >
          <motion.span
            aria-hidden="true"
            initial={prefersReduced ? false : { scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.65, ease: CIVIC_EASE, delay: 0.12 }}
            className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-[#0B2545] via-[#C2410C] to-[#047857] origin-left"
          />

          <div className="mx-auto w-14 h-14 rounded-2xl bg-orange-50 border border-orange-200 text-[#C2410C] flex items-center justify-center">
            <AlertTriangleGovIcon className="w-7 h-7" />
          </div>

          <div className="space-y-3">
            <span className="inline-flex items-center px-2.5 py-1 rounded border border-slate-300 bg-slate-50 font-mono text-xs font-bold uppercase tracking-wider text-[#102E54]">
              {notFound.badge}
            </span>
            <h1
              id="not-found-heading"
              className="text-3xl sm:text-4xl font-extrabold text-[#102E54] tracking-tight"
            >
              {notFound.title}
            </h1>
            <p className="text-sm sm:text-base font-semibold text-slate-700 max-w-xl mx-auto">
              {notFound.subtitle}
            </p>
            <p className="text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
              {notFound.description}
            </p>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              to={NOT_FOUND_ROUTES.home}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#102E54] hover:bg-[#0B2545] active:scale-[0.98] text-white text-sm font-bold shadow-sm transition-[background-color,transform] duration-150"
            >
              <ArrowLeftGovIcon className="w-4 h-4" />
              <span>{notFound.homeBtn}</span>
            </Link>

            <Link
              to={NOT_FOUND_ROUTES.intake}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] active:scale-[0.98] text-white text-sm font-bold shadow-sm transition-[background-color,transform] duration-150"
            >
              <PencilEditGovIcon className="w-4 h-4" />
              <span>{notFound.intakeBtn}</span>
            </Link>

            <Link
              to={NOT_FOUND_ROUTES.tracker}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white hover:bg-slate-50 active:scale-[0.98] border border-slate-300 text-[#102E54] text-sm font-bold transition-[background-color,transform] duration-150"
            >
              <SearchGovIcon className="w-4 h-4" />
              <span>{notFound.trackerBtn}</span>
            </Link>
          </div>
        </motion.section>
      </main>

      <BottomFooterStrip />
    </div>
  );
}
