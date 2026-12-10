import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion, useScroll } from 'motion/react';
import { ArrowUpRight } from 'lucide-react';
import { getSelectedWorks, useSiteContent } from '../data/siteStore';
import { ProjectVisualMockup } from './ProjectVisualMockup';
import { ParallaxChapter } from './ParallaxChapter';
import { EditorialReveal } from './EditorialReveal';
import { ParallaxTiltCard } from './ParallaxTiltCard';

interface SelectedWorkSectionProps {
  onSelectCase: (code: string) => void;
  onOpenArchive: () => void;
}

export function SelectedWorkSection({
  onSelectCase,
  onOpenArchive,
}: SelectedWorkSectionProps) {
  const { content } = useSiteContent();
  const selectedWorks = useMemo(() => getSelectedWorks(content), [content]);

  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [activeCardIdx, setActiveCardIdx] = useState(0);
  const prefersReduced = useReducedMotion();

  const trackRef = useRef<HTMLDivElement | null>(null);
  const stripRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const maxTravelRef = useRef(760);
  const lastActiveRef = useRef(0);

  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ['start start', 'end end'],
  });

  useEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;

    const measure = () => {
      const travel = Math.max(0, strip.scrollWidth - window.innerWidth);
      maxTravelRef.current = travel;
      const p = prefersReduced ? 0 : scrollYProgress.get();
      strip.style.transform = `translate3d(${-p * travel}px, 0, 0)`;
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(strip);
    window.addEventListener('resize', measure, { passive: true });
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [prefersReduced, scrollYProgress, selectedWorks.length]);

  useEffect(() => {
    const updateScrub = (p: number) => {
      const clamped = Math.max(0, Math.min(1, p));
      if (stripRef.current && !prefersReduced) {
        stripRef.current.style.transform = `translate3d(${
          -clamped * maxTravelRef.current
        }px, 0, 0)`;
      }
      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${Math.max(0.08, clamped)})`;
      }
      const total = Math.max(1, selectedWorks.length);
      const nextIdx = Math.min(total - 1, Math.floor(clamped * (total - 0.01)));
      if (nextIdx !== lastActiveRef.current) {
        lastActiveRef.current = nextIdx;
        setActiveCardIdx(nextIdx);
      }
    };

    updateScrub(scrollYProgress.get());
    return scrollYProgress.on('change', updateScrub);
  }, [prefersReduced, scrollYProgress, selectedWorks.length]);

  const jumpToCard = (idx: number) => {
    const track = trackRef.current;
    if (!track) return;
    const trackTop = track.getBoundingClientRect().top + window.scrollY;
    const scrollable = Math.max(1, track.offsetHeight - window.innerHeight);
    const ratio = idx / Math.max(1, selectedWorks.length - 1);
    const targetTop = Math.round(trackTop + scrollable * ratio);
    window.dispatchEvent(new CustomEvent('portfolio:scrollto', { detail: { top: targetTop } }));
  };

  return (
    <ParallaxChapter
      id="work"
      nextId="philosophy"
      zIndex={3}
      allowInnerSticky
      className="border-t border-[#E5E5E5]/80 bg-[#F4F4F4]"
    >
      {/* Desktop: Clean Side-by-Side Square Cover Card Horizontal Gallery */}
      {!prefersReduced && (
        <div ref={trackRef} className="hidden lg:block relative h-[245svh]">
          <div className="sticky top-0 h-[100svh] w-full overflow-hidden flex flex-col justify-between pt-20 pb-8 xl:pt-24 xl:pb-10">
            {/* Editorial Top Header + 查看更多 CTA */}
            <EditorialReveal
              y={26}
              className="w-full max-w-[1460px] mx-auto px-5 sm:px-10 xl:px-20 flex items-end justify-between gap-6"
            >
              <h2 className="text-[clamp(1.75rem,7.6vw,5.25rem)] font-semibold tracking-tight text-[#111111] leading-[1.08]">
                代表作品
              </h2>

              <button
                type="button"
                onClick={onOpenArchive}
                className="group inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#111111] hover:bg-[#333333] text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 mb-1"
              >
                <span>查看更多</span>
                <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </button>
            </EditorialReveal>

            {/* Side-by-Side Clean Square Cards Stage */}
            <div className="relative flex-1 flex items-center">
              <div
                ref={stripRef}
                style={{
                  paddingLeft: 'max(2rem, calc((100vw - 1260px) / 2 + 4rem))',
                  paddingRight: 'max(2rem, calc((100vw - 1260px) / 2 + 4rem))',
                }}
                className="flex items-start gap-7 xl:gap-9 will-change-transform py-6"
              >
                {selectedWorks.map((cs, idx) => {
                  const isHovered = hoveredIdx === idx;
                  const someoneElseHovered = hoveredIdx !== null && hoveredIdx !== idx;

                  return (
                    <EditorialReveal
                      key={cs.id}
                      y={46}
                      delay={0.05 + idx * 0.075}
                      className="shrink-0"
                    >
                      <div
                        role="button"
                        tabIndex={0}
                        data-cursor="view"
                        onClick={() => onSelectCase(cs.code)}
                        onMouseEnter={() => setHoveredIdx(idx)}
                        onMouseLeave={() => setHoveredIdx(null)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelectCase(cs.code);
                          }
                        }}
                        className={`group relative w-[330px] xl:w-[390px] focus-visible:outline-none transition-opacity duration-300 ${
                          someoneElseHovered ? 'opacity-80' : 'opacity-100'
                        }`}
                      >
                      <motion.div
                        initial={false}
                        animate={{
                          y: isHovered ? -66 : 0,
                          scale: isHovered ? 1.02 : 1,
                        }}
                        transition={{
                          duration: 0.42,
                          ease: [0.16, 1, 0.3, 1],
                        }}
                        className="relative z-20 w-full"
                      >
                        <ParallaxTiltCard
                          maxTilt={5.5}
                          glowTone="dark"
                          glowSize={280}
                          className={`w-full aspect-[4/3] rounded-xl overflow-hidden bg-[#EDEDED] transition-shadow duration-300 ${
                            isHovered
                              ? 'shadow-[0_28px_56px_-14px_rgba(0,0,0,0.24)]'
                              : 'shadow-[0_12px_30px_-14px_rgba(0,0,0,0.1)]'
                          }`}
                        >
                          <div className="w-full h-full transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]">
                            <ProjectVisualMockup
                              slug={cs.visualSlug || cs.code}
                              mode="hero"
                              coverImage={cs.coverSquare || cs.coverBanner}
                              coverAlt={cs.coverAlt}
                            />
                          </div>
                        </ParallaxTiltCard>
                      </motion.div>

                      <div
                        className={`pointer-events-none absolute inset-x-0 top-[calc(100%-48px)] z-10 pr-2 transition-all duration-350 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                          isHovered
                            ? 'opacity-100 translate-y-0'
                            : 'opacity-0 translate-y-3'
                        }`}
                      >
                        <h3 className="text-lg xl:text-xl font-semibold tracking-tight text-[#111111] leading-snug">
                          {cs.title}
                        </h3>
                        <p className="mt-1.5 text-xs xl:text-sm leading-relaxed text-[#595959] line-clamp-2">
                          {cs.summary}
                        </p>
                      </div>
                      </div>
                    </EditorialReveal>
                  );
                })}
              </div>
            </div>

            <EditorialReveal
              y={24}
              delay={0.22}
              className="w-full max-w-[1260px] mx-auto px-5 sm:px-8 xl:px-16 flex items-center justify-between gap-6"
            >
              <div className="flex items-center gap-5">
                <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
                  {selectedWorks.map((cs, idx) => (
                    <button
                      key={cs.id}
                      type="button"
                      onClick={() => jumpToCard(idx)}
                      className={`px-1.5 py-0.5 transition-colors ${
                        activeCardIdx === idx
                          ? 'text-[#111111] font-semibold'
                          : 'text-[#858585] hover:text-[#111111]'
                      }`}
                    >
                      {String(idx + 1).padStart(2, '0')}
                    </button>
                  ))}
                </div>

                <div className="hidden sm:block relative w-32 h-[2px] bg-[#DCDCDC] overflow-hidden rounded-full">
                  <div
                    ref={progressBarRef}
                    style={{ transform: 'scaleX(0.08)' }}
                    className="absolute inset-0 bg-[#111111] origin-left will-change-transform"
                  />
                </div>
              </div>
            </EditorialReveal>
          </div>
        </div>
      )}

      {/* Mobile, Tablet & Reduced-Motion Clean Square Cards Strip */}
      <div
        className={`${
          prefersReduced ? 'block' : 'lg:hidden'
        } py-20 px-5 sm:px-8 space-y-8`}
      >
        <EditorialReveal
          y={18}
          className="max-w-[1260px] mx-auto flex flex-wrap items-end justify-between gap-4"
        >
          <h2 className="text-[clamp(1.75rem,7.6vw,5.25rem)] font-semibold tracking-tight text-[#111111] leading-[1.08]">
            代表作品
          </h2>

          <button
            type="button"
            onClick={onOpenArchive}
            className="group inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#111111] hover:bg-[#333333] text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <span>查看更多</span>
            <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </button>
        </EditorialReveal>

        <div
          className={
            prefersReduced
              ? 'max-w-[1260px] mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7'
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
                prefersReduced ? '' : 'shrink-0 w-[76vw] sm:w-[300px] snap-center'
              }`}
            >
              <div className="relative w-full aspect-[4/3] rounded-xl overflow-hidden bg-[#EDEDED]">
                <div className="w-full h-full transition-transform duration-500 group-hover:scale-105">
                  <ProjectVisualMockup
                    slug={cs.visualSlug || cs.code}
                    mode="hero"
                    coverImage={cs.coverSquare || cs.coverBanner}
                    coverAlt={cs.coverAlt}
                  />
                </div>
              </div>
              <div className="mt-3.5 space-y-1">
                <h3 className="text-lg font-semibold text-[#111111] tracking-tight">
                  {cs.title}
                </h3>
                <p className="text-xs leading-relaxed text-[#595959] line-clamp-2">
                  {cs.summary}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ParallaxChapter>
  );
}
