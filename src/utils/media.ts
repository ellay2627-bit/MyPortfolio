export interface ParsedVideoSource {
  kind: 'bilibili' | 'video' | 'link' | 'none';
  embedUrl?: string;
  originalUrl: string;
  bvid?: string;
}

/**
 * 解析 Bilibili 链接或 BV/av 号为可直接内嵌播放的播放器地址；
 * 同时兼容 .mp4/.webm 直链视频与通用外部链接。
 */
export function parseVideoSource(rawInput?: string): ParsedVideoSource {
  const input = (rawInput || '').trim();
  if (!input) {
    return { kind: 'none', originalUrl: '' };
  }

  const bvMatch = input.match(/(BV[a-zA-Z0-9]{10,})/);
  if (bvMatch) {
    const bvid = bvMatch[1];
    const originalUrl = input.startsWith('http')
      ? input
      : `https://www.bilibili.com/video/${bvid}`;
    return {
      kind: 'bilibili',
      bvid,
      originalUrl,
      embedUrl: `https://player.bilibili.com/player.html?bvid=${bvid}&page=1&high_quality=1&danmaku=0&autoplay=0`,
    };
  }

  const avMatch = input.match(/(?:bilibili\.com\/video\/)?av(\d+)/i);
  if (avMatch) {
    const aid = avMatch[1];
    const originalUrl = input.startsWith('http')
      ? input
      : `https://www.bilibili.com/video/av${aid}`;
    return {
      kind: 'bilibili',
      originalUrl,
      embedUrl: `https://player.bilibili.com/player.html?aid=${aid}&page=1&high_quality=1&danmaku=0&autoplay=0`,
    };
  }

  if (/\.(mp4|webm|mov)(\?.*)?$/i.test(input)) {
    return {
      kind: 'video',
      originalUrl: input,
      embedUrl: input,
    };
  }

  if (input.startsWith('http')) {
    return {
      kind: 'link',
      originalUrl: input,
    };
  }

  return { kind: 'none', originalUrl: input };
}

export function sanitizeUploadFilename(name: string): string {
  const dotIdx = name.lastIndexOf('.');
  const rawBase = dotIdx > 0 ? name.slice(0, dotIdx) : name;
  const rawExt = dotIdx > 0 ? name.slice(dotIdx).toLowerCase() : '.png';
  const safeBase = rawBase
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  const stamp = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 6);
  return `${safeBase || 'img'}-${stamp}-${rand}${rawExt}`;
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

/**
 * Automatically converts static PNG/JPG/BMP uploads to compressed WebP in the browser
 * when doing so produces a smaller file, preserving animated GIFs, SVGs, and tall long-scroll widths.
 */
export async function optimizeStaticImageToWebp(file: File): Promise<File> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return file;
  const mime = (file.type || '').toLowerCase();
  const ext = file.name.split('.').pop()?.toLowerCase() || '';

  // Keep animated GIFs, vector SVGs, and already-small WebPs untouched
  if (
    mime === 'image/gif' ||
    mime === 'image/svg+xml' ||
    ext === 'gif' ||
    ext === 'svg' ||
    ((mime === 'image/webp' || ext === 'webp') && file.size < 1.2 * 1024 * 1024)
  ) {
    return file;
  }

  const isRaster =
    mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'bmp', 'webp'].includes(ext);
  if (!isRaster) return file;

  try {
    let sourceWidth = 0;
    let sourceHeight = 0;
    let drawSource: CanvasImageSource | null = null;
    let cleanupBitmap: (() => void) | null = null;

    if (typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(file);
      sourceWidth = bitmap.width;
      sourceHeight = bitmap.height;
      drawSource = bitmap;
      cleanupBitmap = () => bitmap.close();
    } else {
      const objUrl = URL.createObjectURL(file);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('decode failed'));
          el.src = objUrl;
        });
        sourceWidth = img.naturalWidth;
        sourceHeight = img.naturalHeight;
        drawSource = img;
      } finally {
        URL.revokeObjectURL(objUrl);
      }
    }

    if (!drawSource || sourceWidth <= 0 || sourceHeight <= 0) {
      cleanupBitmap?.();
      return file;
    }

    // Respect ultra-tall mobile long-scroll images: only downscale extreme width (>2600px) or >20MP total pixels
    const MAX_WIDTH = 2600;
    const MAX_PIXELS = 20_000_000;
    let scale = 1;
    if (sourceWidth > MAX_WIDTH) {
      scale = Math.min(scale, MAX_WIDTH / sourceWidth);
    }
    if (sourceWidth * sourceHeight * scale * scale > MAX_PIXELS) {
      scale = Math.min(scale, Math.sqrt(MAX_PIXELS / (sourceWidth * sourceHeight)));
    }

    const targetW = Math.max(1, Math.round(sourceWidth * scale));
    const targetH = Math.max(1, Math.round(sourceHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      cleanupBitmap?.();
      return file;
    }

    ctx.drawImage(drawSource, 0, 0, targetW, targetH);
    cleanupBitmap?.();

    const webpBlob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((blob) => resolve(blob), 'image/webp', 0.84);
    });

    // Keep whichever file is genuinely smaller (skip if browser lacks WebP encode or result swelled)
    if (!webpBlob || webpBlob.size <= 0 || webpBlob.size >= file.size * 0.96) {
      return file;
    }

    const dotIdx = file.name.lastIndexOf('.');
    const baseName = dotIdx > 0 ? file.name.slice(0, dotIdx) : file.name;
    return new File([webpBlob], `${baseName}.webp`, {
      type: 'image/webp',
      lastModified: file.lastModified,
    });
  } catch {
    return file;
  }
}
