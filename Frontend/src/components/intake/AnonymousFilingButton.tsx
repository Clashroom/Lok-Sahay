import { useEffect, useRef, useState } from 'react';
import { IncognitoGovIcon } from '../icons/GovIcons';
import './AnonymousFilingButton.css';

type Props = { active: boolean; label: string; activeLabel: string; onToggle: () => void };
type Phase = 'idle' | 'eat' | 'furl' | 'pending' | 'done' | 'return';

// The Gulp sequence by Code and Chill, adapted for a reversible privacy toggle.
// Keep the stagger bounded for longer translations, without splitting Devanagari clusters.
const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter() : null;
const letters = (text: string) => segmenter
  ? Array.from(segmenter.segment(text), part => part.segment)
  : text.split(/( +)/);

export default function AnonymousFilingButton({ active, label, activeLabel, onToggle }: Props) {
  const [phase, setPhase] = useState<Phase>('idle');
  const button = useRef<HTMLButtonElement>(null);
  const icon = useRef<HTMLSpanElement>(null);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    function stop() {
      timers.current.forEach(window.clearTimeout);
      setPhase('idle');
    }
    motion.addEventListener('change', stop);
    return () => {
      motion.removeEventListener('change', stop);
      timers.current.forEach(window.clearTimeout);
    };
  }, []);

  function toggle() {
    // The setting changes on the press, not when the animation finishes.
    onToggle();
    if (phase !== 'idle' || window.matchMedia('(prefers-reduced-motion: reduce)').matches || !icon.current || !button.current) {
      timers.current.forEach(window.clearTimeout);
      setPhase('idle');
      return;
    }
    const seat = icon.current.getBoundingClientRect();
    const chars = Array.from(button.current.querySelectorAll<HTMLElement>('[data-visible="true"] > span'));
    const rects = chars.map(char => char.getBoundingClientRect());
    const gap = Math.min(100, 1320 / Math.max(1, chars.length - 1));
    button.current.style.setProperty('--fill-time', `${(chars.length - 1) * gap + 260}ms`);
    chars.forEach((char, i) => {
      const rect = rects[i];
      char.style.setProperty('--dx', `${seat.left + seat.width * .63 - rect.left - rect.width / 2}px`);
      char.style.setProperty('--dy', `${seat.top + seat.height * .48 - rect.top - rect.height / 2}px`);
      char.style.setProperty('--delay', `${380 + i * gap}ms`);
    });
    const furl = 380 + (chars.length - 1) * gap + 480 + 260;
    const pending = furl + 440;
    const done = pending + 520;
    const reopen = done + 660;
    setPhase('eat');
    timers.current = [
      window.setTimeout(() => setPhase('furl'), furl),
      window.setTimeout(() => setPhase('pending'), pending),
      window.setTimeout(() => setPhase('done'), done),
      window.setTimeout(() => setPhase('return'), reopen),
      window.setTimeout(() => setPhase('idle'), reopen + 460),
    ];
  }

  const compact = phase === 'furl' || phase === 'pending' || phase === 'done';
  const showActive = phase === 'eat' ? !active : active;
  return (
    <button
      ref={button}
      type="button"
      onClick={toggle}
      aria-pressed={active}
      aria-label={active ? activeLabel : label}
      data-phase={phase}
      data-compact={compact}
      className="anonymous-toggle relative inline-flex h-12 w-full sm:w-[16.25rem] shrink-0 cursor-pointer items-center justify-center rounded-xl px-3 text-xs sm:text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C2410C]"
    >
      <span className="anonymous-face absolute inset-0 rounded-xl border" aria-hidden="true" />
      <span className="relative inline-flex items-center gap-2" aria-hidden="true">
        <span className="anonymous-seat relative shrink-0" ref={icon}>
          <IncognitoGovIcon className="size-5 overflow-visible" />
        </span>
        <span className="grid">
          {[label, activeLabel].map((text, index) => (
            <span key={text} className="anonymous-label col-start-1 row-start-1" data-visible={index === Number(showActive)}>
              {letters(text).map((char, i) => (
                <span key={i} className="inline-block">{char === ' ' ? '\u00a0' : char}</span>
              ))}
            </span>
          ))}
        </span>
      </span>
      <svg className="anonymous-ring" viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="24" cy="24" r="22" pathLength="100" />
      </svg>
    </button>
  );
}
