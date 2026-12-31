import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChevronDoubleRightIcon } from '@heroicons/react/24/outline';
import { CIVIC_EASE } from '../../lib/motion';
import monumentsSkyline from '../../assets/monuments-silhouette-navy.png';
import type { Language } from '../../context/AppContext';
import type { CivicPulseData, PublicCivicAlert } from '../../types/civicPulse';
import { formatRelativeUpdated, type CivicPulseStrings } from '../../config/civicPulseI18n';
import CivicAlertsList from './CivicAlertsList';
import CivicAlertDetails from './CivicAlertDetails';
import CivicHotspotsList from './CivicHotspotsList';

export interface CivicPulseDrawerProps {
  data: CivicPulseData | null;
  loading: boolean;
  error: boolean;
  isStale: boolean;
  isOffline: boolean;
  nowMs: number;
  language: Language;
  copy: CivicPulseStrings;
  anchorCenterY: number | null;
  onClose: () => void;
  onRetry: () => void;
}

function getFocusable(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  const selector = 'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';
  return Array.from(container.querySelectorAll<HTMLElement>(selector)).filter(
    (el) => el.offsetParent !== null,
  );
}

const CONTAINER_HEIGHT_MS = 160;
const CONTAINER_WIDTH_MS = 260;
const CONTAINER_TOTAL_S = (CONTAINER_HEIGHT_MS + CONTAINER_WIDTH_MS) / 1000; // 0.42s
const HEIGHT_SPLIT = CONTAINER_HEIGHT_MS / (CONTAINER_HEIGHT_MS + CONTAINER_WIDTH_MS);

/**
 * Expanded left-pointing pentagonal drawer:
 * 1) Container morphs first (steady linear height growth, then ease-in width expansion).
 * 2) Content mounts only after the container finishes landing, easing in briskly with zero bleed.
 */
export default function CivicPulseDrawer({
  data,
  loading,
  error,
  isStale,
  isOffline,
  nowMs,
  language,
  copy,
  anchorCenterY,
  onClose,
  onRetry,
}: CivicPulseDrawerProps) {
  const prefersReduced = useReducedMotion();
  const sizerRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const scrollTopRef = useRef(0);
  const [selectedAlert, setSelectedAlert] = useState<PublicCivicAlert | null>(null);
  const [containerReady, setContainerReady] = useState(() => Boolean(prefersReduced));
  const [isClosing, setIsClosing] = useState(false);

  const [targetSize, setTargetSize] = useState(() => {
    if (typeof window === 'undefined') return { width: 520, height: 500, isMobile: false };
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const maxSymHeight = anchorCenterY !== null
      ? Math.max(360, Math.floor(2 * Math.min(anchorCenterY - 12, vh - anchorCenterY - 12)))
      : vh - 28;
    if (vw < 768) {
      return {
        width: Math.min(440, vw - 8),
        height: Math.min(560, vh - 28),
        isMobile: true,
      };
    }
    if (vw < 1024) {
      return {
        width: Math.round(Math.min(550, Math.max(460, vw * 0.48))),
        height: Math.min(560, maxSymHeight),
        isMobile: false,
      };
    }
    return {
      width: Math.round(Math.min(580, Math.max(490, vw * 0.35))),
      height: Math.min(Math.round(Math.min(560, Math.max(490, vh * 0.64))), maxSymHeight),
      isMobile: false,
    };
  });
  const [liveSize, setLiveSize] = useState({ width: targetSize.width, height: targetSize.height });

  // Measure target responsive box cleanly and cap symmetrically around the handle center Y.
  useEffect(() => {
    const el = sizerRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const isMobile = window.innerWidth < 768;
        const vh = window.innerHeight;
        const maxSymHeight = !isMobile && anchorCenterY !== null
          ? Math.max(360, Math.floor(2 * Math.min(anchorCenterY - 12, vh - anchorCenterY - 12)))
          : vh - 28;
        setTargetSize({
          width: Math.round(rect.width),
          height: Math.min(Math.round(rect.height), maxSymHeight),
          isMobile,
        });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [anchorCenterY]);

  // Track the live animating box so the SVG polygon stroke matches every frame.
  useEffect(() => {
    const el = panelRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setLiveSize({ width: rect.width, height: rect.height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Strictly reveal content ONLY after the container animation completes.
  useEffect(() => {
    if (prefersReduced) {
      return;
    }
    const timer = window.setTimeout(() => {
      setContainerReady(true);
    }, CONTAINER_HEIGHT_MS + CONTAINER_WIDTH_MS);
    return () => window.clearTimeout(timer);
  }, [prefersReduced]);

  // Focus drawer container on open and trap Tab focus inside the panel.
  useEffect(() => {
    const timer = window.setTimeout(() => panelRef.current?.focus(), 30);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsClosing(true);
        setContainerReady(false);
        onClose();
        return;
      }
      if (e.key === 'Tab') {
        const items = getFocusable(panelRef.current);
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first || !panelRef.current?.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last || !panelRef.current?.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const handleCloseClick = () => {
    setIsClosing(true);
    setContainerReady(false);
    onClose();
  };

  const handleW = targetSize.isMobile ? 44 : 58;
  const handleH = targetSize.isMobile ? 52 : 204;
  const finalTipW = targetSize.width >= 530 ? 104 : targetSize.width >= 450 ? 74 : 44;

  const widthSpan = Math.max(1, targetSize.width - handleW);
  const progressW = Math.max(0, Math.min(1, (liveSize.width - handleW) / widthSpan));
  const tipWidth = prefersReduced ? finalTipW : 12 + (finalTipW - 12) * progressW;

  const svgW = Math.max(1, liveSize.width);
  const svgH = Math.max(1, liveSize.height);
  const fillPoints = `${tipWidth},1 ${svgW},1 ${svgW},${svgH - 1} ${tipWidth},${svgH - 1} 1.5,${svgH / 2}`;
  const strokePoints = `${svgW},1 ${tipWidth},1 1.5,${svgH / 2} ${tipWidth},${svgH - 1} ${svgW},${svgH - 1}`;

  const updatedText = formatRelativeUpdated(data?.updatedAt ?? null, nowMs, copy);
  const statusSuffix = isOffline
    ? ` · ${copy.offlineNote}`
    : isStale
      ? ` · ${copy.staleNote}`
      : '';

  const openTransition = prefersReduced
    ? { duration: 0 }
    : {
        height: { duration: CONTAINER_TOTAL_S, times: [0, HEIGHT_SPLIT, 1], ease: ['linear', 'linear'] as const },
        width: { duration: CONTAINER_TOTAL_S, times: [0, HEIGHT_SPLIT, 1], ease: ['linear', [0.42, 0, 0.2, 1]] as const },
      };

  const exitTransition = prefersReduced
    ? { duration: 0 }
    : {
        width: { duration: 0.28, times: [0, 0.58, 1], ease: [[0.4, 0, 1, 1], 'linear'] as const },
        height: { duration: 0.28, times: [0, 0.58, 1], ease: ['linear', 'linear'] as const },
      };

  const showInner = (prefersReduced || containerReady) && !isClosing;

  const centerTopStyle = !targetSize.isMobile && anchorCenterY !== null
    ? { top: `${anchorCenterY}px` }
    : undefined;

  return (
    <>
      {/* Hidden responsive sizer measuring final target dimensions */}
      <div
        ref={sizerRef}
        aria-hidden="true"
        style={centerTopStyle}
        className="fixed right-0 top-1/2 -translate-y-1/2 pointer-events-none invisible w-[calc(100vw-8px)] max-w-[440px] h-[min(560px,calc(100dvh-28px))] md:w-[clamp(460px,48vw,550px)] md:max-w-none lg:w-[clamp(490px,35vw,580px)] lg:h-[clamp(490px,64vh,560px)]"
      />

      <motion.div
        ref={panelRef}
        tabIndex={-1}
        id="civic-pulse-drawer"
        role="dialog"
        aria-modal="true"
        aria-label={copy.dialogLabel}
        style={centerTopStyle}
        initial={
          prefersReduced
            ? { width: targetSize.width, height: targetSize.height, opacity: 1 }
            : { width: handleW, height: handleH, opacity: 1 }
        }
        animate={{
          width: prefersReduced ? targetSize.width : [handleW, handleW, targetSize.width],
          height: prefersReduced ? targetSize.height : [handleH, targetSize.height, targetSize.height],
          opacity: 1,
          transition: openTransition,
        }}
        exit={{
          width: prefersReduced ? targetSize.width : [liveSize.width, handleW, handleW],
          height: prefersReduced ? targetSize.height : [liveSize.height, liveSize.height, handleH],
          opacity: prefersReduced ? 0 : 1,
          transition: exitTransition,
        }}
        onClick={(e) => e.stopPropagation()}
        className="fixed right-0 top-1/2 -translate-y-1/2 z-[80] overflow-hidden focus:outline-none focus-visible:outline-none select-text"
      >
        {/* White pentagonal fill + subtle bottom monument skyline (20%) + uniform 2px saffron outline */}
        <svg
          aria-hidden="true"
          viewBox={`0 0 ${svgW} ${svgH}`}
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none"
          style={{ filter: 'drop-shadow(-6px 8px 24px rgba(11, 37, 69, 0.08))' }}
        >
          <defs>
            <clipPath id="civic-pulse-panel-clip">
              <polygon points={fillPoints} />
            </clipPath>
          </defs>
          <polygon points={fillPoints} fill="#FFFFFF" />
          <g clipPath="url(#civic-pulse-panel-clip)">
            <image
              href={monumentsSkyline}
              x={Math.max(0, finalTipW - 36)}
              y={Math.max(0, svgH - 86)}
              width={Math.max(1, svgW - Math.max(0, finalTipW - 36))}
              height={86}
              preserveAspectRatio="xMidYMax slice"
              opacity={showInner ? 0.2 : 0}
              style={{ filter: 'grayscale(100%)', transition: 'opacity 180ms ease' }}
            />
          </g>
          <polyline
            points={strokePoints}
            fill="none"
            stroke="#EA580C"
            strokeWidth="2"
            strokeLinejoin="miter"
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        {/* Inner elements load only AFTER the container reaches full size, at a crisp faster speed */}
        <AnimatePresence>
          {showInner && (
            <motion.div
              key="civic-pulse-inner"
              initial={prefersReduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.08 } }}
              transition={{ duration: prefersReduced ? 0 : 0.14, ease: CIVIC_EASE }}
              className="absolute inset-0 z-10"
            >
              {/* Double right-facing saffron chevron centered inside the left triangular tip */}
              <button
                ref={closeBtnRef}
                type="button"
                onClick={handleCloseClick}
                aria-label={copy.closeLabel}
                style={{ width: `${finalTipW}px` }}
                className="group absolute left-0 inset-y-0 z-10 flex items-center justify-center focus:outline-none focus-visible:outline-none cursor-pointer"
              >
                <span className="inline-flex items-center justify-center rounded-md p-1 translate-x-[10%] transition-transform duration-200 group-hover:translate-x-[24%] group-focus-visible:ring-2 group-focus-visible:ring-[#0B2545]">
                  <ChevronDoubleRightIcon
                    aria-hidden="true"
                    className="w-6 h-6 text-[#EA580C]"
                    strokeWidth={2.2}
                  />
                </span>
              </button>

              {/* Safe rectangular content area strictly bounded inside [finalTipW, right: 0] */}
              <div
                style={{ left: `${finalTipW}px`, paddingRight: 'calc(1.75rem + env(safe-area-inset-right, 0px))' }}
                className="absolute right-0 inset-y-0 flex flex-col pt-5 pb-12 sm:pt-6 sm:pb-14 pl-1.5 sm:pl-2"
              >
                <div className="flex-1 min-h-0 flex flex-col">
                  <AnimatePresence mode="wait" initial={false}>
                    {selectedAlert ? (
                      <motion.div
                        key={`detail-${selectedAlert.id}`}
                        initial={prefersReduced ? false : { opacity: 0, x: 8 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={prefersReduced ? undefined : { opacity: 0, x: 8 }}
                        transition={{ duration: prefersReduced ? 0 : 0.16, ease: CIVIC_EASE }}
                        className="flex-1 min-h-0 flex flex-col"
                      >
                        <CivicAlertDetails
                          alert={selectedAlert}
                          language={language}
                          copy={copy}
                          onBack={() => setSelectedAlert(null)}
                        />
                      </motion.div>
                    ) : (
                      <motion.div
                        key="pulse-overview"
                        initial={prefersReduced ? false : { opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
                        transition={{ duration: prefersReduced ? 0 : 0.16, ease: CIVIC_EASE }}
                        className="flex-1 min-h-0 flex flex-col justify-center"
                      >
                        <CivicAlertsList
                          alerts={data?.alerts ?? []}
                          loading={loading}
                          error={error}
                          copy={copy}
                          onSelect={setSelectedAlert}
                          onRetry={onRetry}
                          scrollTopRef={scrollTopRef}
                        />

                        <motion.hr
                          initial={prefersReduced ? false : { scaleX: 0, opacity: 0 }}
                          animate={{ scaleX: 1, opacity: 1 }}
                          transition={{ duration: prefersReduced ? 0 : 0.16, delay: prefersReduced ? 0 : 0.04, ease: CIVIC_EASE }}
                          className="border-0 border-t border-[#CBD5E1] my-5 shrink-0 origin-left"
                        />

                        <CivicHotspotsList
                          hotspots={data?.hotspots ?? []}
                          reportingWindowDays={data?.reportingWindowDays ?? 7}
                          loading={loading}
                          error={error}
                          copy={copy}
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              {/* Bottom-right dynamic last updated timestamp anchored cleanly near the bottom edge */}
              {(updatedText || statusSuffix) && (
                <motion.p
                  role="status"
                  aria-live="polite"
                  initial={prefersReduced ? false : { opacity: 0, y: 3 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: prefersReduced ? 0 : 0.16, delay: prefersReduced ? 0 : 0.1, ease: CIVIC_EASE }}
                  style={{ paddingRight: 'calc(1.5rem + env(safe-area-inset-right, 0px))' }}
                  className="pointer-events-none absolute bottom-3.5 sm:bottom-4 right-0 z-20 text-right text-[11px] sm:text-[12px] font-semibold text-[#0B2545] leading-none"
                >
                  {updatedText}
                  {statusSuffix}
                </motion.p>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </>
  );
}
