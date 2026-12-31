import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { getSelectedWorks, useSiteContent } from '../data/siteStore';

interface PreloaderProps {
  onRevealStart?: () => void;
  onSettled?: () => void;
}

const LOADER_LETTERS = ['E', 'L', 'L', 'A', 'Y'] as const;

function easeOutQuart(t: number) {
  return 1 - Math.pow(1 - t, 4);
}

export function Preloader({ onRevealStart, onSettled }: PreloaderProps = {}) {
  const prefersReduced = useReducedMotion();
  const { content } = useSiteContent();
  const selectedWorks = useMemo(() => getSelectedWorks(content), [content]);
  const selectedWorksRef = useRef(selectedWorks);
  selectedWorksRef.current = selectedWorks;

  const [phase, setPhase] = useState<'loading' | 'settling' | 'done'>(() =>
    prefersReduced ? 'done' : 'loading'
  );
  const [progress, setProgress] = useState(0);
  const [maxR, setMaxR] = useState(1400);

  const curtainRef = useRef<HTMLDivElement | null>(null);
  const onRevealStartRef = useRef(onRevealStart);
  onRevealStartRef.current = onRevealStart;
  const onSettledRef = useRef(onSettled);
  onSettledRef.current = onSettled;
  const triggeredSettleRef = useRef(false);
  const finishTimersRef = useRef<number[]>([]);

  const beginSettle = useCallback(() => {
    if (triggeredSettleRef.current) return;
    triggeredSettleRef.current = true;

    const vw = window.innerWidth || 1440;
    const vh = window.innerHeight || 900;
    setMaxR(Math.hypot(vw * 0.5, vh * 0.5) * 1.18);
    setPhase('settling');

    // Reveal hero and its "O" glyph immediately as the dark aperture opens
    onSettledRef.current?.();
    const tReveal = window.setTimeout(() => onRevealStartRef.current?.(), 180);
    const tDone = window.setTimeout(() => {
      setPhase('done');
    }, 980);
    finishTimersRef.current = [tReveal, tDone];
  }, []);

  // Pure CSS radial-gradient circular aperture reveal
  useEffect(() => {
    if (phase !== 'settling') return;
    const el = curtainRef.current;
    if (!el) return;

    const start = performance.now();
    const durationMs = 580;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      if (elapsed <= 0) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      const t = Math.min(1, elapsed / durationMs);
      const radius = easeOutQuart(t) * maxR;
      const grad = `radial-gradient(circle at 50% 50%, transparent ${radius.toFixed(
        1
      )}px, black ${(radius + 1.5).toFixed(1)}px)`;
      el.style.maskImage = grad;
      el.style.webkitMaskImage = grad;

      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        el.style.opacity = '0';
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [phase, maxR]);

  useEffect(() => {
    if (prefersReduced) {
      setPhase('done');
      onRevealStartRef.current?.();
      onSettledRef.current?.();
      return;
    }

    let cancelled = false;
    let assetsReady = false;
    let settleDelayTimer = 0;

    const urlsToWarm = import.meta.env.PROD
      ? selectedWorksRef.current
          .slice(0, 3)
          .map((w) => w.coverSquare || w.coverBanner)
          .filter((u): u is string => Boolean(u))
      : [];

    const fontPromise =
      typeof document !== 'undefined' && document.fonts?.ready
        ? Promise.race([
            document.fonts.ready.catch(() => undefined),
            new Promise<void>((resolve) => window.setTimeout(resolve, 280)),
          ])
        : Promise.resolve();

    const imagePromises = urlsToWarm.map(
      (url) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => resolve();
          img.onerror = () => resolve();
          img.src = url;
        })
    );

    const mainCssEl =
      typeof document !== 'undefined'
        ? (document.getElementById('ellay-main-css') as HTMLLinkElement | null)
        : null;
    const isMainCssReady = () =>
      !mainCssEl || mainCssEl.dataset.loaded === '1' || mainCssEl.media === 'all' || Boolean(mainCssEl.sheet && mainCssEl.media !== 'print');

    const cssPromise = isMainCssReady()
      ? Promise.resolve()
      : new Promise<void>((resolve) => {
          const done = () => resolve();
          mainCssEl!.addEventListener('load', done, { once: true });
          mainCssEl!.addEventListener('error', done, { once: true });
          window.setTimeout(done, 2500);
        });

    const readyGuard = Promise.race([
      Promise.all([fontPromise, ...imagePromises]),
      new Promise<void>((resolve) => window.setTimeout(resolve, 520)),
    ]);

    Promise.all([readyGuard, cssPromise]).then(() => {
      assetsReady = true;
    });

    const failsafeTimer = window.setTimeout(() => {
      if (!cancelled) {
        cssPromise.then(() => {
          if (!cancelled) {
            setProgress(100);
            beginSettle();
          }
        });
      }
    }, 950);

    const minDuration = 340;
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      if (cancelled) return;
      const elapsed = now - start;
      const timeFrac = Math.min(elapsed / minDuration, 1);
      const rawTarget = assetsReady ? timeFrac : Math.min(timeFrac * 0.92, 0.92);
      const eased = 1 - Math.pow(1 - rawTarget, 2.6);
      const pct = Math.min(100, Math.round(eased * 100));
      setProgress(pct);

      if (assetsReady && timeFrac >= 1) {
        setProgress(100);
        settleDelayTimer = window.setTimeout(beginSettle, 60);
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(settleDelayTimer);
      window.clearTimeout(failsafeTimer);
      finishTimersRef.current.forEach((id) => window.clearTimeout(id));
      finishTimersRef.current = [];
    };
  }, [prefersReduced, beginSettle]);

  if (phase === 'done') return null;

  const isSettling = phase === 'settling';

  return (
    <div
      onClick={beginSettle}
      className={`fixed inset-0 z-[90] select-none ${
        isSettling ? 'pointer-events-none' : 'cursor-pointer pointer-events-auto'
      }`}
      aria-label="加载序幕，点击可跳过"
    >
      {/* Pure CSS Circular Aperture Dark Curtain */}
      <div
        ref={curtainRef}
        aria-hidden="true"
        className="absolute inset-0 bg-[#111111] transition-opacity duration-200 will-change-[opacity]"
      />

      {/* Top Metadata */}
      <motion.div
        animate={{ opacity: isSettling ? 0 : 1, y: isSettling ? -10 : 0 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 max-w-[2560px] mx-auto px-5 sm:px-10 lg:px-16 xl:px-[88px] pt-7 sm:pt-9 flex items-center justify-between text-xs font-mono tracking-wider text-white/55"
      >
        <span>{content.profile.brandName}</span>
        <span>PORTFOLIO ARCHIVE</span>
      </motion.div>

      {/* Centered "ELLAY" Character-Level Vertical Cycling Loader (No Position Displacement) */}
      <motion.div
        animate={isSettling ? { opacity: 0 } : { opacity: 1 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 pointer-events-none"
        aria-hidden="true"
      >
        <div className="inline-flex items-center gap-[0.04em] text-lg sm:text-xl font-semibold tracking-[0.26em] leading-none text-white pl-[0.26em]">
          {LOADER_LETTERS.map((letter, idx) => (
            <span
              key={`${letter}-${idx}`}
              className="relative inline-block overflow-hidden h-[1.14em] leading-[1.14em]"
            >
              <motion.span
                initial={{ y: '0%' }}
                animate={isSettling ? { y: '-50%' } : { y: ['0%', '-50%'] }}
                transition={
                  isSettling
                    ? { duration: 0.24, ease: [0.16, 1, 0.3, 1] }
                    : {
                        duration: 0.52,
                        delay: idx * 0.08,
                        repeat: Infinity,
                        repeatDelay: 0.38,
                        ease: [0.76, 0, 0.24, 1],
                      }
                }
                className="block will-change-transform"
              >
                <span className="block h-[1.14em] leading-[1.14em]">{letter}</span>
                <span className="block h-[1.14em] leading-[1.14em]">{letter}</span>
              </motion.span>
            </span>
          ))}
        </div>
      </motion.div>

      {/* Bottom 100% Progress Counter + Hairline Track */}
      <motion.div
        animate={{ opacity: isSettling ? 0 : 1, y: isSettling ? 16 : 0 }}
        transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
        className="fixed inset-x-0 bottom-0 z-10 w-full max-w-[2560px] mx-auto px-5 sm:px-10 lg:px-16 xl:px-[88px] pb-8 sm:pb-10 space-y-3"
      >
        <div className="flex items-baseline justify-between">
          <span className="font-mono text-[11px] tracking-widest text-white/50 uppercase">
            Loading Experience
          </span>
          <span className="font-mono text-3xl sm:text-5xl font-medium tabular-nums text-white">
            {String(progress).padStart(2, '0')}%
          </span>
        </div>
        <div className="h-[1.5px] w-full bg-white/15 overflow-hidden">
          <div
            className="h-full bg-white transition-transform duration-75 origin-left"
            style={{ transform: `scaleX(${progress / 100})` }}
          />
        </div>
      </motion.div>
    </div>
  );
}
