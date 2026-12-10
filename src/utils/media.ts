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
