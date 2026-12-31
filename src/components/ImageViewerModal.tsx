import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Download, Minimize2, ZoomIn, ZoomOut, X } from 'lucide-react';
import { SkeletonShimmer } from './SmartImage';
import { useBlurPlaceholder } from '../utils/lqip';
import { markImageLoaded } from '../utils/imagePreloader';

interface ImageViewerModalProps {
  src: string | null;
  alt?: string;
  onClose: () => void;
}

export function ImageViewerModal({ src, alt, onClose }: ImageViewerModalProps) {
  const [scale, setScale] = useState(1);
  const [dragging, setDragging] = useState(false);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);

  useEffect(() => {
    setScale(1);
    setPosition({ x: 0, y: 0 });
  }, [src]);

  useEffect(() => {
    if (!src) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [src, onClose]);

  const blurSrc = useBlurPlaceholder(src);

  if (!src || typeof document === 'undefined') return null;

  const handleDownload = async () => {
    const extMatch = src.split('?')[0].match(/\.(webp|png|jpe?g|gif|svg)$/i);
    const ext = extMatch ? extMatch[1].toLowerCase() : 'webp';
    try {
      const res = await fetch(src);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = alt ? `${alt.slice(0, 30)}.${ext}` : `ellay-portfolio-image.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      const a = document.createElement('a');
      a.href = src;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  };

  return createPortal(
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        data-cursor-theme="dark"
        data-cursor-prominent="true"
        data-fullscreen-overlay="true"
        data-image-viewer="true"
        className="fixed inset-0 z-[220] bg-black/92 backdrop-blur-md flex items-center justify-center p-4 sm:p-8 select-none"
        onClick={onClose}
      >
        {/* Floating Controls Bar */}
        <div
          className="absolute top-5 right-5 sm:top-8 sm:right-8 z-50 flex items-center gap-2 p-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-white shadow-lg"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.5, s - 0.25))}
            title="缩小"
            className="p-2 rounded-full hover:bg-white/20 transition-colors"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="font-mono text-xs tabular-nums px-2 text-white/90">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(4, s + 0.25))}
            title="放大"
            className="p-2 rounded-full hover:bg-white/20 transition-colors"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setScale(1);
              setPosition({ x: 0, y: 0 });
            }}
            title="重置缩放"
            className="p-2 rounded-full hover:bg-white/20 transition-colors"
          >
            <Minimize2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleDownload}
            title="下载原图"
            className="p-2 rounded-full hover:bg-white/20 transition-colors"
          >
            <Download className="w-4 h-4" />
          </button>
          <div className="w-[1px] h-4 bg-white/20 my-auto" />
          <button
            type="button"
            onClick={onClose}
            title="关闭 (Esc)"
            className="p-2 rounded-full hover:bg-white/20 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Image Stage */}
        <div
          className="relative w-full h-full flex items-center justify-center overflow-hidden cursor-grab active:cursor-grabbing"
          onWheel={(e) => {
            e.stopPropagation();
            const delta = e.deltaY < 0 ? 0.15 : -0.15;
            setScale((s) => Math.max(0.5, Math.min(4, Math.round((s + delta) * 100) / 100)));
          }}
          onMouseDown={(e) => {
            if (e.button !== 0) return;
            setDragging(true);
            setDragStart({ x: e.clientX - position.x, y: e.clientY - position.y });
          }}
          onMouseMove={(e) => {
            if (!dragging) return;
            setPosition({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
          }}
          onMouseUp={() => setDragging(false)}
          onMouseLeave={() => setDragging(false)}
          onClick={(e) => e.stopPropagation()}
        >
          {loadedSrc !== src && (
            <div className="relative w-[min(78vw,780px)] aspect-[16/10] rounded-xl overflow-hidden pointer-events-none">
              {blurSrc && (
                <img
                  src={blurSrc}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-contain blur-[16px] scale-[1.06]"
                />
              )}
              <SkeletonShimmer
                tone="dark"
                overlay={Boolean(blurSrc)}
                className="absolute inset-0 rounded-xl pointer-events-none"
              />
            </div>
          )}
          <motion.img
            ref={(node) => {
              if (node && src && node.complete && node.naturalWidth > 0 && loadedSrc !== src) {
                markImageLoaded(src);
                setLoadedSrc(src);
              }
            }}
            src={src}
            alt={alt || '大图查看'}
            referrerPolicy="no-referrer"
            onLoad={() => {
              markImageLoaded(src);
              setLoadedSrc(src);
            }}
            onError={() => setLoadedSrc(src)}
            style={{
              scale,
              x: position.x,
              y: position.y,
              opacity: loadedSrc === src ? 1 : 0,
            }}
            className={`${
              loadedSrc === src ? 'relative' : 'absolute'
            } max-w-[92vw] max-h-[88vh] object-contain rounded-lg shadow-2xl transition-[transform,opacity] duration-200 pointer-events-none`}
            draggable={false}
          />
        </div>
      </motion.div>
    </AnimatePresence>,
    document.body
  );
}

