import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence } from 'motion/react';
import { useApp } from '../../context/AppContext';
import { CIVIC_PULSE_COPY } from '../../config/civicPulseI18n';
import { useCivicPulse } from '../../hooks/useCivicPulse';
import CivicPulseHandle from './CivicPulseHandle';
import CivicPulseBackdrop from './CivicPulseBackdrop';
import CivicPulseDrawer from './CivicPulseDrawer';

/**
 * Collapsible right-aligned Civic Alerts & Hotspots panel mounted strictly inside
 * the homepage HeroSection. Collapsed by default; renders expanded blur backdrop
 * and pentagonal drawer into document.body via React Portal so TopGovBar,
 * MainNavbar, and HeroSection are all blurred behind the sharp floating panel.
 */
export default function CivicPulse() {
  const { language } = useApp();
  const copy = CIVIC_PULSE_COPY[language];
  const [open, setOpen] = useState(false);
  const [anchorCenterY, setAnchorCenterY] = useState<number | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const savedScrollYRef = useRef<number | null>(null);

  const pulse = useCivicPulse(open);

  const handleOpen = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect && rect.height > 0) {
      setAnchorCenterY(rect.top + rect.height / 2);
    } else {
      setAnchorCenterY(null);
    }
    setOpen(true);
  }, []);

  const handleClose = useCallback(() => {
    setOpen(false);
  }, []);

  // Lock background scrolling without layout shift, mark #root inert, and restore focus on close.
  useEffect(() => {
    if (!open) return;

    const rootEl = document.getElementById('root');
    const triggerEl = triggerRef.current;
    const prevOverflow = document.body.style.overflow;
    const prevPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;

    savedScrollYRef.current = window.scrollY;
    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }
    if (rootEl) {
      rootEl.setAttribute('inert', '');
      rootEl.setAttribute('aria-hidden', 'true');
    }

    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPaddingRight;
      if (rootEl) {
        rootEl.removeAttribute('inert');
        rootEl.removeAttribute('aria-hidden');
      }
      if (savedScrollYRef.current !== null) {
        window.scrollTo({ top: savedScrollYRef.current, behavior: 'auto' });
        savedScrollYRef.current = null;
      }
      window.setTimeout(() => {
        triggerEl?.focus();
      }, 0);
    };
  }, [open]);

  return (
    <>
      <div className={open ? 'invisible pointer-events-none' : undefined} aria-hidden={open || undefined}>
        <CivicPulseHandle
          ref={triggerRef}
          open={open}
          onClick={handleOpen}
          ariaLabel={copy.openLabel}
        />
      </div>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && (
              <div key="civic-pulse-overlay">
                <CivicPulseBackdrop onClick={handleClose} />
                <CivicPulseDrawer
                  data={pulse.data}
                  loading={pulse.loading}
                  error={pulse.error}
                  isStale={pulse.isStale}
                  isOffline={pulse.isOffline}
                  nowMs={pulse.nowMs}
                  language={language}
                  copy={copy}
                  anchorCenterY={anchorCenterY}
                  onClose={handleClose}
                  onRetry={pulse.retry}
                />
              </div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}
