import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from 'motion/react';
import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import { ArchiveCategory, WorkEntry } from '../types/cms';
import {
  getPublishedWorks,
  getWorkCategories,
  getWorkCategoryList,
  useSiteContent,
} from '../data/siteStore';
import { ProjectVisualMockup } from './ProjectVisualMockup';
import { EditorialReveal } from './EditorialReveal';

interface ArchivePageProps {
  onBack: () => void;
  onSelectCase: (code: string) => void;
  initialScrollY?: number;
  onSaveScrollY?: (y: number) => void;
  filter: ArchiveCategory;
  onFilterChange: (cat: ArchiveCategory) => void;
}

const PREVIEW_WIDTH = 320;
const PREVIEW_HEIGHT = 240;

export function ArchivePage({
  onBack,
  onSelectCase,
  initialScrollY = 0,
  onSaveScrollY,
  filter,
  onFilterChange,
}: ArchivePageProps) {
  const { content } = useSiteContent();
  const publishedWorks = getPublishedWorks(content);
  const archiveTabs = useMemo<ArchiveCategory[]>(
    () => ['all', ...getWorkCategories(content)],
    [content]
  );
  const activeFilter = archiveTabs.includes(filter) ? filter : 'all';

  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const prefersReduced = useReducedMotion();

  const lastClientX = useRef<number | null>(null);
  const resetTimerRef = useRef<number | null>(null);

  const mouseX = useMotionValue(-400);
  const mouseY = useMotionValue(-400);
  const velocityTilt = useMotionValue(0);

  const previewX = useSpring(mouseX, { stiffness: 175, damping: 24, mass: 0.72 });
  const previewY = useSpring(mouseY, { stiffness: 175, damping: 24, mass: 0.72 });
  const smoothTilt = useSpring(velocityTilt, { stiffness: 220, damping: 20 });

  useEffect(() => {
    const targetY = Math.max(0, initialScrollY);
    window.scrollTo({ top: targetY, behavior: 'auto' });
    const raf = requestAnimationFrame(() => {
      window.scrollTo({ top: targetY, behavior: 'auto' });
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [initialScrollY, onBack]);

  const items =
    activeFilter === 'all'
      ? publishedWorks
      : publishedWorks.filter((w) => getWorkCategoryList(w).includes(activeFilter));

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (prefersReduced) return;
    mouseX.set(e.clientX + 28);
    mouseY.set(e.clientY - PREVIEW_HEIGHT * 0.5);

    if (lastClientX.current !== null) {
      const dx = e.clientX - lastClientX.current;
      const clampedTilt = Math.max(-6, Math.min(6, dx * 0.32));
      velocityTilt.set(clampedTilt);

      if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = window.setTimeout(() => {
        velocityTilt.set(0);
      }, 90);
    }
    lastClientX.current = e.clientX;
  };

  const handleMouseLeave = () => {
    setHoveredIdx(null);
    lastClientX.current = null;
    velocityTilt.set(0);
  };

  const handleItemClick = (item: WorkEntry) => {
    onSaveScrollY?.(window.scrollY);
    onSelectCase(item.code);
  };

  return (
    <motion.section
      initial={prefersReduced ? false : { opacity: 0, y: 40, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{
        duration: prefersReduced ? 0.2 : 0.65,
        delay: prefersReduced ? 0 : 0.16,
        ease: [0.16, 1, 0.3, 1],
      }}
      className="min-h-screen bg-[#FAFAFA] text-[#111111] pb-28"
    >
      <header className="sticky top-0 z-40 bg-[#FAFAFA]/92 backdrop-blur-md border-b border-[#E5E5E5]">
        <div className="max-w-[1460px] mx-auto px-5 sm:px-10 xl:px-20 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[#111111] hover:text-[#595959] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>返回首页</span>
          </button>

          <span className="font-mono text-xs text-[#595959] tabular-nums">
            {String(items.length).padStart(2, '0')} / {publishedWorks.length}
          </span>
        </div>
      </header>

      <div className="max-w-[1460px] mx-auto px-5 sm:px-10 xl:px-20 pt-14 sm:pt-16">
        <EditorialReveal
          y={36}
          className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12"
        >
          <h1 className="text-[clamp(1.75rem,7.6vw,5.25rem)] font-semibold tracking-tight text-[#111111] leading-[1.08]">
            我的作品
          </h1>

          <div
            role="tablist"
            aria-label="作品分类筛选"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F2F2F2] border border-[#E5E5E5] self-start"
          >
            {archiveTabs.map((tab) => {
              const active = activeFilter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setHoveredIdx(null);
                    onFilterChange(tab);
                  }}
                  className={`relative px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    active ? 'text-[#111111]' : 'text-[#595959] hover:text-[#111111]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="archive-filter-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 bg-white rounded-lg shadow-xs"
                    />
                  )}
                  <span className="relative z-10">{tab === 'all' ? '全部' : tab}</span>
                </button>
              );
            })}
          </div>
        </EditorialReveal>

        {/* High-Spacing Airy List: All Items Open Full Case Study Detail View */}
        <div
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          className="relative divide-y divide-[#E5E5E5] border-y border-[#E5E5E5]"
        >
          {items.map((item, idx) => {
            const isHovered = hoveredIdx === idx;
            const indexNum = String(idx + 1).padStart(2, '0');

            return (
              <EditorialReveal key={item.id} y={32} delay={Math.min(idx * 0.035, 0.21)}>
                <div
                  role="button"
                  tabIndex={0}
                  data-cursor="view"
                  onClick={() => handleItemClick(item)}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleItemClick(item);
                    }
                  }}
                  className="group relative py-7 sm:py-8 lg:py-6 lg:min-h-[144px] px-2 sm:px-4 flex items-center transition-colors duration-250 hover:bg-white/80 focus-visible:outline-none"
                >
                  <span
                    aria-hidden="true"
                    className={`hidden md:block absolute left-0 top-0 bottom-0 w-[2px] bg-[#111111] origin-top transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                      isHovered ? 'scale-y-100' : 'scale-y-0'
                    }`}
                  />

                  <div className="w-full flex items-center justify-between gap-6">
                    <div className="flex items-center gap-6 sm:gap-9 min-w-0 flex-1">
                      <span
                        className={`font-serif italic text-lg sm:text-xl tabular-nums transition-colors duration-250 shrink-0 ${
                          isHovered ? 'text-[#111111]' : 'text-[#858585]'
                        }`}
                      >
                        {indexNum}
                      </span>

                      <div className="min-w-0 flex-1 flex flex-col justify-center">
                        <h2
                          className={`text-xl sm:text-2xl lg:text-[30px] font-semibold tracking-tight leading-snug text-[#111111] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                            isHovered && !prefersReduced
                              ? 'lg:translate-x-3'
                              : 'translate-x-0'
                          }`}
                        >
                          {item.title}
                        </h2>

                        {item.summary && (
                          <div
                            className={`hidden lg:grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                              isHovered
                                ? 'grid-rows-[1fr] opacity-100'
                                : 'grid-rows-[0fr] opacity-0'
                            }`}
                          >
                            <div className="overflow-hidden">
                              <p
                                className={`pt-2 max-w-[58ch] text-sm leading-relaxed text-[#595959] line-clamp-2 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                                  isHovered && !prefersReduced
                                    ? 'translate-x-3'
                                    : 'translate-x-1'
                                }`}
                              >
                                {item.summary}
                              </p>
                            </div>
                          </div>
                        )}

                        {item.summary && (
                          <p className="mt-1.5 lg:hidden text-xs sm:text-sm leading-relaxed text-[#595959] line-clamp-2">
                            {item.summary}
                          </p>
                        )}

                        {item.capabilities && item.capabilities.length > 0 && (
                          <div className="mt-2 flex md:hidden flex-wrap items-center gap-1.5">
                            {item.capabilities.slice(0, 3).map((cap) => (
                              <span
                                key={cap}
                                className="px-2 py-0.5 rounded border border-[#E5E5E5] bg-white text-[10px] text-[#737373]"
                              >
                                {cap}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      {item.capabilities && item.capabilities.length > 0 && (
                        <div className="hidden md:flex items-center justify-end flex-wrap gap-1.5 max-w-[320px]">
                          {item.capabilities.slice(0, 4).map((cap) => (
                            <span
                              key={cap}
                              className="px-2.5 py-0.5 rounded border border-[#E5E5E5] bg-white text-[11px] text-[#737373] whitespace-nowrap"
                            >
                              {cap}
                            </span>
                          ))}
                        </div>
                      )}

                      <ArrowUpRight
                        className={`w-5 h-5 shrink-0 transition-all duration-300 ${
                          isHovered && !prefersReduced
                            ? 'text-[#111111] translate-x-1 -translate-y-1 opacity-100'
                            : 'text-[#858585] opacity-40 group-hover:opacity-100'
                        }`}
                      />
                    </div>
                  </div>
                </div>
              </EditorialReveal>
            );
          })}
        </div>
      </div>

      {/* 1:1 Square Cursor-Following Thumbnail Preview Filmstrip Portaled to Body */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {hoveredIdx !== null && !prefersReduced && items[hoveredIdx] && (
              <motion.div
                key="archive-filmstrip-viewport"
                aria-hidden="true"
                initial={{ opacity: 0, scale: 0.88 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                style={{
                  x: previewX,
                  y: previewY,
                  rotate: smoothTilt,
                  width: `${PREVIEW_WIDTH}px`,
                  height: `${PREVIEW_HEIGHT}px`,
                }}
                className="hidden lg:block fixed top-0 left-0 z-50 rounded-xl overflow-hidden bg-[#111111] shadow-2xl pointer-events-none"
              >
                <motion.div
                  animate={{ y: `-${hoveredIdx * PREVIEW_HEIGHT}px` }}
                  transition={{ duration: 0.44, ease: [0.16, 1, 0.3, 1] }}
                  className="w-full"
                >
                  {items.map((item, idx) => (
                    <div
                      key={item.id}
                      style={{
                        width: `${PREVIEW_WIDTH}px`,
                        height: `${PREVIEW_HEIGHT}px`,
                      }}
                      className="relative aspect-[4/3]"
                    >
                      <ProjectVisualMockup
                        slug={item.visualSlug || item.code}
                        mode="preview"
                        coverImage={item.coverSquare || item.coverBanner}
                        coverAlt={item.title}
                        indexLabel={String(idx + 1).padStart(2, '0')}
                        titleLabel={item.title}
                      />
                    </div>
                  ))}
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </motion.section>
  );
}
