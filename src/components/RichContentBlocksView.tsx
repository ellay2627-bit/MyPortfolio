import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ExternalLink, ImageOff, Link2, Maximize2, MoveHorizontal, PlayCircle } from 'lucide-react';
import { RichContentBlock } from '../types/cms';
import { parseVideoSource } from '../utils/media';
import { resolveAssetSrc, usePendingAssetsMap } from '../data/siteStore';
import { EditorialReveal } from './EditorialReveal';
import { SkeletonShimmer, SmartImage } from './SmartImage';
import { useBlurPlaceholder } from '../utils/lqip';
import { markImageLoaded } from '../utils/imagePreloader';
import {
  DevicePreviewBlockView,
  FlipbookBlockView,
  PptStageBlockView,
} from './RichInteractiveBlocks';
import { LivePreviewBlockView } from './LivePreviewBlockView';
import {
  ImagePairBlock,
  getImageRowItems,
} from '../utils/imageRow';

function getSafeHref(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

function renderInlineLinks(text: string): ReactNode {
  if (!text || !text.includes('](')) return text;
  const pattern = /\[([^\]]+)\]\(([^)\s]+)\)/g;
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const label = match[1];
    const safeHref = getSafeHref(match[2]);
    if (safeHref) {
      const isInternal = safeHref.startsWith('/');
      parts.push(
        <a
          key={`lnk-${keyIdx++}`}
          href={safeHref}
          target={isInternal ? undefined : '_blank'}
          rel={isInternal ? undefined : 'noopener noreferrer'}
          className="inline-flex items-baseline gap-1 mx-0.5 text-[#111111] underline underline-offset-4 decoration-[#A3A3A3] hover:decoration-[#111111] transition-colors"
        >
          <Link2
            className="w-3.5 h-3.5 shrink-0 translate-y-[2px] text-[#737373]"
            aria-hidden="true"
          />
          <span>{label}</span>
        </a>
      );
    } else {
      parts.push(match[0]);
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

function clampAspectRatio(ratio: number): number {
  if (!Number.isFinite(ratio) || ratio <= 0) return 4 / 3;
  return Math.max(0.35, Math.min(5.5, ratio));
}

function ImageRowBlockView({
  block,
  idx,
  pendingAssets,
  onOpenLightbox,
}: {
  block: ImagePairBlock;
  idx: number;
  pendingAssets: Record<string, string>;
  onOpenLightbox?: (src: string, caption?: string) => void;
}) {
  const rawItems = getImageRowItems(block);
  const resolvedItems = rawItems
    .map((item, slotIdx) => ({
      ...item,
      slotIdx,
      resolvedSrc: resolveAssetSrc(item.src, pendingAssets),
    }))
    .filter((item) => Boolean(item.resolvedSrc));

  const [ratios, setRatios] = useState<Record<string, number>>({});
  const srcSignature = resolvedItems.map((it) => `${it.id}:${it.resolvedSrc}`).join('|');

  useEffect(() => {
    if (resolvedItems.length === 0) return;
    let cancelled = false;
    resolvedItems.forEach((item) => {
      const url = item.resolvedSrc;
      if (!url) return;
      const probe = new Image();
      probe.referrerPolicy = 'no-referrer';
      probe.onload = () => {
        if (cancelled) return;
        if (probe.naturalWidth > 0 && probe.naturalHeight > 0) {
          const r = clampAspectRatio(probe.naturalWidth / probe.naturalHeight);
          setRatios((prev) =>
            prev[item.id] && Math.abs(prev[item.id] - r) < 0.004
              ? prev
              : { ...prev, [item.id]: r }
          );
        }
      };
      probe.src = url;
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [srcSignature]);

  if (resolvedItems.length === 0) return null;

  const gridTemplate = resolvedItems
    .map((item) => `${(ratios[item.id] || 4 / 3).toFixed(4)}fr`)
    .join(' ');
  const gapClass = resolvedItems.length >= 4 ? 'gap-3.5 sm:gap-4' : 'gap-4 sm:gap-5';

  return (
    <EditorialReveal key={block.id} y={28} className="w-full">
      <div
        className={`grid grid-cols-1 md:[grid-template-columns:var(--row-cols)] items-start ${gapClass}`}
        style={{ ['--row-cols' as string]: gridTemplate } as React.CSSProperties}
      >
      {resolvedItems.map((item) => {
        const ratio = ratios[item.id] || 4 / 3;
        const label = item.caption || `并排配图 ${item.slotIdx + 1}`;
        return (
          <div key={item.id} className="min-w-0 flex flex-col gap-2.5">
            <div
              role="button"
              tabIndex={0}
              data-cursor="view"
              style={{ aspectRatio: `${ratio.toFixed(4)}` }}
              onClick={() => onOpenLightbox?.(item.resolvedSrc, label)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onOpenLightbox?.(item.resolvedSrc, label);
                }
              }}
              className="group relative w-full rounded-2xl overflow-hidden border border-[#E5E5E5] bg-[#F4F4F4] flex items-center justify-center cursor-zoom-in focus-visible:outline-none"
            >
              <SmartImage
                src={item.resolvedSrc}
                alt={label}
                referrerPolicy="no-referrer"
                loading={idx < 4 ? 'eager' : undefined}
                nearViewportMargin={idx >= 4 ? '1400px 0px' : undefined}
                wrapperClassName="w-full h-full"
                className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.02]"
                onLoad={(e) => {
                  const img = e.currentTarget;
                  if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                    const r = clampAspectRatio(img.naturalWidth / img.naturalHeight);
                    setRatios((prev) =>
                      prev[item.id] && Math.abs(prev[item.id] - r) < 0.004
                        ? prev
                        : { ...prev, [item.id]: r }
                    );
                  }
                }}
              />
              <div className="absolute top-3 right-3 p-1.5 rounded-full bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity backdrop-blur-xs">
                <Maximize2 className="w-3.5 h-3.5" />
              </div>
            </div>
            {item.caption && (
              <p className="text-xs text-[#595959]">{item.caption}</p>
            )}
          </div>
        );
      })}
      </div>
    </EditorialReveal>
  );
}

interface VideoPlayerBoxProps {
  url: string;
  label?: string;
  title?: string;
  caption?: string;
}

export function VideoPlayerBox({ url, label, title, caption }: VideoPlayerBoxProps) {
  const parsed = parseVideoSource(url);
  if (parsed.kind === 'none') return null;

  if (parsed.kind === 'bilibili' && parsed.embedUrl) {
    return (
      <div className="space-y-3">
        {title && (
          <h3 className="text-base sm:text-lg font-semibold text-[#111111]">{title}</h3>
        )}
        <div className="relative w-full aspect-video rounded-2xl overflow-hidden border border-[#E5E5E5] bg-[#111111] shadow-sm">
          <iframe
            src={parsed.embedUrl}
            title={title || label || 'Bilibili 视频演示'}
            allowFullScreen
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
            referrerPolicy="no-referrer"
            className="w-full h-full border-0"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#595959]">
          <span>{caption || '可直接点击播放，若受浏览器限制亦可前往 Bilibili 原页面观看'}</span>
          <a
            href={parsed.originalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-medium text-[#111111] hover:underline shrink-0"
          >
            <PlayCircle className="w-3.5 h-3.5" />
            <span>{label || '前往 Bilibili 打开'}</span>
            <ExternalLink className="w-3 h-3 text-[#737373]" />
          </a>
        </div>
      </div>
    );
  }

  if (parsed.kind === 'video' && parsed.embedUrl) {
    return (
      <div className="space-y-3">
        {title && (
          <h3 className="text-base sm:text-lg font-semibold text-[#111111]">{title}</h3>
        )}
        <div className="relative w-full aspect-video rounded-2xl overflow-hidden border border-[#E5E5E5] bg-[#111111]">
          <video
            src={parsed.embedUrl}
            controls
            playsInline
            preload="metadata"
            className="w-full h-full object-contain"
          />
        </div>
        {caption && <p className="text-xs text-[#595959]">{caption}</p>}
      </div>
    );
  }

  return (
    <a
      href={parsed.originalUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#E5E5E5] bg-white hover:border-[#111111] text-xs font-medium text-[#111111] transition-colors whitespace-nowrap shrink-0"
    >
      <PlayCircle className="w-4 h-4 text-[#111111]" />
      <span>{label || title || '观看外部视频演示'}</span>
      <ExternalLink className="w-3.5 h-3.5 text-[#858585]" />
    </a>
  );
}

interface BeforeAfterSliderBlockProps {
  beforeSrc: string;
  afterSrc: string;
  beforeLabel?: string;
  afterLabel?: string;
  caption?: string;
  aspectRatio?: 'auto' | '16/9' | '4/3' | '3/1';
}

export function InteractiveBeforeAfterSlider({
  beforeSrc,
  afterSrc,
  beforeLabel = '改版前',
  afterLabel = '改版后',
  caption,
  aspectRatio = 'auto',
}: BeforeAfterSliderBlockProps) {
  const [split, setSplit] = useState(50);
  const [containerWidth, setContainerWidth] = useState(960);
  const [viewportHeight, setViewportHeight] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight : 900
  );
  const [afterNatural, setAfterNatural] = useState<{ w: number; h: number } | null>(null);
  const [beforeNatural, setBeforeNatural] = useState<{ w: number; h: number } | null>(null);
  const [afterFailed, setAfterFailed] = useState(false);
  const [beforeFailed, setBeforeFailed] = useState(false);

  const afterBlurSrc = useBlurPlaceholder(afterSrc);
  const beforeBlurSrc = useBlurPlaceholder(beforeSrc);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const afterImgRef = useRef<HTMLImageElement | null>(null);
  const beforeImgRef = useRef<HTMLImageElement | null>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    setAfterFailed(false);
    setAfterNatural(null);
    const img = afterImgRef.current;
    if (img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
      setAfterNatural({ w: img.naturalWidth, h: img.naturalHeight });
    }
  }, [afterSrc]);

  useEffect(() => {
    setBeforeFailed(false);
    setBeforeNatural(null);
    const img = beforeImgRef.current;
    if (img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
      setBeforeNatural({ w: img.naturalWidth, h: img.naturalHeight });
    }
  }, [beforeSrc]);

  const hasAnySrc = Boolean(beforeSrc || afterSrc);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;

    const updateWidth = () => {
      const w = el.clientWidth;
      if (w > 0) setContainerWidth(w);
    };
    updateWidth();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateWidth);
      ro.observe(el);
    }

    const onResize = () => {
      setViewportHeight(window.innerHeight || 900);
      updateWidth();
    };
    window.addEventListener('resize', onResize);

    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [hasAnySrc]);

  const updateFromClientX = (clientX: number) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplit(Math.max(2, Math.min(98, Math.round(pct * 10) / 10)));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    updateFromClientX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  if (!hasAnySrc) {
    return (
      <div
        ref={wrapperRef}
        className="min-h-[260px] max-h-[520px] aspect-[16/9] rounded-2xl border border-dashed border-[#D4D4D4] bg-[#F4F4F4] flex items-center justify-center text-xs text-[#858585]"
      >
        暂未配置前后对比图片
      </div>
    );
  }

  // Clamp stage height strictly to a comfortable viewing range [minH, maxH]
  const minH = containerWidth < 640 ? 220 : 260;
  const maxH = Math.max(380, Math.min(680, Math.round(viewportHeight * 0.74)));

  const activeNatural = afterNatural || beforeNatural;
  let stageWidthPx = containerWidth;
  let stageHeightPx = Math.max(minH, Math.min(maxH, Math.round(containerWidth / (16 / 9))));
  let useContainFit = false;

  if (aspectRatio === '16/9') {
    stageHeightPx = Math.max(minH, Math.min(maxH, Math.round(containerWidth / (16 / 9))));
  } else if (aspectRatio === '4/3') {
    stageHeightPx = Math.max(minH, Math.min(maxH, Math.round(containerWidth / (4 / 3))));
  } else if (aspectRatio === '3/1') {
    stageHeightPx = Math.max(minH, Math.min(maxH, Math.round(containerWidth / 3)));
  } else if (activeNatural && activeNatural.w > 0 && activeNatural.h > 0) {
    const imgRatio = activeNatural.w / activeNatural.h;
    const idealH = containerWidth / imgRatio;

    if (idealH > maxH) {
      // Tall/portrait/square image: scale proportionally to fit maxH and center horizontally
      stageHeightPx = maxH;
      const proportionalW = Math.round(maxH * imgRatio);
      const minComfortW = Math.min(containerWidth, 240);
      if (proportionalW < minComfortW) {
        stageWidthPx = minComfortW;
        useContainFit = true;
      } else {
        stageWidthPx = Math.min(containerWidth, proportionalW);
      }
    } else if (idealH < minH) {
      // Ultra-wide thin image: keep comfortable minH and fit full width via contain
      stageHeightPx = minH;
      useContainFit = true;
    } else {
      stageHeightPx = Math.round(idealH);
    }
  }

  // If both images have noticeably different ratios, contain them so neither side crops unexpectedly
  if (afterNatural && beforeNatural && afterNatural.h > 0 && beforeNatural.h > 0) {
    const rA = afterNatural.w / afterNatural.h;
    const rB = beforeNatural.w / beforeNatural.h;
    if (Math.abs(rA - rB) / Math.max(rA, rB) > 0.06) {
      useContainFit = true;
    }
  }

  const isScaledCentered = stageWidthPx < containerWidth - 6;

  const stageAspectStyle =
    aspectRatio === '16/9'
      ? '16 / 9'
      : aspectRatio === '4/3'
      ? '4 / 3'
      : aspectRatio === '3/1'
      ? '3 / 1'
      : activeNatural && activeNatural.w > 0 && activeNatural.h > 0
      ? `${activeNatural.w} / ${activeNatural.h}`
      : '16 / 9';

  const imgFitClass = useContainFit
    ? 'w-full h-full object-contain object-center block pointer-events-none'
    : 'w-full h-full object-cover object-center block pointer-events-none';

  const showAfterImg = Boolean(afterSrc && !afterFailed);
  const showBeforeImg = Boolean(beforeSrc && !beforeFailed);

  const stageElement = (
    <div
      ref={stageRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      style={
        isScaledCentered
          ? {
              width: `${Math.round(stageWidthPx)}px`,
              height: `${Math.round(stageHeightPx)}px`,
              minHeight: `${minH}px`,
              maxHeight: `${maxH}px`,
            }
          : {
              width: '100%',
              aspectRatio: stageAspectStyle,
              minHeight: `${minH}px`,
              maxHeight: `${maxH}px`,
            }
      }
      className="relative mx-auto max-w-full rounded-xl overflow-hidden border border-[#E5E5E5] bg-[#EDEDED] select-none touch-none cursor-ew-resize shadow-xs"
    >
      {/* Base Layer: After Image (Right Side) */}
      <div className="absolute inset-0 bg-[#EDEDED]">
        {showAfterImg ? (
          <>
            {!afterNatural && (
              <>
                {afterBlurSrc && (
                  <img
                    src={afterBlurSrc}
                    alt=""
                    aria-hidden="true"
                    className={`${imgFitClass} absolute inset-0 z-0 blur-[16px] scale-[1.06]`}
                  />
                )}
                <SkeletonShimmer
                  overlay={Boolean(afterBlurSrc)}
                  className="absolute inset-0 z-[1] pointer-events-none"
                />
              </>
            )}
            <img
              ref={afterImgRef}
              src={afterSrc}
              alt={afterLabel || '改版后效果'}
              referrerPolicy="no-referrer"
              draggable={false}
              onLoad={(e) => {
                markImageLoaded(afterSrc);
                const { naturalWidth, naturalHeight } = e.currentTarget;
                if (naturalWidth > 0 && naturalHeight > 0) {
                  setAfterNatural({ w: naturalWidth, h: naturalHeight });
                }
              }}
              onError={() => setAfterFailed(true)}
              style={{ opacity: afterNatural ? 1 : 0 }}
              className={`${imgFitClass} transition-opacity duration-300`}
            />
          </>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 px-6 text-center bg-[#F4F4F4] text-[#737373]">
            <ImageOff className="w-5 h-5 text-[#A3A3A3]" />
            <span className="text-xs font-medium">
              {afterSrc ? '右侧（改版后）图片加载失败' : '暂未配置右侧（改版后）图片'}
            </span>
          </div>
        )}
      </div>

      {/* Overlay Clipped Layer: Before Image (Left Side) */}
      <div
        className="absolute inset-0 overflow-hidden pointer-events-none bg-[#E5E5E5]"
        style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
      >
        {showBeforeImg ? (
          <>
            {!beforeNatural && (
              <>
                {beforeBlurSrc && (
                  <img
                    src={beforeBlurSrc}
                    alt=""
                    aria-hidden="true"
                    className={`${imgFitClass} absolute inset-0 z-0 blur-[16px] scale-[1.06]`}
                  />
                )}
                <SkeletonShimmer
                  overlay={Boolean(beforeBlurSrc)}
                  className="absolute inset-0 z-[1] pointer-events-none"
                />
              </>
            )}
            <img
              ref={beforeImgRef}
              src={beforeSrc}
              alt={beforeLabel || '改版前效果'}
              referrerPolicy="no-referrer"
              draggable={false}
              onLoad={(e) => {
                markImageLoaded(beforeSrc);
                const { naturalWidth, naturalHeight } = e.currentTarget;
                if (naturalWidth > 0 && naturalHeight > 0) {
                  setBeforeNatural({ w: naturalWidth, h: naturalHeight });
                }
              }}
              onError={() => setBeforeFailed(true)}
              style={{ opacity: beforeNatural ? 1 : 0 }}
              className={`${imgFitClass} transition-opacity duration-300`}
            />
          </>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 px-6 text-center bg-[#E7E7E7] text-[#595959]">
            <ImageOff className="w-5 h-5 text-[#858585]" />
            <span className="text-xs font-medium">
              {beforeSrc ? '左侧（改版前）图片加载失败' : '暂未配置左侧（改版前）图片'}
            </span>
          </div>
        )}
      </div>

        {/* Corner Labels */}
        {beforeLabel && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-3 left-3 z-10 px-2.5 py-1 rounded-md bg-black/65 text-white text-[11px] font-mono backdrop-blur-xs transition-opacity"
            style={{ opacity: split > 14 ? 1 : 0 }}
          >
            {beforeLabel}
          </div>
        )}
        {afterLabel && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-3 right-3 z-10 px-2.5 py-1 rounded-md bg-white/90 text-[#111111] border border-black/10 text-[11px] font-mono backdrop-blur-xs transition-opacity"
            style={{ opacity: split < 86 ? 1 : 0 }}
          >
            {afterLabel}
          </div>
        )}

        {/* Vertical Divider Line + Handle */}
        <div
          aria-hidden="true"
          className="absolute top-0 bottom-0 w-[2px] -translate-x-1/2 bg-white shadow-[0_0_12px_rgba(0,0,0,0.45)] pointer-events-none z-20"
          style={{ left: `${split}%` }}
        >
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white text-[#111111] border border-[#111111]/15 shadow-lg flex items-center justify-center">
            <MoveHorizontal className="w-4 h-4 text-[#111111]" />
          </div>
        </div>

        {/* Accessible Range Fallback for Keyboard */}
        <input
          type="range"
          min={2}
          max={98}
          value={Math.round(split)}
          onChange={(e) => setSplit(Number(e.target.value))}
          aria-label={`拖动对比 ${beforeLabel} 与 ${afterLabel}`}
          className="sr-only"
        />
    </div>
  );

  return (
    <div ref={wrapperRef} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#595959]">
        <div className="inline-flex items-center gap-2 font-mono">
          <span>{beforeLabel || '改版前'}</span>
          <span aria-hidden="true" className="text-[#A3A3A3]">
            /
          </span>
          <span className="text-[#111111] font-medium">{afterLabel || '改版后'}</span>
        </div>
        <span className="font-mono text-[11px] text-[#737373] tabular-nums">
          左右拖动分割线对比 · {Math.round(split)}%
        </span>
      </div>

      {isScaledCentered ? (
        <div className="w-full rounded-2xl border border-[#E5E5E5] bg-[#F4F4F4] p-3 sm:p-5 flex justify-center">
          {stageElement}
        </div>
      ) : (
        stageElement
      )}

      {caption && <p className="text-xs sm:text-sm text-[#595959]">{caption}</p>}
    </div>
  );
}

interface RichContentBlocksViewProps {
  blocks: RichContentBlock[];
  onOpenLightbox?: (src: string, alt?: string) => void;
  variant?: 'default' | 'essay';
}

export function RichContentBlocksView({
  blocks,
  onOpenLightbox,
  variant = 'default',
}: RichContentBlocksViewProps) {
  const pendingAssets = usePendingAssetsMap();

  if (!blocks || blocks.length === 0) return null;

  const isEssay = variant === 'essay';

  return (
    <div className={isEssay ? 'space-y-9 sm:space-y-12' : 'space-y-10 sm:space-y-12'}>
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          return (
            <EditorialReveal
              key={block.id}
              y={24}
              className={
                isEssay
                  ? `${idx > 0 ? 'pt-10 border-t border-[#E5E5E5]' : ''} scroll-mt-24`
                  : undefined
              }
            >
              <div id={block.id} className="scroll-mt-24">
                {block.kicker && (
                  <p className="font-mono text-xs text-[#737373] mb-2.5 uppercase tracking-[0.14em]">
                    {block.kicker}
                  </p>
                )}
                <h2
                  className={
                    isEssay
                      ? 'text-2xl sm:text-[2rem] font-semibold tracking-tight leading-[1.24] text-[#111111]'
                      : 'text-2xl sm:text-3xl font-semibold tracking-tight text-[#111111]'
                  }
                >
                  {block.text}
                </h2>
              </div>
            </EditorialReveal>
          );
        }

        if (block.type === 'paragraph') {
          return (
            <EditorialReveal key={block.id} y={20}>
              <p
                className={
                  isEssay
                    ? 'w-full text-[15.5px] sm:text-[17px] leading-[1.92] text-[#262626] whitespace-pre-line'
                    : 'w-full text-base leading-[1.85] text-[#262626] whitespace-pre-line'
                }
              >
                {renderInlineLinks(block.text)}
              </p>
            </EditorialReveal>
          );
        }

        if (block.type === 'image') {
          const imgSrc = resolveAssetSrc(block.src, pendingAssets);
          return (
            <EditorialReveal key={block.id} y={28} className="space-y-3">
              <div
                role="button"
                tabIndex={0}
                data-cursor="view"
                onClick={() => imgSrc && onOpenLightbox?.(imgSrc, block.caption || '作品详情图')}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && imgSrc) {
                    e.preventDefault();
                    onOpenLightbox?.(imgSrc, block.caption || '作品详情图');
                  }
                }}
                className="group relative w-full rounded-2xl overflow-hidden border border-[#E5E5E5] bg-[#EDEDED] cursor-zoom-in focus-visible:outline-none"
              >
                {imgSrc ? (
                  <>
                    <SmartImage
                      src={imgSrc}
                      alt={block.caption || '作品图文展示'}
                      referrerPolicy="no-referrer"
                      loading={idx < 4 ? 'eager' : undefined}
                      nearViewportMargin={idx >= 4 ? '1400px 0px' : undefined}
                      wrapperClassName="w-full"
                      placeholderClassName="min-h-[220px] sm:min-h-[300px]"
                      className="w-full h-auto object-cover transition-transform duration-500 group-hover:scale-[1.015]"
                    />
                    <div className="absolute top-3 right-3 p-2 rounded-full bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity backdrop-blur-xs">
                      <Maximize2 className="w-4 h-4" />
                    </div>
                  </>
                ) : (
                  <div className="aspect-[16/9] flex items-center justify-center text-xs text-[#858585]">
                    暂未配置图片
                  </div>
                )}
              </div>
              {block.caption && (
                <p className="text-xs sm:text-sm text-[#595959]">{block.caption}</p>
              )}
            </EditorialReveal>
          );
        }

        if (block.type === 'image_pair') {
          return (
            <ImageRowBlockView
              key={block.id}
              block={block}
              idx={idx}
              pendingAssets={pendingAssets}
              onOpenLightbox={onOpenLightbox}
            />
          );
        }

        if (block.type === 'before_after') {
          const before = resolveAssetSrc(block.beforeSrc, pendingAssets);
          const after = resolveAssetSrc(block.afterSrc, pendingAssets);
          return (
            <EditorialReveal key={block.id} y={28}>
              <InteractiveBeforeAfterSlider
                beforeSrc={before}
                afterSrc={after}
                beforeLabel={block.beforeLabel}
                afterLabel={block.afterLabel}
                caption={block.caption}
                aspectRatio={block.aspectRatio}
              />
            </EditorialReveal>
          );
        }

        if (block.type === 'media_text') {
          const imgSrc = resolveAssetSrc(block.src, pendingAssets);
          const imageRight = block.layout === 'image-right';
          return (
            <EditorialReveal
              key={block.id}
              y={28}
              className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-center"
            >
              <div
                role="button"
                tabIndex={0}
                data-cursor="view"
                onClick={() => imgSrc && onOpenLightbox?.(imgSrc, block.title || '图文混排图片')}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && imgSrc) {
                    e.preventDefault();
                    onOpenLightbox?.(imgSrc, block.title || '图文混排图片');
                  }
                }}
                className={`group relative lg:col-span-7 aspect-[16/10] rounded-2xl overflow-hidden border border-[#E5E5E5] bg-[#F4F4F4] flex items-center justify-center cursor-zoom-in focus-visible:outline-none ${
                  imageRight ? 'lg:order-2' : ''
                }`}
              >
                {imgSrc && (
                  <>
                    <SmartImage
                      src={imgSrc}
                      alt={block.title || '图文混排图片'}
                      referrerPolicy="no-referrer"
                      loading={idx < 4 ? 'eager' : undefined}
                      nearViewportMargin={idx >= 4 ? '1400px 0px' : undefined}
                      wrapperClassName="w-full h-full"
                      className="w-full h-full object-contain object-center transition-transform duration-500 group-hover:scale-[1.02]"
                    />
                    <div className="absolute top-3 right-3 p-2 rounded-full bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity backdrop-blur-xs">
                      <Maximize2 className="w-4 h-4" />
                    </div>
                  </>
                )}
              </div>
              <div className={`lg:col-span-5 space-y-3 ${imageRight ? 'lg:order-1' : ''}`}>
                {block.title && (
                  <h3 className="text-lg sm:text-xl font-semibold text-[#111111]">{block.title}</h3>
                )}
                <p className="text-sm sm:text-base leading-relaxed text-[#595959] whitespace-pre-line">
                  {renderInlineLinks(block.text)}
                </p>
              </div>
            </EditorialReveal>
          );
        }

        if (block.type === 'video') {
          return (
            <EditorialReveal key={block.id} y={28}>
              <VideoPlayerBox
                url={block.url}
                title={block.title}
                caption={block.caption}
              />
            </EditorialReveal>
          );
        }

        if (block.type === 'quote') {
          return (
            <EditorialReveal key={block.id} y={20}>
              <blockquote
                className={
                  isEssay
                    ? 'w-full rounded-r-2xl bg-white border border-[#E5E5E5] border-l-4 border-l-[#111111] px-6 py-5 sm:px-8 sm:py-7 space-y-3'
                    : 'w-full pl-5 border-l-2 border-[#111111] py-1'
                }
              >
                <p
                  className={
                    isEssay
                      ? 'text-base sm:text-[18px] leading-[1.8] text-[#111111] font-medium'
                      : 'text-base sm:text-lg leading-relaxed text-[#111111]'
                  }
                >
                  “{block.text}”
                </p>
                {block.source && (() => {
                  const safeSourceHref = getSafeHref(block.sourceUrl);
                  return (
                    <footer className="mt-2 font-mono text-xs text-[#666666] flex flex-wrap items-center gap-1.5">
                      <span>—</span>
                      {safeSourceHref ? (
                        <a
                          href={safeSourceHref}
                          target={safeSourceHref.startsWith('/') ? undefined : '_blank'}
                          rel={safeSourceHref.startsWith('/') ? undefined : 'noopener noreferrer'}
                          className="inline-flex items-center gap-1.5 text-[#595959] underline underline-offset-4 decoration-[#BFBFBF] hover:text-[#111111] hover:decoration-[#111111] transition-colors"
                        >
                          <Link2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{block.source}</span>
                        </a>
                      ) : (
                        <span>{block.source}</span>
                      )}
                    </footer>
                  );
                })()}
              </blockquote>
            </EditorialReveal>
          );
        }

        if (block.type === 'key_cards') {
          const cards = block.cards || [];
          if (cards.length === 0) return null;
          const isFiveCards = cards.length === 5 && block.columns !== 2;
          const colsClass = isFiveCards
            ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-6'
            : block.columns === 2
              ? 'grid-cols-1 md:grid-cols-2'
              : 'grid-cols-1 md:grid-cols-3';
          return (
            <EditorialReveal key={block.id} y={22} className="space-y-6">
              {(block.kicker || block.heading) && (
                <div>
                  {block.kicker && (
                    <p className="font-mono text-xs uppercase tracking-wider text-[#737373] mb-2">
                      {block.kicker}
                    </p>
                  )}
                  {block.heading && (
                    <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#111111]">
                      {block.heading}
                    </h2>
                  )}
                </div>
              )}
              <div className={`grid ${colsClass} gap-6`}>
                {cards.map((card, idx) => {
                  const spanClass = isFiveCards
                    ? idx < 3
                      ? 'lg:col-span-2'
                      : idx === 4
                        ? 'sm:col-span-2 lg:col-span-3'
                        : 'lg:col-span-3'
                    : '';
                  return (
                    <div
                      key={`${block.id}-card-${idx}`}
                      className={`p-6 sm:p-7 rounded-2xl bg-white border border-[#E5E5E5] space-y-4 flex flex-col justify-start ${spanClass}`}
                    >
                      {card.index && (
                        <span className="font-serif italic text-2xl text-[#737373]">
                          {card.index}
                        </span>
                      )}
                      <div className="space-y-2.5">
                        {card.title && (
                          <h3 className="text-lg font-semibold text-[#111111]">{card.title}</h3>
                        )}
                        {card.description && (
                          <p className="text-sm leading-relaxed text-[#595959] whitespace-pre-line">
                            {renderInlineLinks(card.description)}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </EditorialReveal>
          );
        }

        if (block.type === 'flipbook') {
          return (
            <EditorialReveal key={block.id} y={24}>
              <FlipbookBlockView
                title={block.title}
                caption={block.caption}
                pageAspect={block.pageAspect}
                pages={block.pages || []}
                onOpenLightbox={onOpenLightbox}
              />
            </EditorialReveal>
          );
        }

        if (block.type === 'device_preview') {
          return (
            <EditorialReveal key={block.id} y={24}>
              <DevicePreviewBlockView
                device={block.device}
                src={block.src}
                title={block.title}
                caption={block.caption}
                screenLabel={block.screenLabel}
                linkUrl={block.linkUrl}
                linkLabel={block.linkLabel}
                onOpenLightbox={onOpenLightbox}
              />
            </EditorialReveal>
          );
        }

        if (block.type === 'ppt_stage') {
          return (
            <EditorialReveal key={block.id} y={24}>
              <PptStageBlockView
                title={block.title}
                caption={block.caption}
                aspectRatio={block.aspectRatio}
                slides={block.slides || []}
              />
            </EditorialReveal>
          );
        }

        if (block.type === 'live_preview') {
          return (
            <EditorialReveal key={block.id} y={24}>
              <LivePreviewBlockView
                title={block.title}
                caption={block.caption}
                url={block.url}
                defaultMode={block.defaultMode}
                allowModeSwitch={block.allowModeSwitch}
                showUrlBar={block.showUrlBar}
                desktopHeight={block.desktopHeight}
              />
            </EditorialReveal>
          );
        }

        if (block.type === 'links') {
          const validItems = (block.items || [])
            .map((item) => ({
              ...item,
              safeHref: getSafeHref(item.url),
            }))
            .filter((item) => Boolean(item.label?.trim() && item.safeHref));
          if (validItems.length === 0) return null;
          return (
            <EditorialReveal key={block.id} y={20} className="space-y-5 pt-4">
              {(block.kicker || block.heading) && (
                <div>
                  {block.kicker && (
                    <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#737373] mb-2">
                      {block.kicker}
                    </p>
                  )}
                  {block.heading && (
                    <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#111111]">
                      {block.heading}
                    </h2>
                  )}
                </div>
              )}
              <ul className="divide-y divide-[#EAEAEA] border-y border-[#E5E5E5]">
                {validItems.map((item, itemIdx) => {
                  const isInternal = item.safeHref!.startsWith('/');
                  return (
                    <li
                      key={`${block.id}-link-${itemIdx}`}
                      className="py-4 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1.5 sm:gap-6"
                    >
                      <div className="space-y-1 min-w-0">
                        <a
                          href={item.safeHref!}
                          target={isInternal ? undefined : '_blank'}
                          rel={isInternal ? undefined : 'noopener noreferrer'}
                          className="group inline-flex items-baseline gap-2 text-sm sm:text-[15px] font-medium text-[#111111] underline underline-offset-4 decoration-[#C4C4C4] hover:decoration-[#111111] transition-colors"
                        >
                          <Link2
                            className="w-3.5 h-3.5 shrink-0 translate-y-[2px] text-[#737373] group-hover:text-[#111111] transition-colors"
                            aria-hidden="true"
                          />
                          <span>{item.label}</span>
                        </a>
                        {item.note && (
                          <p className="text-xs sm:text-[13px] leading-relaxed text-[#666666] pl-5.5">
                            {item.note}
                          </p>
                        )}
                      </div>
                      {item.source && (
                        <span className="font-mono text-[11px] text-[#737373] shrink-0 pl-5.5 sm:pl-0">
                          {item.source}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </EditorialReveal>
          );
        }

        return null;
      })}
    </div>
  );
}
