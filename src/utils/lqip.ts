import { useSyncExternalStore } from 'react';

let manifestCache: Record<string, string> = {};
let versionCounter = 0;
const listeners = new Set<() => void>();

// Asynchronously fetch the lightweight (~25KB gzipped) blur-up manifest right after boot in production only
// so dev refreshes skip downloading the full 358-image manifest chunk and startup stays instantaneous.
if (import.meta.env.PROD && typeof window !== 'undefined') {
  import('virtual:lqip-manifest')
    .then((mod) => {
      manifestCache = mod.default || {};
      versionCounter += 1;
      listeners.forEach((fn) => fn());
    })
    .catch(() => {
      // Safe fallback to solid shimmer if manifest fails to load
    });
}

function subscribeManifest(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getManifestVersion(): number {
  return versionCounter;
}

/**
 * Looks up a tiny (~16px WebP, ~150B) inline blur-up LQIP data URI for local portfolio assets.
 * Returns undefined for external URLs, data URLs, or before the async chunk resolves.
 */
export function getBlurPlaceholder(src?: string | null): string | undefined {
  if (!src) return undefined;
  const trimmed = src.trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return undefined;

  let pathname = trimmed;
  try {
    if (/^https?:\/\//i.test(trimmed)) {
      if (typeof window !== 'undefined' && trimmed.startsWith(window.location.origin)) {
        pathname = new URL(trimmed).pathname;
      } else {
        return undefined;
      }
    }
  } catch {
    return undefined;
  }

  const noQuery = pathname.split('?')[0].split('#')[0];
  const normalized = noQuery.startsWith('/') ? noQuery : `/${noQuery}`;

  if (manifestCache[normalized]) {
    return manifestCache[normalized];
  }

  try {
    const decoded = decodeURIComponent(normalized);
    if (manifestCache[decoded]) return manifestCache[decoded];
  } catch {
    // ignore malformed URI sequences
  }

  return undefined;
}

/**
 * Reactive hook that re-renders once the async LQIP chunk finishes loading.
 */
export function useBlurPlaceholder(src?: string | null): string | undefined {
  useSyncExternalStore(subscribeManifest, getManifestVersion, () => 0);
  return getBlurPlaceholder(src);
}
