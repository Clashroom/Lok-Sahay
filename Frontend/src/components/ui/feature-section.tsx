"use client";
// karaui.kamisama-v0.my.id/components/blocks/feature-section

import {
  AnimatePresence,
  motion,
  useInView,
  useMotionValue,
  useReducedMotion,
} from "motion/react";
import {
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { EASE_OUT } from "@/components/ui/feature-section-utils/ease";
import { cn } from "@/lib/utils";

export interface FeatureSectionItem {
  id: string;
  title: string;
  description: ReactNode;
  icon?: ReactNode;
  /** What the visual panel shows while this feature is active. */
  visual: ReactNode;
}

export interface FeatureSectionProps {
  features: FeatureSectionItem[];
  eyebrow?: ReactNode;
  heading?: ReactNode;
  description?: ReactNode;
  /** Controlled active feature id. */
  value?: string;
  defaultValue?: string;
  onValueChange?: (id: string) => void;
  /** Advance through features on a timer. Default true. */
  autoplay?: boolean;
  /** Milliseconds per feature. Default 3500. */
  interval?: number;
  /** Visual panel side at wide sizes. Default "right". */
  visualPosition?: "left" | "right";
  /** Classes for the visual panel (set its height here). Default `h-80`. */
  visualClassName?: string;
  className?: string;
}

/**
 * Marketing features block: a vertical tab list of features beside a visual
 * panel that cross-fades and slides (in the direction of travel) to each
 * feature's visual. With `autoplay`, the active row fills a progress rail and
 * advances when it completes, continuing smoothly even when hovered or clicked.
 */
export function FeatureSection({
  features,
  eyebrow,
  heading,
  description,
  value: valueProp,
  defaultValue,
  onValueChange,
  autoplay = true,
  interval = 3500,
  visualPosition = "right",
  visualClassName,
  className,
}: FeatureSectionProps) {
  const reduce = useReducedMotion();
  const baseId = useId();
  const rootRef = useRef<HTMLElement>(null);
  const inView = useInView(rootRef, { amount: 0.2 });
  const [internal, setInternal] = useState(
    defaultValue ?? features[0]?.id ?? "",
  );
  const controlled = valueProp !== undefined;
  const active = controlled ? valueProp : internal;
  const [dir, setDir] = useState<1 | -1>(1);
  const progress = useMotionValue(0);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const activeIndex = Math.max(
    0,
    features.findIndex((f) => f.id === active),
  );

  const select = useCallback(
    (index: number) => {
      const target = features[(index + features.length) % features.length];
      if (!target) return;
      setDir(index >= activeIndex ? 1 : -1);
      progress.set(0);
      if (!controlled) setInternal(target.id);
      onValueChange?.(target.id);
    },
    [features, activeIndex, controlled, onValueChange, progress],
  );

  const prefersReduced = useReducedMotion();
  const running = autoplay && inView && !prefersReduced && features.length > 1;

  // A frame loop owns the progress value so switching tabs resets and continues seamlessly.
  const selectRef = useRef(select);
  useEffect(() => {
    selectRef.current = select;
  }, [select]);
  useEffect(() => {
    if (!running) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const next = progress.get() + (now - last) / interval;
      last = now;
      if (next >= 1) {
        selectRef.current(activeIndex + 1);
      } else progress.set(next);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running, interval, progress, activeIndex]);

  const onKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    const map: Record<string, number> = {
      ArrowDown: index + 1,
      ArrowRight: index + 1,
      ArrowUp: index - 1,
      ArrowLeft: index - 1,
      Home: 0,
      End: features.length - 1,
    };
    if (!(event.key in map)) return;
    event.preventDefault();
    const next = (map[event.key] + features.length) % features.length;
    select(next);
    tabRefs.current[next]?.focus();
  };

  const current = features[activeIndex];
  const panelId = `${baseId}-panel`;
  const slide = {
    enter: (d: number) =>
      reduce ? { opacity: 0 } : { opacity: 0, y: d * 24, scale: 0.985 },
    center: { opacity: 1, y: 0, scale: 1 },
    exit: (d: number) =>
      reduce
        ? { opacity: 0 }
        : {
            opacity: 0,
            y: d * -24,
            scale: 0.985,
            transition: { duration: 0.18, ease: EASE_OUT },
          },
  };

  return (
    <section
      ref={rootRef}
      className={cn("@container w-full", className)}
    >
      {eyebrow || heading || description ? (
        <header className="mb-6 max-w-xl">
          {eyebrow ? (
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {eyebrow}
            </p>
          ) : null}
          {heading ? (
            <h2 className="mt-1 text-2xl font-semibold tracking-tight @xl:text-3xl">
              {heading}
            </h2>
          ) : null}
          {description ? (
            <p className="mt-2 text-sm text-muted-foreground">{description}</p>
          ) : null}
        </header>
      ) : null}

      <div
        className={cn(
          "grid gap-6 @xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] @xl:items-stretch",
          visualPosition === "left" &&
            "@xl:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]",
        )}
      >
        <div
          className={cn(
            "flex flex-col justify-center",
            visualPosition === "left" && "@xl:order-2",
          )}
        >
          <div
            role="tablist"
            aria-orientation="vertical"
            aria-label="Features"
            className="flex flex-col gap-2"
          >
            {features.map((feature, i) => {
              const isActive = i === activeIndex;
              return (
                <button
                  key={feature.id}
                  ref={(node) => {
                    tabRefs.current[i] = node;
                  }}
                  type="button"
                  role="tab"
                  id={`${baseId}-tab-${feature.id}`}
                  aria-selected={isActive}
                  aria-controls={panelId}
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => select(i)}
                  onKeyDown={(e) => onKeyDown(e, i)}
                  className={cn(
                    "group/tab relative overflow-hidden rounded-2xl py-4 pr-5 pl-6 text-left outline-none transition-all duration-200 focus-visible:ring-2 focus-visible:ring-[#C2410C] cursor-pointer",
                    isActive
                      ? "bg-orange-50/75 ring-1 ring-orange-200/90 shadow-xs"
                      : "hover:bg-orange-50/35 hover:translate-x-0.5",
                  )}
                >
                  {/* Progress rail: a track with a fill scaled from the top. */}
                  <span
                    aria-hidden
                    className="absolute top-4 bottom-4 left-2.5 w-1 overflow-hidden rounded-full bg-slate-200/90"
                  >
                    {isActive ? (
                      <motion.span
                        style={{ scaleY: autoplay ? progress : 1 }}
                        className="absolute inset-0 origin-top rounded-full bg-[#C2410C]"
                      />
                    ) : null}
                  </span>
                  <span className="flex items-center gap-3.5">
                    {feature.icon ? (
                      <span
                        className={cn(
                          "grid size-10 shrink-0 place-items-center rounded-xl transition-colors duration-200 [&_svg]:size-5",
                          isActive
                            ? "bg-[#C2410C] text-white shadow-2xs"
                            : "bg-slate-100 text-slate-600 group-hover/tab:bg-orange-100/70 group-hover/tab:text-[#C2410C]",
                        )}
                      >
                        {feature.icon}
                      </span>
                    ) : null}
                    <span
                      className={cn(
                        "text-base sm:text-[17px] font-bold tracking-tight transition-colors",
                        isActive ? "text-[#0B2545]" : "text-slate-600 group-hover/tab:text-[#0B2545]",
                      )}
                    >
                      {feature.title}
                    </span>
                  </span>
                  <AnimatePresence initial={false}>
                    {isActive ? (
                      <motion.span
                        key="desc"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={
                          reduce
                            ? { duration: 0 }
                            : { duration: 0.24, ease: EASE_OUT }
                        }
                        className="block overflow-hidden"
                      >
                        <span
                          className={cn(
                            "block pt-2 text-sm leading-relaxed text-slate-600",
                            feature.icon && "pl-[54px]",
                          )}
                        >
                          {feature.description}
                        </span>
                      </motion.span>
                    ) : null}
                  </AnimatePresence>
                </button>
              );
            })}
          </div>
        </div>

        <div
          id={panelId}
          role="tabpanel"
          aria-labelledby={current ? `${baseId}-tab-${current.id}` : undefined}
          className={cn(
            "relative overflow-hidden rounded-3xl border border-slate-200/90 bg-slate-50/70",
            visualClassName ?? "h-80",
            visualPosition === "left" && "@xl:order-1",
          )}
        >
          <AnimatePresence initial={false} mode="popLayout" custom={dir}>
            {current ? (
              <motion.div
                key={current.id}
                custom={dir}
                variants={slide}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.3, ease: EASE_OUT }}
                className="absolute inset-0"
              >
                {current.visual}
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

export default FeatureSection;
