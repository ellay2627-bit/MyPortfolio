import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { useSiteContent } from '../data/siteStore';
import { ParallaxChapter } from './ParallaxChapter';
import { EditorialReveal } from './EditorialReveal';
import { ParallaxTiltCard } from './ParallaxTiltCard';

/**
 * Architectural Botanical Laurel / Wheat-Ear Wing SVG
 * Keeps mirror flip cleanly isolated on the SVG itself so hover scale/nudge never overrides X-flip.
 */
function LaurelWing({
  mirrored = false,
  active = false,
}: {
  mirrored?: boolean;
  active?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        active
          ? mirrored
            ? 'translate-x-1.5 scale-[1.06]'
            : '-translate-x-1.5 scale-[1.06]'
          : 'translate-x-0 scale-100'
      }`}
    >
      <svg
        viewBox="0 0 42 74"
        style={mirrored ? { transform: 'scaleX(-1)' } : undefined}
        className={`w-10 h-[68px] sm:w-12 sm:h-[82px] xl:w-14 xl:h-[92px] transition-colors duration-300 ${
          active ? 'text-[#111111]' : 'text-[#C4C4C4]'
        }`}
        fill="currentColor"
      >
        <path
          d="M34 69 C21 56, 15 36, 21 10"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.45"
          strokeLinecap="round"
          opacity="0.72"
        />
        <path d="M20.5 11.5 C15.8 8.2, 14 3.2, 17 1 C20 3, 21.8 7.5, 20.5 11.5 Z" />
        <path d="M17.5 21 C11.8 18, 9 13, 11.5 10 C15.2 11.2, 18.2 16, 17.5 21 Z" />
        <path d="M16.2 31.5 C10 29, 6.8 24, 9 20.8 C13 21.8, 16.5 26.5, 16.2 31.5 Z" />
        <path d="M17 42.5 C10.6 40.6, 7.2 35.8, 9.2 32.2 C13.2 33, 17.2 37.8, 17 42.5 Z" />
        <path d="M19.8 53 C13.2 51.8, 9.6 47.4, 11.4 43.8 C15.6 44.2, 19.6 48.4, 19.8 53 Z" />
        <path d="M24.2 62 C18 61.5, 14.5 58, 15.8 54.5 C19.8 54.6, 23.8 58, 24.2 62 Z" />
        <path d="M21.5 22.8 C25.8 19.2, 28 14.6, 25.6 12.2 C22.4 13.8, 20.6 18.2, 21.5 22.8 Z" opacity="0.82" />
        <path d="M20.8 34.2 C25.4 31.2, 27.8 26.6, 25.6 23.8 C22.2 25.2, 20.2 29.8, 20.8 34.2 Z" opacity="0.82" />
        <path d="M22.2 45.8 C27 43.4, 29.5 39, 27.4 36 C23.8 37.2, 21.6 41.4, 22.2 45.8 Z" opacity="0.82" />
        <path d="M25.6 56.2 C30.4 54.6, 32.8 50.8, 31 47.8 C27.4 48.6, 25.2 52.2, 25.6 56.2 Z" opacity="0.82" />
      </svg>
    </span>
  );
}

const AUTO_SPEED_PX_PER_SEC = 42;

function wrapOffset(val: number, setWidth: number): number {
  if (setWidth <= 0) return 0;
  const mod = ((val % setWidth) + setWidth) % setWidth;
  return mod - setWidth;
}

export function HonorsNotesSection() {
  const { content } = useSiteContent();
  const honors = content.honors;
  const loopItems = useMemo(() => [...honors, ...honors, ...honors], [honors]);

  const prefersReduced = useReducedMotion();
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  const setWidthRef = useRef(0);
  const offsetRef = useRef(0);
  const velocityRef = useRef(-AUTO_SPEED_PX_PER_SEC);
  const hoveredRef = useRef(false);
  const draggingRef = useRef(false);
  const lastPointerXRef = useRef(0);
  const dragInertiaRef = useRef(0);
  const lastTimeRef = useRef<number | null>(null);

  // Measure exact 1/3 single-cycle width for zero-seam infinite wrapping left or right
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const measure = () => {
      const singleW = track.scrollWidth / 3;
      if (singleW > 0) {
        setWidthRef.current = singleW;
        if (offsetRef.current === 0) {
          offsetRef.current = -singleW * 0.08;
        } else {
          offsetRef.current = wrapOffset(offsetRef.current, singleW);
        }
        track.style.transform = `translate3d(${offsetRef.current}px, 0, 0)`;
      }
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(track);
    return () => ro.disconnect();
  }, [honors.length]);

  // Continuous 60fps smooth ticker with hover pause, inertia & synced quiet hairline bar
  useEffect(() => {
    if (prefersReduced) return;
    let rafId = 0;

    const syncProgressBar = (offset: number, setW: number) => {
      if (setW <= 0 || !progressBarRef.current) return;
      const viewportW = viewportRef.current?.clientWidth ?? window.innerWidth;
      const centerInCycle = ((-offset + viewportW * 0.5) % setW + setW) % setW;
      const ratio = centerInCycle / setW;
      progressBarRef.current.style.transform = `scaleX(${Math.max(0.03, ratio)})`;
    };

    const step = (now: number) => {
      const prev = lastTimeRef.current ?? now;
      const dt = Math.min(0.05, (now - prev) / 1000);
      lastTimeRef.current = now;

      const setW = setWidthRef.current;
      const track = trackRef.current;

      if (track && setW > 0 && viewportRef.current && viewportRef.current.offsetParent !== null) {
        if (!draggingRef.current) {
          if (Math.abs(dragInertiaRef.current) > 4) {
            offsetRef.current = wrapOffset(
              offsetRef.current + dragInertiaRef.current * dt,
              setW
            );
            dragInertiaRef.current *= Math.pow(0.06, dt);
          } else {
            dragInertiaRef.current = 0;
            const targetSpeed = hoveredRef.current ? 0 : -AUTO_SPEED_PX_PER_SEC;
            velocityRef.current += (targetSpeed - velocityRef.current) * Math.min(1, dt * 6.5);
            offsetRef.current = wrapOffset(
              offsetRef.current + velocityRef.current * dt,
              setW
            );
          }
          track.style.transform = `translate3d(${offsetRef.current}px, 0, 0)`;
        }
        syncProgressBar(offsetRef.current, setW);
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      lastTimeRef.current = null;
    };
  }, [prefersReduced]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReduced) return;
    draggingRef.current = true;
    lastPointerXRef.current = e.clientX;
    dragInertiaRef.current = 0;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || !trackRef.current) return;
    const dx = e.clientX - lastPointerXRef.current;
    lastPointerXRef.current = e.clientX;

    const setW = setWidthRef.current;
    if (setW > 0) {
      offsetRef.current = wrapOffset(offsetRef.current + dx, setW);
      trackRef.current.style.transform = `translate3d(${offsetRef.current}px, 0, 0)`;
      dragInertiaRef.current = Math.max(-1400, Math.min(1400, dx * 42));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
  };

  return (
    <ParallaxChapter
      id="honors"
      nextId="contact"
      zIndex={5}
      className="bg-white py-20 sm:py-24 lg:py-28"
    >
      {/* Subtle, Calm Monochrome Ambient Kinetic Background Decorations */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden select-none"
      >
        <motion.div
          animate={
            prefersReduced
              ? undefined
              : {
                  scale: [1, 1.08, 1],
                  opacity: [0.45, 0.72, 0.45],
                }
          }
          transition={{ duration: 11, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(780px,92vw)] h-[360px] rounded-full bg-black/[0.025] blur-3xl"
        />

        <motion.svg
          viewBox="0 0 800 800"
          animate={prefersReduced ? undefined : { rotate: 360 }}
          transition={{ duration: 120, repeat: Infinity, ease: 'linear' }}
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[560px] h-[560px] sm:w-[720px] sm:h-[720px] text-[#111111] opacity-[0.06]"
          fill="none"
        >
          <circle
            cx="400"
            cy="400"
            r="360"
            stroke="currentColor"
            strokeWidth="1"
            strokeDasharray="3 12"
          />
          <circle
            cx="400"
            cy="400"
            r="260"
            stroke="currentColor"
            strokeWidth="0.85"
            strokeDasharray="1 18"
          />
          <line x1="400" y1="24" x2="400" y2="52" stroke="currentColor" strokeWidth="1" />
          <line x1="400" y1="748" x2="400" y2="776" stroke="currentColor" strokeWidth="1" />
          <line x1="24" y1="400" x2="52" y2="400" stroke="currentColor" strokeWidth="1" />
          <line x1="748" y1="400" x2="776" y2="400" stroke="currentColor" strokeWidth="1" />
        </motion.svg>
      </div>

      <div className="relative z-10 w-full flex flex-col justify-between min-h-[72svh] gap-6 lg:gap-8">
        {/* Centered Editorial Header */}
        <EditorialReveal
          y={38}
          className="w-full max-w-[960px] mx-auto px-5 sm:px-8 flex flex-col items-center text-center"
        >
          <h2 className="text-[clamp(1.75rem,7.6vw,5.25rem)] font-semibold tracking-tight text-[#111111] leading-[1.08]">
            值得信任的我
          </h2>
        </EditorialReveal>

        {/* Full-Bleed Infinite Draggable & Auto-Playing Monumental Laurel Wall */}
        {!prefersReduced ? (
          <EditorialReveal y={44} delay={0.1}>
            <div
              ref={viewportRef}
              onMouseEnter={() => {
                hoveredRef.current = true;
              }}
              onMouseLeave={() => {
                hoveredRef.current = false;
                setHoveredKey(null);
              }}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="relative w-full overflow-x-clip overflow-y-visible select-none touch-pan-y py-10 sm:py-12"
            >
              {/* Soft White Edge Fade Vignettes */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 z-20 w-14 sm:w-32 bg-gradient-to-r from-white to-transparent"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 z-20 w-14 sm:w-32 bg-gradient-to-l from-white to-transparent"
              />

              <div
                ref={trackRef}
                className="flex items-center w-max will-change-transform"
              >
                {loopItems.map((item, idx) => {
                  const uniqueKey = `${item.id}-${idx}`;
                  const isHovered = hoveredKey === uniqueKey;
                  const anyHovered = hoveredKey !== null;

                  return (
                    <div
                      key={uniqueKey}
                      onMouseEnter={() => setHoveredKey(uniqueKey)}
                      onMouseLeave={() =>
                        setHoveredKey((prev) => (prev === uniqueKey ? null : prev))
                      }
                      onClick={() =>
                        setHoveredKey((prev) => (prev === uniqueKey ? null : uniqueKey))
                      }
                      className={`relative shrink-0 pr-12 sm:pr-20 xl:pr-24 transition-opacity duration-300 ${
                        anyHovered && !isHovered ? 'opacity-30' : 'opacity-100'
                      }`}
                    >
                      <ParallaxTiltCard
                        maxTilt={5}
                        glowTone="light"
                        glowSize={280}
                        className="rounded-2xl"
                      >
                        <div className="relative flex flex-col items-center justify-center text-center px-8 py-16 sm:px-12 sm:py-20">
                          {/* Soft Neutral Gray Surface Block Appearing Smoothly on Hover */}
                          <div
                            aria-hidden="true"
                            className={`pointer-events-none absolute inset-0 rounded-2xl bg-[#F4F4F4] ring-1 ring-black/[0.06] shadow-[0_20px_46px_-16px_rgba(0,0,0,0.12)] transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                              isHovered ? 'opacity-100 scale-100' : 'opacity-0 scale-[0.96]'
                            }`}
                          />

                          {/* Centered Lockup at Rest — Displaces Upward Only on Hover */}
                          <div
                            className={`relative z-10 flex flex-col items-center transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                              isHovered ? '-translate-y-10 sm:-translate-y-11' : 'translate-y-0'
                            }`}
                          >
                            {/* Top Prefix (e.g. 年度 / 教育部) */}
                            <span className="text-xs font-mono tracking-[0.26em] text-[#858585] mb-3">
                              {item.prefix}
                            </span>

                            {/* Flanked Generous Laurel Wings + Monumental Center Award Title */}
                            <div className="flex items-center gap-4 sm:gap-5">
                              <LaurelWing active={isHovered} />
                              <h3
                                className={`text-[30px] sm:text-[38px] xl:text-[46px] font-semibold tracking-[-0.025em] leading-none whitespace-nowrap transition-colors duration-300 ${
                                  isHovered ? 'text-[#000000]' : 'text-[#1A1A1A]'
                                }`}
                              >
                                {item.award}
                              </h3>
                              <LaurelWing mirrored active={isHovered} />
                            </div>

                            {/* Subtle Year & Project Tagline */}
                            <p className="mt-3.5 text-xs sm:text-sm text-[#595959] whitespace-nowrap">
                              {item.shortSubtitle}
                            </p>
                          </div>

                          {/* Detailed Context Remark Integrated Smoothly Inside Bottom of Hover Plate */}
                          <div
                            className={`pointer-events-none absolute inset-x-8 sm:inset-x-10 bottom-6 sm:bottom-7 z-10 flex flex-col items-center transition-all duration-400 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                              isHovered
                                ? 'opacity-100 translate-y-0'
                                : 'opacity-0 translate-y-2.5'
                            }`}
                          >
                            <div className="w-8 h-px bg-black/20 mb-3" />
                            <p className="text-xs leading-relaxed text-[#595959] text-center max-w-[30ch]">
                              {item.context}
                            </p>
                          </div>
                        </div>
                      </ParallaxTiltCard>
                    </div>
                  );
                })}
              </div>
            </div>
          </EditorialReveal>
        ) : (
          /* Reduced Motion Clean Grid Fallback */
          <div className="max-w-[1260px] mx-auto px-5 sm:px-8 xl:px-16 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-y-12 gap-x-8 py-6">
            {honors.map((item) => (
              <div
                key={item.id}
                className="flex flex-col items-center text-center px-6 py-8 rounded-2xl transition-colors duration-300 hover:bg-[#F4F4F4]"
              >
                <span className="text-xs font-mono tracking-[0.24em] text-[#858585] mb-2.5">
                  {item.prefix}
                </span>
                <div className="flex items-center gap-3.5">
                  <LaurelWing />
                  <h3 className="text-3xl font-semibold text-[#111111]">{item.award}</h3>
                  <LaurelWing mirrored />
                </div>
                <p className="mt-3 text-xs sm:text-sm text-[#595959]">{item.shortSubtitle}</p>
                <div className="w-7 h-px bg-black/20 my-3.5" />
                <p className="text-xs leading-relaxed text-[#595959] max-w-[30ch]">
                  {item.context}
                </p>
              </div>
            ))}
          </div>
        )}

        {/* Quiet Hairline Progress Track (Simple Smooth Thin Line Only) */}
        {!prefersReduced && (
          <EditorialReveal y={26} delay={0.18} className="w-full max-w-[440px] mx-auto px-6 pt-2">
            <div className="relative w-full h-[1.5px] bg-[#E8E8E8] rounded-full overflow-hidden">
              <div
                ref={progressBarRef}
                style={{ transform: 'scaleX(0.08)' }}
                className="absolute inset-y-0 left-0 w-full origin-left bg-[#111111]/65 will-change-transform"
              />
            </div>
          </EditorialReveal>
        )}
      </div>
    </ParallaxChapter>
  );
}

