import { ImgHTMLAttributes, useCallback, useLayoutEffect, useRef, useState } from 'react';

interface SkeletonShimmerProps {
  tone?: 'light' | 'dark';
  className?: string;
}

/**
 * Whisper-soft editorial skeleton shimmer shown gently while an image is still loading.
 */
export function SkeletonShimmer({ tone = 'light', className = '' }: SkeletonShimmerProps) {
  return (
    <div
      aria-hidden="true"
      className={`${
        tone === 'dark' ? 'ellay-skeleton-shimmer-dark' : 'ellay-skeleton-shimmer'
      } ${className}`}
    />
  );
}

interface SmartImageProps extends ImgHTMLAttributes<HTMLImageElement> {
  wrapperClassName?: string;
  placeholderClassName?: string;
  tone?: 'light' | 'dark';
}

/**
 * Image component with subtle editorial skeleton shimmer while loading and zero-flash instant reveal
 * when already present in memory / CacheStorage. Preserves all caller CSS transforms on <img>.
 */
export function SmartImage({
  src,
  alt = '',
  className = '',
  wrapperClassName = 'w-full h-full',
  placeholderClassName = '',
  tone = 'light',
  style,
  onLoad,
  onError,
  ...rest
}: SmartImageProps) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [erroredSrc, setErroredSrc] = useState<string | null>(null);

  const isLoaded = Boolean(src && loadedSrc === src);
  const isErrored = Boolean(src && erroredSrc === src);

  const checkImmediateComplete = useCallback(
    (node: HTMLImageElement | null) => {
      if (!node || !src) return;
      if (node.complete && node.naturalWidth > 0) {
        setLoadedSrc(src);
      }
    },
    [src]
  );

  useLayoutEffect(() => {
    checkImmediateComplete(imgRef.current);
  }, [checkImmediateComplete]);

  const setRef = useCallback(
    (node: HTMLImageElement | null) => {
      imgRef.current = node;
      checkImmediateComplete(node);
    },
    [checkImmediateComplete]
  );

  const isVisible = isLoaded || isErrored;
  const showSkeleton = Boolean(src && !isVisible);
  const isFullHeight = wrapperClassName.includes('h-full');

  return (
    <div
      className={`relative overflow-hidden ${wrapperClassName} ${
        showSkeleton ? placeholderClassName : ''
      }`}
    >
      {showSkeleton && (
        <SkeletonShimmer tone={tone} className="absolute inset-0 z-0 pointer-events-none" />
      )}
      <span
        className={`relative z-[1] block w-full transition-opacity duration-300 ease-out ${
          isFullHeight ? 'h-full' : ''
        }`}
        style={{ opacity: isVisible ? 1 : 0 }}
      >
        <img
          ref={setRef}
          src={src}
          alt={alt}
          decoding={rest.decoding ?? 'async'}
          onLoad={(e) => {
            if (src) setLoadedSrc(src);
            onLoad?.(e);
          }}
          onError={(e) => {
            if (src) setErroredSrc(src);
            onError?.(e);
          }}
          style={style}
          className={className}
          {...rest}
        />
      </span>
    </div>
  );
}
