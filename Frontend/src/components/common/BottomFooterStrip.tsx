import { heroConfig } from '../../config/heroConfig';
import monumentsFooterSilhouette from '../../assets/monuments-footer-silhouette.png';
import tricolorFooterWave from '../../assets/tricolor-footer-wave-clean.png';

export default function BottomFooterStrip() {
  const { footer } = heroConfig;

  return (
    <footer className="relative bg-[#102E54] text-white overflow-hidden py-3 px-4 sm:px-6 lg:px-10 xl:px-12 border-t border-[#1b3e6d] select-none shrink-0 w-full">

      {/* Background Monument Silhouette Overlay on the left */}
      {footer.showMonumentsSilhouette && (
        <div
          className="absolute left-0 bottom-0 w-3/5 sm:w-2/5 h-full opacity-25 pointer-events-none bg-left-bottom bg-no-repeat"
          style={{
            backgroundImage: `url(${monumentsFooterSilhouette})`,
            backgroundSize: 'contain',
          }}
          aria-hidden="true"
        />
      )}

      <div className="w-full flex items-center justify-between relative z-10 min-h-[32px]">
        {/* Subtle spacing for alignment with left brand */}
        <div className="hidden md:block w-1/4" />

        {/* Center / Right National Slogan */}
        <div className="flex-1 text-center sm:text-right pr-28 sm:pr-40">
          <p className="text-xs sm:text-sm italic font-medium tracking-wider text-slate-100">
            {footer.slogan}
          </p>
        </div>

        {/* Right Corner: Flowing Indian Tricolour Ribbon Wave */}
        {footer.showTricolorWave && (
          <div className="absolute right-0 bottom-0 top-0 h-full flex items-center pointer-events-none overflow-hidden select-none">
            <img
              src={tricolorFooterWave}
              alt=""
              className="h-full w-auto object-cover object-right"
              aria-hidden="true"
            />
          </div>
        )}
      </div>
    </footer>
  );
}
