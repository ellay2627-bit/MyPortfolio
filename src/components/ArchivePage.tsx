import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import { ArrowLeft, ArrowUpRight, LayoutGrid, List } from 'lucide-react';
import { ArchiveCategory, WorkEntry } from '../types/cms';
import {
  getPublishedWorks,
  getWorkCategories,
  getWorkCategoryList,
  useSiteContent,
} from '../data/siteStore';
import { ParallaxTiltCard } from './ParallaxTiltCard';
import { ProjectVisualMockup } from './ProjectVisualMockup';
import { FlipHoverText } from './Navbar';

type ArchiveViewMode = 'grid' | 'list';

interface ArchivePageProps {
  onBack: () => void;
  onSelectCase: (code: string) => void;
  initialScrollY?: number;
  onSaveScrollY?: (y: number) => void;
  filter: ArchiveCategory;
  onFilterChange: (cat: ArchiveCategory) => void;
  skipEnterAnimation?: boolean;
}

const PREVIEW_WIDTH = 320;
const PREVIEW_HEIGHT = 240;
const VIEW_MODE_KEY = 'ellay:archive-view-mode';
const STICKY_TRIGGER_Y = 108;

function readInitialViewMode(): ArchiveViewMode {
  if (typeof window === 'undefined') return 'grid';
  try {
    const saved = window.sessionStorage.getItem(VIEW_MODE_KEY);
    if (saved === 'list' || saved === 'grid') return saved;
  } catch {
    // ignore storage errors
  }
  return 'grid';
}

function dispatchSmoothScroll(top: number) {
  window.dispatchEvent(new CustomEvent('portfolio:scrollto', { detail: { top } }));
}

/**
 * Scroll-linked enter & exit wrapper measured on a stationary outer container
 * so transforms never feedback into scroll measurements and items never stay stuck invisible.
 */
function ScrollMotionItem({
  children,
  index,
  prefersReduced,
  skipEnterAnimation = false,
}: {
  children: React.ReactNode;
  index: number;
  prefersReduced: boolean | null;
  skipEnterAnimation?: boolean;
}) {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: outerRef,
    offset: ['start end', 'end start'],
  });

  const y = useTransform(scrollYProgress, [0, 0.28, 0.76, 1], [56, 0, 0, -34]);
  const scale = useTransform(scrollYProgress, [0, 0.28, 0.76, 1], [0.93, 1, 1, 0.95]);
  const opacity = useTransform(scrollYProgress, [0, 0.22, 0.8, 1], [0.14, 1, 1, 0.32]);

  return (
    <div ref={outerRef} className="relative">
      <motion.div
        style={prefersReduced ? undefined : { y, scale, opacity }}
        className="will-change-[transform,opacity]"
      >
        <motion.div
          initial={prefersReduced || skipEnterAnimation ? false : { opacity: 0, y: 28, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{
            duration: prefersReduced || skipEnterAnimation ? 0.12 : 0.42,
            delay: prefersReduced || skipEnterAnimation ? 0 : Math.min(index * 0.045, 0.28),
            ease: [0.16, 1, 0.3, 1],
          }}
        >
          {children}
        </motion.div>
      </motion.div>
    </div>
  );
}

/**
 * Pure-pill category tab strip shared between hero header and morphed sticky toolbar.
 */
function CategoryFilterTabs({
  tabs,
  activeFilter,
  layoutId,
  compact = false,
  onChange,
}: {
  tabs: ArchiveCategory[];
  activeFilter: ArchiveCategory;
  layoutId: string;
  compact?: boolean;
  onChange: (cat: ArchiveCategory) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="作品分类筛选"
      className={`inline-flex items-center gap-1 ${
        compact
          ? 'flex-nowrap overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden max-w-full py-0.5'
          : 'flex-wrap'
      }`}
    >
      {tabs.map((tab) => {
        const active = activeFilter === tab;
        const label = tab === 'all' ? '全部' : tab;
        return (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab)}
            className={`group relative ${
              compact ? 'px-3 py-1 text-[11px]' : 'px-4 py-1.5 text-xs'
            } font-medium rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              active ? 'text-[#111111]' : 'text-[#737373] hover:text-[#111111]'
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                className="absolute inset-0 bg-white border border-[#E5E5E5] rounded-full"
              />
            )}
            <span className="relative z-10 inline-flex items-center">
              <FlipHoverText text={label} />
            </span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Grid View Card (Zero Layout Reflow):
 * - Fixed reserved footer slot so hovering NEVER shifts neighboring or lower rows.
 * - Both the 4:3 ParallaxTiltCard cover and title/subtitle lockup glide upward together cleanly.
 */
function ArchiveGridCard({
  item,
  index,
  prefersReduced,
  skipEnterAnimation = false,
  onClick,
}: {
  item: WorkEntry;
  index: number;
  prefersReduced: boolean | null;
  skipEnterAnimation?: boolean;
  onClick: () => void;
}) {
  const [active, setActive] = useState(false);

  return (
    <ScrollMotionItem index={index} prefersReduced={prefersReduced} skipEnterAnimation={skipEnterAnimation}>
      <div
        role="button"
        tabIndex={0}
        data-cursor="view"
        onClick={onClick}
        onMouseEnter={() => setActive(true)}
        onMouseLeave={() => setActive(false)}
        onFocus={() => setActive(true)}
        onBlur={() => setActive(false)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onClick();
          }
        }}
        className="group relative w-full cursor-pointer rounded-[12px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111] focus-visible:ring-offset-4 focus-visible:ring-offset-[#FCFCFC]"
      >
        {/* Unified lift wrapper: cover + title + subtitle shift upward together with ZERO height change */}
        <motion.div
          initial={false}
          animate={
            prefersReduced
              ? undefined
              : {
                  y: active ? -10 : 0,
                }
          }
          transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full will-change-transform"
        >
          <ParallaxTiltCard
            maxTilt={5.2}
            glowTone="dark"
            glowSize={260}
            disabled={Boolean(prefersReduced)}
            className={`w-full aspect-[4/3] rounded-[10px] overflow-hidden bg-[#E5E5E5] transition-shadow duration-300 ${
              active
                ? 'shadow-[0_26px_52px_-16px_rgba(0,0,0,0.24)]'
                : 'shadow-[0_12px_28px_-14px_rgba(0,0,0,0.12)]'
            }`}
          >
            <div className="w-full h-full transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]">
              <ProjectVisualMockup
                slug={item.visualSlug || item.code}
                mode="hero"
                coverImage={item.coverSquare || item.coverBanner}
                coverAlt={item.coverAlt || item.title}
              />
            </div>
          </ParallaxTiltCard>

          {/* Fixed-height text slot guarantees cards below NEVER jump on hover */}
          <div className="pt-3 h-[78px] sm:h-[80px] pr-1 flex flex-col justify-start overflow-hidden">
            <h2 className="text-base sm:text-[17px] font-semibold tracking-tight text-[#111111] leading-[1.28] overflow-hidden whitespace-nowrap">
              <FlipHoverText text={item.title} />
            </h2>

            {item.summary && (
              <div
                className={`mt-1 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  active
                    ? 'opacity-100 translate-y-0'
                    : 'opacity-100 translate-y-0 lg:opacity-0 lg:translate-y-1.5'
                }`}
              >
                {/* Keep line-clamp-2 on its own element (never combined with lg:block) so "..." always renders cleanly */}
                <p className="text-[12.5px] sm:text-[13px] font-light leading-[1.45] text-[#737373] line-clamp-2">
                  {item.summary}
                </p>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </ScrollMotionItem>
  );
}

export function ArchivePage({
  onBack,
  onSelectCase,
  initialScrollY = 0,
  onSaveScrollY,
  filter,
  onFilterChange,
  skipEnterAnimation = false,
}: ArchivePageProps) {
  const { content } = useSiteContent();
  const publishedWorks = getPublishedWorks(content);
  const archiveTabs = useMemo<ArchiveCategory[]>(
    () => ['all', ...getWorkCategories(content)],
    [content]
  );
  const activeFilter = archiveTabs.includes(filter) ? filter : 'all';

  const [viewMode, setViewMode] = useState<ArchiveViewMode>(readInitialViewMode);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [isScrolled, setIsScrolled] = useState(false);
  const prefersReduced = useReducedMotion();

  const heroHeaderRef = useRef<HTMLDivElement | null>(null);
  const lastClientX = useRef<number | null>(null);
  const resetTimerRef = useRef<number | null>(null);

  const mouseX = useMotionValue(-400);
  const mouseY = useMotionValue(-400);
  const velocityTilt = useMotionValue(0);

  const previewX = useSpring(mouseX, { stiffness: 175, damping: 24, mass: 0.72 });
  const previewY = useSpring(mouseY, { stiffness: 175, damping: 24, mass: 0.72 });
  const smoothTilt = useSpring(velocityTilt, { stiffness: 220, damping: 20 });

  // Direct scroll-coupled hero header fade/tuck (NO lagging spring so it NEVER fights the sticky bar)
  const { scrollY } = useScroll();
  const heroTitleY = useTransform(scrollY, [0, STICKY_TRIGGER_Y], [0, -18]);
  const heroTitleOpacity = useTransform(scrollY, [0, 82], [1, 0]);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(VIEW_MODE_KEY, viewMode);
    } catch {
      // ignore storage errors
    }
  }, [viewMode]);

  useLayoutEffect(() => {
    const targetY = Math.max(0, initialScrollY);
    try {
      window.scrollTo({ top: targetY, behavior: 'instant' as ScrollBehavior });
    } catch {
      window.scrollTo(0, targetY);
    }
    const raf = requestAnimationFrame(() => {
      try {
        window.scrollTo({ top: targetY, behavior: 'instant' as ScrollBehavior });
      } catch {
        window.scrollTo(0, targetY);
      }
      window.dispatchEvent(new Event('resize'));
    });
    return () => cancelAnimationFrame(raf);
  }, [initialScrollY]);

  useEffect(() => {
    const onScroll = () => {
      setIsScrolled(window.scrollY >= STICKY_TRIGGER_Y);
    };
    onScroll();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onBack();
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onBack]);

  const items = useMemo(
    () =>
      activeFilter === 'all'
        ? publishedWorks
        : publishedWorks.filter((w) => getWorkCategoryList(w).includes(activeFilter)),
    [activeFilter, publishedWorks]
  );

  // Sync Lenis scroll bounds after tab/view changes so heights stay exact
  useEffect(() => {
    const t = window.setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
    }, 280);
    return () => window.clearTimeout(t);
  }, [activeFilter, viewMode, items.length]);

  const handleFilterSelect = (tab: ArchiveCategory) => {
    if (tab === activeFilter) return;
    setHoveredIdx(null);
    const nextItemsCount =
      tab === 'all'
        ? publishedWorks.length
        : publishedWorks.filter((w) => getWorkCategoryList(w).includes(tab)).length;

    const currentlyScrolled = window.scrollY >= STICKY_TRIGGER_Y;
    onFilterChange(tab);

    if (currentlyScrolled) {
      // Short result sets smoothly reset to full top; taller sets anchor cleanly right below the sticky bar
      // so the sticky header stays rock-solid with zero ghosted title peeking!
      const isShortList =
        viewMode === 'grid' ? nextItemsCount <= 3 : nextItemsCount <= 4;
      const targetTop = isShortList
        ? 0
        : Math.max(STICKY_TRIGGER_Y + 8, (heroHeaderRef.current?.offsetHeight ?? 140) + 56);
      if (prefersReduced) {
        window.scrollTo({ top: targetTop, behavior: 'auto' });
      } else {
        dispatchSmoothScroll(targetTop);
      }
    }
  };

  const handleViewChange = (next: ArchiveViewMode) => {
    if (next === viewMode) return;
    setHoveredIdx(null);
    setViewMode(next);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (prefersReduced || viewMode !== 'list') return;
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

  const viewToggle = (
    <div
      role="group"
      aria-label="视图切换"
      className="inline-flex items-center gap-0.5 rounded-full border border-[#E5E5E5] bg-[#F5F5F5]/75 p-0.5 shrink-0"
    >
      <button
        type="button"
        aria-pressed={viewMode === 'grid'}
        aria-label="宫格视图"
        title="宫格视图"
        onClick={() => handleViewChange('grid')}
        className={`relative inline-flex items-center justify-center w-8 h-7 rounded-full transition-colors cursor-pointer ${
          viewMode === 'grid'
            ? 'text-[#111111]'
            : 'text-[#858585] hover:text-[#111111]'
        }`}
      >
        {viewMode === 'grid' && (
          <motion.span
            layoutId="archive-view-pill"
            transition={{ type: 'spring', stiffness: 460, damping: 34 }}
            className="absolute inset-0 rounded-full bg-white border border-[#E5E5E5]"
          />
        )}
        <LayoutGrid className="relative z-10 w-3.5 h-3.5" />
      </button>

      <button
        type="button"
        aria-pressed={viewMode === 'list'}
        aria-label="列表视图"
        title="列表视图"
        onClick={() => handleViewChange('list')}
        className={`relative inline-flex items-center justify-center w-8 h-7 rounded-full transition-colors cursor-pointer ${
          viewMode === 'list'
            ? 'text-[#111111]'
            : 'text-[#858585] hover:text-[#111111]'
        }`}
      >
        {viewMode === 'list' && (
          <motion.span
            layoutId="archive-view-pill"
            transition={{ type: 'spring', stiffness: 460, damping: 34 }}
            className="absolute inset-0 rounded-full bg-white border border-[#E5E5E5]"
          />
        )}
        <List className="relative z-10 w-3.5 h-3.5" />
      </button>
    </div>
  );

  return (
    <motion.section
      initial={prefersReduced || skipEnterAnimation ? false : { opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: prefersReduced || skipEnterAnimation ? 0.12 : 0.36,
        ease: [0.16, 1, 0.3, 1],
      }}
      className="min-h-screen bg-[#FCFCFC] text-[#111111] pb-32"
    >
      {/* Dynamic Sticky Morphing Header: Back + Compact Title + Tabs + View Switch */}
      <header
        className={`sticky top-0 z-40 transition-colors duration-250 border-b ${
          isScrolled
            ? 'bg-[#FCFCFC]/95 backdrop-blur-md border-[#E6E6E6]'
            : 'bg-[#FCFCFC]/90 backdrop-blur-sm border-[#EFEFEF]'
        }`}
      >
        <div className="w-full max-w-[2560px] mx-auto px-5 sm:px-10 lg:px-16 xl:px-[88px] h-16 flex items-center justify-between gap-4">
          {/* Left: Back + Compact "我的作品" */}
          <div className="flex items-center gap-3 min-w-0 shrink-0">
            <button
              type="button"
              onClick={onBack}
              className="group inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[#111111] hover:text-[#595959] transition-colors whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 shrink-0 transition-transform duration-200 group-hover:-translate-x-0.5" />
              <FlipHoverText text={isScrolled ? '返回' : '返回首页'} />
            </button>

            <div
              className={`hidden sm:flex items-center gap-3 min-w-0 transition-all duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                isScrolled
                  ? 'opacity-100 translate-x-0 pointer-events-auto'
                  : 'opacity-0 -translate-x-2 pointer-events-none'
              }`}
            >
              <span className="h-3.5 w-px bg-[#D8D8D8]" aria-hidden="true" />
              <span className="text-sm font-semibold tracking-tight text-[#111111] whitespace-nowrap">
                我的作品
              </span>
            </div>
          </div>

          {/* Center (Desktop): Filter Tabs fade smoothly into sticky bar */}
          <div
            className={`hidden lg:flex flex-1 justify-center min-w-0 px-2 transition-all duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              isScrolled
                ? 'opacity-100 translate-y-0 pointer-events-auto'
                : 'opacity-0 translate-y-1.5 pointer-events-none'
            }`}
          >
            <CategoryFilterTabs
              tabs={archiveTabs}
              activeFilter={activeFilter}
              layoutId="archive-filter-pill-sticky"
              compact
              onChange={handleFilterSelect}
            />
          </div>

          {/* Right: Dual View Switcher + Count */}
          <div className="flex items-center gap-3 shrink-0">
            {viewToggle}
            <span className="hidden sm:inline font-mono text-xs text-[#595959] tabular-nums">
              {String(items.length).padStart(2, '0')} / {publishedWorks.length}
            </span>
          </div>
        </div>

        {/* Tablet / Mobile Secondary Sticky Tab Strip */}
        <div
          className={`lg:hidden grid transition-[grid-template-rows,opacity] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] border-t ${
            isScrolled
              ? 'grid-rows-[1fr] opacity-100 border-[#EFEFEF]'
              : 'grid-rows-[0fr] opacity-0 border-transparent pointer-events-none'
          }`}
        >
          <div className="overflow-hidden">
            <div className="w-full max-w-[2560px] mx-auto px-5 sm:px-10 py-2">
              <CategoryFilterTabs
                tabs={archiveTabs}
                activeFilter={activeFilter}
                layoutId="archive-filter-pill-sticky-m"
                compact
                onChange={handleFilterSelect}
              />
            </div>
          </div>
        </div>
      </header>

      <div className="w-full max-w-[2560px] mx-auto px-5 sm:px-10 lg:px-16 xl:px-[88px] pt-12 sm:pt-14">
        {/* Scroll-Coupled Editorial Hero Header (fully faded BEFORE sticky trigger — zero ghost overlap) */}
        <div ref={heroHeaderRef} className="overflow-hidden mb-10 sm:mb-12">
          <motion.div
            style={
              prefersReduced
                ? undefined
                : {
                    y: heroTitleY,
                    opacity: heroTitleOpacity,
                  }
            }
            className={`flex flex-col md:flex-row md:items-end justify-between gap-6 will-change-[transform,opacity] ${
              isScrolled ? 'pointer-events-none' : 'pointer-events-auto'
            }`}
          >
            <h1 className="text-[clamp(1.9rem,7.2vw,5.15rem)] font-semibold tracking-tight text-[#111111] leading-[1.06]">
              我的作品
            </h1>

            <div className="self-start md:self-end md:pb-1.5">
              <CategoryFilterTabs
                tabs={archiveTabs}
                activeFilter={activeFilter}
                layoutId="archive-filter-pill-hero"
                onChange={handleFilterSelect}
              />
            </div>
          </motion.div>
        </div>

        {/* Dual View Content: Crisp Enter & Exit on both View Toggle and Filter Change */}
        <AnimatePresence mode="wait">
          {viewMode === 'grid' ? (
            <motion.div
              key={`grid-${activeFilter}`}
              initial={prefersReduced || skipEnterAnimation ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={
                prefersReduced
                  ? { opacity: 0, transition: { duration: 0.12 } }
                  : { opacity: 0, y: -18, transition: { duration: 0.18, ease: [0.4, 0, 1, 1] } }
              }
              transition={{ duration: prefersReduced || skipEnterAnimation ? 0.12 : 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-7 xl:gap-x-9 gap-y-4 sm:gap-y-5 xl:gap-y-6 items-start"
            >
              {items.map((item, idx) => (
                <ArchiveGridCard
                  key={item.id}
                  item={item}
                  index={idx}
                  prefersReduced={prefersReduced}
                  skipEnterAnimation={skipEnterAnimation}
                  onClick={() => handleItemClick(item)}
                />
              ))}
            </motion.div>
          ) : (
            <motion.div
              key={`list-${activeFilter}`}
              initial={prefersReduced || skipEnterAnimation ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={
                prefersReduced
                  ? { opacity: 0, transition: { duration: 0.12 } }
                  : { opacity: 0, y: -18, transition: { duration: 0.18, ease: [0.4, 0, 1, 1] } }
              }
              transition={{ duration: prefersReduced || skipEnterAnimation ? 0.12 : 0.28, ease: [0.16, 1, 0.3, 1] }}
              onMouseMove={handleMouseMove}
              onMouseLeave={handleMouseLeave}
              className="relative divide-y divide-[#E5E5E5] border-y border-[#E5E5E5]"
            >
              {items.map((item, idx) => {
                const isHovered = hoveredIdx === idx;
                const indexNum = String(idx + 1).padStart(2, '0');

                return (
                  <ScrollMotionItem key={item.id} index={idx} prefersReduced={prefersReduced} skipEnterAnimation={skipEnterAnimation}>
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
                      className="group relative py-7 sm:py-8 lg:py-6 lg:min-h-[144px] px-2 sm:px-4 flex items-center transition-colors duration-250 hover:bg-white/80 focus-visible:outline-none focus-visible:bg-white/90"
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
                              <div className="mt-2 flex md:hidden flex-wrap items-center gap-x-2.5 gap-y-1">
                                {item.capabilities.slice(0, 3).map((cap) => (
                                  <span
                                    key={cap}
                                    className="text-[11px] text-[#858585]"
                                  >
                                    {cap}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-5 shrink-0">
                          {item.capabilities && item.capabilities.length > 0 && (
                            <div className="hidden md:flex items-center justify-end flex-wrap gap-x-3 gap-y-1 max-w-[340px]">
                              {item.capabilities.slice(0, 4).map((cap) => (
                                <span
                                  key={cap}
                                  className="text-xs text-[#858585] whitespace-nowrap"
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
                  </ScrollMotionItem>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>

        {items.length === 0 && (
          <div className="py-24 text-center text-sm text-[#858585]">
            当前分类下暂无已发布作品
          </div>
        )}
      </div>

      {/* 4:3 Cursor-Following Thumbnail Preview Filmstrip Portaled to Body (List View Only) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {viewMode === 'list' &&
              hoveredIdx !== null &&
              !prefersReduced &&
              items[hoveredIdx] && (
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
