import { SiteContent } from '../types/cms';
import { getPublishedWorks, getSelectedWorks, resolveAssetSrc } from '../data/siteStore';

const preloadedSet = new Set<string>();
const activeQueue: string[] = [];
let activeCount = 0;
let pumpScheduled = false;

const MAX_CONCURRENCY = 2;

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
  if (typeof window === 'undefined' || shouldSkipPreload()) return;

  while (activeCount < MAX_CONCURRENCY && activeQueue.length > 0) {
    const url = activeQueue.shift();
    if (!url) continue;

    activeCount += 1;
    const img = new Image();
    img.referrerPolicy = 'no-referrer';

    const finish = () => {
      activeCount = Math.max(0, activeCount - 1);
      if (activeQueue.length > 0 && !pumpScheduled) {
        pumpScheduled = true;
        scheduleIdle(pumpQueue, 800);
      }
    };

    img.onload = finish;
    img.onerror = finish;
    img.src = url;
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

  if (!pumpScheduled) {
    pumpScheduled = true;
    scheduleIdle(pumpQueue, priority ? 300 : 1200);
  }
}

/**
 * Collects key portfolio assets in viewing-priority order and warms them silently while the user browses.
 */
export function startPortfolioBackgroundPreload(content: SiteContent): () => void {
  if (typeof window === 'undefined' || shouldSkipPreload()) return () => {};

  const timer = window.setTimeout(() => {
    const published = getPublishedWorks(content);
    const selected = getSelectedWorks(content);
    const heroIds = new Set(content.heroConfig?.orbitalWorkIds || []);
    const heroWorks = published.filter((w) => heroIds.has(w.id));

    const tier1: string[] = [];
    const tier2: string[] = [];
    const tier3: string[] = [];

    if (content.about?.portraitImage) {
      tier1.push(resolveAssetSrc(content.about.portraitImage, {}));
    }

    for (const w of [...heroWorks, ...selected]) {
      if (w.coverSquare) tier1.push(resolveAssetSrc(w.coverSquare, {}));
      if (w.coverBanner) tier1.push(resolveAssetSrc(w.coverBanner, {}));
    }

    for (const w of published) {
      if (w.coverSquare) tier2.push(resolveAssetSrc(w.coverSquare, {}));
      if (w.coverBanner) tier2.push(resolveAssetSrc(w.coverBanner, {}));
    }

    // Warm first 2 visual blocks of top/selected works so opening a work detail shows media fast
    const topWorks = [...selected, ...published.slice(0, 8)];
    for (const w of topWorks) {
      let count = 0;
      for (const blk of w.contentBlocks || []) {
        if (count >= 2) break;
        if (blk.type === 'image' && blk.src) {
          tier3.push(resolveAssetSrc(blk.src, {}));
          count++;
        } else if (blk.type === 'image_pair') {
          if (blk.leftSrc) tier3.push(resolveAssetSrc(blk.leftSrc, {}));
          if (blk.rightSrc) tier3.push(resolveAssetSrc(blk.rightSrc, {}));
          count++;
        } else if (blk.type === 'before_after') {
          if (blk.beforeSrc) tier3.push(resolveAssetSrc(blk.beforeSrc, {}));
          if (blk.afterSrc) tier3.push(resolveAssetSrc(blk.afterSrc, {}));
          count++;
        } else if (blk.type === 'media_text' && blk.src) {
          tier3.push(resolveAssetSrc(blk.src, {}));
          count++;
        } else if (blk.type === 'flipbook' && blk.pages?.length) {
          blk.pages.slice(0, 2).forEach((p) => p.src && tier3.push(resolveAssetSrc(p.src, {})));
          count++;
        } else if (blk.type === 'device_preview' && blk.src) {
          tier3.push(resolveAssetSrc(blk.src, {}));
          count++;
        } else if (blk.type === 'ppt_stage' && blk.slides?.length) {
          blk.slides.slice(0, 2).forEach((s) => s.src && tier3.push(resolveAssetSrc(s.src, {})));
          count++;
        }
      }
    }

    preloadImageUrls([...tier1, ...tier2, ...tier3]);
  }, 1100);

  return () => window.clearTimeout(timer);
}
