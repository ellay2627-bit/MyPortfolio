import {
  ImgHTMLAttributes,
  MouseEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { RefreshCw } from 'lucide-react';
import { useBlurPlaceholder } from '../utils/lqip';
import {
  isImageMarkedLoaded,
  markImageLoaded,
  subscribeImageLoaded,
} from '../utils/imagePreloader';

interface SkeletonShimmerProps {
  tone?: 'light' | 'dark';
  overlay?: boolean;
  className?: string;
}

/**
 * Whisper-soft editorial skeleton shimmer shown gently while an image is still loading.
 */
export function SkeletonShimmer({
  tone = 'light',
  overlay = false,
  className = '',
}: SkeletonShimmerProps) {
  const hasExplicitPosition = /(?:^|\s)(?:absolute|fixed|sticky|relative)\b/.test(className);
  const shimmerClass = overlay
    ? tone === 'dark'
      ? 'ellay-skeleton-shimmer-overlay-dark'
      : 'ellay-skeleton-shimmer-overlay'
    : tone === 'dark'
    ? 'ellay-skeleton-shimmer-dark'
    : 'ellay-skeleton-shimmer';

  return (
    <div
      aria-hidden="true"
      className={`${hasExplicitPosition ? '' : 'relative '}overflow-hidden ${shimmerClass} ${className}`}
    />
  );
}

interface SmartImageProps extends ImgHTMLAttributes<HTMLImageElement> {
  wrapperClassName?: string;
  placeholderClassName?: string;
  tone?: 'light' | 'dark';
  showSlowHint?: boolean;
  /**
   * When set (e.g. "1400px 0px"), delays mounting the <img> until its layout container approaches
   * the viewport, then mounts it with eager/normal priority instead of browser lazy-load throttling.
   */
  nearViewportMargin?: string;
}

function appendRetryParam(rawSrc: string, attempt: number): string {
  if (attempt <= 0 || rawSrc.startsWith('data:') || rawSrc.startsWith('blob:')) {
    return rawSrc;
  }
  const sep = rawSrc.includes('?') ? '&' : '?';
  return `${rawSrc}${sep}_r=${attempt}`;
}

/**
 * Image component with instant LQIP blur-up preview + editorial skeleton shimmer while loading,
 * gentle slow-network feedback + manual retry if a large asset stalls over cross-border links,
 * and zero-flash instant reveal when already present in memory / CacheStorage / Modal cache.
 */
export function SmartImage({
  src,
  alt = '',
  className = '',
  wrapperClassName = 'w-full h-full',
  placeholderClassName = '',
  tone = 'light',
  showSlowHint = true,
  nearViewportMargin,
  style,
  onLoad,
  onError,
  ...rest
}: SmartImageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const autoRetriedRef = useRef<string | null>(null);
  const autoRetryTimerRef = useRef<number | null>(null);

  const [autoRetryCount, setAutoRetryCount] = useState(0);
  const [manualRetryCount, setManualRetryCount] = useState(0);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(() =>
    src && isImageMarkedLoaded(src) ? src : null
  );
  const [settledSrc, setSettledSrc] = useState<string | null>(() =>
    src && isImageMarkedLoaded(src) ? src : null
  );
  const [erroredSrc, setErroredSrc] = useState<string | null>(null);
  const [slowLevel, setSlowLevel] = useState<0 | 1 | 2>(0);
  const [nearViewport, setNearViewport] = useState<boolean>(
    () => !nearViewportMargin || Boolean(src && isImageMarkedLoaded(src))
  );

  // Reset retry/slow state when caller changes src
  useEffect(() => {
    if (autoRetryTimerRef.current !== null) {
      window.clearTimeout(autoRetryTimerRef.current);
      autoRetryTimerRef.current = null;
    }
    setAutoRetryCount(0);
    setManualRetryCount(0);
    setSlowLevel(0);
    setErroredSrc(null);
    setNearViewport(!nearViewportMargin || Boolean(src && isImageMarkedLoaded(src)));
    if (src && isImageMarkedLoaded(src)) {
      setLoadedSrc(src);
      setSettledSrc(src);
    }
  }, [src, nearViewportMargin]);

  // Observe outer sized container so offscreen blocks mount cleanly before reaching viewport
  useEffect(() => {
    if (!nearViewportMargin || nearViewport) return;
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setNearViewport(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNearViewport(true);
          observer.disconnect();
        }
      },
      { rootMargin: nearViewportMargin }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [nearViewportMargin, nearViewport]);

  const activeSrc = src ? appendRetryParam(src, manualRetryCount) : undefined;
  const blurSrc = useBlurPlaceholder(src);
  const shouldRenderImg = Boolean(activeSrc && nearViewport);
  const isLoaded = Boolean(
    activeSrc && (loadedSrc === activeSrc || isImageMarkedLoaded(activeSrc))
  );
  const isSettled = Boolean(activeSrc && settledSrc === activeSrc);
  const isErrored = Boolean(activeSrc && erroredSrc === activeSrc);

  // Subscribe to global loaded registry so Lightbox / preloader completion reveals card immediately
  useEffect(() => {
    if (!activeSrc) return;
    if (isImageMarkedLoaded(activeSrc)) {
      setLoadedSrc(activeSrc);
      setSettledSrc(activeSrc);
      setErroredSrc(null);
      setSlowLevel(0);
      setNearViewport(true);
      return;
    }
    return subscribeImageLoaded(activeSrc, () => {
      setLoadedSrc(activeSrc);
      setSettledSrc(activeSrc);
      setErroredSrc(null);
      setSlowLevel(0);
      setNearViewport(true);
    });
  }, [activeSrc]);

  // Wait for the 300ms HD fade-in before unmounting the blur+shimmer backdrop
  useEffect(() => {
    if (!activeSrc || !isLoaded || isSettled) return;
    const timer = window.setTimeout(() => setSettledSrc(activeSrc), 340);
    return () => window.clearTimeout(timer);
  }, [activeSrc, isLoaded, isSettled]);

  // Show subtle reassuring status only when an actually-fetching image takes >4.5s / >14s
  useEffect(() => {
    if (!shouldRenderImg || !activeSrc || isLoaded || isErrored || !showSlowHint) {
      setSlowLevel(0);
      return;
    }

    setSlowLevel(0);
    const tSlow = window.setTimeout(() => setSlowLevel(1), 4500);
    const tStalled = window.setTimeout(() => setSlowLevel(2), 14000);

    return () => {
      window.clearTimeout(tSlow);
      window.clearTimeout(tStalled);
    };
  }, [shouldRenderImg, activeSrc, isLoaded, isErrored, showSlowHint]);

  // Fallback poll: detect if browser completed a cached/shared image without triggering onLoad
  useEffect(() => {
    if (!shouldRenderImg || !activeSrc || isLoaded || isErrored) return;
    const interval = window.setInterval(() => {
      const node = imgRef.current;
      if (node && node.complete && node.naturalWidth > 0) {
        markImageLoaded(activeSrc);
        setLoadedSrc(activeSrc);
        setSettledSrc(activeSrc);
        setSlowLevel(0);
      }
    }, 350);
    return () => window.clearInterval(interval);
  }, [shouldRenderImg, activeSrc, isLoaded, isErrored]);

  const checkImmediateComplete = useCallback(
    (node: HTMLImageElement | null) => {
      if (!node || !activeSrc) return;
      if (node.complete && node.naturalWidth > 0) {
        markImageLoaded(activeSrc);
        setLoadedSrc(activeSrc);
        setSettledSrc(activeSrc);
      }
    },
    [activeSrc]
  );

  useLayoutEffect(() => {
    checkImmediateComplete(imgRef.current);
  }, [checkImmediateComplete, shouldRenderImg, autoRetryCount, manualRetryCount]);

  const setRef = useCallback(
    (node: HTMLImageElement | null) => {
      imgRef.current = node;
      checkImmediateComplete(node);
    },
    [checkImmediateComplete]
  );

  const triggerManualRetry = (e: MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setErroredSrc(null);
    setSettledSrc(null);
    setSlowLevel(0);
    setNearViewport(true);
    setManualRetryCount((c) => c + 1);
  };

  const showPlaceholderBackdrop = Boolean(activeSrc && !isSettled && !isErrored);
  const isFullHeight = wrapperClassName.includes('h-full');
  const isDark = tone === 'dark';
  const blurFitClass = className.includes('object-contain') ? 'object-contain' : 'object-cover';
  const { loading: callerLoading, decoding: callerDecoding, ...imgRest } = rest;
  const effectiveLoading = nearViewportMargin ? 'eager' : callerLoading;

  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden ${wrapperClassName} ${
        (activeSrc && !isLoaded && !isErrored) || isErrored ? placeholderClassName : ''
      }`}
    >
      {showPlaceholderBackdrop && (
        <div
          aria-hidden="true"
          className={`absolute inset-0 pointer-events-none transition-opacity duration-300 ease-out ${
            isLoaded ? 'opacity-0' : 'opacity-100'
          }`}
        >
          {blurSrc && (
            <img
              src={blurSrc}
              alt=""
              aria-hidden="true"
              draggable={false}
              className={`absolute inset-0 z-0 w-full h-full ${blurFitClass} blur-[16px] scale-[1.08] pointer-events-none select-none`}
            />
          )}

          <SkeletonShimmer
            tone={tone}
            overlay={Boolean(blurSrc)}
            className="absolute inset-0 z-[1] pointer-events-none"
          />
        </div>
      )}

      {Boolean(activeSrc && !isLoaded && !isErrored) && slowLevel > 0 && showSlowHint && (
        <div
          className={`absolute inset-0 z-[3] flex flex-col items-center justify-center gap-2 px-4 text-center ${
            slowLevel === 2 ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          <span
            className={`inline-flex items-center gap-1.5 font-mono text-[11px] tracking-wide px-2.5 py-1 rounded-md ${
              blurSrc
                ? isDark
                  ? 'bg-black/55 text-white/90 backdrop-blur-xs'
                  : 'bg-white/75 text-[#333333] backdrop-blur-xs'
                : isDark
                ? 'text-white/65'
                : 'text-[#666666]'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                isDark ? 'bg-white/75' : 'bg-[#555555]'
              }`}
            />
            {slowLevel === 1 ? '正在加载高清图…' : '当前网络较慢，仍在读取图片'}
          </span>
          {slowLevel === 2 && (
            <button
              type="button"
              onClick={triggerManualRetry}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-mono transition-colors ${
                isDark
                  ? 'border-white/25 bg-black/60 text-white/90 hover:bg-white/20 backdrop-blur-xs'
                  : 'border-black/15 bg-white/90 text-[#111111] hover:border-[#111111] backdrop-blur-xs'
              }`}
            >
              <RefreshCw className="w-3 h-3" />
              <span>重新请求</span>
            </button>
          )}
        </div>
      )}

      {isErrored && (
        <div
          className={`absolute inset-0 z-[3] flex flex-col items-center justify-center gap-2 px-4 text-center ${
            isDark ? 'bg-zinc-900/90 text-white/75' : 'bg-[#EFEFEF]/95 text-[#595959]'
          }`}
        >
          <span className="font-mono text-[11px]">图片加载超时</span>
          <button
            type="button"
            onClick={triggerManualRetry}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-mono transition-colors ${
              isDark
                ? 'border-white/25 bg-white/10 text-white hover:bg-white/20'
                : 'border-black/15 bg-white text-[#111111] hover:border-[#111111]'
            }`}
          >
            <RefreshCw className="w-3 h-3" />
            <span>点击重试</span>
          </button>
        </div>
      )}

      <span
        className={`relative z-[2] block w-full transition-opacity duration-300 ease-out ${
          isFullHeight ? 'h-full' : ''
        }`}
        style={{ opacity: isLoaded ? 1 : 0 }}
      >
        {shouldRenderImg && (
          <img
            key={`${autoRetryCount}-${manualRetryCount}`}
            ref={setRef}
            src={activeSrc}
            alt={alt}
            loading={effectiveLoading}
            decoding={callerDecoding ?? (isLoaded ? 'sync' : 'auto')}
            onLoad={(e) => {
              if (activeSrc) {
                markImageLoaded(activeSrc);
                setLoadedSrc(activeSrc);
              }
              setSlowLevel(0);
              onLoad?.(e);
            }}
            onError={(e) => {
              // Auto-retry once using the SAME clean URL (keeps cache & Lightbox in sync)
              if (
                src &&
                autoRetryCount === 0 &&
                manualRetryCount === 0 &&
                autoRetriedRef.current !== src
              ) {
                autoRetriedRef.current = src;
                autoRetryTimerRef.current = window.setTimeout(() => {
                  setAutoRetryCount(1);
                }, 800);
                return;
              }
              if (activeSrc) setErroredSrc(activeSrc);
              setSlowLevel(0);
              onError?.(e);
            }}
            style={style}
            className={className}
            {...imgRest}
          />
        )}
      </span>
    </div>
  );
}
