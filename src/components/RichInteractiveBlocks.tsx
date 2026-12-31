import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUp,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Maximize2,
  Minimize2,
  Monitor,
  RotateCcw,
  Smartphone,
  X,
  ZoomIn,
} from 'lucide-react';
import { resolveAssetSrc, usePendingAssetsMap } from '../data/siteStore';
import { SkeletonShimmer, SmartImage } from './SmartImage';
import { getBlurPlaceholder } from '../utils/lqip';

// ============================================================================
// 1. REALISTIC 3D FLIPBOOK BLOCK (INLINE + FULL-BOOK FULLSCREEN)
// ============================================================================

export interface FlipbookPageItem {
  src: string;
  label?: string;
}

interface FlipbookBlockViewProps {
  title?: string;
  caption?: string;
  pageAspect?: 'auto' | '4/3' | '3/4' | '1/1';
  pages: FlipbookPageItem[];
  onOpenLightbox?: (src: string, alt?: string) => void;
}

function easeOutCubic(t: number) {
  return 1 - Math.pow(1 - t, 3);
}

function computeSpreadDims(maxSpreadWidth: number, maxBookHeight: number, pageRatio: number) {
  const safeMaxW = Math.max(240, maxSpreadWidth);
  const safeMaxH = Math.max(200, maxBookHeight);
  let pageWidth = Math.floor(safeMaxW / 2);
  let pageHeight = Math.round(pageWidth / pageRatio);
  if (pageHeight > safeMaxH) {
    pageHeight = safeMaxH;
    pageWidth = Math.round(pageHeight * pageRatio);
  }
  return {
    pageWidth,
    pageHeight,
    spreadWidth: pageWidth * 2,
  };
}

export function FlipbookBlockView({
  title,
  caption,
  pageAspect = 'auto',
  pages,
  onOpenLightbox,
}: FlipbookBlockViewProps) {
  const pendingAssets = usePendingAssetsMap();
  const resolvedPages = useMemo(
    () =>
      (pages || [])
        .map((p) => ({
          ...p,
          resolvedSrc: resolveAssetSrc(p.src, pendingAssets),
        }))
        .filter((p) => Boolean(p.resolvedSrc)),
    [pages, pendingAssets]
  );

  const totalPages = resolvedPages.length;
  // Each physical sheet (leaf) holds a front page (even idx: 0,2,4...) and back page (odd idx: 1,3,5...)
  // Position 0 = Closed Front Cover; position 1..numSheets-1 = open spread;
  // When totalPages is even, position = numSheets displays Closed Back Cover.
  const numSheets = Math.max(1, Math.ceil(totalPages / 2));

  // visualPos is continuous in [0, numSheets]: integer = resting, fractional = turning sheet
  const [turnedSheets, setTurnedSheets] = useState(0);
  const [visualPos, setVisualPos] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [detectedRatio, setDetectedRatio] = useState<number>(4 / 3);
  const [stageWidth, setStageWidth] = useState(960);
  const [viewportSize, setViewportSize] = useState(() =>
    typeof window !== 'undefined'
      ? { width: window.innerWidth, height: window.innerHeight }
      : { width: 1280, height: 800 }
  );

  const stageRef = useRef<HTMLDivElement | null>(null);
  const inlineBookRef = useRef<HTMLDivElement | null>(null);
  const fsBookRef = useRef<HTMLDivElement | null>(null);
  const animRafRef = useRef<number | null>(null);
  const visualPosRef = useRef(0);
  visualPosRef.current = visualPos;

  const dragMetaRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startTime: number;
    moved: boolean;
    dir: 'next' | 'prev';
    baseTurned: number;
    pageWidth: number;
  } | null>(null);

  // Preload active spread + adjacent pages instead of flooding slow broadband with all pages at once
  useEffect(() => {
    let cancelled = false;
    const startIdx = Math.max(0, (turnedSheets - 1) * 2);
    const endIdx = Math.min(resolvedPages.length - 1, (turnedSheets + 2) * 2 + 1);
    for (let idx = startIdx; idx <= endIdx; idx += 1) {
      const p = resolvedPages[idx];
      if (!p) continue;
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.onload = () => {
        if (!cancelled && idx === 0 && img.naturalHeight > 0) {
          setDetectedRatio(img.naturalWidth / img.naturalHeight);
        }
        img.decode?.().catch(() => {});
      };
      img.src = p.resolvedSrc;
    }
    return () => {
      cancelled = true;
    };
  }, [resolvedPages, turnedSheets]);

  // Measure outer stage width & viewport height cleanly for optimal responsive book sizing
  useEffect(() => {
    const el = stageRef.current;
    const updateStage = () => {
      if (el && el.clientWidth > 0) setStageWidth(el.clientWidth);
      setViewportSize({
        width: window.innerWidth || 1280,
        height: window.innerHeight || 800,
      });
    };
    updateStage();
    let ro: ResizeObserver | null = null;
    if (el && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateStage);
      ro.observe(el);
    }
    window.addEventListener('resize', updateStage);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', updateStage);
    };
  }, []);

  // Clamp if pages changed in editor
  useEffect(() => {
    if (turnedSheets > numSheets) {
      setTurnedSheets(0);
      setVisualPos(0);
    }
  }, [numSheets, turnedSheets]);

  useEffect(() => {
    return () => {
      if (animRafRef.current !== null) cancelAnimationFrame(animRafRef.current);
    };
  }, []);

  const targetPageRatio = useMemo(() => {
    if (pageAspect === '4/3') return 4 / 3;
    if (pageAspect === '3/4') return 3 / 4;
    if (pageAspect === '1/1') return 1;
    return Math.max(0.55, Math.min(1.9, detectedRatio || 4 / 3));
  }, [pageAspect, detectedRatio]);

  // Proportional responsive dimensions for Inline Stage
  const inlineDims = useMemo(() => {
    const horizontalPad = stageWidth < 640 ? 24 : 68;
    const maxSpreadW = Math.max(260, stageWidth - horizontalPad);
    const maxBookH =
      stageWidth < 640
        ? Math.min(420, Math.round(viewportSize.height * 0.56))
        : Math.min(620, Math.round(viewportSize.height * 0.66));
    return computeSpreadDims(maxSpreadW, maxBookH, targetPageRatio);
  }, [stageWidth, viewportSize.height, targetPageRatio]);

  // Proportional responsive dimensions for Full-Book Fullscreen Theater
  const fsDims = useMemo(() => {
    const padX = viewportSize.width < 640 ? 28 : 112;
    const padY = viewportSize.width < 640 ? 160 : 184;
    return computeSpreadDims(
      viewportSize.width - padX,
      viewportSize.height - padY,
      targetPageRatio
    );
  }, [viewportSize.width, viewportSize.height, targetPageRatio]);

  const animateToSheet = useCallback(
    (nextSheet: number, durationMs = 460) => {
      const clampedTarget = Math.max(0, Math.min(numSheets, nextSheet));
      if (animRafRef.current !== null) cancelAnimationFrame(animRafRef.current);
      const startPos = visualPosRef.current;
      const delta = clampedTarget - startPos;
      if (Math.abs(delta) < 0.002) {
        setVisualPos(clampedTarget);
        setTurnedSheets(clampedTarget);
        return;
      }
      setTurnedSheets(clampedTarget);
      const startTime = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - startTime) / durationMs);
        const eased = easeOutCubic(t);
        setVisualPos(startPos + delta * eased);
        if (t < 1) {
          animRafRef.current = requestAnimationFrame(tick);
        } else {
          animRafRef.current = null;
          setVisualPos(clampedTarget);
        }
      };
      animRafRef.current = requestAnimationFrame(tick);
    },
    [numSheets]
  );

  const handlePrev = useCallback(() => {
    animateToSheet(turnedSheets - 1);
  }, [animateToSheet, turnedSheets]);

  const handleNext = useCallback(() => {
    animateToSheet(turnedSheets + 1);
  }, [animateToSheet, turnedSheets]);

  const handleResetCover = useCallback(() => {
    animateToSheet(0, 520);
  }, [animateToSheet]);

  // Keyboard navigation + body scroll lock when Fullscreen Book Mode is active
  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      // Allow top-most ImageViewerModal to handle Escape first if open
      if (e.key === 'Escape') {
        if (document.querySelector('[data-image-viewer="true"]')) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        setIsFullscreen(false);
      } else if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        animateToSheet(turnedSheets + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        animateToSheet(turnedSheets - 1);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey, true);
    };
  }, [isFullscreen, turnedSheets, animateToSheet]);

  const handlePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    activePageWidth: number
  ) => {
    if (totalPages === 0 || e.button !== 0) return;
    if (animRafRef.current !== null) {
      cancelAnimationFrame(animRafRef.current);
      animRafRef.current = null;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const relX = e.clientX - rect.left;
    const clickedRightHalf = relX >= rect.width / 2;

    const currentTurned = Math.round(visualPosRef.current);
    const isClosedFront = currentTurned === 0;
    const isClosedBack = totalPages % 2 === 0 && currentTurned === numSheets;

    let dir: 'next' | 'prev';
    if (isClosedFront) {
      dir = 'next';
    } else if (isClosedBack) {
      dir = 'prev';
    } else if (clickedRightHalf) {
      if (currentTurned >= numSheets) return;
      dir = 'next';
    } else {
      if (currentTurned <= 0) return;
      dir = 'prev';
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragMetaRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startTime: performance.now(),
      moved: false,
      dir,
      baseTurned: currentTurned,
      pageWidth: activePageWidth,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const meta = dragMetaRef.current;
    if (!meta || !meta.active) return;
    const dx = e.clientX - meta.startX;
    if (Math.abs(dx) > 5) meta.moved = true;

    const dragSpan = Math.max(120, meta.pageWidth * 1.05);
    if (meta.dir === 'next') {
      const progress = Math.max(0, Math.min(1, -dx / dragSpan));
      setVisualPos(meta.baseTurned + progress);
    } else {
      const progress = Math.max(0, Math.min(1, dx / dragSpan));
      setVisualPos(meta.baseTurned - progress);
    }
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const meta = dragMetaRef.current;
    if (!meta || !meta.active) return;
    dragMetaRef.current = null;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(meta.pointerId);
    } catch {
      // ignore
    }

    const dx = e.clientX - meta.startX;
    const elapsed = Math.max(16, performance.now() - meta.startTime);
    const velocity = Math.abs(dx) / elapsed;

    if (!meta.moved) {
      animateToSheet(meta.dir === 'next' ? meta.baseTurned + 1 : meta.baseTurned - 1);
      return;
    }

    const offset = visualPosRef.current - meta.baseTurned;
    if (meta.dir === 'next') {
      const shouldCommit = offset > 0.24 || (dx < -24 && velocity > 0.35);
      animateToSheet(shouldCommit ? meta.baseTurned + 1 : meta.baseTurned, 340);
    } else {
      const shouldCommit = -offset > 0.24 || (dx > 24 && velocity > 0.35);
      animateToSheet(shouldCommit ? meta.baseTurned - 1 : meta.baseTurned, 340);
    }
  };

  if (totalPages === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[#D4D4D4] bg-[#F4F4F4] py-14 px-6 text-center text-xs text-[#737373]">
        暂未配置翻页书单页图片，请在后台按 1P、2P、3P 顺序上传画册页面。
      </div>
    );
  }

  let shiftPct = 0;
  if (visualPos < 1) {
    shiftPct = -25 * (1 - visualPos);
  } else if (totalPages % 2 === 0 && visualPos > numSheets - 1) {
    shiftPct = 25 * (visualPos - (numSheets - 1));
  }

  const floorIdx = Math.floor(visualPos);
  const frac = visualPos - floorIdx;
  const isSettled = frac < 0.002 || frac > 0.998;
  const settledSheet = Math.round(visualPos);

  const isAtCover = isSettled && settledSheet === 0;
  const isAtBackCover = totalPages % 2 === 0 && isSettled && settledSheet === numSheets;
  const leftPageNum = isAtCover ? null : isAtBackCover ? totalPages : turnedSheets * 2;
  const rightPageNum = isAtCover
    ? 1
    : isAtBackCover
    ? null
    : turnedSheets * 2 + 1 <= totalPages
    ? turnedSheets * 2 + 1
    : null;

  const statusText =
    turnedSheets === 0
      ? `封面 (1P / 共 ${totalPages}P)`
      : totalPages % 2 === 0 && turnedSheets === numSheets
      ? `封底 (${totalPages}P / 共 ${totalPages}P)`
      : rightPageNum
      ? `P${leftPageNum} – P${rightPageNum} · 共 ${totalPages}P`
      : `P${leftPageNum} · 共 ${totalPages}P`;

  const currentZoomTarget =
    turnedSheets === 0
      ? resolvedPages[0]
      : totalPages % 2 === 0 && turnedSheets === numSheets
      ? resolvedPages[totalPages - 1]
      : resolvedPages[turnedSheets * 2] || resolvedPages[turnedSheets * 2 - 1];

  const remainingRightSheets = Math.max(0, Math.min(6, numSheets - Math.ceil(visualPos)));
  const remainingLeftSheets = Math.max(0, Math.min(6, Math.floor(visualPos)));

  const renderBookSurface = (
    refObj: React.RefObject<HTMLDivElement | null>,
    dims: { spreadWidth: number; pageWidth: number; pageHeight: number },
    inFullscreen: boolean
  ) => (
    <div
      className="mx-auto flex items-center justify-center"
      style={{ width: `${dims.spreadWidth}px`, maxWidth: '100%', height: `${dims.pageHeight}px` }}
    >
      <div
        ref={refObj}
        data-cursor-prominent="true"
        onPointerDown={(e) => handlePointerDown(e, dims.pageWidth)}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        role="region"
        aria-label={title || '可翻页画册预览'}
        style={{
          width: `${dims.spreadWidth}px`,
          height: `${dims.pageHeight}px`,
          transform: `translateX(${shiftPct}%)`,
          perspective: inFullscreen ? '3200px' : '2400px',
          transformStyle: 'preserve-3d',
        }}
        className={`relative touch-pan-y ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
      >
        {/* Ambient Drop Shadow Beneath Closed or Open Book */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute top-0 bottom-0 rounded-[4px] ${
            inFullscreen
              ? 'shadow-[0_32px_80px_-16px_rgba(0,0,0,0.72)]'
              : 'shadow-[0_22px_46px_-14px_rgba(0,0,0,0.3)]'
          }`}
          style={{
            left: visualPos < 0.02 ? '50%' : '0%',
            right: totalPages % 2 === 0 && visualPos > numSheets - 0.02 ? '50%' : '0%',
            zIndex: 0,
          }}
        />

        {/* Stacked Right Paper Edges */}
        {remainingRightSheets > 1 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 bottom-0 right-0 rounded-r-[3px]"
            style={{
              width: `${Math.min(7, remainingRightSheets + 1)}px`,
              zIndex: numSheets + 40,
              background:
                'repeating-linear-gradient(90deg, #DCDCD6 0px, #FFFFFF 1.5px, #E5E5E0 2.5px)',
              borderLeft: '1px solid rgba(0,0,0,0.08)',
            }}
          />
        )}

        {/* Stacked Left Paper Edges */}
        {remainingLeftSheets > 1 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 bottom-0 left-0 rounded-l-[3px]"
            style={{
              width: `${Math.min(7, remainingLeftSheets + 1)}px`,
              zIndex: numSheets + 40,
              background:
                'repeating-linear-gradient(90deg, #E5E5E0 0px, #FFFFFF 1.5px, #DCDCD6 2.5px)',
              borderRight: '1px solid rgba(0,0,0,0.08)',
            }}
          />
        )}

        {/* Persistent Physical Sheets */}
        {Array.from({ length: numSheets }).map((_, sheetIdx) => {
          const sheetProgress = Math.max(0, Math.min(1, visualPos - sheetIdx));
          const angle = -180 * sheetProgress;
          const curlHighlight = Math.sin(sheetProgress * Math.PI);

          const zIndex =
            sheetProgress > 0.001 && sheetProgress < 0.999
              ? numSheets + 25
              : sheetProgress >= 0.999
              ? sheetIdx + 2
              : numSheets - sheetIdx + 1;

          const baseRestZ =
            sheetProgress < 0.5 ? (numSheets - sheetIdx) * 0.25 : sheetIdx * 0.25;
          const liftZ = baseRestZ + curlHighlight * 14;

          const distFromCurrent = Math.abs(sheetIdx - floorIdx);
          const isVisibleLayer = distFromCurrent <= 3;

          const frontPage = resolvedPages[sheetIdx * 2];
          const backPage = resolvedPages[sheetIdx * 2 + 1];

          return (
            <div
              key={sheetIdx}
              style={{
                position: 'absolute',
                top: 0,
                left: '50%',
                width: '50%',
                height: '100%',
                transformOrigin: 'left center',
                transform: `translateZ(${liftZ.toFixed(2)}px) rotateY(${angle}deg)`,
                transformStyle: 'preserve-3d',
                zIndex,
                pointerEvents: 'none',
                visibility: isVisibleLayer ? 'visible' : 'hidden',
              }}
            >
              {/* Sheet Front Face */}
              <div
                className="absolute inset-0 bg-[#FAF9F6] rounded-r-[4px] overflow-hidden"
                style={{
                  backfaceVisibility: 'hidden',
                  boxShadow:
                    curlHighlight > 0.02
                      ? `${Math.round(-12 * curlHighlight)}px 14px 28px rgba(0,0,0,${(
                          0.2 * curlHighlight
                        ).toFixed(3)})`
                      : 'none',
                }}
              >
                {frontPage ? (
                  <SmartImage
                    src={frontPage.resolvedSrc}
                    alt={frontPage.label || `第 ${sheetIdx * 2 + 1} 页`}
                    referrerPolicy="no-referrer"
                    decoding="sync"
                    draggable={false}
                    wrapperClassName="w-full h-full"
                    className="w-full h-full object-contain object-center pointer-events-none"
                  />
                ) : (
                  <div className="w-full h-full bg-[#FAF9F6]" />
                )}

                <div
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 w-8 pointer-events-none bg-gradient-to-r from-black/[0.13] via-black/[0.03] to-transparent"
                />

                {curlHighlight > 0.005 && (
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background: `linear-gradient(90deg, rgba(0,0,0,${(
                        0.14 * curlHighlight
                      ).toFixed(3)}) 0%, rgba(255,255,255,${(
                        0.22 * curlHighlight
                      ).toFixed(3)}) 34%, rgba(0,0,0,${(
                        0.16 * curlHighlight
                      ).toFixed(3)}) 100%)`,
                    }}
                  />
                )}
              </div>

              {/* Sheet Back Face */}
              <div
                className="absolute inset-0 bg-[#FAF9F6] rounded-l-[4px] overflow-hidden"
                style={{
                  transform: 'rotateY(180deg)',
                  backfaceVisibility: 'hidden',
                  boxShadow:
                    curlHighlight > 0.02
                      ? `${Math.round(12 * curlHighlight)}px 14px 28px rgba(0,0,0,${(
                          0.2 * curlHighlight
                        ).toFixed(3)})`
                      : 'none',
                }}
              >
                {backPage ? (
                  <SmartImage
                    src={backPage.resolvedSrc}
                    alt={backPage.label || `第 ${sheetIdx * 2 + 2} 页`}
                    referrerPolicy="no-referrer"
                    decoding="sync"
                    draggable={false}
                    wrapperClassName="w-full h-full"
                    className="w-full h-full object-contain object-center pointer-events-none"
                  />
                ) : (
                  <div className="w-full h-full bg-[#FAF9F6] flex items-center justify-center text-xs text-[#A3A3A3] font-mono">
                    封底内页
                  </div>
                )}

                <div
                  aria-hidden="true"
                  className="absolute inset-y-0 right-0 w-8 pointer-events-none bg-gradient-to-l from-black/[0.14] via-black/[0.03] to-transparent"
                />

                {curlHighlight > 0.005 && (
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background: `linear-gradient(270deg, rgba(0,0,0,${(
                        0.14 * curlHighlight
                      ).toFixed(3)}) 0%, rgba(255,255,255,${(
                        0.22 * curlHighlight
                      ).toFixed(3)}) 34%, rgba(0,0,0,${(
                        0.16 * curlHighlight
                      ).toFixed(3)}) 100%)`,
                    }}
                  />
                )}
              </div>
            </div>
          );
        })}

        {/* Cover CTA Badge */}
        {isAtCover && !isDragging && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={handleNext}
            className="absolute bottom-4 right-4 z-[80] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#111111] hover:bg-[#262626] text-white text-[11px] font-medium shadow-md transition-colors cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>翻开画册</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div ref={stageRef} className="space-y-3">
      {(title || turnedSheets === 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#595959]">
          <span className="font-medium text-[#111111]">
            {title || '交互翻页画册'}
          </span>
          <span className="font-mono text-[11px] text-[#737373]">
            {turnedSheets === 0 ? '点击或向左拖拽封面翻开阅读' : '点击两侧或拖拽书页翻阅'}
          </span>
        </div>
      )}

      {/* Tactile Inline Book Stage */}
      <div className="relative w-full rounded-2xl border border-[#E5E5E5] bg-[#F2F2F0] py-7 sm:py-11 px-3 sm:px-6 overflow-hidden select-none">
        {renderBookSurface(inlineBookRef, inlineDims, false)}
      </div>

      {/* Bottom Interactive Book Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={turnedSheets <= 0}
            onClick={handlePrev}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E5E5E5] bg-white hover:border-[#111111] text-xs font-medium text-[#111111] disabled:opacity-35 disabled:hover:border-[#E5E5E5] transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>上一页</span>
          </button>
          <button
            type="button"
            disabled={turnedSheets >= numSheets}
            onClick={handleNext}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E5E5E5] bg-white hover:border-[#111111] text-xs font-medium text-[#111111] disabled:opacity-35 disabled:hover:border-[#E5E5E5] transition-colors"
          >
            <span>下一页</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          {turnedSheets > 0 && (
            <button
              type="button"
              onClick={handleResetCover}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F4F4F4] hover:bg-[#EAEAEA] text-xs text-[#595959] hover:text-[#111111] transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              <span>合上封面</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          {numSheets <= 14 && (
            <div className="hidden sm:flex items-center gap-1.5 mr-1">
              {Array.from({ length: numSheets + 1 }).map((_, idx) => {
                if (idx === numSheets && totalPages % 2 === 1) return null;
                const active = turnedSheets === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => animateToSheet(idx)}
                    aria-label={idx === 0 ? '回到封面' : `跳至第 ${idx} 跨页`}
                    className={`h-1.5 rounded-full transition-all ${
                      active ? 'w-5 bg-[#111111]' : 'w-1.5 bg-[#D4D4D4] hover:bg-[#858585]'
                    }`}
                  />
                );
              })}
            </div>
          )}

          <span className="font-mono text-xs text-[#595959] tabular-nums">{statusText}</span>

          {currentZoomTarget && onOpenLightbox && (
            <button
              type="button"
              onClick={() =>
                onOpenLightbox(
                  currentZoomTarget.resolvedSrc,
                  currentZoomTarget.label || title || '画册单页高清查看'
                )
              }
              title="高清放大查看当前单页"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E5E5E5] bg-white hover:border-[#111111] text-xs text-[#595959] hover:text-[#111111] transition-colors"
            >
              <ZoomIn className="w-3.5 h-3.5" />
              <span className="hidden md:inline">单页放大</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsFullscreen(true)}
            title="全屏沉浸式翻页阅读整本画册"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111111] hover:bg-[#2B2B2B] text-white text-xs font-medium transition-colors"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>全屏翻阅</span>
          </button>
        </div>
      </div>

      {caption && <p className="text-xs sm:text-sm text-[#595959]">{caption}</p>}

      {/* Full-Book Interactive Fullscreen Theater (Portaled to document.body) */}
      {isFullscreen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-cursor-theme="dark"
            data-cursor-prominent="true"
            data-fullscreen-overlay="true"
            className="fixed inset-0 z-[200] bg-[#0B0B0D] text-white flex flex-col justify-between p-4 sm:p-8 select-none"
          >
            {/* Top Fullscreen Header */}
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-xs sm:text-sm font-medium text-white/95 truncate">
                  {title || '交互翻页画册'}
                </span>
                <span className="hidden sm:inline font-mono text-[11px] text-white/55">
                  支持鼠标点击 / 拖拽书页 · 键盘 ← → 翻页
                </span>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <span className="font-mono text-xs text-white/75 tabular-nums mr-1">
                  {statusText}
                </span>
                {currentZoomTarget && onOpenLightbox && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenLightbox(
                        currentZoomTarget.resolvedSrc,
                        currentZoomTarget.label || title || '画册单页高清查看'
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-white transition-colors"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">放大单页</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsFullscreen(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-medium text-white transition-colors"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>退出全屏</span>
                  <X className="w-3.5 h-3.5 ml-0.5" />
                </button>
              </div>
            </div>

            {/* Fullscreen Interactive 3D Book Surface */}
            <div className="flex-1 min-h-0 flex items-center justify-center overflow-hidden my-2">
              {renderBookSurface(fsBookRef, fsDims, true)}
            </div>

            {/* Bottom Fullscreen Controls */}
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                disabled={turnedSheets <= 0}
                onClick={handlePrev}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-white disabled:opacity-30 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>上一页</span>
              </button>

              {numSheets <= 14 && (
                <div className="hidden sm:flex items-center gap-1.5 px-2">
                  {Array.from({ length: numSheets + 1 }).map((_, idx) => {
                    if (idx === numSheets && totalPages % 2 === 1) return null;
                    const active = turnedSheets === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => animateToSheet(idx)}
                        aria-label={idx === 0 ? '回到封面' : `跳至第 ${idx} 跨页`}
                        className={`h-1.5 rounded-full transition-all ${
                          active ? 'w-5 bg-white' : 'w-1.5 bg-white/30 hover:bg-white/60'
                        }`}
                      />
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                disabled={turnedSheets >= numSheets}
                onClick={handleNext}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-white disabled:opacity-30 transition-colors"
              >
                <span>下一页</span>
                <ChevronRight className="w-4 h-4" />
              </button>

              {turnedSheets > 0 && (
                <button
                  type="button"
                  onClick={handleResetCover}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-white/85 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>合上封面</span>
                </button>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

// ============================================================================
// 2. REALISTIC BLACK DEVICE BEZEL LONG-SCROLL CONTAINER
// ============================================================================

interface DevicePreviewBlockViewProps {
  device: 'phone' | 'desktop';
  src: string;
  title?: string;
  caption?: string;
  screenLabel?: string;
  linkUrl?: string;
  linkLabel?: string;
  onOpenLightbox?: (src: string, alt?: string) => void;
}

function getSafeExternalUrl(raw?: string): string | null {
  const clean = (raw || '').trim();
  if (!clean) return null;
  if (clean.startsWith('https://') || clean.startsWith('http://') || clean.startsWith('/')) {
    return clean;
  }
  return null;
}

export function DevicePreviewBlockView({
  device,
  src,
  title,
  caption,
  screenLabel,
  linkUrl,
  linkLabel,
  onOpenLightbox,
}: DevicePreviewBlockViewProps) {
  const safeLinkUrl = getSafeExternalUrl(linkUrl);
  const resolvedLinkLabel = (linkLabel || '').trim() || '访问线上体验';
  const pendingAssets = usePendingAssetsMap();
  const resolvedSrc = resolveAssetSrc(src, pendingAssets);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const dragScrollRef = useRef<{
    active: boolean;
    pointerId: number;
    startY: number;
    startScrollTop: number;
  } | null>(null);

  const [scrollPct, setScrollPct] = useState(0);
  const [canScroll, setCanScroll] = useState(false);
  const [isDraggingScroll, setIsDraggingScroll] = useState(false);
  const [thumbMetrics, setThumbMetrics] = useState({ heightPct: 24, topPct: 0 });

  const updateScrollMetrics = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const max = el.scrollHeight - el.clientHeight;
    if (max <= 8) {
      setCanScroll(false);
      setScrollPct(0);
      return;
    }
    setCanScroll(true);
    const ratio = el.scrollTop / max;
    setScrollPct(Math.round(ratio * 100));
    const visibleRatio = Math.max(0.1, Math.min(0.85, el.clientHeight / el.scrollHeight));
    const heightPct = visibleRatio * 100;
    const topPct = ratio * (100 - heightPct);
    setThumbMetrics({ heightPct, topPct });
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    updateScrollMetrics();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateScrollMetrics);
      ro.observe(el);
    }
    window.addEventListener('resize', updateScrollMetrics);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', updateScrollMetrics);
    };
  }, [resolvedSrc, device, updateScrollMetrics]);

  const scrollToTop = () => {
    scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Support natural drag-to-scroll inside mockup screen (desktop mouse mimic of swipe)
  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !scrollRef.current) return;
    // Let native touch drag scroll naturally on touchscreens
    if (e.pointerType === 'touch') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDraggingScroll(true);
    dragScrollRef.current = {
      active: true,
      pointerId: e.pointerId,
      startY: e.clientY,
      startScrollTop: scrollRef.current.scrollTop,
    };
  };

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const meta = dragScrollRef.current;
    const el = scrollRef.current;
    if (!meta || !meta.active || !el) return;
    const dy = e.clientY - meta.startY;
    el.scrollTop = meta.startScrollTop - dy;
  };

  const handleViewportPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const meta = dragScrollRef.current;
    if (!meta || !meta.active) return;
    dragScrollRef.current = null;
    setIsDraggingScroll(false);
    try {
      e.currentTarget.releasePointerCapture(meta.pointerId);
    } catch {
      // ignore
    }
  };

  if (!resolvedSrc) {
    return (
      <div className="rounded-2xl border border-dashed border-[#D4D4D4] bg-[#F4F4F4] py-14 px-6 text-center text-xs text-[#737373]">
        暂未上传设备长图（当前硬件壳：{device === 'phone' ? '手机' : '电脑'}），请在后台上传界面长图。
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#595959]">
        <div className="inline-flex items-center gap-2 font-medium text-[#111111]">
          {device === 'phone' ? (
            <Smartphone className="w-3.5 h-3.5 text-[#595959]" />
          ) : (
            <Monitor className="w-3.5 h-3.5 text-[#595959]" />
          )}
          <span>{title || (device === 'phone' ? '移动端界面长图沉浸浏览' : '桌面端网页长图沉浸浏览')}</span>
        </div>
        <div className="flex items-center gap-3 font-mono text-[11px] text-[#737373]">
          <span>{canScroll ? `框内滚轮或拖拽浏览 · ${scrollPct}%` : '完整长图展示'}</span>
          {scrollPct > 12 && (
            <button
              type="button"
              onClick={scrollToTop}
              className="inline-flex items-center gap-1 text-[#111111] hover:underline"
            >
              <ArrowUp className="w-3 h-3" />
              <span>回顶部</span>
            </button>
          )}
          {onOpenLightbox && (
            <button
              type="button"
              onClick={() => onOpenLightbox(resolvedSrc, title || '设备界面长图')}
              className="inline-flex items-center gap-1 text-[#111111] hover:underline"
            >
              <Maximize2 className="w-3 h-3" />
              <span>原图</span>
            </button>
          )}
          {safeLinkUrl && (
            <a
              href={safeLinkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#111111] hover:bg-[#2E2E2E] text-white font-sans text-[11px] font-medium transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3 h-3" />
              <span>{resolvedLinkLabel}</span>
            </a>
          )}
        </div>
      </div>

      {/* Hardware Studio Stage */}
      <div className="w-full rounded-2xl border border-[#E5E5E5] bg-[#F4F4F4] py-7 sm:py-11 px-4 sm:px-8 flex flex-col items-center justify-center">
        {device === 'phone' ? (
          /* Matte-Black Smartphone Bezel Chassis (~9:19.5 ratio) */
          <div className="relative w-[290px] sm:w-[356px] max-w-full">
            <div
              aria-hidden="true"
              className="hidden sm:block absolute -left-[3px] top-24 w-[3px] h-9 rounded-l bg-[#2D2D31]"
            />
            <div
              aria-hidden="true"
              className="hidden sm:block absolute -left-[3px] top-36 w-[3px] h-14 rounded-l bg-[#2D2D31]"
            />
            <div
              aria-hidden="true"
              className="hidden sm:block absolute -right-[3px] top-32 w-[3px] h-16 rounded-r bg-[#2D2D31]"
            />

            <div className="relative rounded-[44px] sm:rounded-[48px] bg-[#121215] p-[10px] sm:p-[12px] border border-[#2C2C31] shadow-[0_28px_64px_-18px_rgba(0,0,0,0.42)]">
              {/* Inner Obsidian Glass Screen */}
              <div className="relative w-full h-[540px] sm:h-[650px] max-h-[75vh] rounded-[34px] sm:rounded-[36px] overflow-hidden bg-white">
                {/* Dynamic Island Notch */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-2.5 left-1/2 -translate-x-1/2 z-20 w-[86px] h-[22px] rounded-full bg-[#09090B] border border-white/10 flex items-center justify-end px-2.5 shadow-sm"
                >
                  <span className="w-2 h-2 rounded-full bg-[#1C2433] ring-1 ring-white/10" />
                </div>

                {/* Scrollable Long-Image Viewport */}
                <div
                  ref={scrollRef}
                  data-cursor-prominent="true"
                  onScroll={updateScrollMetrics}
                  onWheelCapture={(e) => e.stopPropagation()}
                  onPointerDown={handleViewportPointerDown}
                  onPointerMove={handleViewportPointerMove}
                  onPointerUp={handleViewportPointerUp}
                  onPointerCancel={handleViewportPointerUp}
                  className={`w-full h-full overflow-y-auto overscroll-contain bg-white select-none ${
                    isDraggingScroll ? 'cursor-grabbing' : 'cursor-grab'
                  }`}
                >
                  <SmartImage
                    src={resolvedSrc}
                    alt={title || '移动端长图展示'}
                    referrerPolicy="no-referrer"
                    draggable={false}
                    onLoad={updateScrollMetrics}
                    wrapperClassName="w-full"
                    placeholderClassName="min-h-full h-full"
                    className="w-full h-auto block select-none pointer-events-none"
                  />
                </div>

                {/* Subtle Sleek Inner Scrollbar Thumb Indicator */}
                {canScroll && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-8 bottom-6 right-1.5 w-[3px] rounded-full bg-black/[0.06] z-20"
                  >
                    <div
                      className="w-full rounded-full bg-black/35 transition-[top,height] duration-75"
                      style={{
                        position: 'relative',
                        top: `${thumbMetrics.topPct}%`,
                        height: `${thumbMetrics.heightPct}%`,
                      }}
                    />
                  </div>
                )}

                {/* Home Indicator Overlay */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 z-20 w-28 h-1 rounded-full bg-black/25"
                />
              </div>
            </div>
          </div>
        ) : (
          /* Matte-Black Desktop Monitor Bezel Chassis (16:10 Viewport) */
          <div className="w-full max-w-[980px] flex flex-col items-center">
            <div className="w-full rounded-[18px] sm:rounded-[22px] bg-[#111114] p-[8px] sm:p-[12px] border border-[#2C2C31] shadow-[0_28px_64px_-18px_rgba(0,0,0,0.4)]">
              {/* Top Camera + Subtle Title Bezel Bar */}
              <div className="h-5 sm:h-6 flex items-center justify-between px-3 pb-1.5 text-[10px] font-mono text-white/45 select-none">
                <span className="truncate max-w-[40%]">{screenLabel || ''}</span>
                <span
                  aria-hidden="true"
                  className="w-2 h-2 rounded-full bg-[#1E242E] ring-1 ring-white/15 shrink-0"
                />
                <span className="w-[40%] text-right opacity-0" aria-hidden="true">
                  .
                </span>
              </div>

              {/* Scrollable Desktop Screen Viewport */}
              <div className="relative w-full aspect-[16/10] max-h-[70vh] rounded-[10px] sm:rounded-[12px] overflow-hidden bg-white border border-black/40">
                <div
                  ref={scrollRef}
                  data-cursor-prominent="true"
                  onScroll={updateScrollMetrics}
                  onWheelCapture={(e) => e.stopPropagation()}
                  onPointerDown={handleViewportPointerDown}
                  onPointerMove={handleViewportPointerMove}
                  onPointerUp={handleViewportPointerUp}
                  onPointerCancel={handleViewportPointerUp}
                  className={`w-full h-full overflow-y-auto overscroll-contain bg-white select-none ${
                    isDraggingScroll ? 'cursor-grabbing' : 'cursor-grab'
                  }`}
                >
                  <SmartImage
                    src={resolvedSrc}
                    alt={title || '桌面端网页长图展示'}
                    referrerPolicy="no-referrer"
                    draggable={false}
                    onLoad={updateScrollMetrics}
                    wrapperClassName="w-full"
                    placeholderClassName="min-h-full h-full"
                    className="w-full h-auto block select-none pointer-events-none"
                  />
                </div>

                {/* Subtle Sleek Inner Scrollbar Thumb Indicator */}
                {canScroll && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-2.5 bottom-2.5 right-1.5 w-[4px] rounded-full bg-black/[0.06] z-20"
                  >
                    <div
                      className="w-full rounded-full bg-black/35 transition-[top,height] duration-75"
                      style={{
                        position: 'relative',
                        top: `${thumbMetrics.topPct}%`,
                        height: `${thumbMetrics.heightPct}%`,
                      }}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Minimal Black Monitor Neck & Foot */}
            <div
              aria-hidden="true"
              className="w-20 sm:w-28 h-5 sm:h-7 bg-gradient-to-b from-[#1E1E22] via-[#17171A] to-[#26262B] border-x border-[#2E2E33]"
            />
            <div
              aria-hidden="true"
              className="w-40 sm:w-52 h-1.5 rounded-full bg-gradient-to-r from-[#202024] via-[#34343A] to-[#202024] shadow-md"
            />
          </div>
        )}
      </div>

      {caption && <p className="text-xs sm:text-sm text-[#595959]">{caption}</p>}
    </div>
  );
}

// ============================================================================
// 3. ADAPTIVE WHITEBOARD PPT STAGE & FULLSCREEN PROJECTOR
// ============================================================================

export interface PptSlideItem {
  src: string;
  caption?: string;
}

interface PptStageBlockViewProps {
  title?: string;
  caption?: string;
  aspectRatio?: 'auto' | '16/9' | '4/3';
  slides: PptSlideItem[];
}

export function PptStageBlockView({
  title,
  caption,
  aspectRatio = 'auto',
  slides,
}: PptStageBlockViewProps) {
  const pendingAssets = usePendingAssetsMap();
  const resolvedSlides = useMemo(
    () =>
      (slides || [])
        .map((s) => ({
          ...s,
          resolvedSrc: resolveAssetSrc(s.src, pendingAssets),
        }))
        .filter((s) => Boolean(s.resolvedSrc)),
    [slides, pendingAssets]
  );

  const [currentIdx, setCurrentIdx] = useState(0);
  const [naturalRatio, setNaturalRatio] = useState<number>(16 / 9);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [loadedSlides, setLoadedSlides] = useState<Record<string, true>>({});

  const safeIdx = Math.min(currentIdx, Math.max(0, resolvedSlides.length - 1));
  const currentSlide = resolvedSlides[safeIdx];

  // Preload active + adjacent slides cleanly without flooding slow connections with all slides at once
  useEffect(() => {
    let cancelled = false;
    const start = Math.max(0, safeIdx - 1);
    const end = Math.min(resolvedSlides.length - 1, safeIdx + 2);
    for (let idx = start; idx <= end; idx += 1) {
      const s = resolvedSlides[idx];
      if (!s) continue;
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      const markLoaded = () => {
        if (cancelled) return;
        setLoadedSlides((prev) => (prev[s.resolvedSrc] ? prev : { ...prev, [s.resolvedSrc]: true }));
        if (idx === 0 && img.naturalHeight > 0) {
          setNaturalRatio(img.naturalWidth / img.naturalHeight);
        }
      };
      img.onload = markLoaded;
      img.src = s.resolvedSrc;
      if (img.complete && img.naturalWidth > 0) {
        markLoaded();
      }
    }
    return () => {
      cancelled = true;
    };
  }, [resolvedSlides, safeIdx]);

  const goPrev = useCallback(() => {
    setCurrentIdx((i) => Math.max(0, i - 1));
  }, []);

  const goNext = useCallback(() => {
    setCurrentIdx((i) => Math.min(resolvedSlides.length - 1, i + 1));
  }, [resolvedSlides.length]);

  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setIsFullscreen(false);
      } else if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey, true);
    };
  }, [isFullscreen, goNext, goPrev]);

  if (resolvedSlides.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[#D4D4D4] bg-[#F4F4F4] py-14 px-6 text-center text-xs text-[#737373]">
        暂未上传 PPT 演示页面，请在后台按顺序批量上传幻灯片图片。
      </div>
    );
  }

  const activeAspectStyle =
    aspectRatio === '16/9'
      ? '16 / 9'
      : aspectRatio === '4/3'
      ? '4 / 3'
      : `${Math.max(0.65, Math.min(2.4, naturalRatio)).toFixed(4)} / 1`;

  const handleBoardClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clickRatio = (e.clientX - rect.left) / Math.max(1, rect.width);
    if (clickRatio < 0.3) {
      goPrev();
    } else {
      goNext();
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#595959]">
        <span className="font-medium text-[#111111]">
          {title || 'PPT 白板放映'}
        </span>
        <span className="font-mono text-[11px] text-[#737373] tabular-nums">
          第 {String(safeIdx + 1).padStart(2, '0')} / {String(resolvedSlides.length).padStart(2, '0')} 页 · 点击画面翻页
        </span>
      </div>

      {/* Crisp Whiteboard Stage */}
      <div className="w-full rounded-2xl border border-[#E5E5E5] bg-white p-3 sm:p-5 shadow-xs space-y-4">
        <div
          role="region"
          tabIndex={0}
          aria-label={title || 'PPT 放映画布'}
          data-cursor-prominent="true"
          onClick={handleBoardClick}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight' || e.key === ' ') {
              e.preventDefault();
              goNext();
            } else if (e.key === 'ArrowLeft') {
              e.preventDefault();
              goPrev();
            }
          }}
          style={{ aspectRatio: activeAspectStyle }}
          className="group relative w-full max-h-[72vh] mx-auto rounded-xl overflow-hidden bg-[#FAFAFA] border border-[#EAEAEA] flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111]"
        >
          {/* Subtle Blur-Up LQIP + Skeleton Shimmer when active slide is still fetching */}
          {currentSlide && !loadedSlides[currentSlide.resolvedSrc] && (
            <>
              {getBlurPlaceholder(currentSlide.resolvedSrc) && (
                <img
                  src={getBlurPlaceholder(currentSlide.resolvedSrc)}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 z-0 w-full h-full object-contain blur-[16px] scale-[1.06] pointer-events-none"
                />
              )}
              <SkeletonShimmer
                overlay={Boolean(getBlurPlaceholder(currentSlide.resolvedSrc))}
                className="absolute inset-0 z-[1] pointer-events-none"
              />
            </>
          )}

          {/* Cross-Fade Slide Projector */}
          <AnimatePresence mode="sync" initial={false}>
            {currentSlide && (
              <motion.img
                key={`${safeIdx}-${currentSlide.resolvedSrc}`}
                src={currentSlide.resolvedSrc}
                alt={currentSlide.caption || `PPT 第 ${safeIdx + 1} 页`}
                referrerPolicy="no-referrer"
                draggable={false}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                onLoad={(e) => {
                  setLoadedSlides((prev) =>
                    prev[currentSlide.resolvedSrc] ? prev : { ...prev, [currentSlide.resolvedSrc]: true }
                  );
                  if (e.currentTarget.naturalHeight > 0) {
                    setNaturalRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight);
                  }
                }}
                className="absolute inset-0 m-auto z-[1] w-full h-full object-contain select-none pointer-events-none"
              />
            )}
          </AnimatePresence>

          {/* Subtle Left / Right Hover Navigation Arrows */}
          {safeIdx > 0 && (
            <button
              type="button"
              aria-label="上一页 PPT"
              onClick={(e) => {
                e.stopPropagation();
                goPrev();
              }}
              className="absolute left-3 top-1/2 -translate-y-1/2 z-20 p-2.5 rounded-full bg-white border border-black/15 text-[#111111] shadow-md opacity-0 group-hover:opacity-100 transition-opacity hover:bg-[#FAFAFA]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
          {safeIdx < resolvedSlides.length - 1 && (
            <button
              type="button"
              aria-label="下一页 PPT"
              onClick={(e) => {
                e.stopPropagation();
                goNext();
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 z-20 p-2.5 rounded-full bg-white border border-black/15 text-[#111111] shadow-md opacity-0 group-hover:opacity-100 transition-opacity hover:bg-[#FAFAFA]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          )}

          {/* Top-right Fullscreen Trigger (solid ink chip without backdrop-blur compositing bugs) */}
          <button
            type="button"
            aria-label="全屏放映"
            onClick={(e) => {
              e.stopPropagation();
              setIsFullscreen(true);
            }}
            className="absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111111] hover:bg-[#2B2B2B] text-white text-[11px] font-medium shadow-md opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <Maximize2 className="w-3.5 h-3.5 text-white shrink-0" />
            <span className="text-white leading-none">全屏放映</span>
          </button>
        </div>

        {/* Whiteboard Bottom Control & Thumbnail Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safeIdx === 0}
              onClick={goPrev}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E5E5E5] bg-[#FAFAFA] hover:border-[#111111] text-xs font-medium text-[#111111] disabled:opacity-35 transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>上一页</span>
            </button>
            <button
              type="button"
              disabled={safeIdx >= resolvedSlides.length - 1}
              onClick={goNext}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E5E5E5] bg-[#FAFAFA] hover:border-[#111111] text-xs font-medium text-[#111111] disabled:opacity-35 transition-colors"
            >
              <span>下一页</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            {currentSlide?.caption && (
              <span className="text-xs text-[#595959] ml-2 truncate max-w-[320px]">
                {currentSlide.caption}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5 ml-auto">
            {resolvedSlides.length > 1 && resolvedSlides.length <= 24 && (
              <div className="hidden md:flex items-center gap-1.5 max-w-[420px] overflow-x-auto py-0.5">
                {resolvedSlides.map((slide, sIdx) => (
                  <button
                    key={sIdx}
                    type="button"
                    onClick={() => setCurrentIdx(sIdx)}
                    aria-label={`跳到第 ${sIdx + 1} 页`}
                    className={`relative w-10 h-6 rounded overflow-hidden border shrink-0 transition-all ${
                      sIdx === safeIdx
                        ? 'border-[#111111] ring-1 ring-[#111111]'
                        : 'border-[#E5E5E5] opacity-60 hover:opacity-100'
                    }`}
                  >
                    <SmartImage
                      src={slide.resolvedSrc}
                      alt=""
                      wrapperClassName="w-full h-full"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setIsFullscreen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111111] hover:bg-[#2B2B2B] text-white text-xs font-medium transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>全屏放映</span>
            </button>
          </div>
        </div>
      </div>

      {caption && <p className="text-xs sm:text-sm text-[#595959]">{caption}</p>}

      {/* Fullscreen Theater Presentation Overlay (Portaled to document.body with visible high-contrast cursor) */}
      {isFullscreen &&
        currentSlide &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-cursor-theme="dark"
            data-cursor-prominent="true"
            data-fullscreen-overlay="true"
            className="fixed inset-0 z-[200] bg-[#0B0B0D] text-white flex flex-col justify-between p-4 sm:p-8 select-none"
          >
            <div className="flex items-center justify-between gap-4">
              <div className="text-xs sm:text-sm font-medium text-white/95 truncate">
                {title || 'PPT 全屏放映'}
                {currentSlide.caption ? ` · ${currentSlide.caption}` : ''}
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="font-mono text-xs text-white/70 tabular-nums">
                  {String(safeIdx + 1).padStart(2, '0')} /{' '}
                  {String(resolvedSlides.length).padStart(2, '0')}
                </span>
                <button
                  type="button"
                  onClick={() => setIsFullscreen(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-medium text-white transition-colors"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>退出全屏</span>
                  <X className="w-3.5 h-3.5 ml-0.5" />
                </button>
              </div>
            </div>

            {/* Centered Cross-Fade Slide Projector Surface */}
            <div
              onClick={handleBoardClick}
              className="relative flex-1 min-h-0 w-full flex items-center justify-center my-4 cursor-pointer select-none overflow-hidden"
            >
              {!loadedSlides[currentSlide.resolvedSrc] && (
                <div className="relative w-full max-w-4xl aspect-[16/9] rounded-xl overflow-hidden pointer-events-none">
                  {getBlurPlaceholder(currentSlide.resolvedSrc) && (
                    <img
                      src={getBlurPlaceholder(currentSlide.resolvedSrc)}
                      alt=""
                      aria-hidden="true"
                      className="absolute inset-0 w-full h-full object-contain blur-[16px] scale-[1.06]"
                    />
                  )}
                  <SkeletonShimmer
                    tone="dark"
                    overlay={Boolean(getBlurPlaceholder(currentSlide.resolvedSrc))}
                    className="absolute inset-0 rounded-xl pointer-events-none"
                  />
                </div>
              )}
              <AnimatePresence mode="sync" initial={false}>
                <motion.img
                  key={`fs-${safeIdx}-${currentSlide.resolvedSrc}`}
                  src={currentSlide.resolvedSrc}
                  alt={currentSlide.caption || `PPT 第 ${safeIdx + 1} 页`}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                  onLoad={() =>
                    setLoadedSlides((prev) =>
                      prev[currentSlide.resolvedSrc]
                        ? prev
                        : { ...prev, [currentSlide.resolvedSrc]: true }
                    )
                  }
                  className="absolute inset-0 m-auto max-w-full max-h-full object-contain rounded-lg pointer-events-none"
                />
              </AnimatePresence>
            </div>

            <div className="flex items-center justify-center gap-4">
              <button
                type="button"
                disabled={safeIdx === 0}
                onClick={goPrev}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-white disabled:opacity-30 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>上一页</span>
              </button>
              <button
                type="button"
                disabled={safeIdx >= resolvedSlides.length - 1}
                onClick={goNext}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-white disabled:opacity-30 transition-colors"
              >
                <span>下一页</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

