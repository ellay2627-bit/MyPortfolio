import { ReactNode, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
} from 'motion/react';
import { ArrowUpRight } from 'lucide-react';
import { resolveAssetSrc, usePendingAssetsMap, useSiteContent } from '../data/siteStore';
import { EditorialReveal } from './EditorialReveal';
import { ChapterPhaseContext, ParallaxChapter } from './ParallaxChapter';
import { SmartImage } from './SmartImage';

interface AboutSectionProps {
  onOpenExperienceDrawer: () => void;
}

const SVG_W = 720;
const SVG_H = 1400;

// Graceful organic curve with artistic ribbon loop twists (偶尔打弯) and balanced spacing
const VERTICAL_CURVE_PATH =
  'M 175 28 C 152 54, 122 80, 132 110 C 142 148, 196 165, 196 215 C 196 265, 78 265, 78 200 C 78 140, 180 150, 172 232 C 164 285, 155 335, 155 385 C 155 450, 215 495, 205 560 C 195 620, 132 635, 145 665 C 158 710, 192 745, 190 798 C 188 852, 76 852, 76 788 C 76 724, 182 735, 172 815 C 162 865, 155 910, 158 950 C 162 1015, 212 1065, 202 1130 C 192 1195, 132 1210, 145 1235 C 152 1270, 140 1315, 128 1355';

const TARGET_NODE_Y = [110, 385, 665, 950, 1235];
const INITIAL_RATIOS = [0.04, 0.33, 0.55, 0.80, 0.96];

interface CurvePoint {
  x: number;
  y: number;
}

const FALLBACK_POINTS: CurvePoint[] = [
  { x: 132, y: 110 },
  { x: 155, y: 385 },
  { x: 145, y: 665 },
  { x: 158, y: 950 },
  { x: 145, y: 1235 },
];

function clamp01(v: number) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Listens to ParallaxChapter's ChapterPhaseContext so scroll-scrubbed timeline nodes
 * still perform a synchronized upward blur-fade exit animation when #about leaves.
 */
function AboutChapterExitLayer({
  children,
  delay = 0,
  className = '',
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();
  const chapterPhase = useContext(ChapterPhaseContext);
  const isAfter = chapterPhase === 'after';

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={false}
      animate={
        isAfter
          ? { opacity: 0, y: -40, scale: 0.94, filter: 'blur(5px)' }
          : { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }
      }
      transition={
        isAfter
          ? { duration: 0.42, delay: Math.min(delay, 0.16), ease: [0.32, 0, 0.2, 1] }
          : { duration: 0.46, delay: 0, ease: [0.16, 1, 0.3, 1] }
      }
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function AboutSection({ onOpenExperienceDrawer }: AboutSectionProps) {
  const { content } = useSiteContent();
  const pendingAssets = usePendingAssetsMap();
  const aboutData = content.about;
  const pillars = aboutData.pillars;
  const portraitSrc = resolveAssetSrc(aboutData.portraitImage, pendingAssets);

  const prefersReduced = useReducedMotion();
  const trackRef = useRef<HTMLDivElement | null>(null);

  const pathRef = useRef<SVGPathElement | null>(null);
  const activeStrokeRef = useRef<SVGPathElement | null>(null);
  const auraStrokeRef = useRef<SVGPathElement | null>(null);

  const nodeDotRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const charMatrixRefs = useRef<(HTMLSpanElement | null)[][]>(
    pillars.map(() => [])
  );

  const pillarCharMaps = useMemo(
    () =>
      pillars.map((pillar, idx) => {
        const indexChars = Array.from(`0${idx + 1}`);
        const tagChars = Array.from(pillar.tag);
        const headlineChars = Array.from(pillar.headline);
        const summaryChars = Array.from(pillar.summary);
        const totalChars =
          indexChars.length + tagChars.length + headlineChars.length + summaryChars.length;
        return {
          indexChars,
          tagChars,
          headlineChars,
          summaryChars,
          tagOffset: indexChars.length,
          headlineOffset: indexChars.length + tagChars.length,
          summaryOffset: indexChars.length + tagChars.length + headlineChars.length,
          totalChars,
        };
      }),
    [pillars]
  );

  const [pathLength, setPathLength] = useState(1450);
  const [nodePoints, setNodePoints] = useState<CurvePoint[]>(FALLBACK_POINTS);
  const nodeRatiosRef = useRef<number[]>(INITIAL_RATIOS);
  const [litCount, setLitCount] = useState<number>(() => (prefersReduced ? 5 : 1));
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [portraitVisible, setPortraitVisible] = useState(false);
  const [mobilePortraitOpen, setMobilePortraitOpen] = useState(false);
  const lastLitCountRef = useRef<number>(prefersReduced ? 5 : 1);

  const cursorX = useMotionValue(-400);
  const cursorY = useMotionValue(-400);
  const smoothPortraitX = useSpring(cursorX, { stiffness: 185, damping: 24, mass: 0.75 });
  const smoothPortraitY = useSpring(cursorY, { stiffness: 185, damping: 24, mass: 0.75 });

  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ['start 0.78', 'end 0.92'],
  });

  useEffect(() => {
    const p = pathRef.current;
    if (!p) return;
    const total = p.getTotalLength();
    setPathLength(total);

    const samples = 600;
    const pts: CurvePoint[] = [];
    const ratios: number[] = [];

    for (const targetY of TARGET_NODE_Y) {
      let bestRatio = 0;
      let bestPoint = p.getPointAtLength(0);
      let bestDiff = Infinity;

      for (let s = 0; s <= samples; s++) {
        const r = s / samples;
        const pt = p.getPointAtLength(total * r);
        const diff = Math.abs(pt.y - targetY);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestRatio = r;
          bestPoint = pt;
        }
      }
      pts.push({ x: bestPoint.x, y: bestPoint.y });
      ratios.push(bestRatio);
    }

    nodeRatiosRef.current = ratios;
    setNodePoints(pts);
  }, []);

  useEffect(() => {
    const paintProgress = (progressValue: number) => {
      const raw = clamp01(progressValue);
      const strokeP = Math.max(0.015, raw);

      if (activeStrokeRef.current) {
        activeStrokeRef.current.style.strokeDashoffset = `${pathLength * (1 - strokeP)}`;
      }
      if (auraStrokeRef.current) {
        auraStrokeRef.current.style.strokeDashoffset = `${pathLength * (1 - strokeP)}`;
      }

      const ratios = nodeRatiosRef.current;
      let count = 0;
      for (let i = 0; i < ratios.length; i++) {
        const threshold = i === 0 ? 0.02 : ratios[i] - 0.012;
        if (raw >= threshold) {
          count = i + 1;
        }
      }
      if (count !== lastLitCountRef.current) {
        lastLitCountRef.current = count;
        setLitCount(count);
      }

      if (prefersReduced) return;

      for (let idx = 0; idx < pillars.length; idx++) {
        const r = ratios[idx] ?? INITIAL_RATIOS[idx] ?? 0.96;

        // Scroll-scrubbed entrance for node dot — lights up right as the growing curve tip arrives
        const dotEl = nodeDotRefs.current[idx];
        if (dotEl) {
          const dotStart = idx === 0 ? 0.01 : Math.max(0, r - 0.022);
          const dotSpan = 0.045;
          const dotT = clamp01((raw - dotStart) / dotSpan);
          const dotScale = 0.75 + dotT * 0.25;
          dotEl.style.opacity = `${0.12 + dotT * 0.88}`;
          dotEl.style.filter = 'none';
          dotEl.style.transform = `scale(${dotScale.toFixed(3)})`;
        }

        // Scroll-scrubbed per-character blur typewriter — blooms in sync with curve tip arrival
        const charMap = pillarCharMaps[idx];
        if (!charMap) continue;
        const totalChars = charMap.totalChars;
        const spans = charMatrixRefs.current[idx] || [];
        const sweepStart = idx === 0 ? 0.02 : Math.max(0, Math.min(0.91, r - 0.012));
        const sweepEnd = Math.min(
          0.992,
          sweepStart + (idx === pillars.length - 1 ? 0.075 : 0.105)
        );
        const sweepT =
          raw >= 0.992
            ? 1
            : clamp01((raw - sweepStart) / Math.max(0.01, sweepEnd - sweepStart));
        const headIdx = sweepT * (totalChars + 4);

        for (let c = 0; c < totalChars; c++) {
          const span = spans[c];
          if (!span) continue;
          const glyphT = clamp01((headIdx - c) / 4);
          const blurPx = (1 - glyphT) * 6;
          const charOpacity = 0.08 + glyphT * 0.92;
          span.style.opacity = `${charOpacity}`;
          span.style.filter = blurPx < 0.2 ? 'none' : `blur(${blurPx.toFixed(2)}px)`;
        }
      }
    };

    paintProgress(prefersReduced ? 1 : scrollYProgress.get());
    if (prefersReduced) return;

    const unsub = scrollYProgress.on('change', paintProgress);
    return () => unsub();
  }, [pathLength, pillarCharMaps, pillars.length, prefersReduced, scrollYProgress]);

  const handleAboutZoneMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const portraitW = 240;
    const portraitH = 320;
    const targetX = Math.min(window.innerWidth - portraitW - 24, e.clientX + 28);
    const targetY = Math.max(84, Math.min(window.innerHeight - portraitH - 24, e.clientY - 150));
    cursorX.set(targetX);
    cursorY.set(targetY);
  };

  return (
    <ParallaxChapter
      id="about"
      nextId="work"
      zIndex={2}
      allowInnerSticky
      className="border-t border-[#E5E5E5]/80 bg-white py-16 lg:py-20"
    >
      <div className="max-w-[1460px] mx-auto px-5 sm:px-10 xl:px-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-start">
          {/* Sticky Left Column — Unified Display Size + Subtitle + 3:4 Portrait Hover Easter Egg */}
          <div className="lg:col-span-4 lg:sticky lg:top-16 lg:h-[calc(100svh-4rem)] lg:flex lg:flex-col lg:justify-center lg:self-start">
            <div
              onMouseEnter={(e) => {
                handleAboutZoneMouseMove(e);
                setPortraitVisible(true);
              }}
              onMouseMove={handleAboutZoneMouseMove}
              onMouseLeave={() => setPortraitVisible(false)}
              className="space-y-6 py-6"
            >
              <EditorialReveal>
                <div className="space-y-4">
                  <h2
                    onClick={() => setMobilePortraitOpen((p) => !p)}
                    className="inline-block text-[clamp(1.75rem,7.6vw,5.25rem)] font-semibold tracking-tight text-[#111111] leading-[1.08] whitespace-nowrap"
                  >
                    {aboutData.headline}
                  </h2>
                  <p className="text-sm sm:text-base text-[#595959] leading-relaxed max-w-[24ch]">
                    {aboutData.subtitle}
                  </p>
                </div>
              </EditorialReveal>

              {/* Mobile Tap Reveal Portrait Fallback */}
              <AnimatePresence>
                {mobilePortraitOpen && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96, y: 8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96, y: 6 }}
                    transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                    className="lg:hidden w-48 aspect-[3/4] rounded-2xl overflow-hidden bg-[#EDEDED] shadow-[0_24px_48px_-16px_rgba(0,0,0,0.22)]"
                  >
                    <SmartImage
                      src={portraitSrc}
                      alt="Ellay 李一轩个人形象照"
                      referrerPolicy="no-referrer"
                      wrapperClassName="w-full h-full"
                      className="w-full h-full object-cover grayscale"
                    />
                  </motion.div>
                )}
              </AnimatePresence>

              <EditorialReveal delay={0.08}>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={onOpenExperienceDrawer}
                    className="group inline-flex items-center gap-2.5 px-6 py-3.5 rounded-full bg-[#111111] hover:bg-[#333333] text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>查看完整履历</span>
                    <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </button>
                </div>
              </EditorialReveal>
            </div>
          </div>

          {/* Right Column (8 cols): Compact Smooth Round Curve + Larger Node Typography */}
          <div className="lg:col-span-8">
            <div ref={trackRef} className="hidden lg:block relative w-full h-[1400px]">
              <EditorialReveal y={36} delay={0.05} className="w-full h-full">
                <svg
                  viewBox={`0 0 ${SVG_W} ${SVG_H}`}
                  preserveAspectRatio="none"
                  className="w-full h-full overflow-visible pointer-events-none"
                >
                  <path ref={pathRef} d={VERTICAL_CURVE_PATH} fill="none" stroke="none" />

                  <path
                    d={VERTICAL_CURVE_PATH}
                    fill="none"
                    stroke="#ECECEC"
                    strokeWidth="0.85"
                    vectorEffect="non-scaling-stroke"
                    strokeDasharray="2 7"
                    strokeLinecap="round"
                  />

                  <path
                    ref={auraStrokeRef}
                    d={VERTICAL_CURVE_PATH}
                    fill="none"
                    stroke="#111111"
                    strokeOpacity="0.05"
                    strokeWidth="1.6"
                    vectorEffect="non-scaling-stroke"
                    strokeLinecap="round"
                    strokeDasharray={pathLength}
                    strokeDashoffset={prefersReduced ? 0 : pathLength * 0.96}
                  />

                  <path
                    ref={activeStrokeRef}
                    d={VERTICAL_CURVE_PATH}
                    fill="none"
                    stroke="#111111"
                    strokeOpacity="0.34"
                    strokeWidth="0.95"
                    vectorEffect="non-scaling-stroke"
                    strokeLinecap="round"
                    strokeDasharray={pathLength}
                    strokeDashoffset={prefersReduced ? 0 : pathLength * 0.96}
                  />
                </svg>
              </EditorialReveal>

              {pillars.map((pillar, idx) => {
                const pt = nodePoints[idx] ?? FALLBACK_POINTS[idx] ?? FALLBACK_POINTS[FALLBACK_POINTS.length - 1];
                const isLit = prefersReduced || idx < litCount;
                const isHovered = hoveredIdx === idx;
                const charMap = pillarCharMaps[idx];

                return (
                  <div
                    key={pillar.id}
                    data-cursor="view"
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    style={{
                      left: `${(pt.x / SVG_W) * 100}%`,
                      top: `${(pt.y / SVG_H) * 100}%`,
                    }}
                    className="absolute z-20"
                  >
                    <AboutChapterExitLayer delay={idx * 0.035}>
                    <button
                      type="button"
                      data-cursor="view"
                      onClick={onOpenExperienceDrawer}
                      aria-label={`${pillar.tag}: ${pillar.headline}`}
                      className="absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center w-8 h-8 rounded-full focus-visible:outline-none"
                    >
                      <span
                        ref={(el) => {
                          nodeDotRefs.current[idx] = el;
                        }}
                        style={
                          prefersReduced
                            ? undefined
                            : { opacity: 0.12, filter: 'none', transform: 'scale(0.75)' }
                        }
                        className="relative flex items-center justify-center w-full h-full will-change-[opacity,transform]"
                      >
                        {/* Precision calm radar beacon ring: razor-thin 1px hairline stroke, slow 3.8s breathing, zero blur */}
                        {isLit && !prefersReduced && (
                          <motion.span
                            aria-hidden="true"
                            animate={{
                              scale: [1, 1.45, 1],
                              opacity: [0.55, 0.12, 0.55],
                            }}
                            transition={{
                              duration: 3.8,
                              delay: idx * 0.45,
                              repeat: Infinity,
                              ease: 'easeInOut',
                            }}
                            className="pointer-events-none absolute w-6 h-6 rounded-full border border-[#111111]/35"
                          />
                        )}

                        {/* Razor-sharp precision hardware beacon core dot */}
                        <span
                          className={`relative z-10 rounded-full transition-all duration-300 ${
                            isHovered
                              ? 'w-3 h-3 bg-[#000000] ring-2 ring-[#000000]/25'
                              : isLit
                              ? 'w-2 h-2 bg-[#111111] ring-2 ring-white shadow-[0_0_0_1px_rgba(17,17,17,0.22)]'
                              : 'w-1.5 h-1.5 bg-[#A3A3A3] ring-1 ring-white'
                          }`}
                        />
                      </span>
                    </button>

                    <div
                      onClick={onOpenExperienceDrawer}
                      className={`ml-14 sm:ml-18 xl:ml-20 -mt-3.5 w-[400px] xl:w-[500px] cursor-pointer transition-transform duration-300 ${
                        isHovered ? 'translate-x-1.5' : 'translate-x-0'
                      }`}
                    >
                      <div className="flex items-baseline gap-3">
                        <span className="font-serif italic text-lg xl:text-xl text-[#737373] tabular-nums">
                          {charMap.indexChars.map((ch, i) => (
                            <span
                              key={i}
                              ref={(el) => {
                                charMatrixRefs.current[idx][i] = el;
                              }}
                              style={
                                prefersReduced
                                  ? undefined
                                  : { opacity: 0.08, filter: 'blur(7px)' }
                              }
                              className="inline-block will-change-[opacity,filter]"
                            >
                              {ch}
                            </span>
                          ))}
                        </span>
                        <span className="text-xs sm:text-sm font-mono tracking-wider text-[#737373]">
                          {charMap.tagChars.map((ch, i) => (
                            <span
                              key={i}
                              ref={(el) => {
                                charMatrixRefs.current[idx][charMap.tagOffset + i] = el;
                              }}
                              style={
                                prefersReduced
                                  ? undefined
                                  : { opacity: 0.08, filter: 'blur(7px)' }
                              }
                              className="inline-block will-change-[opacity,filter]"
                            >
                              {ch === ' ' ? '\u00A0' : ch}
                            </span>
                          ))}
                        </span>
                      </div>

                      <h3
                        className={`mt-1.5 text-2xl xl:text-[30px] font-semibold tracking-tight leading-snug transition-colors duration-300 ${
                          isHovered ? 'text-[#000000]' : 'text-[#111111]'
                        }`}
                      >
                        {charMap.headlineChars.map((ch, i) => (
                          <span
                            key={i}
                            ref={(el) => {
                              charMatrixRefs.current[idx][charMap.headlineOffset + i] = el;
                            }}
                            style={
                              prefersReduced
                                ? undefined
                                : { opacity: 0.08, filter: 'blur(7px)' }
                            }
                            className="inline-block will-change-[opacity,filter]"
                          >
                            {ch === ' ' ? '\u00A0' : ch}
                          </span>
                        ))}
                      </h3>

                      <p
                        className={`mt-2 text-sm xl:text-base leading-relaxed transition-colors duration-300 ${
                          isHovered ? 'text-[#262626]' : 'text-[#595959]'
                        }`}
                      >
                        {charMap.summaryChars.map((ch, i) => (
                          <span
                            key={i}
                            ref={(el) => {
                              charMatrixRefs.current[idx][charMap.summaryOffset + i] = el;
                            }}
                            style={
                              prefersReduced
                                ? undefined
                                : { opacity: 0.08, filter: 'blur(7px)' }
                            }
                            className="inline-block will-change-[opacity,filter]"
                          >
                            {ch === ' ' ? '\u00A0' : ch}
                          </span>
                        ))}
                      </p>
                    </div>
                    </AboutChapterExitLayer>
                  </div>
                );
              })}
            </div>

            {/* Mobile Vertical 5-Node Spine */}
            <div className="lg:hidden relative pl-6 border-l border-[#E0E0E0] space-y-8">
              {pillars.map((pillar, idx) => (
                <EditorialReveal key={pillar.id} delay={idx * 0.04}>
                  <div className="relative text-left">
                    <span
                      aria-hidden="true"
                      className="absolute -left-[29px] top-2 w-2.5 h-2.5 rounded-full bg-[#111111] border-2 border-white"
                    />
                    <span className="font-mono text-xs text-[#737373]">
                      0{idx + 1} · {pillar.tag}
                    </span>
                    <h3 className="mt-1 text-xl font-semibold text-[#111111]">
                      {pillar.headline}
                    </h3>
                    <p className="mt-1.5 text-[15px] leading-relaxed text-[#595959]">
                      {pillar.summary}
                    </p>
                  </div>
                </EditorialReveal>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Desktop Hover Easter Egg: Floating 3:4 Vertical Portrait Card */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {portraitVisible && (
              <motion.div
                key="about-portrait-easter-egg"
                aria-hidden="true"
                initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.88, rotate: -2 }}
                animate={prefersReduced ? { opacity: 1 } : { opacity: 1, scale: 1, rotate: 1.2 }}
                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.9, rotate: -1 }}
                transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                style={{
                  x: smoothPortraitX,
                  y: smoothPortraitY,
                }}
                className="hidden lg:block fixed top-0 left-0 z-50 w-[236px] aspect-[3/4] rounded-2xl overflow-hidden bg-[#EDEDED] shadow-[0_32px_68px_-16px_rgba(0,0,0,0.32)] pointer-events-none"
              >
                <SmartImage
                  src={portraitSrc}
                  alt="Ellay 李一轩个人形象照"
                  referrerPolicy="no-referrer"
                  wrapperClassName="w-full h-full"
                  className="w-full h-full object-cover grayscale"
                />
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </ParallaxChapter>
  );
}
