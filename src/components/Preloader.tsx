import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useSiteContent } from '../data/siteStore';

interface PreloaderProps {
  onRevealStart?: () => void;
}

export function Preloader({ onRevealStart }: PreloaderProps = {}) {
  const prefersReduced = useReducedMotion();
  const { content } = useSiteContent();
  const [done, setDone] = useState(() => Boolean(prefersReduced));
  const [progress, setProgress] = useState(0);
  const onRevealStartRef = useRef(onRevealStart);
  onRevealStartRef.current = onRevealStart;

  useEffect(() => {
    if (prefersReduced) {
      setDone(true);
      onRevealStartRef.current?.();
      return;
    }

    const elapsedSinceNav = typeof performance !== 'undefined' ? performance.now() : 0;
    const duration = elapsedSinceNav > 1400 ? 480 : 900;
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const t = Math.min((now - start) / duration, 1);
      // Fast start, smooth editorial settle
      const eased = 1 - Math.pow(1 - t, 3);
      setProgress(Math.round(eased * 100));
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setTimeout(() => {
          setDone(true);
          window.setTimeout(() => onRevealStartRef.current?.(), 160);
        }, 100);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [prefersReduced]);

  return (
    <AnimatePresence>
      {!done && (
        <motion.div
          key="editorial-preloader"
          onClick={() => {
            setDone(true);
            window.setTimeout(() => onRevealStartRef.current?.(), 120);
          }}
          initial={{ y: 0 }}
          exit={{ y: '-100%' }}
          transition={{ duration: 0.72, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-[90] bg-[#111111] text-[#FAFAFA] flex flex-col justify-between p-6 sm:p-10 select-none cursor-pointer"
          aria-label="加载序幕，点击可跳过"
        >
          <div className="flex items-center justify-between text-xs font-mono tracking-wider text-white/60">
            <span>{content.profile.brandName}</span>
            <span>PORTFOLIO ARCHIVE · 2026</span>
          </div>

          <div className="max-w-xl">
            <p className="font-serif italic text-xl sm:text-2xl text-white/75">
              Clarity before ornament.
            </p>
            <p className="mt-2 text-sm text-white/55">先把业务讲清楚，再把界面做轻。</p>
          </div>

          <div className="space-y-3">
            <div className="flex items-baseline justify-between">
              <span className="font-mono text-[11px] tracking-widest text-white/50 uppercase">
                Loading Experience
              </span>
              <span className="font-mono text-3xl sm:text-5xl font-medium tabular-nums">
                {String(progress).padStart(2, '0')}
              </span>
            </div>
            <div className="h-[1px] w-full bg-white/15 overflow-hidden">
              <div
                className="h-full bg-white transition-transform duration-75 origin-left"
                style={{ transform: `scaleX(${progress / 100})` }}
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
