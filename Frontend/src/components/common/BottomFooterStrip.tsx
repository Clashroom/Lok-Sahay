import { Link, useLocation } from 'react-router-dom';
import { PhoneCallGovIcon } from '../icons/GovIcons';
import { useApp } from '../../context/AppContext';
import { CONTACT_CHANNELS } from '../../config/siteConfig';
import { LANDING_ROUTES } from '../../config/landingConfig';
import monumentsFooterSilhouette from '../../assets/monuments-footer-silhouette.png';
import tricolorFooterWave from '../../assets/tricolor-footer-wave-clean.png';

export default function BottomFooterStrip() {
  const { pathname } = useLocation();
  const { openModal, t } = useApp();

  const handleFaqClick = () => {
    if (pathname === '/') {
      document.getElementById('faqs')?.scrollIntoView({ behavior: 'smooth' });
    } else {
      openModal('faqs');
    }
  };

  return (
    <footer className="relative bg-[#102E54] text-white overflow-hidden border-t border-[#1b3e6d] shrink-0 w-full">
      {/* Background Monument Silhouette Overlay on the left */}
      <div
        className="absolute left-0 bottom-0 w-3/5 sm:w-2/5 h-28 pointer-events-none overflow-hidden select-none"
        aria-hidden="true"
      >
        <div
          className="w-full h-full opacity-15 bg-left-bottom bg-no-repeat"
          style={{
            backgroundImage: `url(${monumentsFooterSilhouette})`,
            backgroundSize: 'contain',
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-transparent via-[#102E54]/40 to-[#102E54]" />
        <div className="absolute inset-0 bg-gradient-to-l from-[#102E54] via-transparent to-transparent" />
      </div>

      {/* Right Corner: Flowing Indian Tricolour Ribbon Wave with seamless navy fade */}
      <div
        className="hidden sm:block absolute right-0 bottom-0 h-16 w-56 pointer-events-none overflow-hidden select-none"
        aria-hidden="true"
      >
        <img
          src={tricolorFooterWave}
          alt=""
          className="h-full w-full object-cover object-right-bottom opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#102E54] via-[#102E54]/75 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#102E54] via-[#102E54]/65 to-transparent" />
      </div>

      <div className="relative z-10 w-full px-4 sm:px-6 lg:px-10 xl:px-12 py-6 sm:py-7">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          {/* Brand Column */}
          <div className="md:col-span-4 space-y-2">
            <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-white">
              {t.footer.brandTitle}
            </h2>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed max-w-sm">
              {t.footer.brandSubtitle}
            </p>
            <p className="text-xs text-slate-300 font-medium pt-0.5 leading-relaxed">
              {t.footer.accessibilityNote}
            </p>
          </div>

          {/* Quick Navigation Links */}
          <div className="md:col-span-4 space-y-1.5">
            <h3 className="text-sm font-bold text-white">{t.footer.quickLinksTitle}</h3>
            <nav
              aria-label={t.footer.quickLinksTitle}
              className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-xs sm:text-sm"
            >
              <Link
                to="/"
                className="min-h-[44px] inline-flex items-center text-slate-200 hover:text-white hover:underline transition-colors"
              >
                {t.nav.home}
              </Link>
              <Link
                to={LANDING_ROUTES.intake}
                className="min-h-[44px] inline-flex items-center text-slate-200 hover:text-white hover:underline transition-colors"
              >
                {t.nav.fileGrievance}
              </Link>
              <Link
                to={LANDING_ROUTES.tracker}
                className="min-h-[44px] inline-flex items-center text-slate-200 hover:text-white hover:underline transition-colors"
              >
                {t.nav.trackStatus}
              </Link>
              <button
                type="button"
                onClick={handleFaqClick}
                className="min-h-[44px] inline-flex items-center text-left text-slate-200 hover:text-white hover:underline transition-colors cursor-pointer"
              >
                {t.nav.faqs}
              </button>
              <button
                type="button"
                onClick={() => openModal('contact')}
                className="min-h-[44px] inline-flex items-center text-left text-slate-200 hover:text-white hover:underline transition-colors cursor-pointer"
              >
                {t.nav.contactUs}
              </button>
            </nav>
          </div>

          {/* Helpline Info */}
          <div className="md:col-span-4 space-y-1.5 sm:pr-24">
            <h3 className="text-sm font-bold text-white">{t.footer.helplineTitle}</h3>
            <a
              href={CONTACT_CHANNELS.tollFreeHref}
              className="min-h-[44px] inline-flex items-center gap-2 text-sm font-bold text-white hover:text-orange-200 transition-colors"
            >
              <PhoneCallGovIcon className="w-4 h-4 text-orange-300 shrink-0" />
              <span>{t.footer.helplineTollFree}</span>
            </a>
            <p className="text-xs text-slate-200">{t.footer.helplineHours}</p>
          </div>
        </div>

        {/* Bottom Slogan & Copyright Strip */}
        <div className="mt-5 pt-4 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-200 sm:pr-24">
          <p className="italic font-medium tracking-wide text-slate-100">{t.footer.slogan}</p>
          <p>{t.footer.copyright}</p>
        </div>
      </div>
    </footer>
  );
}
