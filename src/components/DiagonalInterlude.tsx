import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion, useScroll } from 'motion/react';
import { ArrowUpRight } from 'lucide-react';
import { useSiteContent } from '../data/siteStore';
import { AiParticleField } from './AiParticleField';
import { EditorialReveal } from './EditorialReveal';
import { ParallaxChapter } from './ParallaxChapter';
import { FlipHoverText } from './Navbar';

interface DiagonalInterludeProps {
  onOpenAiPage: (origin?: { x: number; y: number }) => void;
}

interface BeatTiming {
  inStart: number;
  inEnd: number;
  revealStart: number;
  revealEnd: number;
  outStart: number;
  outEnd: number;
}

const BEAT_TIMINGS: BeatTiming[] = [
  { inStart: -0.05, inEnd: 0.0, revealStart: 0.01, revealEnd: 0.23, outStart: 0.30, outEnd: 0.35 },
  { inStart: 0.33, inEnd: 0.38, revealStart: 0.36, revealEnd: 0.58, outStart: 0.64, outEnd: 0.69 },
  { inStart: 0.67, inEnd: 0.72, revealStart: 0.70, revealEnd: 0.91, outStart: 1.05, outEnd: 1.1 },
];

function clamp01(v: number) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Chapter 03 · Obsidian AI Philosophy Stage (`#philosophy`, zIndex: 4)
 * - Alternating Spatial Choreography:
 *   01 Left Particles (Orb Core) + Right Text
 *   02 Left Text + Right Particles (Pipeline Lattice)
 *   03 Left Particles (Living Field) + Right Text
 * - Flowing luminous pure-white & brand-ice "AI 与我" CTA entering standalone feature page `/ai-with-me`
 */
export function DiagonalInterlude({ onOpenAiPage }: DiagonalInterludeProps) {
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

  if (isDesktop && !prefersReduced) {
    return null;
  }

  return (
    <DiagonalInterludeInner
      onOpenAiPage={onOpenAiPage}
      prefersReduced={prefersReduced}
    />
  );
}

function DiagonalInterludeInner({
  onOpenAiPage,
  prefersReduced,
}: DiagonalInterludeProps & { prefersReduced: boolean | null }) {
  const { content } = useSiteContent();
  const aiData = content.aiPhilosophy;
  const beats = aiData.beats;

  const trackRef = useRef<HTMLDivElement | null>(null);

  const beatRefs = useRef<(HTMLDivElement | null)[]>([]);
  const stepDotRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const charMatrixRefs = useRef<(HTMLSpanElement | null)[][]>(
    beats.map(() => [])
  );

  const charArrays = useMemo(
    () => beats.map((b) => Array.from(b.sentence)),
    [beats]
  );

  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ['start 0.35', 'end end'],
  });

  useEffect(() => {
    const applyProgress = (p: number) => {
      if (prefersReduced) return;

      beats.forEach((_, bIdx) => {
        const timing = BEAT_TIMINGS[bIdx] || BEAT_TIMINGS[BEAT_TIMINGS.length - 1];
        const box = beatRefs.current[bIdx];
        const chars = charArrays[bIdx] || [];
        const spans = charMatrixRefs.current[bIdx] || [];

        if (box) {
          let opacity = 1;
          let shiftY = 0;

          if (p < timing.inEnd && timing.inStart >= 0) {
            const enterT = clamp01((p - timing.inStart) / (timing.inEnd - timing.inStart));
            opacity = enterT;
            shiftY = (1 - enterT) * 18;
          } else if (p > timing.outStart && timing.outStart <= 1) {
            const exitT = clamp01((p - timing.outStart) / (timing.outEnd - timing.outStart));
            opacity = 1 - exitT;
            shiftY = -exitT * 18;
          }

          box.style.opacity = `${opacity}`;
          box.style.transform = `translate3d(0, ${shiftY}px, 0)`;
          box.style.pointerEvents = opacity > 0.2 ? 'auto' : 'none';
        }

        const sweepT = clamp01(
          (p - timing.revealStart) / (timing.revealEnd - timing.revealStart)
        );
        const headIdx = sweepT * (chars.length + 5);

        for (let c = 0; c < chars.length; c++) {
          const span = spans[c];
          if (!span) continue;
          const glyphT = clamp01((headIdx - c) / 5);
          const blurPx = (1 - glyphT) * 7;
          const charOpacity = 0.08 + glyphT * 0.92;
          span.style.opacity = `${charOpacity}`;
          span.style.filter = blurPx < 0.15 ? 'none' : `blur(${blurPx.toFixed(2)}px)`;
        }

        const dot = stepDotRefs.current[bIdx];
        if (dot) {
          const active =
            bIdx === 0
              ? p < 0.34
              : bIdx === 1
              ? p >= 0.34 && p < 0.68
              : p >= 0.68;
          dot.style.opacity = active ? '1' : '0.45';
          dot.style.color = active ? '#FFFFFF' : '#8C8C8C';
        }
      });
    };

    applyProgress(scrollYProgress.get());
    return scrollYProgress.on('change', applyProgress);
  }, [beats, charArrays, prefersReduced, scrollYProgress]);

  const jumpToBeat = (beatIdx: number) => {
    const track = trackRef.current;
    if (!track) return;
    const trackTop = track.getBoundingClientRect().top + window.scrollY;
    const startOffset = trackTop - window.innerHeight * 0.35;
    const scrollable = Math.max(1, track.offsetHeight - window.innerHeight * 0.65);
    const ratios = [0.24, 0.57, 0.91];
    const targetTop = Math.round(startOffset + scrollable * ratios[beatIdx]);
    window.dispatchEvent(new CustomEvent('portfolio:scrollto', { detail: { top: targetTop } }));
  };

  return (
    <ParallaxChapter
      id="philosophy"
      nextId="honors"
      zIndex={4}
      darkBackdrop
      allowInnerSticky
      className="bg-[#0F0F0F] text-[#FAFAFA]"
    >
      {/* Desktop Sticky Interactive Canvas Stage */}
      <div ref={trackRef} className="hidden lg:block relative h-[280svh]">
        <div className="sticky top-0 h-[100svh] w-full overflow-hidden flex flex-col justify-between pt-24 pb-10">
          {/* Semantic Morphing Particle Constellation */}
          <AiParticleField scrollYProgress={scrollYProgress} />

          {/* Subtle Radial Depth Ambience */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.055)_0%,transparent_62%)]"
          />

          {/* Alternating Text Stage: Right -> Left -> Right */}
          <EditorialReveal
            y={46}
            delay={0.08}
            className="relative z-10 w-full max-w-[1260px] mx-auto px-5 sm:px-8 xl:px-16 flex-1 flex items-center"
          >
            <div className="relative w-full h-[270px]">
              {beats.map((beat, bIdx) => {
                // Zigzag alternation mirroring Particle positions (Left -> Right -> Left)
                const alignRight = bIdx === 0 || bIdx === 2;
                return (
                  <div
                    key={beat.id}
                    ref={(el) => {
                      beatRefs.current[bIdx] = el;
                    }}
                    style={{
                      opacity: prefersReduced ? (bIdx === 0 ? 1 : 0) : bIdx === 0 ? 1 : 0,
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
                  </div>
                );
              })}
            </div>
          </EditorialReveal>

          {/* Bottom Bar: 3 Beat Switches + Flowing Luminous "AI 与我" Button */}
          <EditorialReveal
            y={32}
            delay={0.18}
            className="relative z-10 w-full max-w-[1260px] mx-auto px-5 sm:px-8 xl:px-16 flex items-center justify-between gap-6"
          >
            <div className="flex items-center gap-6 text-xs font-mono">
              {beats.map((beat, idx) => (
                <button
                  key={beat.id}
                  ref={(el) => {
                    stepDotRefs.current[idx] = el;
                  }}
                  type="button"
                  onClick={() => jumpToBeat(idx)}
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

              {/* High-Craft Precision Light-Ripple "AI 与我" Button */}
              <div className="relative group">
                {/* Rhythmic precision hairline light wave 1: brisk expansion + clean pause */}
                {!prefersReduced && (
                  <motion.span
                    aria-hidden="true"
                    initial={{ scale: 1, opacity: 0 }}
                    animate={{
                      scale: [1, 1.09, 1.14, 1.14],
                      opacity: [0, 0.78, 0, 0],
                    }}
                    transition={{
                      duration: 3.6,
                      times: [0, 0.2, 0.4, 1],
                      repeat: Infinity,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className="pointer-events-none absolute inset-0 rounded-full border border-white/85 shadow-[0_0_16px_rgba(255,255,255,0.55)]"
                  />
                )}

                {/* Secondary soft pure-white echo wave slightly staggered */}
                {!prefersReduced && (
                  <motion.span
                    aria-hidden="true"
                    initial={{ scale: 1, opacity: 0 }}
                    animate={{
                      scale: [1, 1, 1.16, 1.22, 1.22],
                      opacity: [0, 0, 0.4, 0, 0],
                    }}
                    transition={{
                      duration: 3.6,
                      times: [0, 0.1, 0.28, 0.48, 1],
                      repeat: Infinity,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className="pointer-events-none absolute inset-0 rounded-full border border-white/45"
                  />
                )}

                {/* Subtle core ambient aura */}
                {!prefersReduced && (
                  <motion.span
                    aria-hidden="true"
                    animate={{
                      opacity: [0.22, 0.52, 0.22, 0.22],
                    }}
                    transition={{
                      duration: 3.6,
                      times: [0, 0.16, 0.44, 1],
                      repeat: Infinity,
                      ease: 'easeOut',
                    }}
                    className="pointer-events-none absolute -inset-1 rounded-full bg-white/35 blur-md"
                  />
                )}

                <button
                  type="button"
                  data-cursor="view"
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    onOpenAiPage({ x: rect.left + rect.width * 0.5, y: rect.top + rect.height * 0.5 });
                  }}
                  className="relative overflow-hidden inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full bg-[#FFFFFF] hover:bg-[#F2F2F2] text-[#111111] text-xs sm:text-sm font-semibold tracking-wide shadow-[0_0_24px_rgba(255,255,255,0.35)] hover:shadow-[0_0_40px_rgba(255,255,255,0.85)] transition-all duration-300 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {/* Brisk light sheen synced with the pulse, then rests */}
                  {!prefersReduced && (
                    <motion.span
                      aria-hidden="true"
                      animate={{ x: ['-130%', '240%', '240%'] }}
                      transition={{
                        duration: 3.6,
                        times: [0, 0.36, 1],
                        repeat: Infinity,
                        ease: 'easeInOut',
                      }}
                      className="pointer-events-none absolute inset-y-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-black/15 to-transparent"
                    />
                  )}
                  <span className="relative z-10">{aiData.buttonLabel}</span>
                  <ArrowUpRight className="relative z-10 w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </button>
              </div>
            </div>
          </EditorialReveal>
        </div>
      </div>

      {/* Mobile & Tablet Clean Vertical AI Philosophy View */}
      <div className="lg:hidden relative py-24 px-5 sm:px-8 space-y-12 overflow-hidden">

        <div className="space-y-10">
          {beats.map((beat) => (
            <div key={beat.id} className="space-y-3 border-t border-white/10 pt-6">
              <div className="flex items-center gap-2 font-mono text-xs text-white/85">
                <span>{beat.index}</span>
                <span>·</span>
                <span>{beat.tag}</span>
              </div>
              <p className="text-lg sm:text-xl font-medium leading-[1.6] text-[#FAFAFA]">
                {beat.sentence}
              </p>
            </div>
          ))}
        </div>

        <div className="pt-2 space-y-3">
          <div className="relative inline-block">
            {!prefersReduced && (
              <motion.span
                aria-hidden="true"
                initial={{ scale: 1, opacity: 0 }}
                animate={{
                  scale: [1, 1.09, 1.14, 1.14],
                  opacity: [0, 0.75, 0, 0],
                }}
                transition={{
                  duration: 3.6,
                  times: [0, 0.2, 0.4, 1],
                  repeat: Infinity,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="pointer-events-none absolute inset-0 rounded-full border border-white/75"
              />
            )}
            <button
              type="button"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                onOpenAiPage({ x: rect.left + rect.width * 0.5, y: rect.top + rect.height * 0.5 });
              }}
              className="group relative inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full bg-[#FFFFFF] hover:bg-[#F2F2F2] text-[#111111] text-sm font-semibold shadow-[0_0_24px_rgba(255,255,255,0.4)] transition-all cursor-pointer"
            >
              <FlipHoverText text={aiData.buttonLabel} />
              <ArrowUpRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </button>
          </div>
        </div>
      </div>
    </ParallaxChapter>
  );
}
