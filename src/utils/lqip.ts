import lqipManifest from 'virtual:lqip-manifest';

/**
 * Looks up a tiny (~16px WebP, ~200B) inline blur-up LQIP data URI for local portfolio assets.
 * Returns undefined for external URLs, data URLs, or unindexed paths.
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

  if (lqipManifest[normalized]) {
    return lqipManifest[normalized];
  }

  try {
    const decoded = decodeURIComponent(normalized);
    if (lqipManifest[decoded]) return lqipManifest[decoded];
  } catch {
    // ignore malformed URI sequences
  }

  return undefined;
}
