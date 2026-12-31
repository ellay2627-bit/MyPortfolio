import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { MotionValue, useReducedMotion } from 'motion/react';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { AboutPillar } from '../../types/cms';
import { resolveAssetSrc, usePendingAssetsMap, useSiteContent } from '../../data/siteStore';
import { FlipHoverText } from '../Navbar';
import { ParallaxTiltCard } from '../ParallaxTiltCard';
import { AboutDotWaveBackdrop } from './AboutDotWaveBackdrop';
import { AboutPixelPortraitCard } from './AboutPixelPortraitCard';

interface AboutEditorialStageProps {
  scrollProgress: MotionValue<number>;
  pillars: AboutPillar[];
  headline?: string;
  subtitle: string;
  ctaLabel?: string;
  onOpenResume?: () => void;
  onPrefetchResume?: () => void;
}

interface ConciseStatement {
  id: string;
  title: string;
  description: string;
}

const DEFAULT_STATEMENTS: ConciseStatement[] = [
  {
    id: 'about-me',
    title: '实战派',
    description: '主导亿级国家级平台，也跑通最新 AI 智能体落地。',
  },
  {
    id: 'exp-16',
    title: '经验十足',
    description: '跨越互联网、SaaS 与 4A，从视觉到管理实战磨炼。',
  },
  {
    id: 'skills',
    title: '有实力',
    description: 'UX、视觉到动效与 AI 协同，全链路独立统筹落地。',
  },
  {
    id: 'scale',
    title: '设计与带队',
    description: '带领 7 人 UED 团队攻坚亿级平台，复杂中找最优解。',
  },
  {
    id: 'attitude',
    title: '好评设计师',
    description: '高效交付拒绝内耗，每段核心履历皆获高口碑肯定。',
  },
];

const RULER_TICK_COUNT = 41;
const PORTRAIT_PRIMARY = '/uploads/site/me-mxd1c2r0-gtnq.webp';
const PORTRAIT_FALLBACK = PORTRAIT_PRIMARY;

function clamp01(v: number) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeOutCubic(t: number) {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function splitAboutHeadlineLines(raw: string): string[] {
  const clean = (raw || '了解我').trim() || '了解我';
  if (/\r?\n/.test(clean)) {
    const manual = clean
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 3);
    if (manual.length > 0) return manual;
  }
  const chars = Array.from(clean);
  if (chars.length <= 5) return [clean];

  const minBreak = Math.max(2, Math.floor(chars.length * 0.38));
  const maxBreak = Math.min(chars.length - 2, Math.ceil(chars.length * 0.68));
  let splitIdx = -1;
  for (let i = maxBreak; i >= minBreak; i--) {
    const ch = chars[i - 1];
    if ('的，,、；;：:？?！! '.includes(ch)) {
      splitIdx = i;
      break;
    }
  }
  if (splitIdx === -1) {
    splitIdx = Math.ceil(chars.length / 2);
  }
  return [chars.slice(0, splitIdx).join('').trim(), chars.slice(splitIdx).join('').trim()].filter(
    Boolean
  );
}

function buildStatements(pillars: AboutPillar[]): ConciseStatement[] {
  if (!pillars || pillars.length === 0) return DEFAULT_STATEMENTS;
  return pillars.slice(0, 5).map((p, idx) => {
    const fallback = DEFAULT_STATEMENTS[idx] || DEFAULT_STATEMENTS[0];
    const cleanTitle = (p.headline || '').trim() || fallback.title;
    const rawSummary = (p.summary || '').trim() || fallback.description;
    return {
      id: p.id || fallback.id,
      title: cleanTitle,
      description: rawSummary,
    };
  });
}

/**
 * Character-level vertical flip headline synced to accordion active state.
 * Uses pure CSS dual-layer slot transforms so scroll-in animations on the outer
 * wrapper never collide with hover flip transitions.
 */
function AccordionFlipTitle({
  text,
  flipped,
  className,
  charRefs,
}: {
  text: string;
  flipped: boolean;
  className?: string;
  charRefs?: (el: HTMLSpanElement | null, cIdx: number) => void;
}) {
  const chars = useMemo(() => Array.from(text), [text]);
  return (
    <span className={`inline-flex items-baseline ${className || ''}`}>
      {chars.map((ch, cIdx) => {
        const displayCh = ch === ' ' ? '\u00A0' : ch;
        const delayMs = Math.min(cIdx * 24, 190);
        return (
          <span
            key={`${cIdx}-${ch}`}
            className="inline-block overflow-hidden align-bottom h-[1.08em] leading-[1.08]"
          >
            {/* Outer scroll-reveal wrapper kept strictly separate from inner hover slot-flip */}
            <span
              ref={charRefs ? (el) => charRefs(el, cIdx) : undefined}
              className="block will-change-[transform,opacity]"
            >
              <span
                style={{ transitionDelay: `${delayMs}ms` }}
                className={`block transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  flipped ? '-translate-y-full' : 'translate-y-0'
                }`}
              >
                {displayCh}
              </span>
              <span
                aria-hidden="true"
                style={{ transitionDelay: `${delayMs}ms` }}
                className={`block transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  flipped ? '-translate-y-full' : 'translate-y-0'
                }`}
              >
                {displayCh}
              </span>
            </span>
          </span>
        );
      })}
    </span>
  );
}

/**
 * Act 2: Pure Matte Obsidian ("了解我") Stage
 * - Subtle full-stage dot matrix with fast pulsing circular wave from left to right
 * - Centered single-line intro rises in dead-center and fades out cleanly in place
 * - Left Anchor: Monochrome square pixel-block portrait (hover dissolves blocks to sharp photo)
 *   + clean 2-line light headline + subtitle + "我的履历" CTA
 * - Right Anchor: Hairline-divided zero-jitter smooth accordion (first item expanded by default,
 *   down arrow on active row / right arrow on collapsed rows, vertical char flip, larger subtitles)
 * - Extended calm dwell window so visitors can comfortably read & explore every interaction
 */
export function AboutEditorialStage({
  scrollProgress,
  pillars,
  headline = '了解我',
  subtitle,
  ctaLabel = '查看履历',
  onOpenResume,
  onPrefetchResume,
}: AboutEditorialStageProps) {
  const prefersReduced = useReducedMotion();
  const aboutLines = useMemo(() => splitAboutHeadlineLines(headline), [headline]);
  const singleLineHeadline = useMemo(
    () =>
      ((headline || '了解我').trim() || '了解我')
        .replace(/\r?\n/g, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
    [headline]
  );
  const singleLineChars = useMemo(() => Array.from(singleLineHeadline), [singleLineHeadline]);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const backdropLayerRef = useRef<HTMLDivElement | null>(null);
  const introLayerRef = useRef<HTMLDivElement | null>(null);
  const introLineRef = useRef<HTMLDivElement | null>(null);
  const introCharRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const leftColumnRef = useRef<HTMLDivElement | null>(null);
  const headingCharRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const portraitWrapRef = useRef<HTMLDivElement | null>(null);
  const portraitBoxRef = useRef<HTMLDivElement | null>(null);
  const subTextRef = useRef<HTMLParagraphElement | null>(null);
  const subBtnRef = useRef<HTMLButtonElement | null>(null);
  const rightListRef = useRef<HTMLDivElement | null>(null);
  const accordionStackRef = useRef<HTMLDivElement | null>(null);
  const stmtRowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const stmtCharRefs = useRef<(HTMLSpanElement | null)[][]>([]);
  const stmtArrowRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const introCharOffsetsRef = useRef<number[]>([]);
  const portraitHoveredRef = useRef<boolean>(false);

  const { content } = useSiteContent();
  const pendingAssets = usePendingAssetsMap();
  const configuredPortrait =
    resolveAssetSrc(content.about?.portraitImage, pendingAssets) || PORTRAIT_PRIMARY;

  // First accordion item starts expanded so visitors immediately see interactivity
  const [activeIdx, setActiveIdx] = useState<number>(0);
  const [rulerRatio, setRulerRatio] = useState<number>(0.1);
  const [stageActive, setStageActive] = useState(false);
  const [btnInteractive, setBtnInteractive] = useState(false);
  const [rightInteractive, setRightInteractive] = useState(false);
  const [portraitReady, setPortraitReady] = useState(false);
  const [portraitHovered, setPortraitHovered] = useState(false);
  const [pulseTrigger, setPulseTrigger] = useState(0);

  const handlePortraitHoverChange = useCallback((nextHovered: boolean) => {
    const prev = portraitHoveredRef.current;
    if (prev === nextHovered) return;
    portraitHoveredRef.current = nextHovered;
    setPortraitHovered(nextHovered);
    if (nextHovered) {
      setPulseTrigger((n) => n + 1);
    }
  }, []);

  const statements = useMemo(() => buildStatements(pillars), [pillars]);
  const maxStmtLen = useMemo(
    () => Math.max(1, ...statements.map((s) => Array.from(s.title).length)),
    [statements]
  );
  // One unified font size across all 5 accordion statements (fits comfortably even with 1 expanded)
  const uniformStmtSizeClass =
    maxStmtLen >= 9
      ? 'text-[clamp(1.85rem,3.1vw,3.3rem)]'
      : maxStmtLen >= 7
      ? 'text-[clamp(2.1rem,3.55vw,3.85rem)]'
      : maxStmtLen === 6
      ? 'text-[clamp(2.3rem,3.9vw,4.2rem)]'
      : 'text-[clamp(2.5rem,4.25vw,4.6rem)]';

  // Measure each intro character's natural horizontal distance to the left-[42%] rotating seam line
  useLayoutEffect(() => {
    const measureIntroSeam = () => {
      const stage = stageRef.current;
      const lineEl = introLineRef.current;
      if (!stage || !lineEl) return;
      const sRect = stage.getBoundingClientRect();
      const seamX = sRect.left + sRect.width * 0.42;

      introCharOffsetsRef.current = singleLineChars.map((_, idx) => {
        const span = introCharRefs.current[idx];
        if (!span) return 0;
        // Measure outer slot so active character transform never skews natural X center
        const slot = span.parentElement || span;
        const r = slot.getBoundingClientRect();
        const cx = r.left + r.width * 0.5;
        return seamX - cx;
      });
    };

    measureIntroSeam();
    const ro = new ResizeObserver(measureIntroSeam);
    if (stageRef.current) ro.observe(stageRef.current);
    if (introLineRef.current) ro.observe(introLineRef.current);
    window.addEventListener('resize', measureIntroSeam, { passive: true });
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measureIntroSeam);
    };
  }, [singleLineChars]);

  useLayoutEffect(() => {
    const apply = (p: number) => {
      const stageVisible = p >= 0.130 && p <= 0.398;
      const btnLive = p >= 0.218 && p <= 0.350;
      const rightLive = p >= 0.232 && p <= 0.326;
      const portraitLive = p >= 0.230 && p <= 0.332;

      setStageActive((prev) => (prev === stageVisible ? prev : stageVisible));
      setBtnInteractive((prev) => (prev === btnLive ? prev : btnLive));
      setRightInteractive((prev) => (prev === rightLive ? prev : rightLive));
      setPortraitReady((prev) => (prev === portraitLive ? prev : portraitLive));
      if (!portraitLive && portraitHoveredRef.current) {
        portraitHoveredRef.current = false;
        setPortraitHovered(false);
      }

      const stage = stageRef.current;
      const backdropLayer = backdropLayerRef.current;
      const introLayer = introLayerRef.current;
      const introLine = introLineRef.current;
      const leftColumn = leftColumnRef.current;
      const portraitWrap = portraitWrapRef.current;
      const subText = subTextRef.current;
      const subBtn = subBtnRef.current;
      const rightList = rightListRef.current;

      if (stage) {
        stage.style.visibility = stageVisible ? 'visible' : 'hidden';
      }

      // Choreographed handoff (starts cleanly AFTER Hero fades out at 0.134):
      // 0.134 -> 0.166: Bold single-line intro rises in dead-center (char-level)
      // 0.166 -> 0.184: Holds crisply centered
      // 0.184 -> 0.228: Characters pull inward edge-by-edge into left-[42%] seam line (extended follow-through)
      // 0.214 -> 0.240: Vertical hairline forms straight from that exact seam (in WorksArcStage)
      // 0.218 -> 0.260: Portrait column & right-column char-level statements enter seamlessly
      // 0.260 -> 0.302: Calm generous dwell window
      // 0.302 -> 0.362: Exit gracefully into WorksArcStage diagonal white wipe
      const exitT = easeInOutCubic(clamp01((p - 0.316) / 0.046));
      const rightExitT = easeInOutCubic(clamp01((p - 0.302) / 0.036));

      if (backdropLayer) {
        const bgIn = prefersReduced ? 1 : easeOutCubic(clamp01((p - 0.196) / 0.042));
        backdropLayer.style.opacity = `${(bgIn * (1 - exitT)).toFixed(3)}`;
      }

      // Phase A–C: Bold centered intro headline collapsing char-by-char straight into the left-[42%] seam line
      const introVisible = !prefersReduced && p >= 0.132 && p <= 0.236;
      if (introLayer) {
        introLayer.style.visibility = introVisible ? 'visible' : 'hidden';
      }
      if (introVisible) {
        const totalIntroChars = Math.max(1, singleLineChars.length);
        const offsets = introCharOffsetsRef.current;
        const maxDist = Math.max(
          1,
          ...offsets.map((d) => Math.abs(d))
        );

        const collapseGlobal = easeInOutCubic(clamp01((p - 0.184) / 0.044));
        if (introLine) {
          introLine.style.opacity = `${(1 - easeInOutCubic(clamp01((p - 0.214) / 0.018))).toFixed(3)}`;
          introLine.style.transform = `translate3d(0, 0, 0)`;
        }

        singleLineChars.forEach((_, idx) => {
          const span = introCharRefs.current[idx];
          if (!span) return;
          // Entrance stagger (0.134 -> 0.166)
          const enterStart = 0.134 + (idx / totalIntroChars) * 0.014;
          const enterT = easeOutCubic(clamp01((p - enterStart) / 0.018));

          // Collapse stagger (0.184 -> 0.228): outermost characters pull inward into left-[42%] first
          const distToSeam = offsets[idx] ?? 0;
          const normDist = Math.abs(distToSeam) / maxDist; // 1 = farthest edge, 0 = closest to seam
          const collapseStart = 0.184 + (1 - normDist) * 0.016;
          const collapseT = easeInOutCubic(clamp01((p - collapseStart) / 0.028));

          const tx = distToSeam * collapseT;
          const tyPct = (1 - enterT) * 106;
          const sx = 1 - collapseT * 0.88;
          const sy = 1 + collapseT * 0.22;
          const charAlpha = enterT * (1 - Math.pow(collapseT, 1.55)) * (1 - collapseGlobal * 0.14);

          span.style.transform = `translate3d(${tx.toFixed(1)}px, ${tyPct.toFixed(1)}%, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
          span.style.opacity = `${Math.max(0, charAlpha).toFixed(3)}`;
        });
      } else if (introLine) {
        introLine.style.opacity = '0';
      }

      // Settled left column glides smoothly in right as the intro finishes collapsing onto the seam line
      const leftEnter = prefersReduced ? 1 : easeOutCubic(clamp01((p - 0.218) / 0.034));
      if (leftColumn) {
        const dx = (1 - leftEnter) * -18;
        const dy = -exitT * 22;
        leftColumn.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
        leftColumn.style.opacity = `${(leftEnter * (1 - exitT)).toFixed(3)}`;
      }

      if (portraitWrap) {
        const pt = prefersReduced ? 1 : easeOutCubic(clamp01((p - 0.218) / 0.036));
        const py = (1 - pt) * 18;
        const ps = 0.96 + pt * 0.04;
        portraitWrap.style.transform = `translate3d(0, ${py.toFixed(1)}px, 0) scale(${ps.toFixed(4)})`;
        portraitWrap.style.opacity = `${pt.toFixed(3)}`;
      }

      const flatTotal = Math.max(
        1,
        aboutLines.reduce((acc, l) => acc + Array.from(l).length, 0)
      );
      for (let idx = 0; idx < flatTotal; idx++) {
        const span = headingCharRefs.current[idx];
        if (!span) continue;
        const startP = 0.224 + (idx / flatTotal) * 0.014;
        const charT = prefersReduced ? 1 : easeOutCubic(clamp01((p - startP) / 0.02));
        const yPct = (1 - charT) * 96;
        span.style.transform = `translate3d(0, ${yPct.toFixed(1)}%, 0)`;
        span.style.opacity = `${charT.toFixed(3)}`;
      }

      if (subText) {
        const t1 = prefersReduced ? 1 : easeOutCubic(clamp01((p - 0.230) / 0.024));
        subText.style.transform = `translate3d(0, ${((1 - t1) * 100).toFixed(1)}%, 0)`;
        subText.style.opacity = `${t1.toFixed(3)}`;
      }

      if (subBtn) {
        const t2 = prefersReduced ? 1 : easeOutCubic(clamp01((p - 0.236) / 0.024));
        subBtn.style.transform = `translate3d(0, ${((1 - t2) * 100).toFixed(1)}%, 0)`;
        subBtn.style.opacity = `${t2.toFixed(3)}`;
      }

      // Settled right accordion column with crisp CHARACTER-LEVEL staggered entrance
      // Multiply opacity by listIn so item-0 subtitle and far-right tick ruler never bleed over intro
      if (rightList) {
        const listIn = prefersReduced ? 1 : easeOutCubic(clamp01((p - 0.218) / 0.032));
        const listX = (1 - listIn) * 16;
        const listY = -rightExitT * 24;
        rightList.style.transform = `translate3d(${listX.toFixed(1)}px, ${listY.toFixed(1)}px, 0)`;
        rightList.style.opacity = `${(listIn * (1 - rightExitT)).toFixed(3)}`;
      }

      statements.forEach((stmt, rowIdx) => {
        const rowEl = stmtRowRefs.current[rowIdx];
        if (rowEl) {
          rowEl.style.transform = 'translate3d(0, 0, 0)';
          rowEl.style.opacity = '1';
        }
        const chars = Array.from(stmt.title);
        const total = Math.max(1, chars.length);
        const rowStart = 0.220 + rowIdx * 0.007;
        const rowCharRefs = stmtCharRefs.current[rowIdx] || [];
        chars.forEach((_, cIdx) => {
          const span = rowCharRefs[cIdx];
          if (!span) return;
          const charStart = rowStart + (cIdx / total) * 0.012;
          const charT = prefersReduced ? 1 : easeOutCubic(clamp01((p - charStart) / 0.018));
          const yPct = (1 - charT) * 108;
          span.style.transform = `translate3d(0, ${yPct.toFixed(1)}%, 0)`;
          span.style.opacity = `${charT.toFixed(3)}`;
        });
        const arrowEl = stmtArrowRefs.current[rowIdx];
        if (arrowEl) {
          const arrowStart = rowStart + 0.012;
          const arrowT = prefersReduced ? 1 : easeOutCubic(clamp01((p - arrowStart) / 0.018));
          arrowEl.style.opacity = `${arrowT.toFixed(3)}`;
          arrowEl.style.transform = `translate3d(${((1 - arrowT) * -8).toFixed(1)}px, 0, 0)`;
        }
      });
    };

    apply(scrollProgress.get());
    const unsub = scrollProgress.on('change', apply);
    return () => {
      unsub();
    };
  }, [scrollProgress, statements, prefersReduced, aboutLines, singleLineChars]);

  // Sync the Gaussian wave focus point on the right tick ruler to the active row's actual midpoint
  useLayoutEffect(() => {
    const syncRuler = () => {
      const stack = accordionStackRef.current;
      const activeRow = stmtRowRefs.current[activeIdx];
      if (!stack || !activeRow) return;
      const sH = stack.offsetHeight || 1;
      const midY = activeRow.offsetTop + activeRow.offsetHeight * 0.5;
      setRulerRatio(clamp01(midY / sH));
    };
    syncRuler();
    const t = window.setTimeout(syncRuler, 260);
    const t2 = window.setTimeout(syncRuler, 520);
    const ro = new ResizeObserver(syncRuler);
    if (accordionStackRef.current) ro.observe(accordionStackRef.current);
    return () => {
      window.clearTimeout(t);
      window.clearTimeout(t2);
      ro.disconnect();
    };
  }, [activeIdx, statements.length]);

  const stageInteractive = btnInteractive || rightInteractive || portraitReady;
  const clampedActiveIdx = Math.min(Math.max(0, activeIdx), Math.max(0, statements.length - 1));
  const targetTickCenter = rulerRatio * (RULER_TICK_COUNT - 1);

  return (
    <div
      ref={stageRef}
      data-cursor-theme="dark"
      style={{ visibility: 'hidden' }}
      className={`absolute inset-0 z-[22] overflow-hidden text-[#FAFAFA] ${
        stageInteractive ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
    >
      {/* Subtle Overall Dot Matrix + Fast Pulsing Circular Dot Wave from Left to Right */}
      <div
        ref={backdropLayerRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 will-change-[opacity]"
      >
        <AboutDotWaveBackdrop
          active={stageActive}
          prefersReduced={!!prefersReduced}
          portraitRef={portraitBoxRef}
          energized={portraitHovered}
          pulseTrigger={pulseTrigger}
        />
      </div>

      {/* Centered Bold Single-Line Intro Headline — Characters Pull Inward Into left-[42%] Seam Line */}
      <div
        ref={introLayerRef}
        aria-hidden="true"
        style={{ visibility: 'hidden' }}
        className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center px-6"
      >
        <div
          ref={introLineRef}
          className={`inline-flex items-baseline ${
            singleLineChars.length >= 10
              ? 'text-[clamp(2.5rem,5.4vw,6.2rem)]'
              : singleLineChars.length >= 7
              ? 'text-[clamp(3.2rem,6.8vw,7.6rem)]'
              : 'text-[clamp(4.2rem,9vw,9.6rem)]'
          } font-bold tracking-[-0.025em] leading-none text-white whitespace-nowrap select-none will-change-[transform,opacity]`}
        >
          {singleLineChars.map((ch, idx) => (
            <span key={`intro-${idx}`} className="inline-block align-bottom pb-[0.06em]">
              <span
                ref={(el) => {
                  introCharRefs.current[idx] = el;
                }}
                style={{ transformOrigin: 'center center' }}
                className="inline-block will-change-[transform,opacity]"
              >
                {ch === ' ' ? '\u00A0' : ch}
              </span>
            </span>
          ))}
        </div>
      </div>

      {/* Main Editorial Split Layout */}
      <div className="relative z-10 h-full w-full max-w-[2560px] mx-auto px-5 sm:px-10 lg:px-14 xl:px-[84px] pt-[clamp(3.75rem,7svh,4.75rem)] pb-[clamp(1rem,2.5svh,1.75rem)] grid grid-cols-12 items-center gap-6 lg:gap-10 xl:gap-14">
        {/* Left Column: Pixel-Block Portrait Easter Egg + Headline + Subtitle + Resume CTA */}
        <div
          ref={leftColumnRef}
          className="col-span-5 lg:col-span-4 xl:col-span-4 relative flex flex-col justify-center items-start will-change-[transform,opacity]"
        >
          <div ref={portraitWrapRef} className="mb-[clamp(0.75rem,2.2svh,1.5rem)] will-change-[transform,opacity]">
            <ParallaxTiltCard
              maxTilt={6.5}
              glowTone="dark"
              glowSize={280}
              disabled={!portraitReady}
              className="rounded-[12px]"
            >
              <AboutPixelPortraitCard
                ref={portraitBoxRef}
                src={configuredPortrait}
                fallbackSrc={PORTRAIT_FALLBACK}
                interactive={portraitReady}
                prefersReduced={!!prefersReduced}
                active={stageActive}
                onHoverChange={handlePortraitHoverChange}
              />
            </ParallaxTiltCard>
          </div>

          <h2 className="flex flex-col items-start text-[clamp(1.3rem,min(2.15vw,3.4svh),2.25rem)] leading-[1.18] font-light tracking-[-0.02em] text-white/95 select-none">
            {(() => {
              let linearIdx = 0;
              return aboutLines.map((line, lineIdx) => (
                <span key={`line-${lineIdx}`} className="inline-flex items-baseline">
                  {Array.from(line).map((ch) => {
                    const charIdx = linearIdx++;
                    return (
                      <span
                        key={`c-${charIdx}`}
                        className="inline-block overflow-hidden align-bottom pb-[0.05em]"
                      >
                        <span
                          ref={(el) => {
                            headingCharRefs.current[charIdx] = el;
                          }}
                          className="inline-block will-change-[transform,opacity]"
                        >
                          {ch === ' ' ? '\u00A0' : ch}
                        </span>
                      </span>
                    );
                  })}
                </span>
              ));
            })()}
          </h2>

          <div className="mt-[clamp(0.45rem,1.2svh,0.75rem)] overflow-hidden">
            <p
              ref={subTextRef}
              className="text-[clamp(0.8125rem,1.05vw,0.9375rem)] text-white/68 tracking-wide max-w-[30ch] leading-[1.45] will-change-[transform,opacity]"
            >
              {subtitle || '16+ 年设计实战，依然在好奇与进化中'}
            </p>
          </div>

          <div className="mt-[clamp(0.7rem,2svh,1.25rem)] overflow-hidden flex items-center gap-4">
            <button
              ref={subBtnRef}
              type="button"
              tabIndex={btnInteractive ? 0 : -1}
              data-cursor="view"
              onMouseEnter={() => onPrefetchResume?.()}
              onFocus={() => onPrefetchResume?.()}
              onPointerDown={() => onPrefetchResume?.()}
              onClick={() => onOpenResume?.()}
              className={`group inline-flex items-center justify-center gap-2.5 h-[clamp(2.35rem,5svh,2.75rem)] px-6 rounded-full bg-white hover:bg-[#EAEAEA] text-[#111111] text-xs sm:text-sm font-medium tracking-wide transition-colors duration-300 cursor-pointer whitespace-nowrap shrink-0 shadow-sm will-change-[transform,opacity] ${
                btnInteractive ? 'pointer-events-auto' : 'pointer-events-none'
              }`}
            >
              <FlipHoverText text={ctaLabel} />
              <ArrowUpRight className="w-4 h-4 shrink-0 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </button>
          </div>
        </div>

        {/* Right Column: Right-Aligned Pure-White Smooth Accordion + Height-Aligned Gaussian Ruler */}
        <div
          ref={rightListRef}
          className="col-span-7 lg:col-span-8 xl:col-span-8 relative flex items-stretch justify-end gap-5 xl:gap-8 will-change-[transform,opacity]"
        >
          <div ref={accordionStackRef} className="relative flex-1 min-w-0 flex flex-col items-end">
            {statements.map((stmt, rowIdx) => {
              const isActive = clampedActiveIdx === rowIdx;

              return (
                <div
                  key={stmt.id}
                  ref={(el) => {
                    stmtRowRefs.current[rowIdx] = el;
                  }}
                  className="w-full flex justify-end"
                >
                  <button
                    type="button"
                    tabIndex={rightInteractive ? 0 : -1}
                    aria-expanded={isActive}
                    onMouseEnter={() => {
                      if (rightInteractive) setActiveIdx(rowIdx);
                    }}
                    onFocus={() => {
                      if (rightInteractive) setActiveIdx(rowIdx);
                    }}
                    onClick={() => {
                      if (rightInteractive) setActiveIdx(rowIdx);
                    }}
                    onKeyDown={(e) => {
                      if (!rightInteractive) return;
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        setActiveIdx((prev) => (prev + 1) % statements.length);
                      } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setActiveIdx((prev) => (prev - 1 + statements.length) % statements.length);
                      }
                    }}
                    className={`w-full text-right px-1 sm:px-2 py-1.5 sm:py-2 xl:py-2.5 cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/70 rounded-sm flex flex-col items-end ${
                      rightInteractive ? 'pointer-events-auto' : 'pointer-events-none'
                    }`}
                  >
                    {/* Header Row: Right-Aligned Pure White Headline + Snug Rotating Arrow */}
                    <div className="inline-flex items-center justify-end gap-3 sm:gap-4">
                      <span
                        className={`font-bold tracking-[-0.025em] whitespace-nowrap text-white ${uniformStmtSizeClass}`}
                      >
                        <AccordionFlipTitle
                          text={stmt.title}
                          flipped={isActive}
                          charRefs={(el, cIdx) => {
                            if (!stmtCharRefs.current[rowIdx]) {
                              stmtCharRefs.current[rowIdx] = [];
                            }
                            stmtCharRefs.current[rowIdx][cIdx] = el;
                          }}
                        />
                      </span>

                      <span
                        ref={(el) => {
                          stmtArrowRefs.current[rowIdx] = el;
                        }}
                        aria-hidden="true"
                        className="shrink-0 inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 text-white will-change-[transform,opacity]"
                      >
                        <span
                          className={`inline-flex items-center justify-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                            isActive ? 'rotate-90' : 'rotate-0'
                          }`}
                        >
                          <ArrowRight className="w-6 h-6 sm:w-7 sm:h-7" strokeWidth={1.9} />
                        </span>
                      </span>
                    </div>

                    {/* Smooth Zero-Jitter Right-Aligned Grid Accordion Description */}
                    <div
                      className={`w-full grid transition-[grid-template-rows,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        isActive ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                      }`}
                    >
                      <div className="overflow-hidden">
                        <p className="pt-1 pb-0.5 ml-auto pr-11 sm:pr-[52px] text-sm sm:text-[15.5px] xl:text-[17px] leading-[1.5] text-white/82 max-w-[46ch] tracking-[0.01em] text-right">
                          {stmt.description}
                        </p>
                      </div>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>

          {/* Slim Far-Right Gaussian Wave Tick Ruler Exactly Aligned to Full Accordion Height */}
          <div
            aria-hidden="true"
            className="hidden lg:flex relative shrink-0 w-7 xl:w-8 self-stretch items-stretch justify-end select-none py-1.5 sm:py-2 xl:py-2.5"
            onMouseMove={(e) => {
              if (!rightInteractive) return;
              const r = e.currentTarget.getBoundingClientRect();
              if (r.height <= 0) return;
              const ratio = clamp01((e.clientY - r.top) / r.height);
              const idx = Math.min(statements.length - 1, Math.floor(ratio * statements.length));
              if (activeIdx !== idx) setActiveIdx(idx);
            }}
          >
            <div className="flex flex-col justify-between items-end w-full h-full">
              {Array.from({ length: RULER_TICK_COUNT }, (_, tickIdx) => {
                const dist = tickIdx - targetTickCenter;
                const wave = Math.exp(-(dist * dist) / 11);
                const widthPx = 7 + wave * 16;
                const opacityVal = 0.2 + wave * 0.78;

                return (
                  <span
                    key={tickIdx}
                    style={{
                      width: `${widthPx.toFixed(1)}px`,
                      opacity: opacityVal.toFixed(3),
                    }}
                    className="block h-[1px] bg-white rounded-full transition-[width,opacity] duration-400 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
