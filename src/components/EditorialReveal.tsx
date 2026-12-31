import { ReactNode, createContext, useContext, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ChapterPhase, ChapterPhaseContext } from './ParallaxChapter';

export const EditorialRevealImmediateContext = createContext(false);

interface EditorialRevealProps {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
  once?: boolean;
  /**
   * Set to true for standalone elements inside tall scrollable pages or subpages
   * that should trigger based on their own active viewport band rather than parent chapter.
   */
  independentViewport?: boolean;
  /** Render immediately without initial opacity:0 delay (e.g. inside live portal transitions). */
  immediate?: boolean;
}

/**
 * Crisp Swiss-editorial directional enter/exit typographic & card reveal:
 * - Inside a ParallaxChapter: reacts to chapter arrival/departure ('before' | 'active' | 'after')
 *   so staggered titles, cards, images, and CTAs visibly enter when arriving and gracefully
 *   glide out while still on screen when leaving.
 * - Standalone (subpages / independentViewport): triggers inside the central viewport band
 *   so elements clearly animate in and visibly animate out before scrolling off-screen.
 */
export function EditorialReveal({
  children,
  delay = 0,
  y = 56,
  className = '',
  once = false,
  independentViewport = false,
  immediate = false,
}: EditorialRevealProps) {
  const prefersReduced = useReducedMotion();
  const chapterPhase = useContext(ChapterPhaseContext);
  const contextImmediate = useContext(EditorialRevealImmediateContext);
  const isImmediate = immediate || contextImmediate;
  const elRef = useRef<HTMLDivElement | null>(null);

  const useChapterDriven = chapterPhase !== null && !independentViewport;
  const [localPhase, setLocalPhase] = useState<ChapterPhase>('before');
  const hasEnteredOnceRef = useRef(false);

  useEffect(() => {
    if (isImmediate || useChapterDriven || prefersReduced) return;

    const updateBand = () => {
      const el = elRef.current;
      if (!el || el.getClientRects().length === 0) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;

      if (once && hasEnteredOnceRef.current) {
        setLocalPhase('active');
        return;
      }

      if (rect.top > vh * 0.90) {
        setLocalPhase((prev) => (prev === 'before' ? prev : 'before'));
      } else if (rect.bottom < vh * 0.10) {
        setLocalPhase((prev) => (prev === 'after' ? prev : 'after'));
      } else {
        hasEnteredOnceRef.current = true;
        setLocalPhase((prev) => (prev === 'active' ? prev : 'active'));
      }
    };

    const raf = requestAnimationFrame(updateBand);
    window.addEventListener('scroll', updateBand, { passive: true });
    window.addEventListener('resize', updateBand, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', updateBand);
      window.removeEventListener('resize', updateBand);
    };
  }, [isImmediate, once, prefersReduced, useChapterDriven]);

  if (prefersReduced || isImmediate) {
    return <div className={className}>{children}</div>;
  }

  const phase: ChapterPhase = useChapterDriven ? chapterPhase : localPhase;
  const isActive = phase === 'active';

  const targetState =
    phase === 'active'
      ? { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }
      : phase === 'after'
      ? { opacity: 0, y: -Math.min(46, Math.round(y * 0.8)), scale: 0.94, filter: 'blur(5px)' }
      : { opacity: 0, y, scale: 0.94, filter: 'blur(6px)' };

  return (
    <motion.div
      ref={elRef}
      initial={{ opacity: 0, y, scale: 0.96, filter: 'blur(4px)' }}
      animate={targetState}
      transition={
        isActive
          ? {
              duration: 0.56,
              delay: Math.min(delay, 0.2),
              ease: [0.16, 1, 0.3, 1],
            }
          : {
              duration: 0.42,
              delay: Math.min(delay * 0.35, 0.12),
              ease: [0.32, 0, 0.2, 1],
            }
      }
      className={className}
    >
      {children}
    </motion.div>
  );
}
