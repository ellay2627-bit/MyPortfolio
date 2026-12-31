import {
  createContext,
  ReactNode,
  RefObject,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';

type ChapterRefMap = Map<string, RefObject<HTMLDivElement | null>>;

interface ParallaxRegistryContextValue {
  getChapterRef: (id: string) => RefObject<HTMLDivElement | null>;
}

export const ParallaxRegistryContext =
  createContext<ParallaxRegistryContextValue | null>(null);

export function ParallaxStackProvider({ children }: { children: ReactNode }) {
  const registryRef = useRef<ChapterRefMap>(new Map());

  const getChapterRef = useCallback((id: string) => {
    let refObj = registryRef.current.get(id);
    if (!refObj) {
      refObj = { current: null };
      registryRef.current.set(id, refObj);
    }
    return refObj;
  }, []);

  return (
    <ParallaxRegistryContext.Provider value={{ getChapterRef }}>
      {children}
    </ParallaxRegistryContext.Provider>
  );
}

/**
 * Coordinates smooth anchor jumping cleanly with Lenis smooth scrolling
 * when active, falling back cleanly to native smooth scroll.
 */
export function scrollToChapter(selectorOrId: string) {
  const cleanId = selectorOrId.replace(/^#/, '');
  if (!cleanId || cleanId === 'top') {
    window.dispatchEvent(new CustomEvent('portfolio:scrollto', { detail: { top: 0 } }));
    return;
  }
  const el = document.getElementById(cleanId);
  if (!el) return;
  const top = Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY));
  window.dispatchEvent(new CustomEvent('portfolio:scrollto', { detail: { top } }));
}

function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(min-width: 1024px)').matches
      : true
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = () => setIsDesktop(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isDesktop;
}

export type ChapterPhase = 'before' | 'active' | 'after';

export const ChapterPhaseContext = createContext<ChapterPhase | null>(null);

interface ParallaxChapterProps {
  id: string;
  nextId?: string;
  zIndex: number;
  isFirst?: boolean;
  darkBackdrop?: boolean;
  allowInnerSticky?: boolean;
  readyToEnter?: boolean;
  backdropSlot?: ReactNode;
  children: ReactNode;
  className?: string;
}

/**
 * Sticky-Top Curtain Parallax Page-Turn Chapter:
 * - Static sentinel (`id`) marks the true document start Y of each chapter.
 * - Tracks `chapterPhase` ('before' | 'active' | 'after') with hysteresis so every
 *   heading, card, and image triggers crisp staggered entrance once squarely on screen
 *   and gracefully exits before the rising next chapter covers it.
 * - Optional `backdropSlot` renders edge-to-edge across the entire `min-h-[100svh]` canvas.
 */
export function ParallaxChapter({
  id,
  nextId,
  zIndex,
  isFirst = false,
  darkBackdrop = false,
  allowInnerSticky = false,
  readyToEnter = true,
  backdropSlot,
  children,
  className = '',
}: ParallaxChapterProps) {
  const registry = useContext(ParallaxRegistryContext);
  const localSelfRef = useRef<HTMLDivElement | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const [stickyTop, setStickyTop] = useState(0);
  const [chapterPhase, setChapterPhase] = useState<ChapterPhase>(() =>
    isFirst && readyToEnter ? 'active' : 'before'
  );
  const prefersReduced = useReducedMotion();
  const isDesktop = useIsDesktop();

  const selfRef = registry ? registry.getChapterRef(id) : localSelfRef;
  const nextRef = nextId && registry ? registry.getChapterRef(nextId) : selfRef;
  const hasNext = Boolean(nextId && registry);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || !isDesktop) {
      setStickyTop(0);
      return;
    }

    const updateTop = () => {
      const extraHeight = Math.max(0, el.offsetHeight - window.innerHeight);
      setStickyTop(-extraHeight);
    };

    updateTop();
    const ro = new ResizeObserver(updateTop);
    ro.observe(el);
    window.addEventListener('resize', updateTop, { passive: true });
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateTop);
    };
  }, [isDesktop]);

  useEffect(() => {
    if (prefersReduced) {
      setChapterPhase('active');
      return;
    }

    if (!readyToEnter) {
      setChapterPhase('before');
      return;
    }

    const computePhase = () => {
      const selfEl = selfRef.current;
      if (!selfEl || selfEl.getClientRects().length === 0) return;

      const vh = window.innerHeight || 800;
      const selfTop = selfEl.getBoundingClientRect().top;
      const nextTop =
        hasNext && nextRef.current ? nextRef.current.getBoundingClientRect().top : Infinity;

      setChapterPhase((prev) => {
        if (!isFirst) {
          if (prev === 'before' && selfTop > vh * 0.52) return 'before';
          if (prev !== 'before' && selfTop > vh * 0.64) return 'before';
        }
        if (hasNext) {
          if (prev !== 'after' && nextTop <= vh * 0.80) return 'after';
          if (prev === 'after' && nextTop <= vh * 0.86) return 'after';
        }
        return 'active';
      });
    };

    computePhase();
    const raf = requestAnimationFrame(computePhase);
    window.addEventListener('scroll', computePhase, { passive: true });
    window.addEventListener('resize', computePhase, { passive: true });
    const timer = window.setTimeout(computePhase, 60);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', computePhase);
      window.removeEventListener('resize', computePhase);
      window.clearTimeout(timer);
    };
  }, [hasNext, isFirst, nextRef, prefersReduced, readyToEnter, selfRef]);

  const { scrollYProgress: entryProgress } = useScroll({
    target: selfRef,
    offset: ['start end', 'start start'],
  });

  const { scrollYProgress: exitProgress } = useScroll({
    target: nextRef,
    offset: ['start end', 'start start'],
  });

  const activeEffects = isDesktop && !prefersReduced;

  const y = useTransform([entryProgress, exitProgress], ([ent, ex]: number[]) => {
    if (!activeEffects) return 0;
    const enterRatio = Math.min(1, ent / 0.72);
    const enterOffset = isFirst || allowInnerSticky ? 0 : (1 - enterRatio) * 32;
    const exitOffset = hasNext ? -ex * 56 : 0;
    return enterOffset + exitOffset;
  });

  const scale = useTransform([entryProgress, exitProgress], ([ent, ex]: number[]) => {
    if (!activeEffects) return 1;
    const enterRatio = Math.min(1, ent / 0.68);
    const enterScale = isFirst || allowInnerSticky ? 1 : 0.965 + enterRatio * 0.035;
    const exitScale = hasNext ? 1 - ex * 0.08 : 1;
    return enterScale * exitScale;
  });

  const contentOpacity = useTransform([entryProgress, exitProgress], ([ent, ex]: number[]) => {
    if (!activeEffects) return 1;
    const enterAlpha = isFirst ? 1 : Math.min(1, 0.35 + (ent / 0.52) * 0.65);
    const exitAlpha = hasNext ? 1 - ex * 0.55 : 1;
    return enterAlpha * exitAlpha;
  });

  const scrimOpacity = useTransform(exitProgress, (ex) =>
    activeEffects && hasNext ? ex * 0.18 : 0
  );

  return (
    <ChapterPhaseContext.Provider value={chapterPhase}>
      <div
        id={id}
        data-chapter-sentinel={id}
        ref={(el) => {
          selfRef.current = el;
        }}
        className="h-0 w-full pointer-events-none"
        aria-hidden="true"
      />

      <section
        ref={sectionRef}
        data-cursor-theme={darkBackdrop ? 'dark' : 'light'}
        style={isDesktop ? { zIndex, top: `${stickyTop}px` } : { zIndex }}
        className={`relative min-h-[100svh] flex flex-col justify-center overflow-x-clip ${
          isDesktop ? 'lg:sticky' : ''
        } ${className}`}
      >
        {backdropSlot && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
            {backdropSlot}
          </div>
        )}

        <motion.div
          style={activeEffects ? { y, scale, opacity: contentOpacity } : undefined}
          transformTemplate={
            allowInnerSticky
              ? (_latest, generated) => {
                  const ex = hasNext ? exitProgress.get() : 0;
                  return ex <= 0.002 ? 'none' : generated;
                }
              : undefined
          }
          className={`relative z-10 w-full ${allowInnerSticky ? '' : 'will-change-transform'}`}
        >
          {children}
        </motion.div>

        <motion.div
          aria-hidden="true"
          style={{ opacity: scrimOpacity }}
          className={`hidden lg:block pointer-events-none absolute inset-0 z-20 ${
            darkBackdrop ? 'bg-black' : 'bg-[#111111]'
          }`}
        />
      </section>
    </ChapterPhaseContext.Provider>
  );
}

const CHAPTERS = [
  { id: 'top', label: '序幕' },
  { id: 'about', label: '了解我' },
  { id: 'work', label: '作品' },
  { id: 'philosophy', label: 'AI与我' },
  { id: 'honors', label: '荣誉' },
  { id: 'contact', label: '联系' },
];

export function ChapterNavDots() {
  const [active, setActive] = useState('top');
  const [stageTheme, setStageTheme] = useState<'light' | 'dark' | null>(null);

  useEffect(() => {
    const onStageTheme = (e: Event) => {
      const detail = (e as CustomEvent<'light' | 'dark' | null>).detail;
      setStageTheme(detail);
    };
    window.addEventListener('portfolio:stage-theme', onStageTheme);
    return () => window.removeEventListener('portfolio:stage-theme', onStageTheme);
  }, []);

  useEffect(() => {
    const onScroll = () => {
      const mid = window.innerHeight * 0.45;
      for (let i = CHAPTERS.length - 1; i >= 0; i--) {
        const el = document.getElementById(CHAPTERS[i].id);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.top <= mid) {
            setActive(CHAPTERS[i].id);
            return;
          }
        }
      }
      setActive('top');
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const onDarkChapter =
    stageTheme !== null
      ? stageTheme === 'dark'
      : active === 'philosophy' || active === 'about';

  return (
    <nav
      aria-label="全屏章节导航"
      className="hidden lg:flex fixed left-6 top-1/2 -translate-y-1/2 z-[35] flex-col gap-3"
    >
      {CHAPTERS.map((ch) => {
        const isCurrent = active === ch.id;
        return (
          <button
            key={ch.id}
            type="button"
            onClick={() => scrollToChapter(ch.id)}
            title={ch.label}
            aria-label={ch.label}
            className="group flex items-center gap-2.5 text-left cursor-pointer"
          >
            <span
              className={`block h-[1.5px] transition-all duration-300 ${
                isCurrent
                  ? onDarkChapter
                    ? 'w-6 bg-white'
                    : 'w-6 bg-[#111111]'
                  : onDarkChapter
                  ? 'w-2.5 bg-white/30 group-hover:w-4 group-hover:bg-white/70'
                  : 'w-2.5 bg-[#C7C7C7] group-hover:w-4 group-hover:bg-[#595959]'
              }`}
            />
            <span
              className={`font-mono text-[10px] tracking-wider transition-opacity duration-200 ${
                isCurrent
                  ? onDarkChapter
                    ? 'opacity-100 text-white font-medium'
                    : 'opacity-100 text-[#111111] font-medium'
                  : onDarkChapter
                  ? 'opacity-0 group-hover:opacity-100 text-white/75'
                  : 'opacity-0 group-hover:opacity-100 text-[#595959]'
              }`}
            >
              {ch.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
