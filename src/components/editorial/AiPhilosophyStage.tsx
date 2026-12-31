import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  MotionValue,
  useMotionValue,
  useReducedMotion,
} from 'motion/react';
import { ArrowUpRight } from 'lucide-react';
import { AiPhilosophyBeat } from '../../types/cms';
import { AiParticleField } from '../AiParticleField';
import { FlipHoverText } from '../Navbar';
import {
  AI_SIRI_CONIC_GRADIENT,
  AiIntelligenceAura,
  PulseOrigin,
} from './AiIntelligenceAura';

interface AiPhilosophyStageProps {
  scrollProgress: MotionValue<number>;
  beats: AiPhilosophyBeat[];
  introLeft?: string;
  introRight?: string;
  buttonLabel: string;
  onOpenAiPage: (origin?: { x: number; y: number }) => void;
  onJumpToBeat: (beatIdx: number) => void;
}

interface BeatWindow {
  enterStart: number;
  enterEnd: number;
  revealStart: number;
  revealEnd: number;
  exitStart: number;
  exitEnd: number;
}

// Track timing inside 1680svh master stage (post Works full exit at 0.583):
// 0.592 -> 0.722: Scroll-rotated Stardust Orb + long left/right "AI与我" / "工作生活" slide-in (#111 -> #FFF)
// 0.722 -> 0.798: Beat 0 — 4-Point AI Star
// 0.798 -> 0.874: Beat 1 — 3D Vortex Funnel
// 0.874 -> 0.946: Beat 2 — 3D Tubular DNA Double Helix
// 0.932 -> 0.979: DNA scatters into dust while a minimalist architectural spotlight illuminates #0F0F0F -> #F4F4F4
const BEAT_WINDOWS: BeatWindow[] = [
  {
    enterStart: 0.722,
    enterEnd: 0.748,
    revealStart: 0.726,
    revealEnd: 0.774,
    exitStart: 0.780,
    exitEnd: 0.800,
  },
  {
    enterStart: 0.798,
    enterEnd: 0.822,
    revealStart: 0.802,
    revealEnd: 0.848,
    exitStart: 0.856,
    exitEnd: 0.874,
  },
  {
    enterStart: 0.874,
    enterEnd: 0.898,
    revealStart: 0.878,
    revealEnd: 0.920,
    exitStart: 0.924,
    exitEnd: 0.944,
  },
];

function clamp01(v: number) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeOutCubic(t: number) {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Act 4: Works Exit -> Scroll-Rotated Orb ("AI与我" / "工作生活" sliding cleanly from left/right, #111 -> #FFF) ->
 * Star / Vortex / DNA -> Architectural Monochrome Spotlight Illumination (#0F0F0F -> #F4F4F4) into Honors
 */
export function AiPhilosophyStage({
  scrollProgress,
  beats,
  introLeft = 'AI与我',
  introRight = '工作生活',
  buttonLabel,
  onOpenAiPage,
  onJumpToBeat,
}: AiPhilosophyStageProps) {
  const prefersReduced = useReducedMotion();

  const stageRef = useRef<HTMLDivElement | null>(null);
  const darkVeilRef = useRef<HTMLDivElement | null>(null);
  const spotlightLayerRef = useRef<HTMLDivElement | null>(null);
  const beamApexRef = useRef<HTMLDivElement | null>(null);
  const beamOuterPolyRef = useRef<SVGPolygonElement | null>(null);
  const beamMidPolyRef = useRef<SVGPolygonElement | null>(null);
  const beamInnerPolyRef = useRef<SVGPolygonElement | null>(null);
  const beamRayLeftRef = useRef<SVGPolygonElement | null>(null);
  const beamRayRightRef = useRef<SVGPolygonElement | null>(null);
  const beamFloorPoolRef = useRef<HTMLDivElement | null>(null);
  const beamSolidRef = useRef<HTMLDivElement | null>(null);
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);

  const introLayerRef = useRef<HTMLDivElement | null>(null);
  const introLeftWrapRef = useRef<HTMLDivElement | null>(null);
  const introRightWrapRef = useRef<HTMLDivElement | null>(null);
  const introLeftHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const introRightHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const introLeftCharsRef = useRef<(HTMLSpanElement | null)[]>([]);
  const introRightCharsRef = useRef<(HTMLSpanElement | null)[]>([]);

  const beatsLayerRef = useRef<HTMLDivElement | null>(null);
  const beatRefs = useRef<(HTMLDivElement | null)[]>([]);
  const stepDotRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const footerBarRef = useRef<HTMLDivElement | null>(null);
  const charMatrixRefs = useRef<(HTMLSpanElement | null)[][]>(
    beats.map(() => [])
  );

  const [isDarkSurface, setIsDarkSurface] = useState(false);
  const [stageInteractive, setStageInteractive] = useState(false);
  const [stageActive, setStageActive] = useState(false);
  const [aiBtnHovered, setAiBtnHovered] = useState(false);
  const [aiPulse, setAiPulse] = useState<PulseOrigin | null>(null);
  const aiBtnRef = useRef<HTMLButtonElement | null>(null);
  const pulseIdRef = useRef(0);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    if (aiBtnHovered && stageInteractive && !prefersReduced && aiPulse) {
      el.style.transformOrigin = `${aiPulse.x}px ${aiPulse.y}px`;
      el.style.animation = 'none';
      void el.offsetWidth;
      el.style.animation =
        'ai-lens-impulse 0.78s cubic-bezier(0.16, 1, 0.3, 1) forwards';
      const clearTimer = window.setTimeout(() => {
        if (stageRef.current) {
          stageRef.current.style.animation = '';
        }
      }, 820);
      return () => window.clearTimeout(clearTimer);
    } else if (!aiBtnHovered) {
      el.style.animation = '';
    }
  }, [aiBtnHovered, aiPulse, stageInteractive, prefersReduced]);

  const handleAiBtnEnter = () => {
    setAiBtnHovered(true);
    if (!stageRef.current || !aiBtnRef.current) return;
    const stageRect = stageRef.current.getBoundingClientRect();
    const btnRect = aiBtnRef.current.getBoundingClientRect();
    pulseIdRef.current += 1;
    setAiPulse({
      id: pulseIdRef.current,
      x: btnRect.left - stageRect.left + btnRect.width * 0.5,
      y: btnRect.top - stageRect.top + btnRect.height * 0.5,
    });
  };

  const handleAiBtnLeave = () => {
    setAiBtnHovered(false);
  };

  const handleAiBtnClick = () => {
    if (!aiBtnRef.current) {
      onOpenAiPage();
      return;
    }
    const btnRect = aiBtnRef.current.getBoundingClientRect();
    const origin = {
      x: btnRect.left + btnRect.width * 0.5,
      y: btnRect.top + btnRect.height * 0.5,
    };
    const el = stageRef.current;
    if (el && !prefersReduced) {
      el.style.transformOrigin = `${origin.x}px ${origin.y}px`;
      el.style.animation = 'none';
      void el.offsetWidth;
      el.style.animation =
        'ai-lens-impulse 0.72s cubic-bezier(0.16, 1, 0.3, 1) forwards';
    }
    onOpenAiPage(origin);
  };

  const aiFieldProgress = useMotionValue(0);
  const invertProgress = useMotionValue(0);

  const leftIntroChars = useMemo(
    () => Array.from((introLeft || 'AI与我').trim() || 'AI与我'),
    [introLeft]
  );
  const rightIntroChars = useMemo(
    () => Array.from((introRight || '工作生活').trim() || '工作生活'),
    [introRight]
  );
  const charArrays = useMemo(
    () => beats.map((b) => Array.from(b.sentence)),
    [beats]
  );

  useLayoutEffect(() => {
    const apply = (p: number) => {
      // Rise right as Works begins departing (masterP >= 0.548) so ZERO blank white gap appears
      const visible = p >= 0.548;
      setStageActive((prev) => (prev === visible ? prev : visible));
      if (stageRef.current) {
        stageRef.current.style.visibility = visible ? 'visible' : 'hidden';
      }

      // Conical Top-Down Overhead Spotlight (0.932 -> 0.996): Multi-layer volumetric shaft -> seamless studio light wash
      const spotP = prefersReduced
        ? p >= 0.96 ? 1 : 0
        : clamp01((p - 0.932) / 0.064);

      const darkSurface = p >= 0.650 && p < 0.972;
      setIsDarkSurface((prev) => (prev === darkSurface ? prev : darkSurface));

      const interactiveNow = p >= 0.720 && p <= 0.942;
      setStageInteractive((prev) => (prev === interactiveNow ? prev : interactiveNow));
      if (!interactiveNow) {
        setAiBtnHovered(false);
      }

      // Map storyP [0.550 .. 1.000] -> fieldP [0 .. 1]
      const fieldP = clamp01((p - 0.550) / 0.450);
      aiFieldProgress.set(fieldP);

      // Ink inversion: #111 (light #F4F4F4) -> #FFF (obsidian #0F0F0F, 0.618..0.710) -> calm dark dust (0.956..0.994)
      const fadeInDark = prefersReduced
        ? p >= 0.64 ? 1 : 0
        : easeInOutCubic(clamp01((p - 0.618) / 0.092));
      const fadeOutToLight = prefersReduced
        ? p >= 0.96 ? 1 : 0
        : easeInOutCubic(clamp01((p - 0.956) / 0.038));
      const currentDarkness = fadeInDark * (1 - fadeOutToLight);

      invertProgress.set(currentDarkness);

      if (darkVeilRef.current) {
        darkVeilRef.current.style.opacity = `${fadeInDark.toFixed(3)}`;
      }

      // Rich Multi-Layer Overhead Top-Light Cone (no SVG bounding-box clipping, smooth edge falloff)
      if (spotlightLayerRef.current) {
        spotlightLayerRef.current.style.visibility = spotP > 0.002 ? 'visible' : 'hidden';
      }
      if (spotP > 0.002) {
        const apexIn = easeOutCubic(clamp01(spotP / 0.22));
        const reachY = easeOutCubic(clamp01(spotP / 0.36));
        const spreadT = easeInOutCubic(clamp01((spotP - 0.20) / 0.70));
        const floodT = easeInOutCubic(clamp01((spotP - 0.68) / 0.32));

        if (beamApexRef.current) {
          const apexScale = 0.45 + apexIn * 0.55 + spreadT * 1.4;
          beamApexRef.current.style.opacity = `${(apexIn * (1 - floodT * 0.90)).toFixed(3)}`;
          beamApexRef.current.style.transform = `translate3d(-50%, 0, 0) scale(${apexScale.toFixed(3)})`;
        }

        const beamBaseY = 40 + reachY * 1060;
        const apexHalfW = 8 + spreadT * 680;
        const outerHalfW = 240 + Math.pow(spreadT, 1.38) * 2100;
        const midHalfW = 140 + Math.pow(spreadT, 1.45) * 1650;
        const innerHalfW = 72 + Math.pow(spreadT, 1.55) * 1350;

        if (beamOuterPolyRef.current) {
          beamOuterPolyRef.current.setAttribute(
            'points',
            `${500 - apexHalfW * 2.1},0 ${500 + apexHalfW * 2.1},0 ${
              500 + outerHalfW
            },${beamBaseY.toFixed(1)} ${500 - outerHalfW},${beamBaseY.toFixed(1)}`
          );
          beamOuterPolyRef.current.style.opacity = `${Math.min(1, apexIn * 0.85).toFixed(3)}`;
        }

        if (beamMidPolyRef.current) {
          beamMidPolyRef.current.setAttribute(
            'points',
            `${500 - apexHalfW * 1.35},8 ${500 + apexHalfW * 1.35},8 ${
              500 + midHalfW
            },${beamBaseY.toFixed(1)} ${500 - midHalfW},${beamBaseY.toFixed(1)}`
          );
          beamMidPolyRef.current.style.opacity = `${Math.min(1, apexIn * 0.90).toFixed(3)}`;
        }

        if (beamInnerPolyRef.current) {
          beamInnerPolyRef.current.setAttribute(
            'points',
            `${500 - apexHalfW * 0.85},12 ${500 + apexHalfW * 0.85},12 ${
              500 + innerHalfW
            },${beamBaseY.toFixed(1)} ${500 - innerHalfW},${beamBaseY.toFixed(1)}`
          );
          beamInnerPolyRef.current.style.opacity = `${Math.min(1, apexIn * 0.96).toFixed(3)}`;
        }

        if (beamRayLeftRef.current) {
          const swayL = -54 - spreadT * 420;
          const halfL = 32 + spreadT * 240;
          beamRayLeftRef.current.setAttribute(
            'points',
            `${500 - apexHalfW * 0.45},10 ${500 + apexHalfW * 0.2},10 ${
              500 + swayL + halfL
            },${beamBaseY.toFixed(1)} ${500 + swayL - halfL},${beamBaseY.toFixed(1)}`
          );
          beamRayLeftRef.current.style.opacity = `${(apexIn * (1 - floodT * 0.78) * 0.34).toFixed(3)}`;
        }

        if (beamRayRightRef.current) {
          const swayR = 62 + spreadT * 460;
          const halfR = 28 + spreadT * 220;
          beamRayRightRef.current.setAttribute(
            'points',
            `${500 - apexHalfW * 0.2},10 ${500 + apexHalfW * 0.5},10 ${
              500 + swayR + halfR
            },${beamBaseY.toFixed(1)} ${500 + swayR - halfR},${beamBaseY.toFixed(1)}`
          );
          beamRayRightRef.current.style.opacity = `${(apexIn * (1 - floodT * 0.78) * 0.30).toFixed(3)}`;
        }

        if (beamFloorPoolRef.current) {
          const poolT = easeInOutCubic(clamp01((spotP - 0.20) / 0.54));
          const poolScaleX = 0.70 + spreadT * 2.3;
          beamFloorPoolRef.current.style.opacity = `${(poolT * (1 - floodT * 0.88)).toFixed(3)}`;
          beamFloorPoolRef.current.style.transform = `translate3d(-50%, 0, 0) scale(${poolScaleX.toFixed(
            3
          )}, ${(0.65 + spreadT * 0.85).toFixed(3)})`;
        }

        if (beamSolidRef.current) {
          beamSolidRef.current.style.opacity = `${floodT.toFixed(3)}`;
        }
      }

      if (canvasWrapRef.current) {
        const orbAppear = prefersReduced ? 1 : easeOutCubic(clamp01((p - 0.550) / 0.036));
        canvasWrapRef.current.style.opacity = `${orbAppear.toFixed(3)}`;
      }

      // Intro Typography: Long, deliberate slide from left & right edges (0.578 -> 0.692), inverting #111 -> #FFF
      const introShown = p >= 0.574 && p <= 0.726;
      if (introLayerRef.current) {
        introLayerRef.current.style.visibility = introShown ? 'visible' : 'hidden';
      }

      if (introShown) {
        const slideInT = prefersReduced
          ? 1
          : easeOutCubic(clamp01((p - 0.578) / 0.112));
        const introExitT = easeInOutCubic(clamp01((p - 0.700) / 0.025));
        const introAlpha = Math.min(1, slideInT * 1.45) * (1 - introExitT);

        const inkChannel = Math.round(17 + fadeInDark * 238);
        const inkColor = `rgb(${inkChannel}, ${inkChannel}, ${inkChannel})`;
        if (introLeftHeadingRef.current) introLeftHeadingRef.current.style.color = inkColor;
        if (introRightHeadingRef.current) introRightHeadingRef.current.style.color = inkColor;

        const baseOffset = Math.max(260, Math.min(560, (window.innerWidth || 1440) * 0.28));
        const slideOffsetPx = (1 - slideInT) * baseOffset;

        if (introLeftWrapRef.current) {
          introLeftWrapRef.current.style.transform = `translate3d(${(-slideOffsetPx).toFixed(
            1
          )}px, ${(-introExitT * 42).toFixed(1)}px, 0)`;
          introLeftWrapRef.current.style.opacity = `${introAlpha.toFixed(3)}`;
        }
        if (introRightWrapRef.current) {
          introRightWrapRef.current.style.transform = `translate3d(${slideOffsetPx.toFixed(
            1
          )}px, ${(-introExitT * 42).toFixed(1)}px, 0)`;
          introRightWrapRef.current.style.opacity = `${introAlpha.toFixed(3)}`;
        }

        leftIntroChars.forEach((_, idx) => {
          const span = introLeftCharsRef.current[idx];
          if (!span) return;
          const charT = prefersReduced
            ? 1
            : easeOutCubic(clamp01((p - (0.580 + idx * 0.008)) / 0.032));
          span.style.transform = `translate3d(0, ${((1 - charT) * 95).toFixed(1)}%, 0)`;
          span.style.opacity = `${charT.toFixed(3)}`;
        });

        rightIntroChars.forEach((_, idx) => {
          const span = introRightCharsRef.current[idx];
          if (!span) return;
          const charT = prefersReduced
            ? 1
            : easeOutCubic(clamp01((p - (0.592 + idx * 0.008)) / 0.032));
          span.style.transform = `translate3d(0, ${((1 - charT) * 95).toFixed(1)}%, 0)`;
          span.style.opacity = `${charT.toFixed(3)}`;
        });
      }

      // 3-Beat Alternating Philosophy Copy + Bottom Bar
      const beatsVisible = p >= 0.718 && p <= 0.946;
      if (beatsLayerRef.current) {
        beatsLayerRef.current.style.visibility = beatsVisible ? 'visible' : 'hidden';
      }

      const footerOutT = easeInOutCubic(clamp01((p - 0.926) / 0.018));
      if (footerBarRef.current) {
        const footerInT = prefersReduced ? 1 : easeOutCubic(clamp01((p - 0.724) / 0.026));
        const footerAlpha = footerInT * (1 - footerOutT);
        footerBarRef.current.style.opacity = `${footerAlpha.toFixed(3)}`;
        footerBarRef.current.style.transform = `translate3d(0, ${(
          (1 - footerInT) * 20 -
          footerOutT * 20
        ).toFixed(1)}px, 0)`;
      }

      if (!beatsVisible) return;

      beats.forEach((_, bIdx) => {
        const timing = BEAT_WINDOWS[bIdx] || BEAT_WINDOWS[BEAT_WINDOWS.length - 1];
        const box = beatRefs.current[bIdx];
        const chars = charArrays[bIdx] || [];
        const spans = charMatrixRefs.current[bIdx] || [];

        if (box) {
          let opacity = 1;
          let shiftY = 0;

          if (p < timing.enterEnd) {
            const enterT = prefersReduced
              ? 1
              : easeOutCubic(
                  clamp01((p - timing.enterStart) / (timing.enterEnd - timing.enterStart))
                );
            opacity = enterT;
            shiftY = (1 - enterT) * 24;
          } else if (p > timing.exitStart) {
            const exitT = easeInOutCubic(
              clamp01((p - timing.exitStart) / (timing.exitEnd - timing.exitStart))
            );
            opacity = 1 - exitT;
            shiftY = -exitT * 24;
          }

          box.style.opacity = `${opacity.toFixed(3)}`;
          box.style.transform = `translate3d(0, ${shiftY.toFixed(1)}px, 0)`;
          box.style.pointerEvents = opacity > 0.2 ? 'auto' : 'none';
        }

        const sweepT = prefersReduced
          ? 1
          : clamp01((p - timing.revealStart) / (timing.revealEnd - timing.revealStart));
        const headIdx = sweepT * (chars.length + 5);

        for (let c = 0; c < chars.length; c++) {
          const span = spans[c];
          if (!span) continue;
          const glyphT = clamp01((headIdx - c) / 5);
          const blurPx = (1 - glyphT) * 6;
          const charOpacity = 0.08 + glyphT * 0.92;
          span.style.opacity = `${charOpacity.toFixed(3)}`;
          span.style.filter = blurPx < 0.15 ? 'none' : `blur(${blurPx.toFixed(2)}px)`;
        }

        const dot = stepDotRefs.current[bIdx];
        if (dot) {
          const active =
            bIdx === 0
              ? p < 0.798
              : bIdx === 1
              ? p >= 0.798 && p < 0.874
              : p >= 0.874;
          dot.style.opacity = active ? '1' : '0.45';
          dot.style.color = active ? '#FFFFFF' : '#8C8C8C';
        }
      });
    };

    const handleResize = () => apply(scrollProgress.get());
    apply(scrollProgress.get());
    const unsub = scrollProgress.on('change', apply);
    window.addEventListener('resize', handleResize, { passive: true });
    return () => {
      unsub();
      window.removeEventListener('resize', handleResize);
    };
  }, [
    aiFieldProgress,
    beats,
    charArrays,
    invertProgress,
    leftIntroChars,
    prefersReduced,
    rightIntroChars,
    scrollProgress,
  ]);

  return (
    <div
      ref={stageRef}
      data-cursor-theme={isDarkSurface ? 'dark' : 'light'}
      style={{ visibility: 'hidden' }}
      className={`ai-aurora-animated absolute inset-0 z-[28] overflow-hidden will-change-transform ${
        stageInteractive ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
    >
      {/* Layer 0: Gradual Obsidian Darkening Veil (#F4F4F4 -> #0F0F0F) */}
      <div
        ref={darkVeilRef}
        aria-hidden="true"
        style={{ opacity: 0 }}
        className="pointer-events-none absolute inset-0 z-0 bg-[#0F0F0F] will-change-[opacity]"
      />

      {/* Easter Egg Layer: Apple Intelligence / Siri Prismatic Pulse & Perimeter Marquee (only on AI与我 hover) */}
      <AiIntelligenceAura
        active={aiBtnHovered && stageInteractive}
        pulse={aiPulse}
        prefersReduced={!!prefersReduced}
      />

      {/* Layer 1: 5-Layer Volumetric Overhead Spotlight (Zero Filter Clipping + Rich Light Hierarchy) */}
      <div
        ref={spotlightLayerRef}
        aria-hidden="true"
        style={{ visibility: 'hidden' }}
        className="pointer-events-none absolute inset-0 z-[1] overflow-hidden"
      >
        <svg
          viewBox="0 0 1000 1000"
          preserveAspectRatio="none"
          overflow="visible"
          className="absolute inset-0 w-full h-full"
        >
          <defs>
            <linearGradient id="beam-outer-grad" x1="50%" y1="0%" x2="50%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.62" />
              <stop offset="32%" stopColor="#F4F4F4" stopOpacity="0.34" />
              <stop offset="75%" stopColor="#EAEAEA" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#E5E5E5" stopOpacity="0.06" />
            </linearGradient>
            <linearGradient id="beam-mid-grad" x1="50%" y1="0%" x2="50%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.82" />
              <stop offset="30%" stopColor="#F4F4F4" stopOpacity="0.52" />
              <stop offset="72%" stopColor="#F4F4F4" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#F4F4F4" stopOpacity="0.14" />
            </linearGradient>
            <linearGradient id="beam-inner-grad" x1="50%" y1="0%" x2="50%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
              <stop offset="26%" stopColor="#FAFAFA" stopOpacity="0.84" />
              <stop offset="68%" stopColor="#F4F4F4" stopOpacity="0.58" />
              <stop offset="100%" stopColor="#F4F4F4" stopOpacity="0.36" />
            </linearGradient>
            <linearGradient id="beam-ray-grad" x1="50%" y1="0%" x2="50%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.92" />
              <stop offset="45%" stopColor="#FFFFFF" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#F4F4F4" stopOpacity="0.05" />
            </linearGradient>
            <filter
              id="beam-blur-outer"
              filterUnits="userSpaceOnUse"
              x="-1400"
              y="-400"
              width="3800"
              height="2000"
            >
              <feGaussianBlur stdDeviation="68" />
            </filter>
            <filter
              id="beam-blur-mid"
              filterUnits="userSpaceOnUse"
              x="-1200"
              y="-300"
              width="3400"
              height="1800"
            >
              <feGaussianBlur stdDeviation="30" />
            </filter>
            <filter
              id="beam-blur-ray"
              filterUnits="userSpaceOnUse"
              x="-1200"
              y="-300"
              width="3400"
              height="1800"
            >
              <feGaussianBlur stdDeviation="20" />
            </filter>
            <filter
              id="beam-blur-inner"
              filterUnits="userSpaceOnUse"
              x="-1200"
              y="-300"
              width="3400"
              height="1800"
            >
              <feGaussianBlur stdDeviation="12" />
            </filter>
          </defs>

          {/* 1. Wide Velvety Atmospheric Penumbra */}
          <polygon
            ref={beamOuterPolyRef}
            points="480,0 520,0 740,1040 260,1040"
            fill="url(#beam-outer-grad)"
            filter="url(#beam-blur-outer)"
          />
          {/* 2. Mid Volumetric Stage Cone */}
          <polygon
            ref={beamMidPolyRef}
            points="488,8 512,8 640,1040 360,1040"
            fill="url(#beam-mid-grad)"
            filter="url(#beam-blur-mid)"
          />
          {/* 3 & 4. Asymmetric Internal Volumetric Light Rays */}
          <polygon
            ref={beamRayLeftRef}
            points="495,10 502,10 475,1040 415,1040"
            fill="url(#beam-ray-grad)"
            filter="url(#beam-blur-ray)"
          />
          <polygon
            ref={beamRayRightRef}
            points="498,10 505,10 590,1040 532,1040"
            fill="url(#beam-ray-grad)"
            filter="url(#beam-blur-ray)"
          />
          {/* 5. High-Intensity Focused Center Shaft */}
          <polygon
            ref={beamInnerPolyRef}
            points="492,12 508,12 572,1040 428,1040"
            fill="url(#beam-inner-grad)"
            filter="url(#beam-blur-inner)"
          />
        </svg>

        {/* Multi-Tiered Floor Reflection Pool As Beam Strikes Bottom */}
        <div
          ref={beamFloorPoolRef}
          style={{
            opacity: 0,
            transformOrigin: 'center bottom',
            background:
              'radial-gradient(ellipse 34% 20% at 50% 94%, rgba(255,255,255,0.78) 0%, rgba(252,252,252,0.48) 38%, rgba(252,252,252,0) 78%), radial-gradient(ellipse 68% 36% at 50% 96%, rgba(252,252,252,0.50) 0%, rgba(252,252,252,0) 76%)',
          }}
          className="absolute left-1/2 bottom-0 w-[96vw] h-[42svh] pointer-events-none will-change-[transform,opacity]"
        />

        {/* Soft Multi-Ring Zenith Source Bloom (No Hard White Disc) */}
        <div
          ref={beamApexRef}
          style={{ opacity: 0 }}
          className="absolute left-1/2 top-[10px] pointer-events-none will-change-[transform,opacity]"
        >
          <div className="w-56 h-20 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/45 blur-2xl" />
          <div className="w-20 h-10 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80 blur-lg" />
          <div className="w-3.5 h-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_28px_10px_rgba(255,255,255,0.92)]" />
        </div>

        {/* Seamless Bright Gallery Wash Blending Identically Into Honors & Contact (#FCFCFC base) */}
        <div
          ref={beamSolidRef}
          style={{
            opacity: 0,
            background: '#FCFCFC',
          }}
          className="absolute inset-0 will-change-[opacity]"
        />
      </div>

      {/* Layer 2: 6,400-Grain Monochrome Field Sits Above Both Veil & Blinds */}
      <div
        ref={canvasWrapRef}
        style={{ opacity: 0 }}
        className="pointer-events-none absolute inset-0 z-[2] will-change-[opacity]"
      >
        <AiParticleField
          scrollYProgress={aiFieldProgress}
          includeIntroOrb
          invertProgress={invertProgress}
          active={stageActive}
        />
      </div>

      {/* Layer 3: Intro Typography Sliding In Long From Left & Right, Smoothly Inverting #111 -> #FFF */}
      <div
        ref={introLayerRef}
        style={{ visibility: 'hidden' }}
        className="pointer-events-none absolute inset-0 z-[3] flex items-center justify-center"
      >
        <div className="w-full max-w-[2560px] mx-auto px-5 sm:px-10 lg:px-16 xl:px-[88px] flex items-center justify-center gap-[clamp(6.5rem,17.5vw,18rem)]">
          <div
            ref={introLeftWrapRef}
            className="text-right will-change-[transform,opacity]"
          >
            <h2
              ref={introLeftHeadingRef}
              style={{ color: '#111111' }}
              className="inline-flex items-baseline text-[clamp(3.2rem,6.4vw,6.8rem)] font-bold tracking-[-0.03em] leading-none whitespace-nowrap select-none"
            >
              {leftIntroChars.map((ch, idx) => (
                <span
                  key={`ai-l-${idx}`}
                  className="inline-block overflow-hidden align-bottom pb-[0.06em]"
                >
                  <span
                    ref={(el) => {
                      introLeftCharsRef.current[idx] = el;
                    }}
                    className="inline-block will-change-[transform,opacity]"
                  >
                    {ch}
                  </span>
                </span>
              ))}
            </h2>
          </div>

          <div
            ref={introRightWrapRef}
            className="text-left will-change-[transform,opacity]"
          >
            <h2
              ref={introRightHeadingRef}
              style={{ color: '#111111' }}
              className="inline-flex items-baseline text-[clamp(3.2rem,6.4vw,6.8rem)] font-bold tracking-[-0.03em] leading-none whitespace-nowrap select-none"
            >
              {rightIntroChars.map((ch, idx) => (
                <span
                  key={`ai-r-${idx}`}
                  className="inline-block overflow-hidden align-bottom pb-[0.06em]"
                >
                  <span
                    ref={(el) => {
                      introRightCharsRef.current[idx] = el;
                    }}
                    className="inline-block will-change-[transform,opacity]"
                  >
                    {ch}
                  </span>
                </span>
              ))}
            </h2>
          </div>
        </div>
      </div>

      {/* Layer 4: 3-Beat Alternating Philosophy Copy + Unified CTA */}
      <div
        ref={beatsLayerRef}
        style={{ visibility: 'hidden' }}
        className="relative z-[4] h-full w-full flex flex-col justify-between pt-24 pb-10 text-[#FAFAFA]"
      >
        <div className="w-full max-w-[2560px] mx-auto px-5 sm:px-10 lg:px-16 xl:px-[88px] flex-1 flex items-center">
          <div className="relative w-full h-[270px]">
            {beats.map((beat, bIdx) => {
              const alignRight = bIdx === 0 || bIdx === 2;
              return (
                <div
                  key={beat.id}
                  ref={(el) => {
                    beatRefs.current[bIdx] = el;
                  }}
                  className="absolute inset-0 grid grid-cols-12 items-center"
                >
                  <div
                    className={
                      alignRight
                        ? 'col-start-6 col-span-7 pl-4 xl:pl-8'
                        : 'col-start-1 col-span-7 pr-4 xl:pr-8'
                    }
                  >
                    <div className="flex items-center gap-3 mb-5 font-mono text-xs">
                      <span className="text-white">{beat.index}</span>
                      <span className="text-white/30">/</span>
                      <span className="text-white/85 tracking-wider">{beat.tag}</span>
                    </div>

                    <p
                      aria-label={beat.sentence}
                      className="text-[clamp(1.75rem,2.75vw,2.6rem)] font-medium leading-[1.46] tracking-[-0.015em] text-[#FAFAFA]"
                    >
                      {(charArrays[bIdx] || []).map((ch, cIdx) => (
                        <span
                          key={cIdx}
                          ref={(el) => {
                            if (!charMatrixRefs.current[bIdx]) charMatrixRefs.current[bIdx] = [];
                            charMatrixRefs.current[bIdx][cIdx] = el;
                          }}
                          className="inline-block will-change-[opacity,filter]"
                        >
                          {ch === ' ' ? '\u00A0' : ch}
                        </span>
                      ))}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom Navigation Bar */}
        <div
          ref={footerBarRef}
          className="w-full max-w-[2560px] mx-auto px-5 sm:px-10 lg:px-16 xl:px-[88px] flex items-center justify-between gap-6 will-change-[transform,opacity]"
        >
          <div className="flex items-center gap-6 text-xs font-mono">
            {beats.map((beat, idx) => (
              <button
                key={beat.id}
                ref={(el) => {
                  stepDotRefs.current[idx] = el;
                }}
                type="button"
                onClick={() => onJumpToBeat(idx)}
                style={{
                  opacity: idx === 0 ? 1 : 0.45,
                  color: idx === 0 ? '#FFFFFF' : '#8C8C8C',
                }}
                className="inline-flex items-center gap-2 transition-opacity hover:opacity-100 cursor-pointer"
              >
                <span>{beat.index}</span>
                <span className="hidden sm:inline">{beat.tag}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center">
            <div className="relative group">
              {/* Quiet breathing iridescent ambient halo (always softly alive in idle, blooms rich on hover) */}
              <span
                aria-hidden="true"
                style={{
                  background: AI_SIRI_CONIC_GRADIENT,
                  filter: aiBtnHovered ? 'blur(16px) saturate(1.3)' : 'blur(11px) saturate(1.1)',
                  animation: prefersReduced
                    ? undefined
                    : aiBtnHovered
                    ? 'ai-aurora-spin 3.8s linear infinite'
                    : 'ai-aurora-spin 8.5s linear infinite, ai-idle-halo 4.2s ease-in-out infinite',
                }}
                className={`ai-aurora-animated pointer-events-none absolute rounded-full transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  aiBtnHovered ? '-inset-[7px] opacity-95' : '-inset-[4px] opacity-45'
                }`}
              />

              {/* Crisp luminous rainbow rim tightly tracing the white pill */}
              <span
                aria-hidden="true"
                style={{
                  background: AI_SIRI_CONIC_GRADIENT,
                  animation: prefersReduced
                    ? undefined
                    : aiBtnHovered
                    ? 'ai-aurora-spin 3.2s linear infinite'
                    : 'ai-aurora-spin 8.5s linear infinite',
                }}
                className={`ai-aurora-animated pointer-events-none absolute -inset-[1.5px] rounded-full transition-opacity duration-400 ${
                  aiBtnHovered ? 'opacity-100' : 'opacity-55'
                }`}
              />

              <button
                ref={aiBtnRef}
                type="button"
                data-cursor="view"
                onClick={handleAiBtnClick}
                onMouseEnter={handleAiBtnEnter}
                onMouseLeave={handleAiBtnLeave}
                onFocus={handleAiBtnEnter}
                onBlur={handleAiBtnLeave}
                className="relative overflow-hidden inline-flex items-center justify-center gap-2.5 h-11 px-6 rounded-full bg-[#FFFFFF] hover:bg-[#FFFFFF] text-[#111111] text-xs sm:text-sm font-medium tracking-wide shadow-[0_0_24px_rgba(255,255,255,0.22)] transition-all duration-300 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {/* Whisper-soft inner pearlescent sheen echoing Apple Intelligence Done / Swipe pills */}
                <span
                  aria-hidden="true"
                  style={{
                    background:
                      'linear-gradient(120deg, rgba(77,196,255,0.22) 0%, rgba(255,255,255,0) 36%, rgba(184,107,255,0.20) 68%, rgba(255,148,102,0.22) 100%)',
                  }}
                  className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${
                    aiBtnHovered ? 'opacity-100' : 'opacity-30'
                  }`}
                />
                <span className="relative z-10 inline-flex items-center">
                  <FlipHoverText text={buttonLabel} />
                </span>
                <ArrowUpRight className="relative z-10 w-4 h-4 shrink-0 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
