import { SiteContent } from '../types/cms';
import { getPublishedWorks, getSelectedWorks, resolveAssetSrc } from '../data/siteStore';

const preloadedSet = new Set<string>();
const loadedImageSet = new Set<string>();
const loadedListeners = new Map<string, Set<() => void>>();
const activeQueue: string[] = [];
let activeCount = 0;
let pumpScheduled = false;
let preloadPaused = false;

export function markImageLoaded(src?: string | null): void {
  if (!src) return;
  const clean = src.trim();
  if (!clean) return;
  if (!loadedImageSet.has(clean)) {
    loadedImageSet.add(clean);
  }
  const subs = loadedListeners.get(clean);
  if (subs) {
    subs.forEach((fn) => fn());
  }
}

export function isImageMarkedLoaded(src?: string | null): boolean {
  if (!src) return false;
  return loadedImageSet.has(src.trim());
}

export function subscribeImageLoaded(src: string, listener: () => void): () => void {
  const clean = src.trim();
  let set = loadedListeners.get(clean);
  if (!set) {
    set = new Set();
    loadedListeners.set(clean, set);
  }
  set.add(listener);
  return () => {
    const current = loadedListeners.get(clean);
    if (!current) return;
    current.delete(listener);
    if (current.size === 0) {
      loadedListeners.delete(clean);
    }
  };
}

function getMaxConcurrency(): number {
  if (typeof navigator === 'undefined') return 1;
  const conn = (
    navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string; downlink?: number };
    }
  ).connection;
  if (conn?.effectiveType === '3g' || (typeof conn?.downlink === 'number' && conn.downlink < 2.5)) {
    return 1;
  }
  return 2;
}

function shouldSkipPreload(): boolean {
  if (typeof navigator === 'undefined') return true;
  const conn = (
    navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    }
  ).connection;
  if (conn?.saveData) return true;
  if (conn?.effectiveType === '2g' || conn?.effectiveType === 'slow-2g') return true;
  return false;
}

function scheduleIdle(cb: () => void, timeout = 1200) {
  if (typeof window === 'undefined') return;
  const w = window as Window & {
    requestIdleCallback?: (fn: () => void, opts?: { timeout: number }) => number;
  };
  if (typeof w.requestIdleCallback === 'function') {
    w.requestIdleCallback(cb, { timeout });
  } else {
    window.setTimeout(cb, 180);
  }
}

function pumpQueue() {
  pumpScheduled = false;
  if (typeof window === 'undefined' || preloadPaused || shouldSkipPreload()) return;

  const maxConcurrency = getMaxConcurrency();
  while (!preloadPaused && activeCount < maxConcurrency && activeQueue.length > 0) {
    const url = activeQueue.shift();
    if (!url) continue;

    activeCount += 1;
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    let finished = false;
    let timeoutId = 0;

    const finish = () => {
      if (finished) return;
      finished = true;
      if (timeoutId) window.clearTimeout(timeoutId);
      img.onload = null;
      img.onerror = null;
      activeCount = Math.max(0, activeCount - 1);
      if (!preloadPaused && activeQueue.length > 0 && !pumpScheduled) {
        pumpScheduled = true;
        scheduleIdle(pumpQueue, 800);
      }
    };

    // Release stalled network slots after 15s so slow/dropped broadband connections don't lock concurrency
    timeoutId = window.setTimeout(finish, 15000);
    img.onload = () => {
      markImageLoaded(url);
      finish();
    };
    img.onerror = finish;
    img.src = url;
  }
}

/**
 * Pauses or resumes background preloading.
 * Pausing when entering a Case Study ensures 100% of available network bandwidth goes to visible media.
 */
export function setBackgroundPreloadPaused(paused: boolean): void {
  preloadPaused = paused;
  if (!paused && activeQueue.length > 0 && !pumpScheduled) {
    pumpScheduled = true;
    scheduleIdle(pumpQueue, 900);
  }
}

/**
 * Gently preloads image URLs at low concurrency in idle browser slices so visiting works feels instant
 * and the Service Worker populates persistent CacheStorage in the background.
 */
export function preloadImageUrls(urls: Array<string | undefined | null>, priority = false): void {
  if (typeof window === 'undefined' || shouldSkipPreload()) return;

  const added: string[] = [];
  for (const raw of urls) {
    if (!raw) continue;
    const clean = raw.trim();
    if (!clean || clean.startsWith('data:') || clean.startsWith('blob:')) continue;
    if (preloadedSet.has(clean)) continue;
    preloadedSet.add(clean);
    added.push(clean);
  }

  if (added.length === 0) return;

  if (priority) {
    activeQueue.unshift(...added);
  } else {
    activeQueue.push(...added);
  }

  if (!preloadPaused && !pumpScheduled) {
    pumpScheduled = true;
    scheduleIdle(pumpQueue, priority ? 300 : 1200);
  }
}

/**
 * Collects homepage/archive cover thumbnails in viewing-priority order and warms them gently on idle.
 * Intentionally avoids preloading heavy multi-MB case study interior GIFs/PNGs in the background so
 * slow broadband connections are never saturated before a visitor clicks into a specific work.
 */
export function startPortfolioBackgroundPreload(content: SiteContent): () => void {
  if (typeof window === 'undefined' || shouldSkipPreload()) return () => {};

  const timer = window.setTimeout(() => {
    if (preloadPaused) return;
    const published = getPublishedWorks(content);
    const selected = getSelectedWorks(content);
    const heroIds = new Set(content.heroConfig?.orbitalWorkIds || []);
    const heroWorks = published.filter((w) => heroIds.has(w.id));

    const tier1: string[] = [];
    const tier2: string[] = [];

    if (content.about?.portraitImage) {
      tier1.push(resolveAssetSrc(content.about.portraitImage, {}));
    }

    for (const w of [...heroWorks, ...selected]) {
      if (w.coverSquare) tier1.push(resolveAssetSrc(w.coverSquare, {}));
      if (w.coverBanner) tier1.push(resolveAssetSrc(w.coverBanner, {}));
    }

    for (const w of published) {
      if (w.coverSquare) tier2.push(resolveAssetSrc(w.coverSquare, {}));
    }

    preloadImageUrls([...tier1, ...tier2]);
  }, 1400);

  return () => window.clearTimeout(timer);
}
