import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpIcon, EnvelopeIcon } from '@heroicons/react/24/outline';
import { motion, useReducedMotion } from 'motion/react';
import { PhoneCallGovIcon } from '../icons/GovIcons';
import { useApp } from '../../context/AppContext';
import { CONTACT_CHANNELS, LANGUAGE_OPTIONS } from '../../config/siteConfig';
import { LANDING_ROUTES } from '../../config/landingConfig';
import { CIVIC_EASE, CIVIC_VIEWPORT } from '../../lib/motion';
import lokSahayIcon from '../../assets/lok-sahay-icon.png';
import monumentsFooterSilhouette from '../../assets/monuments-footer-silhouette.png';

export default function BottomFooterStrip() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { language, setLanguage, t } = useApp();
  const prefersReduced = useReducedMotion();

  const handleFaqClick = () => {
    if (pathname === '/') {
      document.getElementById('faqs')?.scrollIntoView({ behavior: 'smooth' });
    } else {
      navigate(`/${LANDING_ROUTES.faqsHash}`);
    }
  };

  const handleContactClick = () => {
    if (pathname === '/') {
      document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' });
    } else {
      navigate(`/${LANDING_ROUTES.contactHash}`);
    }
  };

  const handleScrollTop = () => {
    window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
  };

  const focusClass =
    'transition-colors duration-300 ease-in-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-300 rounded';

  return (
    <footer className="relative bg-[#0B2545] text-white font-sans border-t-4 border-[#C2410C] overflow-hidden shrink-0 w-full">
      {/* Subtle Monument Skyline Watermark */}
      <div
        className="pointer-events-none select-none absolute inset-x-0 bottom-0 h-28 opacity-[0.06] bg-bottom bg-repeat-x"
        style={{
          backgroundImage: `url(${monumentsFooterSilhouette})`,
          backgroundSize: 'auto 100%',
        }}
        aria-hidden="true"
      />

      {/* Fluid edge margins matching TopGovBar and MainNavbar */}
      <div className="relative z-10 w-full px-4 sm:px-6 lg:px-10 xl:px-12 py-5 sm:py-6 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          {/* Brand Summary */}
          <div className="md:col-span-5 flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-white p-1 flex items-center justify-center shrink-0 shadow-xs mt-0.5">
              <img src={lokSahayIcon} alt="Lok Sahay" className="w-full h-full object-contain" />
            </div>
            <div className="space-y-1 min-w-0">
              <h2 className="font-sans text-base sm:text-lg font-bold tracking-tight text-white leading-snug">
                {t.footer.brandTitle}
              </h2>
              <p className="text-xs font-medium text-slate-200 leading-relaxed">
                {t.footer.brandSubtitle}
              </p>
              <p className="text-xs font-normal text-slate-300 leading-relaxed">
                {t.footer.accessibilityNote}
              </p>
            </div>
          </div>

          {/* Compact Navigation Links (shifted right, 2 sub-columns) */}
          <nav
            aria-label={t.footer.quickLinksTitle}
            className="md:col-span-4 md:pl-6 lg:pl-12 grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs sm:text-[13px]"
          >
            <div className="space-y-1.5">
              <h3 className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-orange-200 pb-0.5">
                {t.footer.quickLinksTitle}
              </h3>
              <ul className="space-y-1">
                <li>
                  <Link
                    to="/"
                    className={`inline-flex py-0.5 font-normal text-slate-100 hover:text-orange-200 hover:underline transition-colors ${focusClass}`}
                  >
                    {t.nav.home}
                  </Link>
                </li>
                <li>
                  <Link
                    to={LANDING_ROUTES.intake}
                    className={`inline-flex py-0.5 font-normal text-slate-100 hover:text-orange-200 hover:underline transition-colors ${focusClass}`}
                  >
                    {t.nav.fileGrievance}
                  </Link>
                </li>
                <li>
                  <Link
                    to={LANDING_ROUTES.tracker}
                    className={`inline-flex py-0.5 font-normal text-slate-100 hover:text-orange-200 hover:underline transition-colors ${focusClass}`}
                  >
                    {t.nav.trackStatus}
                  </Link>
                </li>
                <li>
                  <Link
                    to="/about"
                    className={`inline-flex py-0.5 font-normal text-slate-100 hover:text-orange-200 hover:underline transition-colors ${focusClass}`}
                  >
                    {language === 'hi' ? 'हमारे बारे में' : language === 'mr' ? 'आमच्याबद्दल' : 'About'}
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-1.5">
              <h3 className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-orange-200 pb-0.5">
                {t.footer.supportColumnTitle}
              </h3>
              <ul className="space-y-1">
                <li>
                  <Link
                    to="/about"
                    className={`inline-flex py-0.5 font-normal text-slate-100 hover:text-orange-200 hover:underline transition-colors ${focusClass}`}
                  >
                    {t.footer.howItWorksLabel}
                  </Link>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={handleFaqClick}
                    className={`inline-flex py-0.5 text-left font-normal text-slate-100 hover:text-orange-200 hover:underline transition-colors cursor-pointer ${focusClass}`}
                  >
                    {t.nav.faqs}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={handleContactClick}
                    className={`inline-flex py-0.5 text-left font-normal text-slate-100 hover:text-orange-200 hover:underline transition-colors cursor-pointer ${focusClass}`}
                  >
                    {t.nav.contactUs}
                  </button>
                </li>
                <li>
                  <Link
                    to="/officer"
                    className={`inline-flex py-0.5 font-normal text-slate-100 hover:text-orange-200 hover:underline transition-colors ${focusClass}`}
                  >
                    {t.footer.officerDeskLabel}
                  </Link>
                </li>
              </ul>
            </div>
          </nav>

          {/* Compact Helpline & Language Quick Switch */}
          <div className="md:col-span-3 md:text-right space-y-2">
            <h3 className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-orange-200">
              {t.footer.helplineTitle}
            </h3>
            <div className="flex flex-col md:items-end gap-1 text-xs sm:text-[13px]">
              <a
                href={CONTACT_CHANNELS.tollFreeHref}
                className={`inline-flex items-center gap-2 font-sans font-semibold tabular-nums text-white hover:text-orange-200 transition-colors ${focusClass}`}
              >
                <PhoneCallGovIcon className="w-4 h-4 text-orange-300 shrink-0" />
                <span>{t.footer.helplineTollFree}</span>
              </a>
              <a
                href={CONTACT_CHANNELS.emailHref}
                className={`inline-flex items-center gap-2 font-sans font-normal text-xs text-slate-200 hover:text-orange-200 transition-colors ${focusClass}`}
              >
                <EnvelopeIcon className="w-3.5 h-3.5 text-orange-300 shrink-0" aria-hidden="true" />
                <span>clashroom.dev@gmail.com</span>
              </a>
            </div>

            <div
              className="flex flex-wrap md:justify-end gap-1.5 pt-1"
              role="group"
              aria-label={t.topBar.languageLabel}
            >
              {LANGUAGE_OPTIONS.map((opt) => {
                const isSelected = language === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => setLanguage(opt.code)}
                    aria-pressed={isSelected}
                    className={`min-h-[30px] px-2.5 py-0.5 rounded text-xs font-semibold border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-white text-[#0B2545] border-white'
                        : 'bg-white/5 text-slate-100 border-white/20 hover:bg-white/15'
                    } ${focusClass}`}
                  >
                    {opt.nativeLabel}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Animated Tricolor Hairline */}
        <motion.div
          aria-hidden="true"
          initial={prefersReduced ? false : { scaleX: 0 }}
          whileInView={{ scaleX: 1 }}
          viewport={CIVIC_VIEWPORT}
          transition={{ duration: 1.5, ease: CIVIC_EASE }}
          className="h-[1.5px] w-full origin-center bg-gradient-to-r from-[#EA580C] via-white/70 to-[#10B981] rounded-full"
        />

        {/* Compact Legal & Motto Strip */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-200">
          <p className="font-medium text-orange-200">{t.footer.slogan}</p>
          <div className="flex items-center gap-3">
            <p className="text-slate-300 tabular-nums">{t.footer.copyright}</p>
            <button
              type="button"
              onClick={handleScrollTop}
              className={`group min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-semibold text-white transition-colors cursor-pointer ${focusClass}`}
            >
              <span>{t.footer.backToTopLabel}</span>
              <ArrowUpIcon
                className="w-3 h-3 transition-transform duration-150 group-hover:-translate-y-0.5"
                aria-hidden="true"
              />
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
