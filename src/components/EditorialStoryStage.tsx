import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
} from 'motion/react';
import { ArrowUpRight } from 'lucide-react';
import { getSelectedWorks, useSiteContent } from '../data/siteStore';
import { scrollToChapter } from './ParallaxChapter';
import { ProjectVisualMockup } from './ProjectVisualMockup';
import { EditorialGridBackdrop } from './editorial/EditorialGridBackdrop';
import { EyeAvatarGlyph } from './editorial/EyeAvatarGlyph';
import { AboutEditorialStage } from './editorial/AboutEditorialStage';
import { WorksArcStage } from './editorial/WorksArcStage';
import { AiPhilosophyStage } from './editorial/AiPhilosophyStage';
import { FlipHoverText } from './Navbar';

const DEFAULT_HERO_ROLES = [
  '李超ELLAY.',
  '李一轩.',
  'UX设计师.',
  '产品设计师.',
  '视觉设计师.',
  'AI践行者.',
] as const;

const DEFAULT_HERO_SUBTITLE = '深耕设计与产品16年+\n从UI · 视觉到产品 · AI智能\n全赛道闭环经验高手';

function splitGreetingForEye(raw: string): { before: string; after: string; hasEyeSlot: boolean } {
  const clean = (raw || 'HELLO,我是').trim() || 'HELLO,我是';
  const idx = clean.search(/[Oo]/);
  if (idx >= 0) {
    return {
      before: clean.slice(0, idx),
      after: clean.slice(idx + 1),
      hasEyeSlot: true,
    };
  }
  return {
    before: '',
    after: clean,
    hasEyeSlot: false,
  };
}

interface EditorialStoryStageProps {
  readyToEnter?: boolean;
  eyeSettled?: boolean;
  onSelectCase: (code: string) => void;
  onOpenArchive: () => void;
  onOpenResume?: () => void;
  onPrefetchResume?: () => void;
  onOpenAiPage: (origin?: { x: number; y: number }) => void;
}

function clamp01(v: number) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Shared Monumental Hero Typography Lockup rendered identically in both
 * Light Base Layer (#111111 on #F4F4F4) and Expanding Circular Dark Portal (#FFFFFF on #161616).
 */
function HeroTypographicLockup({
  tone,
  greetingParts,
  subtitleLines,
  ctaLabel,
  activeRole,
  roleChars,
  readyToEnter,
  eyeSettled,
  interactive,
  eyeMeasureRef,
  leftLine1Ref,
  leftLine2Ref,
  rightGroupRef,
  onJumpWork,
}: {
  tone: 'light' | 'dark';
  greetingParts: { before: string; after: string; hasEyeSlot: boolean };
  subtitleLines: string[];
  ctaLabel: string;
  activeRole: string;
  roleChars: string[];
  readyToEnter: boolean;
  eyeSettled: boolean;
  interactive: boolean;
  eyeMeasureRef?: React.Ref<HTMLSpanElement>;
  leftLine1Ref?: React.Ref<HTMLDivElement>;
  leftLine2Ref?: React.Ref<HTMLDivElement>;
  rightGroupRef?: React.Ref<HTMLDivElement>;
  onJumpWork?: () => void;
}) {
  const isDark = tone === 'dark';

  return (
    <div
      className={`h-full w-full max-w-[2560px] mx-auto px-5 sm:px-10 lg:px-16 xl:px-[88px] pt-24 pb-10 xl:pb-14 flex flex-col justify-end select-none ${
        interactive ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
    >
      <div className="w-full flex items-end justify-between gap-8">
        {/* Bottom-Left Monumental Editorial Stack */}
        <div className="min-w-0 flex-1">
          <motion.div
            initial={interactive ? { opacity: 0 } : false}
            animate={interactive ? (readyToEnter ? { opacity: 1 } : { opacity: 0 }) : undefined}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          >
            {/* Line 1: Cap-Aligned Inline-Flex "HELL[O],我是" */}
            <div ref={leftLine1Ref} className="will-change-[transform,opacity]">
              <div
                className={`inline-flex items-center text-[clamp(2.5rem,5vw,5.15rem)] font-light tracking-[-0.02em] leading-none mb-0 sm:mb-0.5 whitespace-nowrap ${
                  isDark ? 'text-white' : 'text-[#111111]'
                }`}
              >
                {greetingParts.before && <span>{greetingParts.before}</span>}
                <EyeAvatarGlyph
                  tone={tone}
                  measureRef={eyeMeasureRef}
                  hidden={tone === 'light' && !eyeSettled}
                  dataAnchor={tone === 'light' ? 'primary' : undefined}
                />
                {greetingParts.after && (
                  <span className={greetingParts.hasEyeSlot ? undefined : 'ml-2'}>
                    {greetingParts.after}
                  </span>
                )}
              </div>
            </div>

            {/* Line 2: Colossal 200-220px Display Auto-Rotating Role (ReactBits SplitText Masked Rise) */}
            <div ref={leftLine2Ref} className="will-change-[transform,opacity]">
              <div className="relative mt-0.5 h-[clamp(4.1rem,10.2vw,12.6rem)] overflow-hidden flex items-end">
                <AnimatePresence mode="wait">
                  <motion.h1
                    key={activeRole}
                    className={`inline-flex items-baseline text-[clamp(4.1rem,10.2vw,12.6rem)] font-bold tracking-[-0.04em] leading-[0.9] whitespace-nowrap ${
                      isDark ? 'text-white' : 'text-[#111111]'
                    }`}
                  >
                    {roleChars.map((ch, idx) => (
                      <span
                        key={`${activeRole}-${idx}`}
                        className="inline-block overflow-hidden align-bottom pb-[0.04em]"
                      >
                        <motion.span
                          initial={{ y: '108%', opacity: 0 }}
                          animate={{ y: '0%', opacity: 1 }}
                          exit={{ y: '-108%', opacity: 0 }}
                          transition={{
                            duration: 0.36,
                            delay: idx * 0.024,
                            ease: [0.16, 1, 0.3, 1],
                          }}
                          className="inline-block"
                        >
                          {ch === ' ' ? '\u00A0' : ch}
                        </motion.span>
                      </span>
                    ))}
                  </motion.h1>
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Bottom-Right Concise Role Summary & Action Capsule */}
        <div ref={rightGroupRef} className="shrink-0 will-change-[transform,opacity]">
          <motion.div
            initial={interactive ? { opacity: 0, y: 16 } : false}
            animate={interactive ? (readyToEnter ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }) : undefined}
            transition={{ duration: 0.65, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-end text-right gap-5 pb-2"
          >
            <div
              className={`text-xs sm:text-sm xl:text-[15px] leading-[1.65] tracking-wide ${
                isDark ? 'text-white/75' : 'text-[#404040]'
              }`}
            >
              {subtitleLines.map((line, idx) => (
                <p key={idx}>{line}</p>
              ))}
            </div>

            <a
              href="#work"
              tabIndex={interactive ? 0 : -1}
              data-cursor={interactive ? 'view' : undefined}
              onClick={
                interactive
                  ? (e) => {
                      e.preventDefault();
                      onJumpWork?.();
                    }
                  : undefined
              }
              className={`group inline-flex items-center justify-center gap-2.5 h-11 px-6 rounded-full text-xs sm:text-sm font-medium tracking-wide transition-all duration-300 whitespace-nowrap shrink-0 ${
                isDark
                  ? 'bg-white text-[#111111] hover:bg-[#EAEAEA]'
                  : 'bg-[#181818] text-white hover:bg-[#2E2E2E]'
              }`}
            >
              <FlipHoverText text={ctaLabel} />
              <ArrowUpRight className="w-4 h-4 shrink-0 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </a>
          </motion.div>
        </div>
      </div>
    </div>
  );
}

/**
 * Mobile / Reduced-Motion Responsive Flow Stage
 */
function MobileEditorialFallback({
  greetingParts,
  subtitleText,
  heroCtaLabel,
  activeRole,
  roleChars,
  selectedWorks,
  aboutHeadline,
  aboutSubtitle,
  aboutCtaLabel,
  worksHeading,
  worksCtaLabel,
  pillars,
  onSelectCase,
  onOpenArchive,
  onOpenResume,
}: {
  greetingParts: { before: string; after: string; hasEyeSlot: boolean };
  subtitleText: string;
  heroCtaLabel: string;
  activeRole: string;
  roleChars: string[];
  selectedWorks: ReturnType<typeof getSelectedWorks>;
  aboutHeadline: string;
  aboutSubtitle: string;
  aboutCtaLabel: string;
  worksHeading: string;
  worksCtaLabel: string;
  pillars: ReturnType<typeof useSiteContent>['content']['about']['pillars'];
  onSelectCase: (code: string) => void;
  onOpenArchive: () => void;
  onOpenResume?: () => void;
}) {
  const prefersReduced = useReducedMotion();

  const mobileStatements = useMemo(() => {
    const fallbackTitles = ['实战派', '经验十足', '有实力', '设计与带队', '好评设计师'];
    return pillars.slice(0, 5).map((p, i) => ({
      id: p.id,
      title: (p.headline || '').trim() || fallbackTitles[i] || p.headline,
      summary: (p.summary || '').trim(),
    }));
  }, [pillars]);

  return (
    <div className="relative">
      <section
        id="top"
        data-cursor-theme="light"
        className="bg-[#FCFCFC] text-[#111111] min-h-[82svh] flex flex-col justify-between px-5 sm:px-8 pt-28 pb-12"
      >
        <div className="pt-8">
          <div className="inline-flex items-center text-[clamp(2rem,8.5vw,3.4rem)] font-light tracking-[-0.02em] leading-none mb-1">
            {greetingParts.before && <span>{greetingParts.before}</span>}
            <EyeAvatarGlyph tone="light" dataAnchor="primary" />
            {greetingParts.after && (
              <span className={greetingParts.hasEyeSlot ? undefined : 'ml-1.5'}>
                {greetingParts.after}
              </span>
            )}
          </div>

          <div className="h-[clamp(3.1rem,13.5vw,5.4rem)] overflow-hidden flex items-end">
            <AnimatePresence mode="wait">
              <motion.h1
                key={activeRole}
                className="inline-flex items-baseline overflow-hidden text-[clamp(3.1rem,13.5vw,5.4rem)] font-bold tracking-[-0.04em] leading-[0.92] whitespace-nowrap"
              >
                {roleChars.map((ch, idx) => (
                  <span key={`${activeRole}-${idx}`} className="inline-block overflow-hidden align-bottom">
                    <motion.span
                      initial={{ y: '105%', opacity: 0 }}
                      animate={{ y: '0%', opacity: 1 }}
                      exit={{ y: '-105%', opacity: 0 }}
                      transition={{ duration: 0.34, delay: idx * 0.025, ease: [0.16, 1, 0.3, 1] }}
                      className="inline-block"
                    >
                      {ch === ' ' ? '\u00A0' : ch}
                    </motion.span>
                  </span>
                ))}
              </motion.h1>
            </AnimatePresence>
          </div>
        </div>

        <div className="flex flex-col items-start gap-5 pt-10">
          <p className="text-xs sm:text-sm text-[#4D4D4D] leading-relaxed max-w-[34ch]">
            {subtitleText}
          </p>
          <a
            href="#work"
            onClick={(e) => {
              e.preventDefault();
              scrollToChapter('#work');
            }}
            className="group inline-flex items-center justify-center gap-2.5 h-11 px-6 rounded-full bg-[#111111] hover:bg-[#2E2E2E] text-white text-xs sm:text-sm font-medium tracking-wide transition-all duration-300 whitespace-nowrap shrink-0"
          >
            <FlipHoverText text={heroCtaLabel} />
            <ArrowUpRight className="w-4 h-4 shrink-0 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </a>
        </div>
      </section>

      <section
        id="about"
        data-cursor-theme="dark"
        className="bg-[#161616] text-white py-20 px-5 sm:px-8 space-y-12"
      >
        <div className="space-y-4">
          <h2 className="text-4xl sm:text-5xl font-light tracking-tight whitespace-pre-line">{aboutHeadline}</h2>
          <p className="text-sm text-white/70 max-w-[32ch] leading-relaxed">
            {aboutSubtitle || '多年设计实战，依然在好奇与进化中'}
          </p>
          <button
            type="button"
            onClick={onOpenResume}
            className="group inline-flex items-center justify-center gap-2.5 h-11 px-6 rounded-full bg-white hover:bg-[#EAEAEA] text-[#111111] text-xs sm:text-sm font-medium tracking-wide transition-all duration-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FlipHoverText text={aboutCtaLabel} />
            <ArrowUpRight className="w-4 h-4 shrink-0 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </button>
        </div>

        {/* All secondary descriptions are expanded directly on mobile so visitors never miss them */}
        <div className="divide-y divide-white/10 border-t border-white/15">
          {mobileStatements.map((stmt) => (
            <div key={stmt.id} className="py-5 space-y-2">
              <h3 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                {stmt.title}
              </h3>
              {stmt.summary && (
                <p className="text-xs sm:text-sm text-white/72 leading-relaxed max-w-[40ch]">
                  {stmt.summary}
                </p>
              )}
            </div>
          ))}
        </div>
      </section>

      <section
        id="work"
        data-cursor-theme="light"
        className="bg-[#FCFCFC] text-[#111111] py-20 px-5 sm:px-8 space-y-8"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">{worksHeading}</h2>
          <button
            type="button"
            onClick={onOpenArchive}
            className="group inline-flex items-center justify-center gap-2.5 h-11 px-6 rounded-full bg-[#111111] hover:bg-[#2E2E2E] text-white text-xs sm:text-sm font-medium tracking-wide transition-all duration-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FlipHoverText text={worksCtaLabel} />
            <ArrowUpRight className="w-4 h-4 shrink-0 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </button>
        </div>

        <div
          className={
            prefersReduced
              ? 'grid grid-cols-1 sm:grid-cols-2 gap-7'
              : 'flex gap-5 overflow-x-auto snap-x snap-mandatory pb-4 -mx-5 px-5 sm:-mx-8 sm:px-8'
          }
        >
          {selectedWorks.map((cs) => (
            <div
              key={cs.id}
              role="button"
              tabIndex={0}
              onClick={() => onSelectCase(cs.code)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectCase(cs.code);
                }
              }}
              className={`group cursor-pointer ${
                prefersReduced ? '' : 'shrink-0 w-[86vw] sm:w-[390px] snap-center'
              }`}
            >
              <div className="relative w-full aspect-[4/3] rounded-[10px] overflow-hidden bg-[#E5E5E5]">
                <ProjectVisualMockup
                  slug={cs.visualSlug || cs.code}
                  mode="hero"
                  coverImage={cs.coverSquare || cs.coverBanner}
                  coverAlt={cs.coverAlt}
                />
              </div>
              <div className="mt-3 space-y-1">
                <h3 className="text-base font-semibold tracking-tight">{cs.title}</h3>
                <p className="text-xs text-[#595959] line-clamp-2">{cs.summary}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

/**
 * Scroll-Choreographed 4-Act Editorial Stage (1380svh unified master track)
 * Hero -> About ("关于我") -> Works ("我的代表作品") -> AI & Me Philosophy (Intro Orb + Venetian Blinds + 3-Beat Particle Stage)
 */
export function EditorialStoryStage({
  readyToEnter = true,
  eyeSettled = true,
  onSelectCase,
  onOpenArchive,
  onOpenResume,
  onPrefetchResume,
  onOpenAiPage,
}: EditorialStoryStageProps) {
  const { content } = useSiteContent();
  const selectedWorks = useMemo(() => getSelectedWorks(content), [content]);
  const prefersReduced = useReducedMotion();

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

  const showDesktopChoreography = isDesktop && !prefersReduced;

  const trackRef = useRef<HTMLDivElement | null>(null);
  const deskRef = useRef<HTMLDivElement | null>(null);
  const eyeMeasureRef = useRef<HTMLSpanElement | null>(null);
  const portalLayerRef = useRef<HTMLDivElement | null>(null);

  const lightLine1Ref = useRef<HTMLDivElement | null>(null);
  const lightLine2Ref = useRef<HTMLDivElement | null>(null);
  const lightRightRef = useRef<HTMLDivElement | null>(null);
  const darkLine1Ref = useRef<HTMLDivElement | null>(null);
  const darkLine2Ref = useRef<HTMLDivElement | null>(null);
  const darkRightRef = useRef<HTMLDivElement | null>(null);

  const eyeOriginRef = useRef({ x: 220, y: 420, maxR: 2200, eyeRadius: 28 });

  const [roleIdx, setRoleIdx] = useState(0);
  const [heroInteractive, setHeroInteractive] = useState(true);
  const [gridActive, setGridActive] = useState(true);
  const lastStageThemeRef = useRef<'light' | 'dark' | null>(null);

  const homeCopy = content.homeCopy;
  const heroRoles = useMemo(() => {
    const configured = (content.profile.heroRotatingIdentities || [])
      .map((s) => s.trim())
      .filter(Boolean);
    return configured.length > 0 ? configured : [...DEFAULT_HERO_ROLES];
  }, [content.profile.heroRotatingIdentities]);
  const greetingParts = useMemo(
    () => splitGreetingForEye(content.profile.heroGreeting),
    [content.profile.heroGreeting]
  );
  const subtitleLines = useMemo(() => {
    const raw = (content.profile.heroSubtitle || DEFAULT_HERO_SUBTITLE).trim();
    const lines = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    return lines.length > 0 ? lines : DEFAULT_HERO_SUBTITLE.split('\n');
  }, [content.profile.heroSubtitle]);
  const subtitlePlain = useMemo(() => subtitleLines.join('，'), [subtitleLines]);
  const heroCtaLabel = (homeCopy?.heroCtaLabel || '代表作').trim() || '代表作';
  const aboutHeadline = (content.about.headline || '了解我').trim() || '了解我';
  const aboutCtaLabel = (homeCopy?.aboutCtaLabel || '查看履历').trim() || '查看履历';
  const worksHeading = (homeCopy?.worksHeading || '我的代表作品').trim() || '我的代表作品';
  const worksCtaLabel = (homeCopy?.worksCtaLabel || '查看更多').trim() || '查看更多';
  const aiIntroLeft = (homeCopy?.aiIntroLeft || 'AI与我').trim() || 'AI与我';
  const aiIntroRight = (homeCopy?.aiIntroRight || '工作生活').trim() || '工作生活';

  const activeRole = heroRoles[roleIdx % heroRoles.length];
  const roleChars = useMemo(() => Array.from(activeRole), [activeRole]);

  useEffect(() => {
    if (prefersReduced || !heroInteractive) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) {
        setRoleIdx((prev) => (prev + 1) % heroRoles.length);
      }
    }, 2800);
    return () => window.clearInterval(timer);
  }, [prefersReduced, heroInteractive, heroRoles.length]);

  // Permanent, never-recreated MotionValues so child stages never lose subscriptions on re-renders
  const smoothProgress = useMotionValue(0);
  const preAiProgress = useMotionValue(0);

  // Self-contained geometry-based scroll smoother (immune to Lenis, display:none caches, modal closes, and React re-renders)
  useLayoutEffect(() => {
    if (!showDesktopChoreography) {
      smoothProgress.jump(0);
      preAiProgress.jump(0);
      return;
    }

    let rafId = 0;
    let lastTime = 0;
    let currentP = smoothProgress.get();
    let targetP = currentP;
    // During initial mount & route scroll restoration, always jump immediately (never slide from 0 to savedScrollY)
    let instantSyncUntil = performance.now() + 360;

    const readTargetP = () => {
      const track = trackRef.current;
      if (!track || track.offsetHeight <= 0) return targetP;
      const vh = window.innerHeight || 1;
      const scrollable = Math.max(1, track.offsetHeight - vh);
      const rect = track.getBoundingClientRect();
      return clamp01(-rect.top / scrollable);
    };

    const writeProgress = (p: number) => {
      smoothProgress.set(p);
      preAiProgress.set(clamp01(p * (1580 / 1380)));
    };

    const tick = (now: number) => {
      rafId = 0;
      targetP = readTargetP();
      const dt = lastTime ? Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001)) : 1 / 60;
      lastTime = now;

      const diff = targetP - currentP;
      if (now < instantSyncUntil || Math.abs(diff) < 0.00018) {
        currentP = targetP;
        writeProgress(currentP);
        lastTime = 0;
        return;
      }

      // Subtle weighted editorial damping (smooth follow-through without feeling sluggish)
      const alpha = 1 - Math.exp(-6.8 * dt);
      currentP += diff * alpha;
      writeProgress(currentP);
      rafId = requestAnimationFrame(tick);
    };

    const ensureTicking = () => {
      if (!rafId) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const syncProgress = (immediate = false) => {
      targetP = readTargetP();
      if (immediate || performance.now() < instantSyncUntil) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        lastTime = 0;
        currentP = targetP;
        smoothProgress.jump(currentP);
        preAiProgress.jump(clamp01(currentP * (1580 / 1380)));
        return;
      }
      ensureTicking();
    };

    const onScrollOrInput = () => syncProgress(false);
    const onForceSync = (e: Event) => {
      const immediate = Boolean((e as CustomEvent<{ immediate?: boolean }>).detail?.immediate);
      if (immediate) {
        instantSyncUntil = performance.now() + 320;
      }
      syncProgress(immediate);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') syncProgress(false);
    };

    syncProgress(true);
    const initRaf = requestAnimationFrame(() => syncProgress(true));

    const ro = new ResizeObserver(() => syncProgress(false));
    if (trackRef.current) ro.observe(trackRef.current);

    window.addEventListener('scroll', onScrollOrInput, { passive: true });
    window.addEventListener('resize', onScrollOrInput, { passive: true });
    window.addEventListener('wheel', onScrollOrInput, { passive: true });
    window.addEventListener('touchmove', onScrollOrInput, { passive: true });
    window.addEventListener('focus', onScrollOrInput, { passive: true });
    window.addEventListener('portfolio:scroll-sync', onForceSync);
    window.addEventListener('ellay:content-updated', onScrollOrInput);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      cancelAnimationFrame(initRaf);
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('scroll', onScrollOrInput);
      window.removeEventListener('resize', onScrollOrInput);
      window.removeEventListener('wheel', onScrollOrInput);
      window.removeEventListener('touchmove', onScrollOrInput);
      window.removeEventListener('focus', onScrollOrInput);
      window.removeEventListener('portfolio:scroll-sync', onForceSync);
      window.removeEventListener('ellay:content-updated', onScrollOrInput);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [showDesktopChoreography, smoothProgress, preAiProgress]);

  useEffect(() => {
    if (!showDesktopChoreography) return;
    const measureEyeCenter = () => {
      if (preAiProgress.get() > 0.068) return;
      const desk = deskRef.current;
      const eye = eyeMeasureRef.current;
      if (!desk || !eye) return;
      const dRect = desk.getBoundingClientRect();
      const eRect = eye.getBoundingClientRect();
      if (eRect.width <= 0 || eRect.height <= 0) return;
      const cx = eRect.left - dRect.left + eRect.width * 0.5;
      const cy = eRect.top - dRect.top + eRect.height * 0.5;
      const maxR =
        Math.max(
          Math.hypot(cx, cy),
          Math.hypot(dRect.width - cx, cy),
          Math.hypot(cx, dRect.height - cy),
          Math.hypot(dRect.width - cx, dRect.height - cy)
        ) * 1.06;
      eyeOriginRef.current = {
        x: cx,
        y: cy,
        maxR,
        eyeRadius: Math.max(8, eRect.width * 0.36),
      };
    };

    const raf = requestAnimationFrame(measureEyeCenter);
    const settleTimer = window.setTimeout(measureEyeCenter, 700);
    const ro = new ResizeObserver(measureEyeCenter);
    if (deskRef.current) ro.observe(deskRef.current);
    if (eyeMeasureRef.current) ro.observe(eyeMeasureRef.current);
    window.addEventListener('resize', measureEyeCenter, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(settleTimer);
      ro.disconnect();
      window.removeEventListener('resize', measureEyeCenter);
    };
  }, [showDesktopChoreography, preAiProgress, readyToEnter]);

  useEffect(() => {
    if (!showDesktopChoreography) {
      window.dispatchEvent(new CustomEvent('portfolio:stage-theme', { detail: null }));
      return;
    }

    let latestMasterP = smoothProgress.get();

    const updateEyeOrigin = (allowCenterUpdate: boolean) => {
      const desk = deskRef.current;
      if (!desk) return;
      const dRect = desk.getBoundingClientRect();
      if (dRect.width <= 0 || dRect.height <= 0) return;

      let { x: cx, y: cy, eyeRadius } = eyeOriginRef.current;
      if (allowCenterUpdate && eyeMeasureRef.current) {
        const eRect = eyeMeasureRef.current.getBoundingClientRect();
        if (eRect.width > 0 && eRect.height > 0) {
          cx = eRect.left - dRect.left + eRect.width * 0.5;
          cy = eRect.top - dRect.top + eRect.height * 0.5;
          eyeRadius = Math.max(8, eRect.width * 0.36);
        }
      }

      const maxR =
        Math.max(
          Math.hypot(cx, cy),
          Math.hypot(dRect.width - cx, cy),
          Math.hypot(cx, dRect.height - cy),
          Math.hypot(dRect.width - cx, dRect.height - cy)
        ) * 1.12;

      eyeOriginRef.current = { x: cx, y: cy, maxR, eyeRadius };
    };

    const syncStageTheme = () => {
      const p = clamp01(latestMasterP * (1580 / 1380));
      const stageRectBottom = trackRef.current?.getBoundingClientRect().bottom ?? Infinity;
      const stageTheme: 'light' | 'dark' | null =
        stageRectBottom <= window.innerHeight * 0.55 || latestMasterP >= 0.972
          ? 'light'
          : (p >= 0.11 && p < 0.36) || (latestMasterP >= 0.650 && latestMasterP < 0.972)
          ? 'dark'
          : 'light';
      if (stageTheme !== lastStageThemeRef.current) {
        lastStageThemeRef.current = stageTheme;
        window.dispatchEvent(
          new CustomEvent('portfolio:stage-theme', { detail: stageTheme })
        );
      }
    };

    const applyPortalScrub = (masterP: number) => {
      latestMasterP = masterP;
      const p = clamp01(masterP * (1580 / 1380));
      updateEyeOrigin(p <= 0.068);

      const stillInHero = p < 0.092;
      setHeroInteractive((prev) => (prev === stillInHero ? prev : stillInHero));

      const shouldShowGrid = p < 0.132;
      setGridActive((prev) => (prev === shouldShowGrid ? prev : shouldShowGrid));

      syncStageTheme();

      const { x, y, maxR, eyeRadius } = eyeOriginRef.current;

      // 1. Expand obsidian circle smoothly from exact "O" avatar center (0.015 -> 0.125)
      // Once portalT reaches 1, remove clip-path completely so resizing to ANY resolution stays 100% covered!
      const portalT = clamp01((p - 0.015) / 0.110);
      const portalEased = Math.pow(portalT, 1.45);
      const radius = portalT <= 0.002 ? 0 : eyeRadius + (maxR - eyeRadius) * portalEased;

      if (portalLayerRef.current) {
        if (portalT <= 0.002) {
          portalLayerRef.current.style.visibility = 'hidden';
          portalLayerRef.current.style.clipPath = `circle(0px at ${x.toFixed(1)}px ${y.toFixed(
            1
          )}px)`;
        } else if (portalT >= 0.998) {
          portalLayerRef.current.style.visibility = 'visible';
          portalLayerRef.current.style.clipPath = 'none';
        } else {
          portalLayerRef.current.style.visibility = 'visible';
          portalLayerRef.current.style.clipPath = `circle(${radius.toFixed(
            1
          )}px at ${x.toFixed(1)}px ${y.toFixed(1)}px)`;
        }
      }

      // 2. Smooth Upward Drift & Opacity Fade Overlapping Directly with About Entrance (0.068 -> 0.134)
      const line1Out = easeInOutCubic(clamp01((p - 0.068) / 0.060));
      const line2Out = easeInOutCubic(clamp01((p - 0.074) / 0.060));
      const rightOut = easeInOutCubic(clamp01((p - 0.070) / 0.060));
      const heroHidden = p >= 0.138;

      const tLine1 = `translate3d(0, ${(-line1Out * 42).toFixed(1)}px, 0)`;
      const tLine2 = `translate3d(0, ${(-line2Out * 54).toFixed(1)}px, 0)`;
      const tRight = `translate3d(0, ${(-rightOut * 36).toFixed(1)}px, 0)`;

      const oLine1 = `${(1 - line1Out).toFixed(3)}`;
      const oLine2 = `${(1 - line2Out).toFixed(3)}`;
      const oRight = `${(1 - rightOut).toFixed(3)}`;

      [lightLine1Ref.current, darkLine1Ref.current].forEach((el) => {
        if (!el) return;
        el.style.transform = tLine1;
        el.style.opacity = oLine1;
        el.style.visibility = heroHidden ? 'hidden' : 'visible';
      });
      [lightLine2Ref.current, darkLine2Ref.current].forEach((el) => {
        if (!el) return;
        el.style.transform = tLine2;
        el.style.opacity = oLine2;
        el.style.visibility = heroHidden ? 'hidden' : 'visible';
      });
      [lightRightRef.current, darkRightRef.current].forEach((el) => {
        if (!el) return;
        el.style.transform = tRight;
        el.style.opacity = oRight;
        el.style.visibility = heroHidden ? 'hidden' : 'visible';
      });
    };

    const handleResize = () => {
      applyPortalScrub(smoothProgress.get());
    };

    applyPortalScrub(smoothProgress.get());
    const unsub = smoothProgress.on('change', applyPortalScrub);
    const ro = new ResizeObserver(handleResize);
    if (deskRef.current) ro.observe(deskRef.current);
    if (eyeMeasureRef.current) ro.observe(eyeMeasureRef.current);
    window.addEventListener('resize', handleResize, { passive: true });
    window.addEventListener('scroll', syncStageTheme, { passive: true });
    return () => {
      unsub();
      ro.disconnect();
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', syncStageTheme);
      lastStageThemeRef.current = null;
      window.dispatchEvent(new CustomEvent('portfolio:stage-theme', { detail: null }));
    };
  }, [smoothProgress, showDesktopChoreography]);

  const jumpToAiBeat = (beatIdx: number) => {
    const track = trackRef.current;
    if (!track) return;
    const trackTop = track.getBoundingClientRect().top + window.scrollY;
    const scrollable = Math.max(1, track.offsetHeight - window.innerHeight);
    const beatTargets = [0.774, 0.848, 0.920];
    const targetProgress = beatTargets[beatIdx] ?? 0.774;
    const targetTop = Math.round(trackTop + scrollable * targetProgress);
    window.dispatchEvent(new CustomEvent('portfolio:scrollto', { detail: { top: targetTop } }));
  };

  if (!showDesktopChoreography) {
    return (
      <MobileEditorialFallback
        greetingParts={greetingParts}
        subtitleText={subtitlePlain}
        heroCtaLabel={heroCtaLabel}
        activeRole={activeRole}
        roleChars={roleChars}
        selectedWorks={selectedWorks}
        aboutHeadline={aboutHeadline}
        aboutSubtitle={content.about.subtitle}
        aboutCtaLabel={aboutCtaLabel}
        worksHeading={worksHeading}
        worksCtaLabel={worksCtaLabel}
        pillars={content.about.pillars}
        onSelectCase={onSelectCase}
        onOpenArchive={onOpenArchive}
        onOpenResume={onOpenResume}
      />
    );
  }

  return (
    <div className="relative z-[22]">
      <div ref={trackRef} className="relative h-[2280svh]">
        <div
          id="top"
          data-chapter-sentinel="top"
          className="absolute top-0 left-0 h-0 w-full pointer-events-none"
          aria-hidden="true"
        />
        <div
          id="about"
          data-chapter-sentinel="about"
          style={{ top: 'calc((100% - 100svh) * 0.228)' }}
          className="absolute left-0 h-0 w-full pointer-events-none"
          aria-hidden="true"
        />
        <div
          id="work"
          data-chapter-sentinel="work"
          style={{ top: 'calc((100% - 100svh) * 0.452)' }}
          className="absolute left-0 h-0 w-full pointer-events-none"
          aria-hidden="true"
        />
        <div
          id="philosophy"
          data-chapter-sentinel="philosophy"
          style={{ top: 'calc((100% - 100svh) * 0.774)' }}
          className="absolute left-0 h-0 w-full pointer-events-none"
          aria-hidden="true"
        />

        {/* Sticky Orchestrated Editorial Viewport */}
        <div
          ref={deskRef}
          data-cursor-theme="light"
          className="sticky top-0 h-[100svh] w-full overflow-hidden bg-[#FCFCFC]"
        >
          {/* ACT 1A (Light Base): Architectural Grid + Column-Staggered Shockwave + Hero Lockup */}
          <div className="absolute inset-0 z-[10]">
            <EditorialGridBackdrop
              containerRef={deskRef}
              tone="light"
              pulseKey={roleIdx}
              active={gridActive}
            />

            <div className="relative z-10 h-full w-full">
              <HeroTypographicLockup
                tone="light"
                greetingParts={greetingParts}
                subtitleLines={subtitleLines}
                ctaLabel={heroCtaLabel}
                activeRole={activeRole}
                roleChars={roleChars}
                readyToEnter={readyToEnter}
                eyeSettled={eyeSettled}
                interactive={heroInteractive}
                eyeMeasureRef={eyeMeasureRef}
                leftLine1Ref={lightLine1Ref}
                leftLine2Ref={lightLine2Ref}
                rightGroupRef={lightRightRef}
                onJumpWork={() => scrollToChapter('#work')}
              />
            </div>
          </div>

          {/* ACT 1B (Pure Matte Dark Portal from "O" Eye Avatar) */}
          <div
            ref={portalLayerRef}
            data-cursor-theme="dark"
            style={{ visibility: 'hidden' }}
            className="pointer-events-none absolute inset-0 z-[16] bg-[#161616]"
          >
            <div className="relative z-10 h-full w-full">
              <HeroTypographicLockup
                tone="dark"
                greetingParts={greetingParts}
                subtitleLines={subtitleLines}
                ctaLabel={heroCtaLabel}
                activeRole={activeRole}
                roleChars={roleChars}
                readyToEnter={readyToEnter}
                eyeSettled={eyeSettled}
                interactive={false}
                leftLine1Ref={darkLine1Ref}
                leftLine2Ref={darkLine2Ref}
                rightGroupRef={darkRightRef}
              />
            </div>
          </div>

          {/* ACT 2 (Pure Obsidian Stage): Giant "了解我" -> Left Column + Enlarged Curved Statements */}
          <AboutEditorialStage
            scrollProgress={preAiProgress}
            pillars={content.about.pillars}
            headline={aboutHeadline}
            subtitle={content.about.subtitle}
            ctaLabel={aboutCtaLabel}
            onOpenResume={onOpenResume}
            onPrefetchResume={onPrefetchResume}
          />

          {/* ACT 3: Slow Subtle Hairline -> Fullscreen White Wipe -> Premotio Stack -> Mix-Blend-Difference Title -> Smooth 3D Arc */}
          <WorksArcStage
            scrollProgress={preAiProgress}
            works={selectedWorks}
            keywords={content.selectedWorkConfig.keywords}
            heading={worksHeading}
            ctaLabel={worksCtaLabel}
            onSelectCase={onSelectCase}
            onOpenArchive={onOpenArchive}
          />

          {/* ACT 4: Works -> Scroll-Rotated Orb -> Slow Fade -> Star / Vortex / DNA -> Dispersed Dust + Horizontal Blinds */}
          <AiPhilosophyStage
            scrollProgress={smoothProgress}
            beats={content.aiPhilosophy.beats}
            introLeft={aiIntroLeft}
            introRight={aiIntroRight}
            buttonLabel={content.aiPhilosophy.buttonLabel}
            onOpenAiPage={onOpenAiPage}
            onJumpToBeat={jumpToAiBeat}
          />
        </div>
      </div>
    </div>
  );
}
