import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  MotionValue,
  motion,
  useAnimationFrame,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import { ArrowDown, ArrowUp, ArrowUpRight, Sparkles } from 'lucide-react';
import { WorkEntry } from '../types/cms';
import {
  getHeroOrbitalWorks,
  resolveAssetSrc,
  usePendingAssetsMap,
  useSiteContent,
} from '../data/siteStore';
import { EditorialReveal } from './EditorialReveal';
import { ParallaxChapter, scrollToChapter } from './ParallaxChapter';
import { ParallaxTiltCard } from './ParallaxTiltCard';
import { SmartImage } from './SmartImage';

interface HeroSectionProps {
  onSelectCase: (code: string) => void;
  readyToEnter?: boolean;
}

/**
 * Interactive Architectural Dot Matrix Backdrop
 * Subtle monochrome grid dots that illuminate, expand, and gently displace around the cursor.
 */
function HeroInteractiveDotGrid({
  containerRef,
}: {
  containerRef: React.RefObject<HTMLDivElement | null>;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pointer = { x: -9999, y: -9999, active: false };
    const smoothPointer = { x: -9999, y: -9999, strength: 0 };
    let width = 0;
    let height = 0;
    let rafId = 0;
    let isVisible = true;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const io = new IntersectionObserver(
      ([entry]) => {
        isVisible = entry.isIntersecting;
      },
      { threshold: 0.05 }
    );
    io.observe(container);

    const onMove = (e: MouseEvent) => {
      if (prefersReduced || !isVisible || canvas.offsetParent === null) return;
      const rect = container.getBoundingClientRect();
      if (
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom
      ) {
        pointer.x = e.clientX - rect.left;
        pointer.y = e.clientY - rect.top;
        pointer.active = true;
      } else {
        pointer.active = false;
      }
    };

    const onLeave = () => {
      pointer.active = false;
    };

    window.addEventListener('mousemove', onMove, { passive: true });
    document.addEventListener('mouseleave', onLeave);

    const spacing = 30;
    const radiusInfluence = 175;

    const draw = () => {
      if (isVisible && canvas.offsetParent !== null && width > 0 && height > 0) {
        ctx.clearRect(0, 0, width, height);

        const targetStrength = pointer.active && !prefersReduced ? 1 : 0;
        smoothPointer.strength += (targetStrength - smoothPointer.strength) * 0.12;

        if (pointer.active) {
          if (smoothPointer.x < -1000) {
            smoothPointer.x = pointer.x;
            smoothPointer.y = pointer.y;
          } else {
            smoothPointer.x += (pointer.x - smoothPointer.x) * 0.22;
            smoothPointer.y += (pointer.y - smoothPointer.y) * 0.22;
          }
        }

        const startX = (width % spacing) * 0.5;
        const startY = (height % spacing) * 0.5;

        for (let gy = startY; gy < height; gy += spacing) {
          for (let gx = startX; gx < width; gx += spacing) {
            let drawX = gx;
            let drawY = gy;
            let dotRadius = 1.05;
            let alpha = 0.13;

            if (smoothPointer.strength > 0.01 && !prefersReduced) {
              const dx = gx - smoothPointer.x;
              const dy = gy - smoothPointer.y;
              const dist = Math.hypot(dx, dy);

              if (dist < radiusInfluence) {
                const norm = 1 - dist / radiusInfluence;
                const falloff = norm * norm;
                const push = falloff * 5.5 * smoothPointer.strength;
                if (dist > 0.5) {
                  drawX += (dx / dist) * push;
                  drawY += (dy / dist) * push;
                }
                dotRadius = 1.05 + falloff * 1.65 * smoothPointer.strength;
                alpha = 0.13 + falloff * 0.5 * smoothPointer.strength;
              }
            }

            ctx.fillStyle = `rgba(17, 17, 17, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(drawX, drawY, dotRadius, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseleave', onLeave);
    };
  }, [containerRef, prefersReduced]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0"
    />
  );
}

type NoteVariant = 'ux' | 'visual' | 'ai';

interface ScatterConfig {
  x: number;
  y: number;
  rotate: number;
  scale: number;
  zIndex: number;
  parallax: number;
  swayPhase: number;
  swayX: number;
  swayY: number;
  swayRot: number;
  swayFreq: number;
  enterDelay: number;
  enterDuration: number;
  enterOffsetX: number;
  enterOffsetY: number;
  enterOffsetScale: number;
  enterOffsetRotate: number;
  dockRange: [number, number];
}

const SCATTER_CONFIGS: ScatterConfig[] = [
  // Row 1 Col 1: Featured Work 01 (Wave 1 anchor — enters early & crisp, docks first)
  {
    x: -56,
    y: -64,
    rotate: -5.5,
    scale: 1.42,
    zIndex: 28,
    parallax: 1.38,
    swayPhase: 0.2,
    swayX: 4.5,
    swayY: 6.0,
    swayRot: 1.15,
    swayFreq: 0.72,
    enterDelay: 0.50,
    enterDuration: 0.68,
    enterOffsetX: -34,
    enterOffsetY: -26,
    enterOffsetScale: 0.85,
    enterOffsetRotate: -4.5,
    dockRange: [0.00, 0.42],
  },
  // Row 1 Col 2: Note — UX&产品设计 (Wave 2 mid-layer — gentle slower drop, docks mid-scroll)
  {
    x: 10,
    y: -50,
    rotate: 4.5,
    scale: 1.03,
    zIndex: 22,
    parallax: 0.92,
    swayPhase: 1.45,
    swayX: 3.8,
    swayY: 5.0,
    swayRot: -1.0,
    swayFreq: 0.86,
    enterDelay: 0.70,
    enterDuration: 0.84,
    enterOffsetX: 12,
    enterOffsetY: -44,
    enterOffsetScale: 0.86,
    enterOffsetRotate: 4.0,
    dockRange: [0.28, 0.74],
  },
  // Row 1 Col 3: Featured Work 02 (Wave 2 — medium-fast diagonal arrival, docks after Wave 1)
  {
    x: 68,
    y: -24,
    rotate: 6.5,
    scale: 1.18,
    zIndex: 25,
    parallax: 1.14,
    swayPhase: 2.65,
    swayX: 4.8,
    swayY: 5.4,
    swayRot: 1.25,
    swayFreq: 0.68,
    enterDelay: 0.58,
    enterDuration: 0.76,
    enterOffsetX: 42,
    enterOffsetY: -22,
    enterOffsetScale: 0.84,
    enterOffsetRotate: 5.0,
    dockRange: [0.20, 0.66],
  },
  // Row 2 Col 1: Note — 创意&视觉设计 (Wave 3 — deliberate slower drift, docks in final wave)
  {
    x: -48,
    y: 42,
    rotate: -5.2,
    scale: 1.16,
    zIndex: 31,
    parallax: 1.24,
    swayPhase: 3.85,
    swayX: 4.2,
    swayY: 5.8,
    swayRot: -1.15,
    swayFreq: 0.78,
    enterDelay: 0.84,
    enterDuration: 0.92,
    enterOffsetX: -38,
    enterOffsetY: 38,
    enterOffsetScale: 0.84,
    enterOffsetRotate: -5.0,
    dockRange: [0.46, 0.90],
  },
  // Row 2 Col 2: Featured Work 03 (Wave 1 diagonal pair — snappier spring-like lock early)
  {
    x: -4,
    y: 50,
    rotate: 3.8,
    scale: 1.04,
    zIndex: 19,
    parallax: 0.88,
    swayPhase: 4.9,
    swayX: 3.8,
    swayY: 5.2,
    swayRot: 0.95,
    swayFreq: 0.9,
    enterDelay: 0.64,
    enterDuration: 0.72,
    enterOffsetX: 4,
    enterOffsetY: 42,
    enterOffsetScale: 0.82,
    enterOffsetRotate: 3.5,
    dockRange: [0.06, 0.48],
  },
  // Row 2 Col 3: Note — AI践行者 (Wave 3 hero foreground finale — arrives last, locks canvas shut)
  {
    x: 68,
    y: 56,
    rotate: -6.8,
    scale: 1.3,
    zIndex: 33,
    parallax: 1.32,
    swayPhase: 5.75,
    swayX: 4.6,
    swayY: 6.2,
    swayRot: -1.2,
    swayFreq: 0.74,
    enterDelay: 0.96,
    enterDuration: 1.02,
    enterOffsetX: 44,
    enterOffsetY: 42,
    enterOffsetScale: 0.83,
    enterOffsetRotate: -6.0,
    dockRange: [0.54, 0.98],
  },
];

type VisualToolId =
  | 'ps'
  | 'ai'
  | 'ae'
  | 'figma'
  | 'c4d'
  | 'blender'
  | 'keynote'
  | 'adobe';

const VISUAL_SUITE_TOOLS: {
  id: VisualToolId;
  label: string;
  src: string;
  fullBleed?: boolean;
}[] = [
  { id: 'ps', label: 'Adobe Photoshop', src: '/images/icons/ps.png' },
  { id: 'ai', label: 'Adobe Illustrator', src: '/images/icons/ai.png' },
  { id: 'ae', label: 'Adobe After Effects', src: '/images/icons/ae.png', fullBleed: true },
  { id: 'figma', label: 'Figma', src: '/images/icons/figma.png' },
  { id: 'c4d', label: 'Cinema 4D', src: '/images/icons/c4d.png' },
  { id: 'blender', label: 'Blender', src: '/images/icons/blender.png' },
  { id: 'keynote', label: 'Apple Keynote', src: '/images/icons/keynote.png' },
  { id: 'adobe', label: 'Adobe Creative Cloud', src: '/images/icons/adobe.png' },
];

const CAROUSEL_PING_PONG = [0, 1, 2, 3, 4, 5, 4, 3, 2, 1];

/**
 * User-supplied creative software icons normalized to uniform squircle scale with zero clipped shadows
 */
function VisualSuiteAppIcon({
  tool,
}: {
  tool: (typeof VISUAL_SUITE_TOOLS)[number];
}) {
  if (tool.fullBleed) {
    return (
      <div className="relative w-[52px] h-[52px] xl:w-[56px] xl:h-[56px] rounded-[13px] overflow-hidden flex items-center justify-center shadow-none">
        <img
          src={tool.src}
          alt={tool.label}
          referrerPolicy="no-referrer"
          draggable={false}
          className="w-full h-full object-contain scale-[1.06] select-none pointer-events-none"
        />
      </div>
    );
  }

  return (
    <div className="relative w-[54px] h-[54px] xl:w-[58px] xl:h-[58px] rounded-[13px] overflow-hidden flex items-center justify-center shadow-none">
      <img
        src={tool.src}
        alt={tool.label}
        referrerPolicy="no-referrer"
        draggable={false}
        className="w-full h-full object-contain scale-[2.02] select-none pointer-events-none"
      />
    </div>
  );
}

const AI_PROMPT_TARGET = 'AI创意点击发送';

/**
 * Playful Vintage Sticky Notes with Easter-Egg Interactive Mini UIs on Hover
 */
function VintageStickyNoteCard({
  variant,
  onHoverChange,
}: {
  variant: NoteVariant;
  onHoverChange?: (hovered: boolean) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const [visualStep, setVisualStep] = useState(0);
  const [typedCount, setTypedCount] = useState(0);
  const [aiThinking, setAiThinking] = useState(false);
  const [flashBurst, setFlashBurst] = useState(0);
  const aiTypeTimerRef = useRef<number | null>(null);

  const setHoverState = (next: boolean) => {
    setHovered(next);
    onHoverChange?.(next);
  };

  // Stepped pause-and-slide left/right carousel for Creative & Visual tools on hover
  useEffect(() => {
    if (variant !== 'visual' || !hovered) {
      setVisualStep(0);
      return;
    }
    const timer = window.setInterval(() => {
      setVisualStep((prev) => (prev + 1) % CAROUSEL_PING_PONG.length);
    }, 1150);
    return () => window.clearInterval(timer);
  }, [hovered, variant]);

  // Live typewriter typing out "AI创意点击发送" when hovering Note 03
  useEffect(() => {
    if (variant !== 'ai') return;
    if (!hovered) {
      const resetTimer = window.setTimeout(() => {
        setAiThinking(false);
        setTypedCount(0);
      }, 320);
      return () => window.clearTimeout(resetTimer);
    }
    if (aiThinking) return;

    setTypedCount(0);
    const startDelay = window.setTimeout(() => {
      aiTypeTimerRef.current = window.setInterval(() => {
        setTypedCount((prev) => {
          if (prev >= AI_PROMPT_TARGET.length) {
            if (aiTypeTimerRef.current !== null) {
              window.clearInterval(aiTypeTimerRef.current);
              aiTypeTimerRef.current = null;
            }
            return prev;
          }
          return prev + 1;
        });
      }, 85);
    }, 140);

    return () => {
      window.clearTimeout(startDelay);
      if (aiTypeTimerRef.current !== null) {
        window.clearInterval(aiTypeTimerRef.current);
        aiTypeTimerRef.current = null;
      }
    };
  }, [aiThinking, hovered, variant]);

  // 1) UX & 产品设计: Live Figma Frame + Morphing Auto-Layout UI + Moving Vector Cursor
  if (variant === 'ux') {
    return (
      <div
        onMouseEnter={() => setHoverState(true)}
        onMouseLeave={() => setHoverState(false)}
        onClick={() => setHoverState(!hovered)}
        className="group relative w-full aspect-[4/3] select-none cursor-pointer"
      >
        {/* Figma Selection Bounding Box Overlay */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-1 z-30 border-[1.5px] border-[#0D99FF] transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            hovered ? 'opacity-100 scale-100' : 'opacity-0 scale-[0.98]'
          }`}
        >
          <span className="absolute -top-5 left-0 px-1.5 py-0.5 bg-[#0D99FF] text-white font-mono text-[9px] leading-none tracking-tight rounded-t-xs whitespace-nowrap">
            Frame · UX Interface
          </span>
          <span className="absolute -top-1 -left-1 w-2 h-2 bg-white border-[1.5px] border-[#0D99FF]" />
          <span className="absolute -top-1 -right-1 w-2 h-2 bg-white border-[1.5px] border-[#0D99FF]" />
          <span className="absolute -bottom-1 -left-1 w-2 h-2 bg-white border-[1.5px] border-[#0D99FF]" />
          <span className="absolute -bottom-1 -right-1 w-2 h-2 bg-white border-[1.5px] border-[#0D99FF]" />
          <span className="absolute left-1/2 -top-3.5 -translate-x-1/2 w-[1px] h-2.5 bg-[#FF4F4F]" />
          <span className="absolute -bottom-3.5 left-1/2 -translate-x-1/2 w-[1px] h-2.5 bg-[#FF4F4F]" />
        </div>

        <div
          className={`relative w-full h-full rounded-xl bg-[#FAFAFA] border border-[#DCDCDC] p-3.5 xl:p-4 flex flex-col justify-between shadow-[0_12px_28px_-14px_rgba(0,0,0,0.12)] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] overflow-hidden ${
            hovered ? 'bg-white -translate-y-0.5' : ''
          }`}
          style={{
            backgroundImage: hovered
              ? 'radial-gradient(rgba(13,153,255,0.12) 1px, transparent 1px)'
              : 'repeating-linear-gradient(to bottom, transparent, transparent 19px, rgba(17, 17, 17, 0.055) 19px, rgba(17, 17, 17, 0.055) 20px)',
            backgroundSize: hovered ? '12px 12px' : undefined,
          }}
        >
          {/* Monochrome masking tape strip */}
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 w-12 h-4 bg-[#EAEAEA]/90 border border-[#D4D4D4]/70 rotate-[-2deg] transition-opacity duration-200 ${
              hovered ? 'opacity-25' : 'opacity-100'
            }`}
          />

          {/* Default Copy (hidden smoothly on hover) */}
          <div
            className={`relative z-10 h-full flex flex-col justify-between transition-all duration-200 ${
              hovered ? 'opacity-0 scale-95 pointer-events-none' : 'opacity-100 scale-100'
            }`}
          >
            <div className="flex items-center justify-between pt-1">
              <span className="font-mono text-[10px] tracking-wider text-[#737373] uppercase">
                NOTE · 01
              </span>
              <span className="w-2.5 h-2.5 rounded-full border border-[#CCCCCC] bg-white" />
            </div>

            <div className="space-y-1">
              <h3 className="text-sm xl:text-[17px] font-semibold tracking-tight text-[#111111] leading-snug">
                UX&amp;产品设计
              </h3>
              <p className="font-serif italic text-xs xl:text-sm text-[#595959]">
                Flow · Architecture · Clarity
              </p>
            </div>
          </div>

          {/* Hover Easter Egg: Live Designing Figma Canvas (Morphing Auto-Layout + Moving Cursor) */}
          <div
            aria-hidden={!hovered}
            className={`absolute inset-2.5 z-20 flex flex-col justify-between gap-2 transition-all duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              hovered ? 'opacity-100 scale-100' : 'opacity-0 scale-95 pointer-events-none'
            }`}
          >
            {/* Mini App Header Bar */}
            <div className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-[#F5F7FA] border border-[#E5EAF2]">
              <div className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#CBD5E1]" />
                <span className="w-1.5 h-1.5 rounded-full bg-[#CBD5E1]" />
                <span className="w-1.5 h-1.5 rounded-full bg-[#CBD5E1]" />
              </div>
              <motion.div
                animate={hovered ? { width: [42, 64, 48, 42] } : undefined}
                transition={{ duration: 3.8, repeat: Infinity, ease: 'easeInOut' }}
                className="h-2 rounded-full bg-[#DCE4F0]"
              />
              <motion.div
                animate={hovered ? { scale: [1, 1.25, 1] } : undefined}
                transition={{ duration: 1.9, repeat: Infinity, ease: 'easeInOut' }}
                className="w-2.5 h-2.5 rounded-full bg-[#0D99FF]/85"
              />
            </div>

            {/* Morphing Auto-Layout UI Field Bars */}
            <div className="space-y-1.5 px-0.5">
              <div className="flex items-center gap-1.5">
                <motion.div
                  animate={
                    hovered
                      ? { width: ['38%', '68%', '48%', '38%'] }
                      : { width: '40%' }
                  }
                  transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
                  className="h-2.5 rounded-full bg-[#0D99FF]/22 border border-[#0D99FF]/45 shrink-0"
                />
                <div className="flex-1 h-2.5 rounded-full bg-[#ECEFF4]" />
              </div>
              <motion.div
                animate={
                  hovered
                    ? { width: ['82%', '58%', '90%', '82%'] }
                    : { width: '80%' }
                }
                transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
                className="h-2 rounded-full bg-[#F1F3F6]"
              />
            </div>

            {/* Dynamic Flex Bento Cards Row (Deforms Like Real Auto-Layout Resizing) */}
            <div className="flex items-stretch gap-1.5 flex-1 min-h-0">
              <motion.div
                animate={
                  hovered
                    ? { flexGrow: [1.1, 1.85, 1.25, 1.1] }
                    : { flexGrow: 1.1 }
                }
                transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
                className="basis-0 min-w-0 rounded-lg bg-[#EAF4FF] border border-[#0D99FF]/55 p-1.5 flex flex-col justify-between relative"
              >
                <div className="flex items-center justify-between">
                  <span className="w-3 h-3 rounded-sm bg-[#0D99FF]/80" />
                  <span className="font-mono text-[7px] text-[#0D99FF] leading-none">Auto</span>
                </div>
                <span className="w-full h-1.5 rounded-full bg-[#0D99FF]/30" />
              </motion.div>

              <motion.div
                animate={
                  hovered
                    ? { flexGrow: [1, 0.85, 1.3, 1] }
                    : { flexGrow: 1 }
                }
                transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
                className="basis-0 min-w-0 rounded-lg bg-[#F3F4F6] border border-[#E5E7EB] p-1.5 flex flex-col justify-between"
              >
                <span className="w-3 h-3 rounded-sm bg-[#D1D5DB]" />
                <span className="w-3/4 h-1.5 rounded-full bg-[#D1D5DB]" />
              </motion.div>

              <motion.div
                animate={
                  hovered
                    ? { flexGrow: [1, 0.9, 0.95, 1] }
                    : { flexGrow: 1 }
                }
                transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
                className="basis-0 min-w-0 rounded-lg bg-[#F3F4F6] border border-[#E5E7EB] p-1.5 flex flex-col justify-between"
              >
                <span className="w-3 h-3 rounded-sm bg-[#D1D5DB]" />
                <span className="w-full h-1.5 rounded-full bg-[#E5E7EB]" />
              </motion.div>
            </div>

            {/* Live Animated Designer Cursor Moving Across the Frame */}
            <motion.div
              aria-hidden="true"
              animate={
                hovered
                  ? {
                      x: [22, 92, 134, 62, 22],
                      y: [34, 48, 86, 68, 34],
                      scale: [1, 0.84, 1, 0.84, 1],
                    }
                  : { x: 110, y: 80, scale: 1 }
              }
              transition={{
                duration: 3.6,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
              className="pointer-events-none absolute top-0 left-0 z-30"
            >
              <motion.span
                animate={
                  hovered
                    ? { scale: [0.5, 1.8, 0.5], opacity: [0, 0.45, 0] }
                    : { opacity: 0 }
                }
                transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
                className="absolute -top-1 -left-1 w-3.5 h-3.5 rounded-full border border-[#0D99FF]"
              />
              <svg
                viewBox="0 0 14 14"
                className="w-3.5 h-3.5 text-[#0D99FF] drop-shadow-xs"
                fill="currentColor"
              >
                <path d="M2 1.5 L12 6.5 L7.2 8 L5.5 12.5 Z" />
              </svg>
            </motion.div>
          </div>
        </div>
      </div>
    );
  }

  // 2) 创意 & 视觉设计: Drafting Grid Backdrop + Stepped Left/Right Paused Icon Carousel
  if (variant === 'visual') {
    const activeOffset = CAROUSEL_PING_PONG[visualStep];
    const centerToolIdx = activeOffset + 1;

    return (
      <div
        onMouseEnter={() => setHoverState(true)}
        onMouseLeave={() => setHoverState(false)}
        onClick={() => setHoverState(!hovered)}
        className="group relative w-full aspect-[4/3] select-none cursor-pointer"
      >
        <div
          className={`relative w-full h-full rounded-xl p-3.5 xl:p-4 flex flex-col justify-between transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] overflow-hidden ${
            hovered
              ? 'bg-[#F7F7F7] border border-[#CCCCCC] -translate-y-0.5 scale-[1.01] shadow-[0_14px_30px_-14px_rgba(0,0,0,0.14)]'
              : 'bg-[#F4F4F4] border border-[#D8D8D8] shadow-[0_12px_28px_-14px_rgba(0,0,0,0.12)]'
          }`}
          style={{
            backgroundImage: hovered
              ? 'linear-gradient(to right, rgba(17,17,17,0.048) 1px, transparent 1px), linear-gradient(to bottom, rgba(17,17,17,0.048) 1px, transparent 1px)'
              : undefined,
            backgroundSize: hovered ? '14px 14px' : undefined,
          }}
        >
          {/* Perforated inner dashed ticket frame (fades out cleanly on hover) */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-1.5 rounded-lg border border-dashed border-[#C2C2C2]/80 transition-opacity duration-200 ${
              hovered ? 'opacity-0' : 'opacity-100'
            }`}
          />

          {/* Hover Architectural Drafting Hairlines & Corner Registration Ticks */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 transition-opacity duration-300 ${
              hovered ? 'opacity-100' : 'opacity-0'
            }`}
          >
            {/* Center horizontal baseline rule */}
            <div className="absolute inset-x-3 top-1/2 -translate-y-1/2 h-[1px] bg-[#E0E0E0]" />
            {/* Top-left & bottom-right technical labels */}
            <span className="absolute top-2 left-2.5 font-mono text-[8px] tracking-widest text-[#999999] uppercase">
              TOOLKIT · 08
            </span>
            <span className="absolute top-1.5 right-2.5 font-mono text-[10px] text-[#B0B0B0] leading-none">
              +
            </span>
            <span className="absolute bottom-1.5 left-2.5 font-mono text-[10px] text-[#B0B0B0] leading-none">
              +
            </span>
            <span className="absolute bottom-2 right-2.5 font-mono text-[8px] tracking-widest text-[#999999] uppercase">
              CREATIVE SUITE
            </span>
          </div>

          {/* Default Copy (hidden smoothly on hover) */}
          <div
            className={`relative z-10 h-full flex flex-col justify-between transition-all duration-200 ${
              hovered ? 'opacity-0 scale-95 pointer-events-none' : 'opacity-100 scale-100'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] tracking-wider text-[#737373] uppercase">
                TICKET · 02
              </span>
              <span className="font-serif italic text-xs text-[#737373]">Craft</span>
            </div>

            <div className="space-y-1">
              <h3 className="text-sm xl:text-[17px] font-semibold tracking-tight text-[#111111] leading-snug">
                创意&amp;视觉设计
              </h3>
              <p className="font-serif italic text-xs xl:text-sm text-[#595959]">
                Brand · Motion · Aesthetics
              </p>
            </div>
          </div>

          {/* Hover Easter Egg: Clean Full-Clearance Stepped Creative Suite Carousel (Zero Shadows, No Dots) */}
          <div
            aria-hidden={!hovered}
            className={`absolute inset-0 z-20 flex items-center justify-center transition-all duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              hovered ? 'opacity-100 scale-100' : 'opacity-0 scale-95 pointer-events-none'
            }`}
          >
            <div className="relative w-[204px] max-w-full overflow-hidden py-4">
              {/* Soft grid-tone side masks so sliding edge icons fade smoothly */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-4 z-10 bg-gradient-to-r from-[#F7F7F7] to-transparent"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 w-4 z-10 bg-gradient-to-l from-[#F7F7F7] to-transparent"
              />

              <motion.div
                animate={{ x: -(activeOffset * 68) }}
                transition={{
                  type: 'spring',
                  stiffness: 310,
                  damping: 26,
                  mass: 0.72,
                }}
                className="flex items-center will-change-transform"
              >
                {VISUAL_SUITE_TOOLS.map((tool, idx) => {
                  const isCenter = idx === centerToolIdx;
                  return (
                    <div
                      key={tool.id}
                      className="w-[68px] shrink-0 flex items-center justify-center"
                    >
                      <motion.div
                        animate={{
                          scale: isCenter ? 1.12 : 0.84,
                          opacity: isCenter ? 1 : 0.65,
                        }}
                        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                      >
                        <VisualSuiteAppIcon tool={tool} />
                      </motion.div>
                    </div>
                  );
                })}
              </motion.div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 3) AI践行者: Full-Width Prompt Input Bar + Auto-Typed "AI创意点击发送" + Flashing Send Button (Whole Card Clickable)
  const triggerAiSend = () => {
    if (!hovered) {
      setHoverState(true);
    }
    setFlashBurst((prev) => prev + 1);
    setAiThinking(true);
  };

  const typedPrompt = AI_PROMPT_TARGET.slice(0, typedCount);
  const typingDone = typedCount >= AI_PROMPT_TARGET.length;

  return (
    <div
      role="button"
      tabIndex={0}
      onMouseEnter={() => setHoverState(true)}
      onMouseLeave={() => setHoverState(false)}
      onClick={triggerAiSend}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          triggerAiSend();
        }
      }}
      className="group relative w-full aspect-[4/3] select-none cursor-pointer focus-visible:outline-none"
    >
      {/* Whisper-soft AI Studio style ambient halo (muted diffusion, never harsh neon) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -inset-1.5 rounded-2xl overflow-hidden blur-md transition-opacity duration-500 ${
          hovered || aiThinking ? 'opacity-28' : 'opacity-0'
        }`}
      >
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 9, repeat: Infinity, ease: 'linear' }}
          className="absolute -inset-[65%]"
          style={{
            background:
              'conic-gradient(from 0deg, #60A5FA, #34D399, #FBBF24, #F87171, #A78BFA, #60A5FA)',
          }}
        />
      </div>

      {/* Ultra-fine 1px hairline gradient border ring (matching AI Studio prompt focus stroke) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -inset-[1px] rounded-[13px] overflow-hidden p-[1px] transition-opacity duration-300 ${
          hovered || aiThinking ? 'opacity-80' : 'opacity-0'
        }`}
      >
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 8.5, repeat: Infinity, ease: 'linear' }}
          className="absolute -inset-[70%]"
          style={{
            background:
              'conic-gradient(from 0deg, #60A5FA, #34D399, #FBBF24, #FB7185, #A78BFA, #60A5FA)',
          }}
        />
      </div>

      <div
        className={`relative z-10 w-full h-full rounded-xl bg-[#EFEFEF] border border-[#D4D4D4] p-3.5 xl:p-4 flex flex-col justify-between overflow-hidden shadow-[0_12px_28px_-14px_rgba(0,0,0,0.12)] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          hovered || aiThinking
            ? 'bg-white border-transparent -translate-y-0.5 shadow-[0_14px_32px_-16px_rgba(59,130,246,0.16)]'
            : ''
        }`}
      >
        {/* Send Flash / Shimmer Burst Effect */}
        <AnimatePresence>
          {flashBurst > 0 && (
            <motion.div
              key={flashBurst}
              aria-hidden="true"
              initial={{ opacity: 0.8, x: '-110%' }}
              animate={{ opacity: [0.85, 0.55, 0], x: ['-110%', '130%', '150%'] }}
              transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-none absolute inset-0 z-30 -skew-x-12 bg-gradient-to-r from-transparent via-white to-sky-100/60"
            />
          )}
        </AnimatePresence>

        {/* Vintage monochrome archival corner crop mark */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute top-0 right-0 w-4 h-4 bg-gradient-to-bl from-[#DCDCDC] to-transparent transition-opacity duration-200 ${
            hovered || aiThinking ? 'opacity-0' : 'opacity-90'
          }`}
        />

        {/* Default Copy (hidden smoothly on hover) */}
        <div
          className={`relative z-10 h-full flex flex-col justify-between transition-all duration-200 ${
            hovered || aiThinking ? 'opacity-0 scale-95 pointer-events-none' : 'opacity-100 scale-100'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] tracking-wider text-[#737373] uppercase">
              SPECIMEN · 03
            </span>
            <span className="w-2 h-2 rounded-full bg-[#A3A3A3]" />
          </div>

          <div className="space-y-1">
            <h3 className="text-sm xl:text-[17px] font-semibold tracking-tight text-[#111111] leading-snug">
              AI践行者
            </h3>
            <p className="font-serif italic text-xs xl:text-sm text-[#595959]">
              Agent · Vibe · Workflow
            </p>
          </div>
        </div>

        {/* Hover Easter Egg: Full-Width AI Prompt Bar + Auto-Typed Prompt + Flashing Send Button */}
        <div
          aria-hidden={!(hovered || aiThinking)}
          className={`absolute inset-3 z-20 flex flex-col justify-between transition-all duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            hovered || aiThinking
              ? 'opacity-100 scale-100'
              : 'opacity-0 scale-95 pointer-events-none'
          }`}
        >
          {!aiThinking ? (
            <>
              <div className="flex items-center justify-between px-0.5 pt-0.5">
                <div className="inline-flex items-center gap-1.5 text-[10px] font-mono text-[#52525B]">
                  <Sparkles className="w-3 h-3 text-[#3B82F6]" />
                  <span>AI Prompt</span>
                </div>
                <span className="font-mono text-[9px] text-[#94A3B8]">点击卡片发送</span>
              </div>

              {/* Distinct Full-Width Chat Input Bar */}
              <div className="w-full rounded-xl border border-[#D4D8E0] bg-[#FAFAFA] px-2.5 py-2 flex items-center justify-between gap-2 shadow-[inset_0_1px_2px_rgba(0,0,0,0.03)]">
                <div className="flex-1 min-w-0 flex items-center text-[11px] xl:text-xs font-medium text-[#1F2937] truncate">
                  <span>{typedPrompt}</span>
                  <motion.span
                    aria-hidden="true"
                    animate={{ opacity: [1, 0, 1] }}
                    transition={{ duration: 0.8, repeat: Infinity, ease: 'linear' }}
                    className="inline-block w-[1.5px] h-3.5 bg-[#2563EB] ml-0.5 align-middle"
                  />
                </div>

                <motion.span
                  aria-hidden="true"
                  animate={
                    typingDone
                      ? {
                          scale: [1, 1.14, 1],
                          backgroundColor: ['#111111', '#2563EB', '#111111'],
                          boxShadow: [
                            '0 0 0 0px rgba(37,99,235,0)',
                            '0 0 0 5px rgba(37,99,235,0.22)',
                            '0 0 0 0px rgba(37,99,235,0)',
                          ],
                        }
                      : { scale: 1 }
                  }
                  transition={{ duration: 1.2, repeat: Infinity, ease: 'easeInOut' }}
                  className="w-6 h-6 rounded-full bg-[#111111] text-white flex items-center justify-center shrink-0"
                >
                  <ArrowUp className="w-3 h-3" />
                </motion.span>
              </div>
            </>
          ) : (
            <div className="h-full flex flex-col justify-between py-0.5">
              <div className="flex items-center justify-between">
                <div className="inline-flex items-center gap-1.5 text-[10px] font-mono text-[#475569]">
                  <motion.span
                    animate={{ rotate: 360 }}
                    transition={{ duration: 2.8, repeat: Infinity, ease: 'linear' }}
                    className="inline-flex text-[#3B82F6]"
                  >
                    <Sparkles className="w-3 h-3" />
                  </motion.span>
                  <span>Thinking...</span>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setAiThinking(false);
                  }}
                  className="font-mono text-[9px] text-[#94A3B8] hover:text-[#111111] transition-colors cursor-pointer"
                >
                  重置
                </button>
              </div>

              <div className="space-y-2">
                <motion.span
                  animate={{ opacity: [0.35, 0.95, 0.35] }}
                  transition={{ duration: 1.3, repeat: Infinity, ease: 'easeInOut' }}
                  className="block h-1.5 w-full rounded-full bg-gradient-to-r from-[#60A5FA]/40 via-[#34D399]/40 to-[#A78BFA]/40"
                />
                <motion.span
                  animate={{ opacity: [0.25, 0.85, 0.25] }}
                  transition={{
                    duration: 1.3,
                    delay: 0.22,
                    repeat: Infinity,
                    ease: 'easeInOut',
                  }}
                  className="block h-1.5 w-4/5 rounded-full bg-gradient-to-r from-[#FBBF24]/35 to-[#FB7185]/35"
                />
                <motion.span
                  animate={{ opacity: [0.2, 0.7, 0.2] }}
                  transition={{
                    duration: 1.3,
                    delay: 0.44,
                    repeat: Infinity,
                    ease: 'easeInOut',
                  }}
                  className="block h-1.5 w-3/5 rounded-full bg-[#E5E7EB]"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Interactive 4:3 Featured Work Card inside Hero Showcase
 * Uses identical spatial lift + ParallaxTiltCard perspective feel as SelectedWorkSection (NO black scrim).
 */
function FeaturedWorkTile({
  work,
  pendingAssets,
  onSelectCase,
  onHoverChange,
}: {
  work: WorkEntry;
  pendingAssets: Record<string, string>;
  onSelectCase: (code: string) => void;
  onHoverChange?: (hovered: boolean) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const imgUrl = resolveAssetSrc(work.coverSquare || work.coverBanner, pendingAssets);

  const setHoverState = (next: boolean) => {
    setHovered(next);
    onHoverChange?.(next);
  };

  return (
    <div
      role="button"
      tabIndex={0}
      data-cursor="view"
      onClick={() => onSelectCase(work.code)}
      onMouseEnter={() => setHoverState(true)}
      onMouseLeave={() => setHoverState(false)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelectCase(work.code);
        }
      }}
      className="group relative w-full aspect-[4/3] text-left cursor-pointer focus-visible:outline-none"
    >
      {/* Lifted 3D Tilting Frame */}
      <motion.div
        initial={false}
        animate={{
          y: hovered ? -18 : 0,
          scale: hovered ? 1.03 : 1,
        }}
        transition={{
          duration: 0.38,
          ease: [0.16, 1, 0.3, 1],
        }}
        className="relative z-20 w-full h-full"
      >
        <ParallaxTiltCard
          maxTilt={6}
          glowTone="dark"
          glowSize={220}
          className={`w-full h-full rounded-xl overflow-hidden bg-[#EDEDED] transition-shadow duration-300 ${
            hovered
              ? 'shadow-[0_24px_48px_-12px_rgba(0,0,0,0.24)]'
              : 'shadow-[0_14px_30px_-14px_rgba(0,0,0,0.16)]'
          }`}
        >
          <SmartImage
            src={imgUrl}
            alt={work.coverAlt || work.title}
            referrerPolicy="no-referrer"
            wrapperClassName="w-full h-full"
            className="w-full h-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]"
          />
        </ParallaxTiltCard>
      </motion.div>

      {/* Clean Minimal Metadata Revealed Beneath Lifted Card */}
      <div
        className={`pointer-events-none absolute inset-x-0 -bottom-1 z-10 flex items-center justify-between gap-2 px-1 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          hovered ? 'opacity-100 translate-y-1' : 'opacity-0 translate-y-2.5'
        }`}
      >
        <div className="min-w-0 flex items-baseline gap-1.5">
          <span className="font-mono text-[10px] text-[#737373] shrink-0">#{work.code}</span>
          <span className="text-xs font-semibold tracking-tight text-[#111111] truncate">
            {work.title}
          </span>
        </div>
        <ArrowUpRight className="w-3.5 h-3.5 text-[#111111] shrink-0" />
      </div>
    </div>
  );
}

/**
 * Animated slot combining:
 * 1) Layered post-preloader arrival (distinct delay, speed & radial offset per card depth)
 * 2) Staged multi-wave scroll-driven docking (each card glides into its 3x2 grid slot in sequence)
 * 3) Ambient idle floating micro-sway + depth-weighted mouse parallax scaled by its own docking wave
 */
function AnimatedScatterSlot({
  index,
  readyToEnter,
  assembleProgress,
  mouseOffsetX,
  mouseOffsetY,
  timePhase,
  slotHovered,
  children,
}: {
  index: number;
  readyToEnter: boolean;
  assembleProgress: MotionValue<number>;
  mouseOffsetX: MotionValue<number>;
  mouseOffsetY: MotionValue<number>;
  timePhase: MotionValue<number>;
  slotHovered: boolean;
  children: React.ReactNode;
}) {
  const prefersReduced = useReducedMotion();
  const cfg = SCATTER_CONFIGS[index] ?? SCATTER_CONFIGS[0];

  // Staged wave progress for this specific card ([0..1] clamped within its dockRange window)
  const [dockStart, dockEnd] = cfg.dockRange;
  const slotAssemble = useTransform(assembleProgress, (v) => {
    const raw = (v - dockStart) / Math.max(0.01, dockEnd - dockStart);
    const clamped = Math.max(0, Math.min(1, raw));
    // Smooth cubic ease-out so each card accelerates decisively and settles softly on its pin
    return 1 - Math.pow(1 - clamped, 2.4);
  });

  const baseScrollX = useTransform(slotAssemble, [0, 1], [cfg.x, 0]);
  const baseScrollY = useTransform(slotAssemble, [0, 1], [cfg.y, 0]);
  const baseRotate = useTransform(slotAssemble, [0, 1], [cfg.rotate, 0]);
  const baseScale = useTransform(slotAssemble, [0, 1], [cfg.scale, 1]);

  const ambientX = useTransform(
    [slotAssemble, mouseOffsetX, timePhase],
    ([p, mx, t]: number[]) => {
      const swayAmt = slotHovered ? 0.15 : 1 - p * 0.88;
      const sway = Math.sin(t * cfg.swayFreq + cfg.swayPhase) * cfg.swayX * swayAmt;
      const parallax = mx * 13 * cfg.parallax * (1 - p * 0.65);
      return sway + parallax;
    }
  );

  const ambientY = useTransform(
    [slotAssemble, mouseOffsetY, timePhase],
    ([p, my, t]: number[]) => {
      const swayAmt = slotHovered ? 0.15 : 1 - p * 0.88;
      const sway = Math.cos(t * cfg.swayFreq * 0.88 + cfg.swayPhase) * cfg.swayY * swayAmt;
      const parallax = my * 11 * cfg.parallax * (1 - p * 0.65);
      return sway + parallax;
    }
  );

  const ambientRotate = useTransform(
    [slotAssemble, timePhase],
    ([p, t]: number[]) => {
      const swayAmt = slotHovered ? 0.1 : 1 - p * 0.92;
      return Math.sin(t * cfg.swayFreq * 0.72 + cfg.swayPhase * 1.3) * cfg.swayRot * swayAmt;
    }
  );

  if (prefersReduced) {
    return <div className="relative z-10">{children}</div>;
  }

  const hiddenState = {
    opacity: 0,
    x: cfg.enterOffsetX,
    y: cfg.enterOffsetY,
    scale: cfg.enterOffsetScale,
    rotate: cfg.enterOffsetRotate,
  };

  return (
    <motion.div
      style={{
        x: baseScrollX,
        y: baseScrollY,
        rotate: baseRotate,
        scale: baseScale,
        zIndex: slotHovered ? 50 : cfg.zIndex,
      }}
      className="relative will-change-transform"
    >
      <motion.div
        initial={hiddenState}
        animate={
          readyToEnter
            ? { opacity: 1, x: 0, y: 0, scale: 1, rotate: 0 }
            : hiddenState
        }
        transition={{
          duration: cfg.enterDuration,
          delay: readyToEnter ? cfg.enterDelay : 0,
          ease: [0.16, 1, 0.3, 1],
        }}
        style={{
          x: ambientX,
          y: ambientY,
          rotate: ambientRotate,
        }}
        className="will-change-transform"
      >
        {children}
      </motion.div>
    </motion.div>
  );
}

/**
 * Abstract Minimal Window Showcase (DeckerJ-inspired Scatter -> 3x2 UX Grid Assembly)
 * Features layered post-preloader entrance (backdrop frame -> blueprint grid -> 6 staggered cards)
 * and 3-wave scroll docking into compartments with a dwell plateau afterwards.
 */
function HeroWindowAssemblyShowcase({
  works,
  pendingAssets,
  onSelectCase,
  readyToEnter,
  assembleProgress,
  mouseOffsetX,
  mouseOffsetY,
}: {
  works: WorkEntry[];
  pendingAssets: Record<string, string>;
  onSelectCase: (code: string) => void;
  readyToEnter: boolean;
  assembleProgress: MotionValue<number>;
  mouseOffsetX: MotionValue<number>;
  mouseOffsetY: MotionValue<number>;
}) {
  const prefersReduced = useReducedMotion();
  const [hoveredSlot, setHoveredSlot] = useState<number | null>(null);
  const [isAssembled, setIsAssembled] = useState(false);

  const timePhase = useMotionValue(0);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useAnimationFrame((time) => {
    if (prefersReduced) return;
    if (containerRef.current && containerRef.current.offsetParent === null) return;
    timePhase.set(time * 0.001);
  });

  useEffect(() => {
    setIsAssembled(assembleProgress.get() >= 0.97);
    return assembleProgress.on('change', (v) => {
      const done = v >= 0.97;
      setIsAssembled((prev) => (prev === done ? prev : done));
    });
  }, [assembleProgress]);

  const gridLinesOpacity = useTransform(assembleProgress, [0.12, 0.92], [0.35, 1]);
  const windowElevation = useTransform(assembleProgress, [0, 1], [0.97, 1]);
  const skeletonBackdropOpacity = useTransform(assembleProgress, [0, 0.9], [0.95, 0.42]);

  const threeWorks = works.slice(0, 3);

  const slots = [
    threeWorks[0] ? (
      <FeaturedWorkTile
        work={threeWorks[0]}
        pendingAssets={pendingAssets}
        onSelectCase={onSelectCase}
        onHoverChange={(h) => setHoveredSlot(h ? 0 : null)}
      />
    ) : null,
    <VintageStickyNoteCard
      variant="ux"
      onHoverChange={(h) => setHoveredSlot(h ? 1 : null)}
    />,
    threeWorks[1] ? (
      <FeaturedWorkTile
        work={threeWorks[1]}
        pendingAssets={pendingAssets}
        onSelectCase={onSelectCase}
        onHoverChange={(h) => setHoveredSlot(h ? 2 : null)}
      />
    ) : null,
    <VintageStickyNoteCard
      variant="visual"
      onHoverChange={(h) => setHoveredSlot(h ? 3 : null)}
    />,
    threeWorks[2] ? (
      <FeaturedWorkTile
        work={threeWorks[2]}
        pendingAssets={pendingAssets}
        onSelectCase={onSelectCase}
        onHoverChange={(h) => setHoveredSlot(h ? 4 : null)}
      />
    ) : null,
    <VintageStickyNoteCard
      variant="ai"
      onHoverChange={(h) => setHoveredSlot(h ? 5 : null)}
    />,
  ];

  const windowHidden = { opacity: 0, y: 42, scale: 0.93 };

  return (
    <div
      ref={containerRef}
      className="relative w-full max-w-[850px] xl:max-w-[900px] lg:-mr-6 xl:-mr-10 ml-auto py-8 lg:py-10"
    >
      {/* Layer 1: Minimal Abstract Workspace Window Enters Distinctly After Curtain Clears */}
      <motion.div
        initial={prefersReduced ? false : windowHidden}
        animate={
          prefersReduced || readyToEnter
            ? { opacity: 1, y: 0, scale: 1 }
            : windowHidden
        }
        transition={{
          duration: 0.78,
          delay: readyToEnter ? 0.34 : 0,
          ease: [0.16, 1, 0.3, 1],
        }}
        className="will-change-transform"
      >
        <motion.div
          style={prefersReduced ? undefined : { scale: windowElevation }}
          className="relative rounded-2xl bg-[#FCFCFC] border border-[#E2E2E2] shadow-[0_32px_76px_-24px_rgba(0,0,0,0.12)] overflow-visible"
        >
          {/* Minimal Neutral Top Window Chrome */}
          <div className="relative h-10 px-4 border-b border-[#ECECEC] rounded-t-2xl bg-[#F7F7F7]/85 flex items-center justify-between overflow-hidden">
            <div className="flex items-center gap-1.5" aria-hidden="true">
              <span className="w-2.5 h-2.5 rounded-full bg-[#D8D8D8]" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#D8D8D8]" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#D8D8D8]" />
            </div>
            {/* Quiet abstract solid search pill inside chrome */}
            <div
              aria-hidden="true"
              className="hidden sm:flex items-center gap-2 px-3 py-1 rounded-full bg-[#EFEFEF]/90 w-48"
            >
              <span className="w-2 h-2 rounded-full bg-[#D4D4D4]" />
              <span className="h-1.5 w-24 rounded-full bg-[#DFDFDF]" />
            </div>
            <span className="font-mono text-[10px] tracking-[0.12em] text-[#858585] tabular-nums">
              {isAssembled ? '3 × 2 · READY' : '3 × 2 · CANVAS'}
            </span>

            {/* Thin hairline dock progress bar */}
            {!prefersReduced && (
              <motion.span
                aria-hidden="true"
                style={{ scaleX: assembleProgress }}
                className="pointer-events-none absolute bottom-0 left-0 right-0 h-[1.5px] bg-[#111111]/45 origin-left"
              />
            )}
          </div>

          {/* Inner Spacious Canvas */}
          <div className="relative p-5 sm:p-6 xl:p-7 flex gap-4">
            {/* Layer 1b: Weak Left Sidebar UI Strip */}
            <motion.div
              aria-hidden="true"
              initial={prefersReduced ? false : { opacity: 0, x: -12 }}
              animate={prefersReduced || readyToEnter ? { opacity: 1, x: 0 } : { opacity: 0, x: -12 }}
              transition={{ duration: 0.62, delay: readyToEnter ? 0.44 : 0, ease: [0.16, 1, 0.3, 1] }}
              className="hidden sm:flex w-11 shrink-0"
            >
              <motion.div
                style={prefersReduced ? { opacity: 0.6 } : { opacity: skeletonBackdropOpacity }}
                className="w-full flex flex-col gap-2.5 pt-1 pointer-events-none"
              >
                <div className="h-7 w-7 rounded-lg bg-[#EFEFF2]" />
                <div className="h-2 w-9 rounded-full bg-[#F1F1F4]" />
                <div className="h-2 w-7 rounded-full bg-[#F1F1F4]" />
                <div className="h-2 w-8 rounded-full bg-[#F1F1F4]" />
                <div className="mt-auto h-6 w-6 rounded-full bg-[#EFEFF2]" />
              </motion.div>
            </motion.div>

            {/* Main Right Workspace Column: Weak Filter Header + Exact 3x2 Aligned Grid */}
            <div className="flex-1 flex flex-col gap-3">
              {/* Layer 1b: Weak Top Horizontal UI Filter / Status Bars */}
              <motion.div
                aria-hidden="true"
                initial={prefersReduced ? false : { opacity: 0, y: -8 }}
                animate={prefersReduced || readyToEnter ? { opacity: 1, y: 0 } : { opacity: 0, y: -8 }}
                transition={{ duration: 0.58, delay: readyToEnter ? 0.46 : 0, ease: [0.16, 1, 0.3, 1] }}
              >
                <motion.div
                  style={prefersReduced ? { opacity: 0.6 } : { opacity: skeletonBackdropOpacity }}
                  className="flex items-center justify-between gap-4 pointer-events-none px-1"
                >
                  <div className="flex items-center gap-2">
                    <span className="h-3 w-20 rounded-full bg-[#EFEFF2]" />
                    <span className="h-3 w-12 rounded-full bg-[#F3F4F6]" />
                    <span className="h-3 w-14 rounded-full bg-[#F3F4F6]" />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="h-3 w-10 rounded-full bg-[#EFEFF2]" />
                    <span className="h-4 w-4 rounded-full bg-[#EAECEF]" />
                  </div>
                </motion.div>
              </motion.div>

              {/* Exact 1:1 Compartment Matrix: Dashed Grid Lines & Card Slots Share Exact Bounds */}
              <div className="relative">
                {/* Layer 1c: Architectural Dashed Blueprint Grid Lines */}
                <motion.div
                  aria-hidden="true"
                  initial={prefersReduced ? false : { opacity: 0, scale: 0.985 }}
                  animate={
                    prefersReduced || readyToEnter
                      ? { opacity: 1, scale: 1 }
                      : { opacity: 0, scale: 0.985 }
                  }
                  transition={{ duration: 0.68, delay: readyToEnter ? 0.52 : 0, ease: [0.16, 1, 0.3, 1] }}
                  className="pointer-events-none absolute inset-0 z-0"
                >
                  <motion.div
                    style={prefersReduced ? { opacity: 1 } : { opacity: gridLinesOpacity }}
                    className="relative w-full h-full"
                  >
                    <div className="absolute inset-y-0 left-1/3 w-[1px] border-l border-dashed border-[#DADADA]" />
                    <div className="absolute inset-y-0 left-2/3 w-[1px] border-l border-dashed border-[#DADADA]" />
                    <div className="absolute inset-x-0 top-1/2 h-[1px] border-t border-dashed border-[#DADADA]" />
                    <div className="absolute inset-0 border border-[#EAEAEA] rounded-xl" />
                    <span className="absolute -top-1.5 left-1/3 -translate-x-1/2 font-mono text-[9px] text-[#BDBDBD] leading-none">
                      +
                    </span>
                    <span className="absolute -top-1.5 left-2/3 -translate-x-1/2 font-mono text-[9px] text-[#BDBDBD] leading-none">
                      +
                    </span>
                    <span className="absolute top-1/2 -left-1.5 -translate-y-1/2 font-mono text-[9px] text-[#BDBDBD] leading-none">
                      +
                    </span>
                    <span className="absolute top-1/2 -right-1.5 -translate-y-1/2 font-mono text-[9px] text-[#BDBDBD] leading-none">
                      +
                    </span>
                    <span className="absolute -bottom-1.5 left-1/3 -translate-x-1/2 font-mono text-[9px] text-[#BDBDBD] leading-none">
                      +
                    </span>
                    <span className="absolute -bottom-1.5 left-2/3 -translate-x-1/2 font-mono text-[9px] text-[#BDBDBD] leading-none">
                      +
                    </span>
                  </motion.div>
                </motion.div>

                {/* Zero-Gap 3x2 Compartment Matrix (uniform cell padding keeps every card 1:1 centered inside its box) */}
                <div className="relative z-10 grid grid-cols-3 grid-rows-2">
                  {slots.map((slotContent, idx) => (
                    <div key={idx} className="relative p-2.5 xl:p-3">
                      {/* Weak Solid-Fill UI Card Skeleton Centered Inside This Exact Cell */}
                      <motion.div
                        aria-hidden="true"
                        style={prefersReduced ? { opacity: 0.45 } : { opacity: skeletonBackdropOpacity }}
                        className="pointer-events-none absolute inset-2.5 xl:inset-3 rounded-xl bg-[#F4F5F7]/90 p-3 flex flex-col justify-between"
                      >
                        <div className="flex items-center justify-between">
                          <span className="h-2 w-10 rounded-full bg-[#E8EAEE]" />
                          <span className="h-2.5 w-2.5 rounded-full bg-[#E8EAEE]" />
                        </div>
                        <div className="space-y-1.5">
                          <span className="block h-2.5 w-4/5 rounded-full bg-[#EAECF0]" />
                          <span className="block h-2 w-3/5 rounded-full bg-[#EFEFF2]" />
                        </div>
                      </motion.div>

                      <AnimatedScatterSlot
                        index={idx}
                        readyToEnter={Boolean(readyToEnter)}
                        assembleProgress={assembleProgress}
                        mouseOffsetX={mouseOffsetX}
                        mouseOffsetY={mouseOffsetY}
                        timePhase={timePhase}
                        slotHovered={hoveredSlot === idx}
                      >
                        {slotContent}
                      </AnimatedScatterSlot>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}

export function HeroSection({ onSelectCase, readyToEnter = true }: HeroSectionProps) {
  const { content } = useSiteContent();
  const pendingAssets = usePendingAssetsMap();
  const featuredWorks = useMemo(() => getHeroOrbitalWorks(content).slice(0, 3), [content]);
  const rotatingIdentities =
    content.profile.heroRotatingIdentities.length > 0
      ? content.profile.heroRotatingIdentities
      : ['Ellay'];

  const prefersReduced = useReducedMotion();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);

  const [identityIdx, setIdentityIdx] = useState(0);

  const safeIdentityIdx = identityIdx % rotatingIdentities.length;
  const activeIdentity = rotatingIdentities[safeIdentityIdx];
  const identityChars = useMemo(() => Array.from(`${activeIdentity}.`), [activeIdentity]);

  // Mouse parallax motion values across Hero stage
  const rawMouseX = useMotionValue(0);
  const rawMouseY = useMotionValue(0);
  const mouseOffsetX = useSpring(rawMouseX, { stiffness: 120, damping: 24, mass: 0.7 });
  const mouseOffsetY = useSpring(rawMouseY, { stiffness: 120, damping: 24, mass: 0.7 });

  const handleStageMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (prefersReduced || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    rawMouseX.set(Math.max(-1, Math.min(1, nx)));
    rawMouseY.set(Math.max(-1, Math.min(1, ny)));
  };

  const handleStageMouseLeave = () => {
    rawMouseX.set(0);
    rawMouseY.set(0);
  };

  // Tracks scroll over Hero gentle sticky dwell container (195svh height = 95svh total pinned stroke):
  // - [0 -> 0.58] (~55svh): smooth 3-wave staggered docking into the 3x2 compartments
  // - [0.58 -> 1.0] (~40svh): light, gentle dwell pause before smoothly revealing About
  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ['start start', 'end end'],
  });

  const rawAssemble = useTransform(scrollYProgress, [0, 0.58], [0, 1]);
  const assembleProgress = useSpring(rawAssemble, {
    stiffness: 155,
    damping: 24,
    mass: 0.45,
  });
  const cueOpacity = useTransform(scrollYProgress, [0, 0.25], [1, 0]);

  useEffect(() => {
    if (prefersReduced || rotatingIdentities.length <= 1) return;
    const timer = window.setInterval(() => {
      setIdentityIdx((prev) => (prev + 1) % rotatingIdentities.length);
    }, 2600);
    return () => window.clearInterval(timer);
  }, [prefersReduced, rotatingIdentities.length]);

  return (
    <ParallaxChapter
      id="top"
      nextId="about"
      zIndex={1}
      isFirst
      allowInnerSticky
      readyToEnter={readyToEnter}
      className="bg-[#FAFAFA]"
    >
      {/* Desktop: Gentle Scroll Assembly + Light Dwell Stage */}
      <div ref={trackRef} className="relative lg:h-[195svh]">
        <div
          ref={stageRef}
          onMouseMove={handleStageMouseMove}
          onMouseLeave={handleStageMouseLeave}
          className="relative lg:sticky lg:top-0 lg:h-[100svh] w-full pt-20 pb-14 lg:pt-16 lg:pb-12 flex flex-col justify-center overflow-x-clip"
        >
          {/* Interactive Architectural Cursor Dot Matrix */}
          <HeroInteractiveDotGrid containerRef={stageRef} />

          <div className="relative z-10 w-full max-w-[1460px] mx-auto px-5 sm:px-10 xl:px-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
              {/* Left Column: Unified Giant Display Scale + Rotating Identity */}
              <div className="lg:col-span-5 relative py-2">
                <EditorialReveal>
                  <h1 className="text-[clamp(1.75rem,7.6vw,5.25rem)] font-semibold tracking-tight leading-[1.08] text-[#111111]">
                    <span className="block text-[#595959] font-medium text-[0.38em] tracking-tight mb-3">
                      {content.profile.heroGreeting}
                    </span>

                    <span className="relative inline-flex items-baseline min-h-[1.15em] align-bottom select-none whitespace-nowrap">
                      <AnimatePresence mode="wait">
                        <motion.span
                          key={activeIdentity}
                          className="inline-flex items-baseline overflow-hidden"
                        >
                          {identityChars.map((ch, cIdx) => {
                            const isDot = cIdx === identityChars.length - 1 && ch === '.';
                            return (
                              <motion.span
                                key={`${activeIdentity}-${cIdx}`}
                                initial={
                                  prefersReduced
                                    ? { opacity: 0 }
                                    : { y: '105%', opacity: 0, filter: 'blur(4px)' }
                                }
                                animate={{ y: '0%', opacity: 1, filter: 'blur(0px)' }}
                                exit={
                                  prefersReduced
                                    ? { opacity: 0 }
                                    : { y: '-105%', opacity: 0, filter: 'blur(4px)' }
                                }
                                transition={{
                                  duration: 0.36,
                                  delay: prefersReduced ? 0 : cIdx * 0.045,
                                  ease: [0.16, 1, 0.3, 1],
                                }}
                                className={`inline-block ${
                                  isDot ? 'text-[#737373]' : 'text-[#111111]'
                                }`}
                              >
                                {ch === ' ' ? '\u00A0' : ch}
                              </motion.span>
                            );
                          })}
                        </motion.span>
                      </AnimatePresence>
                    </span>
                  </h1>
                </EditorialReveal>

                <EditorialReveal y={46} delay={0.1}>
                  <p className="mt-7 text-base sm:text-lg leading-[1.8] text-[#595959] max-w-[38ch]">
                    {content.profile.heroSubtitle}
                  </p>
                </EditorialReveal>

                <EditorialReveal y={38} delay={0.2}>
                  <div className="mt-10 flex items-center gap-5">
                    <a
                      href="#work"
                      onClick={(e) => {
                        e.preventDefault();
                        scrollToChapter('#work');
                      }}
                      className="group inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full bg-[#111111] hover:bg-[#2E2E2E] text-white text-sm font-medium transition-all duration-200 hover:-translate-y-0.5 whitespace-nowrap"
                    >
                      <span>查看作品</span>
                      <ArrowDown className="w-4 h-4 text-white/80 transition-transform duration-200 group-hover:translate-y-0.5" />
                    </a>
                  </div>
                </EditorialReveal>
              </div>

              {/* Right Column (Desktop): Delayed Layered Entrance + 3-Wave Staged Docking Showcase */}
              <div className="hidden lg:block lg:col-span-7 relative">
                <HeroWindowAssemblyShowcase
                  works={featuredWorks}
                  pendingAssets={pendingAssets}
                  onSelectCase={onSelectCase}
                  readyToEnter={Boolean(readyToEnter)}
                  assembleProgress={assembleProgress}
                  mouseOffsetX={mouseOffsetX}
                  mouseOffsetY={mouseOffsetY}
                />
              </div>

              {/* Mobile & Tablet Clean 2x3 Interactive Grid inside Window */}
              <div className="lg:hidden rounded-2xl bg-[#FCFCFC] border border-[#E2E2E2] shadow-sm overflow-hidden">
                <div className="h-8 px-3.5 border-b border-[#ECECEC] bg-[#F7F7F7] flex items-center justify-between">
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    <span className="w-2 h-2 rounded-full bg-[#D8D8D8]" />
                    <span className="w-2 h-2 rounded-full bg-[#D8D8D8]" />
                    <span className="w-2 h-2 rounded-full bg-[#D8D8D8]" />
                  </div>
                  <span className="font-mono text-[10px] tracking-wider text-[#858585] uppercase">
                    Canvas · 06
                  </span>
                </div>
                <div className="p-3.5 grid grid-cols-2 gap-3.5">
                  {featuredWorks[0] && (
                    <FeaturedWorkTile
                      work={featuredWorks[0]}
                      pendingAssets={pendingAssets}
                      onSelectCase={onSelectCase}
                    />
                  )}
                  <VintageStickyNoteCard variant="ux" />
                  {featuredWorks[1] && (
                    <FeaturedWorkTile
                      work={featuredWorks[1]}
                      pendingAssets={pendingAssets}
                      onSelectCase={onSelectCase}
                    />
                  )}
                  <VintageStickyNoteCard variant="visual" />
                  {featuredWorks[2] && (
                    <FeaturedWorkTile
                      work={featuredWorks[2]}
                      pendingAssets={pendingAssets}
                      onSelectCase={onSelectCase}
                    />
                  )}
                  <VintageStickyNoteCard variant="ai" />
                </div>
              </div>
            </div>
          </div>

          {/* Minimal Thin Downward Scroll Cue Arrow (pause -> nudge -> pause, zero copy) */}
          <motion.div
            style={prefersReduced ? undefined : { opacity: cueOpacity }}
            className="pointer-events-none absolute bottom-4 sm:bottom-5 left-1/2 -translate-x-1/2 z-20"
          >
            <motion.button
              type="button"
              aria-label="向下浏览"
              onClick={() => scrollToChapter('about')}
              initial={prefersReduced ? false : { opacity: 0 }}
              animate={prefersReduced ? { opacity: 0.5 } : { opacity: readyToEnter ? 1 : 0 }}
              transition={{ duration: 0.6, delay: readyToEnter ? 0.9 : 0 }}
              className="pointer-events-auto p-2 text-[#737373] hover:text-[#111111] transition-colors cursor-pointer focus-visible:outline-none"
            >
              <motion.span
                aria-hidden="true"
                className="block"
                animate={
                  prefersReduced
                    ? undefined
                    : {
                        y: [0, 0, 6, 0, 0],
                        opacity: [0.45, 0.45, 0.95, 0.45, 0.45],
                      }
                }
                transition={{
                  duration: 2.8,
                  times: [0, 0.34, 0.5, 0.66, 1],
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
              >
                <svg
                  width="14"
                  height="22"
                  viewBox="0 0 14 22"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  className="block"
                >
                  <path
                    d="M7 1V19.5M7 19.5L2 14.5M7 19.5L12 14.5"
                    stroke="currentColor"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </motion.span>
            </motion.button>
          </motion.div>
        </div>
      </div>
    </ParallaxChapter>
  );
}
