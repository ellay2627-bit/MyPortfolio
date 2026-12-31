import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { useSiteContent } from '../data/siteStore';
import { ParallaxTiltCard } from './ParallaxTiltCard';
import { drawBokehParticle, getBokehAtlas } from '../utils/bokehSprites';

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
 * Architectural Botanical Laurel / Wheat-Ear Wing SVG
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
          active ? 'text-[#111111]' : 'text-[#BDBDBD]'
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

/**
 * Drifting Monochrome Particle Dust (continuing from scattered DNA on #F4F4F4)
 */
function HonorsAmbientDust() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const darkAtlas = getBokehAtlas('dark');
    const count = 980;
    const dots = Array.from({ length: count }, (_, i) => {
      const s1 = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
      const r1 = s1 - Math.floor(s1);
      const s2 = Math.sin((i + 71) * 93.9898) * 19283.4123;
      const r2 = s2 - Math.floor(s2);
      const s3 = Math.sin((i + 313) * 45.123) * 84721.113;
      const r3 = s3 - Math.floor(s3);
      const isBokeh = r3 > 0.72;
      return {
        nx: r1,
        ny: r2,
        radius: isBokeh ? 2.4 + r2 * 4.4 : 0.75 + r1 * 1.45,
        blur: isBokeh ? 0.68 + r1 * 0.32 : r3 * 0.55,
        alpha: isBokeh ? 0.035 + r3 * 0.085 : 0.06 + r3 * 0.2,
        fx: 0.1 + r1 * 0.22,
        fy: 0.09 + r2 * 0.2,
        px: r2 * Math.PI * 2,
        py: r3 * Math.PI * 2,
        tw: 0.8 + r3 * 2.2,
      };
    });

    let width = 0;
    let height = 0;
    let rafId = 0;
    let visible = true;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      width = rect.width;
      height = rect.height;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const start = performance.now();
    const draw = (now: number) => {
      rafId = 0;
      if (!visible || document.hidden || width <= 0 || height <= 0) {
        return;
      }
      const t = prefersReduced ? 0 : (now - start) * 0.001;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < dots.length; i++) {
        const d = dots[i];
        const x = d.nx * width + Math.sin(t * d.fx + d.px) * 30;
        const y = d.ny * height + Math.cos(t * d.fy + d.py) * 24;
        const twinkle = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * d.tw + d.px), 2);
        const a = d.alpha * twinkle;
        drawBokehParticle(ctx, darkAtlas, x, y, d.radius, a, d.blur);
      }
      ctx.globalAlpha = 1;

      if (!prefersReduced && visible && !document.hidden) {
        rafId = requestAnimationFrame(draw);
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (visible && !rafId) {
        rafId = requestAnimationFrame(draw);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !document.hidden && !rafId) rafId = requestAnimationFrame(draw);
      else if (!visible && rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    });
    io.observe(canvas);
    if (!document.hidden) {
      rafId = requestAnimationFrame(draw);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      ro.disconnect();
      io.disconnect();
    };
  }, [prefersReduced]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        maskImage:
          'linear-gradient(to bottom, transparent 0%, black 14%, black 72%, transparent 100%)',
        WebkitMaskImage:
          'linear-gradient(to bottom, transparent 0%, black 14%, black 72%, transparent 100%)',
      }}
      className="pointer-events-none absolute inset-0 w-full h-full"
    />
  );
}

const AUTO_SPEED_PX_PER_SEC = 42;

function wrapOffset(val: number, setWidth: number): number {
  if (setWidth <= 0) return 0;
  const mod = ((val % setWidth) + setWidth) % setWidth;
  return mod - setWidth;
}

/**
 * Honors Chapter Attached Directly Beneath Architectural Overhead Spotlight:
 * - Overlaps the final 100svh of EditorialStoryStage (`lg:-mt-[100svh] lg:h-[210svh]`, z-[24])
 *   with its own `lg:sticky lg:top-0 lg:h-[100svh]` viewport.
 * - While the overhead beam illuminates the dark canvas (#0F0F0F -> #F4F4F4), Honors' backdrop
 *   stays transparent so "值得信任的我" and cards rise straight inside the freshly lit frame
 *   with zero blank white gap, then exit upward smoothly to unveil ContactSection beneath.
 */
export function HonorsNotesSection() {
  const { content } = useSiteContent();
  const honors = content.honors;
  const honorsHeadingChars = useMemo(
    () => Array.from((content.homeCopy?.honorsHeading || '值得信任的我').trim() || '值得信任的我'),
    [content.homeCopy?.honorsHeading]
  );
  const loopItems = useMemo(() => [...honors, ...honors, ...honors], [honors]);

  const prefersReduced = useReducedMotion();
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [honorsInteractive, setHonorsInteractive] = useState(true);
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

  const enableScrollMotion = isDesktop && !prefersReduced;
  const outerTrackRef = useRef<HTMLDivElement | null>(null);
  const bgPlateRef = useRef<HTMLDivElement | null>(null);
  const dustWrapRef = useRef<HTMLDivElement | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const titleCharRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const orbitalRef = useRef<HTMLDivElement | null>(null);
  const wallAnimRef = useRef<HTMLDivElement | null>(null);
  const barAnimRef = useRef<HTMLDivElement | null>(null);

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

  // Direct scroll/resize measurement: seamless particle continuity + long beam emergence + clean dissolve before Contact
  useLayoutEffect(() => {
    if (!enableScrollMotion) {
      setHonorsInteractive(true);
      if (bgPlateRef.current) {
        bgPlateRef.current.style.opacity = '1';
      }
      if (dustWrapRef.current) {
        dustWrapRef.current.style.opacity = '1';
      }
      titleCharRefs.current.forEach((el) => {
        if (!el) return;
        el.style.transform = 'none';
        el.style.opacity = '1';
        el.style.filter = 'none';
        el.style.textShadow = 'none';
        el.style.color = '';
      });
      if (orbitalRef.current) {
        orbitalRef.current.style.transform = 'none';
        orbitalRef.current.style.opacity = '1';
      }
      if (wallAnimRef.current) {
        wallAnimRef.current.style.transform = 'none';
        wallAnimRef.current.style.opacity = '1';
        wallAnimRef.current.style.filter = 'none';
      }
      if (barAnimRef.current) {
        barAnimRef.current.style.transform = 'none';
        barAnimRef.current.style.opacity = '1';
      }
      return;
    }

    let rafId = 0;
    const syncScroll = () => {
      rafId = 0;
      const track = outerTrackRef.current;
      if (!track) return;
      const rect = track.getBoundingClientRect();
      const vh = window.innerHeight || 900;

      // Interactive once Honors illuminates cleanly and before Contact takes over
      const interactiveNow = rect.top <= 0.14 * vh && rect.top >= -0.96 * vh;
      setHonorsInteractive((prev) => (prev === interactiveNow ? prev : interactiveNow));

      // Extended scrubbed runway right inside the widening spotlight beam (0.64*vh -> -0.22*vh = 86svh)
      const enterProgress = (0.64 * vh - rect.top) / (0.86 * vh);
      // Smooth upward glide + dissolve across (-0.64*vh -> -1.06*vh) right as Contact takes over fullscreen behind Honors
      const recedeP = easeInOutCubic(clamp01((-0.64 * vh - rect.top) / (0.42 * vh)));

      // Gentle crossfade into matching #FFFFFF->#F4F4F4 base at top:0, then smoothly fade transparent (-0.88*vh -> -1.04*vh)
      // right when ContactSection pins 100% fullscreen #F4F4F4 behind Honors — zero curtain edge & zero empty top void!
      const pinnedFade = easeInOutCubic(clamp01(-rect.top / (0.26 * vh)));
      const bgExitFade = 1 - easeInOutCubic(clamp01((-0.88 * vh - rect.top) / (0.16 * vh)));
      if (bgPlateRef.current) {
        bgPlateRef.current.style.opacity = `${(pinnedFade * bgExitFade).toFixed(3)}`;
      }

      // Dust dissolves smoothly together with Honors exit
      if (dustWrapRef.current) {
        dustWrapRef.current.style.opacity = `${(1 - recedeP).toFixed(3)}`;
      }

      honorsHeadingChars.forEach((_, idx) => {
        const span = titleCharRefs.current[idx];
        if (!span) return;
        const cEnter = easeOutCubic(clamp01((enterProgress - idx * 0.036) / 0.52));
        const cExit = clamp01((recedeP - idx * 0.028) / 0.82);
        const alpha = cEnter * (1 - cExit);
        const yPx = (1 - cEnter) * 54 - cExit * 34;
        const blurPx = (1 - cEnter) * 4.5 + cExit * 1.2;
        const inkMix = Math.round(92 - cEnter * 75);
        span.style.transform = `translate3d(0, ${yPx.toFixed(1)}px, 0)`;
        span.style.opacity = `${alpha.toFixed(3)}`;
        span.style.color = `rgb(${inkMix}, ${inkMix}, ${inkMix})`;
        span.style.filter = blurPx < 0.15 ? 'none' : `blur(${blurPx.toFixed(2)}px)`;
        span.style.textShadow = 'none';
      });

      if (orbitalRef.current) {
        const orbIn = easeOutCubic(clamp01((enterProgress - 0.05) / 0.72));
        const orbScale = 0.80 + orbIn * 0.20 - recedeP * 0.06;
        const orbRot = (1 - orbIn) * 14 - recedeP * 10;
        orbitalRef.current.style.opacity = `${(orbIn * (1 - recedeP)).toFixed(3)}`;
        orbitalRef.current.style.transform = `scale(${orbScale.toFixed(4)}) rotate(${orbRot.toFixed(2)}deg)`;
      }

      if (wallAnimRef.current) {
        const wallIn = easeOutCubic(clamp01((enterProgress - 0.14) / 0.76));
        const wallExit = clamp01((recedeP - 0.08) / 0.84);
        const alpha = wallIn * (1 - wallExit);
        const yPx = (1 - wallIn) * 68 - wallExit * 38;
        const scale = 0.92 + wallIn * 0.08 - wallExit * 0.03;
        wallAnimRef.current.style.transform = `translate3d(0, ${yPx.toFixed(
          1
        )}px, 0) scale(${scale.toFixed(4)})`;
        wallAnimRef.current.style.opacity = `${alpha.toFixed(3)}`;
        wallAnimRef.current.style.filter = 'none';
      }

      if (barAnimRef.current) {
        const barIn = easeOutCubic(clamp01((enterProgress - 0.26) / 0.70));
        const barExit = clamp01((recedeP - 0.04) / 0.76);
        const alpha = barIn * (1 - barExit);
        const yPx = (1 - barIn) * 26 - barExit * 22;
        barAnimRef.current.style.transform = `translate3d(0, ${yPx.toFixed(1)}px, 0)`;
        barAnimRef.current.style.opacity = `${alpha.toFixed(3)}`;
      }
    };

    const requestSync = () => {
      if (!rafId) rafId = requestAnimationFrame(syncScroll);
    };

    syncScroll();
    window.addEventListener('scroll', requestSync, { passive: true });
    window.addEventListener('resize', requestSync, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', requestSync);
      window.removeEventListener('resize', requestSync);
    };
  }, [enableScrollMotion, honorsHeadingChars]);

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

  useEffect(() => {
    if (prefersReduced) return;
    let rafId = 0;
    let isVisible = false;

    const syncProgressBar = (offset: number, setW: number) => {
      if (setW <= 0 || !progressBarRef.current) return;
      const viewportW = viewportRef.current?.clientWidth ?? window.innerWidth;
      const centerInCycle = ((-offset + viewportW * 0.5) % setW + setW) % setW;
      const ratio = centerInCycle / setW;
      progressBarRef.current.style.transform = `scaleX(${Math.max(0.03, ratio)})`;
    };

    const stopLoop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      lastTimeRef.current = null;
    };

    const step = (now: number) => {
      rafId = 0;
      if (!isVisible || document.hidden) {
        lastTimeRef.current = null;
        return;
      }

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

    const ensureRunning = () => {
      if (isVisible && !document.hidden && !rafId) {
        rafId = requestAnimationFrame(step);
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) stopLoop();
      else ensureRunning();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const viewport = viewportRef.current;
    const io = new IntersectionObserver(
      ([entry]) => {
        isVisible = entry.isIntersecting;
        if (isVisible) ensureRunning();
        else stopLoop();
      },
      { threshold: 0.01 }
    );
    if (viewport) {
      io.observe(viewport);
    } else {
      isVisible = true;
      ensureRunning();
    }

    return () => {
      stopLoop();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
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
    <div
      ref={outerTrackRef}
      className={`relative z-[24] lg:-mt-[100svh] lg:h-[188svh] ${
        enableScrollMotion && !honorsInteractive ? 'pointer-events-none' : 'pointer-events-auto'
      }`}
    >
      {/* Sentinel positioned where Honors is 100% settled, opaque, and interactive (enterProgress>=1, recedeP=0) */}
      <div
        id="honors"
        data-chapter-sentinel="honors"
        className="lg:absolute lg:left-0 lg:top-[30svh] h-0 w-full pointer-events-none"
        aria-hidden="true"
      />

      {/* Sticky Viewport — Top-anchored title, spacious centered carousel, bottom-anchored progress bar */}
      <section
        ref={sectionRef}
        data-cursor-theme="light"
        className="relative min-h-[100svh] lg:sticky lg:top-0 lg:h-[100svh] flex flex-col justify-between overflow-hidden pt-20 pb-10 sm:pt-24 sm:pb-12 lg:pt-[92px] lg:pb-[52px]"
      >
        <div
          ref={bgPlateRef}
          aria-hidden="true"
          style={{
            opacity: enableScrollMotion ? 0 : 1,
            background: '#FCFCFC',
          }}
          className="pointer-events-none absolute inset-0 will-change-[opacity]"
        >
          <div ref={dustWrapRef} className="absolute inset-0 will-change-[opacity]">
            <HonorsAmbientDust />
          </div>
        </div>

        {/* Subtle Crisp Orbital Ring Accent */}
        <div
          ref={orbitalRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden select-none will-change-[transform,opacity]"
        >
          <motion.svg
            viewBox="0 0 800 800"
            animate={prefersReduced ? undefined : { rotate: 360 }}
            transition={{ duration: 120, repeat: Infinity, ease: 'linear' }}
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[560px] h-[560px] sm:w-[720px] sm:h-[720px] text-[#111111] opacity-[0.055]"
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
          </motion.svg>
        </div>

        <div className="relative z-10 w-full flex-1 flex flex-col justify-between gap-4">
          {/* Staggered Per-Character Scroll-Driven Heading ("值得信任的我") */}
          <div className="w-full max-w-[2560px] mx-auto px-5 sm:px-10 lg:px-16 xl:px-[88px] flex flex-col items-center text-center">
            <h2 className="inline-flex items-baseline text-[clamp(2rem,7.2vw,5.25rem)] font-semibold tracking-tight text-[#111111] leading-[1.08]">
              {honorsHeadingChars.map((ch, idx) => (
                <span
                  key={`${ch}-${idx}`}
                  className="inline-block overflow-hidden align-bottom py-[0.26em] -my-[0.26em] px-[0.06em] -mx-[0.06em]"
                >
                  <span
                    ref={(el) => {
                      titleCharRefs.current[idx] = el;
                    }}
                    className="inline-block will-change-[transform,opacity,filter]"
                  >
                    {ch}
                  </span>
                </span>
              ))}
            </h2>
          </div>

          {/* Full-Bleed Infinite Draggable & Auto-Playing Monumental Laurel Wall */}
          {!prefersReduced ? (
            <div ref={wallAnimRef} className="relative will-change-[transform,opacity]">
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
                style={{
                  maskImage:
                    'linear-gradient(to right, transparent 0%, black 7%, black 93%, transparent 100%)',
                  WebkitMaskImage:
                    'linear-gradient(to right, transparent 0%, black 7%, black 93%, transparent 100%)',
                }}
                className="relative w-full overflow-x-clip overflow-y-visible select-none touch-pan-y py-12 sm:py-14 -my-8 sm:-my-10"
              >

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
                          className="rounded-[10px]"
                        >
                          <div className="relative flex flex-col items-center justify-center text-center px-8 py-12 sm:px-12 sm:py-14">
                            <div
                              aria-hidden="true"
                              className={`pointer-events-none absolute inset-0 rounded-[10px] bg-[#FFFFFF] border border-[#EAEAEA] transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                                isHovered ? 'opacity-100 scale-100' : 'opacity-0 scale-[0.96]'
                              }`}
                            />

                            <div
                              className={`relative z-10 flex flex-col items-center transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                                isHovered ? '-translate-y-8 sm:-translate-y-9' : 'translate-y-0'
                              }`}
                            >
                              <span className="text-xs font-mono tracking-[0.26em] text-[#7A7A7A] mb-3">
                                {item.prefix}
                              </span>

                              <div className="flex items-center gap-4 sm:gap-5">
                                <LaurelWing active={isHovered} />
                                <h3
                                  className={`text-[30px] sm:text-[38px] xl:text-[46px] font-semibold tracking-[-0.025em] leading-none whitespace-nowrap transition-colors duration-300 ${
                                    isHovered ? 'text-[#000000]' : 'text-[#111111]'
                                  }`}
                                >
                                  {item.award}
                                </h3>
                                <LaurelWing mirrored active={isHovered} />
                              </div>

                              <p className="mt-3.5 text-xs sm:text-sm text-[#595959] whitespace-nowrap">
                                {item.shortSubtitle}
                              </p>
                            </div>

                            <div
                              className={`pointer-events-none absolute inset-x-8 sm:inset-x-10 bottom-6 z-10 flex flex-col items-center transition-all duration-400 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                                isHovered
                                  ? 'opacity-100 translate-y-0'
                                  : 'opacity-0 translate-y-2.5'
                              }`}
                            >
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
            </div>
          ) : (
            <div className="w-full max-w-[2560px] mx-auto px-5 sm:px-10 lg:px-16 xl:px-[88px] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-y-12 gap-x-8 py-6">
              {honors.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col items-center text-center px-6 py-8 rounded-[10px] transition-colors duration-300 hover:bg-white/85"
                >
                  <span className="text-xs font-mono tracking-[0.24em] text-[#7A7A7A] mb-2.5">
                    {item.prefix}
                  </span>
                  <div className="flex items-center gap-3.5">
                    <LaurelWing />
                    <h3 className="text-3xl font-semibold text-[#111111]">{item.award}</h3>
                    <LaurelWing mirrored />
                  </div>
                  <p className="mt-3 text-xs sm:text-sm text-[#595959]">{item.shortSubtitle}</p>
                  <p className="mt-3 text-xs leading-relaxed text-[#595959] max-w-[30ch]">
                    {item.context}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Quiet Hairline Progress Track */}
          {!prefersReduced && (
            <div
              ref={barAnimRef}
              className="w-full max-w-[440px] mx-auto px-6 pt-2 will-change-[transform,opacity]"
            >
              <div className="relative w-full h-[1.5px] bg-[#DCDCDC] rounded-full overflow-hidden">
                <div
                  ref={progressBarRef}
                  style={{ transform: 'scaleX(0.08)' }}
                  className="absolute inset-y-0 left-0 w-full origin-left bg-[#111111]/65 will-change-transform"
                />
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
