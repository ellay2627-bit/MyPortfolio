import { useEffect, useState } from 'react';
import rawSiteContent from './siteContent.json';
import { SiteContent, WorkEntry } from '../types/cms';
import { getAllPendingAssets, PendingUploadAsset } from '../utils/pendingAssetDb';

const DRAFT_STORAGE_KEY = 'ellay_cms_draft_v2';
const PREVIEW_MODE_KEY = 'ellay_cms_preview_active_v2';

export const STATIC_SITE_CONTENT: SiteContent = rawSiteContent as unknown as SiteContent;

export function cloneSiteContent(src: SiteContent = STATIC_SITE_CONTENT): SiteContent {
  return JSON.parse(JSON.stringify(src)) as SiteContent;
}

export function isDraftPreviewEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(PREVIEW_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setDraftPreviewEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREVIEW_MODE_KEY, enabled ? '1' : '0');
    window.dispatchEvent(new CustomEvent('ellay:content-updated'));
  } catch {
    // ignore storage errors
  }
}

let workspaceSaveTimer: number | null = null;

export async function syncWorkspaceContentNow(content: SiteContent): Promise<boolean> {
  if (typeof window === 'undefined' || !import.meta.env.DEV) return false;
  try {
    const res = await fetch('/__local-cms/save-content', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content }),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { ok?: boolean };
    return Boolean(data?.ok);
  } catch {
    return false;
  }
}

export function scheduleWorkspaceContentSync(content: SiteContent): void {
  if (typeof window === 'undefined' || !import.meta.env.DEV) return;
  if (workspaceSaveTimer !== null) {
    window.clearTimeout(workspaceSaveTimer);
  }
  workspaceSaveTimer = window.setTimeout(() => {
    workspaceSaveTimer = null;
    void syncWorkspaceContentNow(content);
  }, 1500);
}

const WORK10_SHOWCASE_SEEDED_KEY = 'ellay_work10_showcase_seeded_v2';
const WORK31_SEEDED_KEY = 'ellay_work31_onebox_seeded_v1';

export function loadDraftContent(): SiteContent | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SiteContent;
    if (!parsed || !Array.isArray(parsed.works)) return null;

    let draftChanged = false;

    const targetEssayVer = STATIC_SITE_CONTENT.aiPhilosophy?.essayVersion ?? 0;
    const draftEssayVer = parsed.aiPhilosophy?.essayVersion ?? 0;
    if (targetEssayVer > draftEssayVer && STATIC_SITE_CONTENT.aiPhilosophy) {
      parsed.aiPhilosophy = cloneSiteContent(STATIC_SITE_CONTENT).aiPhilosophy;
      draftChanged = true;
    }

    if (window.localStorage.getItem(WORK10_SHOWCASE_SEEDED_KEY) !== '1') {
      const staticW10 = STATIC_SITE_CONTENT.works.find((w) => w.id === 'work-1779087549839');
      const draftW10Idx = parsed.works.findIndex((w) => w.id === 'work-1779087549839');
      const staticHasAll = Boolean(
        staticW10?.contentBlocks?.some((b) => b.type === 'flipbook') &&
          staticW10?.contentBlocks?.some((b) => b.type === 'ppt_stage')
      );
      if (staticW10 && draftW10Idx !== -1 && staticHasAll) {
        const draftBlocks = parsed.works[draftW10Idx]?.contentBlocks || [];
        const draftHasAll = Boolean(
          draftBlocks.some((b) => b.type === 'flipbook') &&
            draftBlocks.some((b) => b.type === 'device_preview') &&
            draftBlocks.some((b) => b.type === 'ppt_stage')
        );
        if (!draftHasAll) {
          parsed.works[draftW10Idx] = {
            ...parsed.works[draftW10Idx],
            contentBlocks: JSON.parse(JSON.stringify(staticW10.contentBlocks)),
          };
          draftChanged = true;
        }
      }
      window.localStorage.setItem(WORK10_SHOWCASE_SEEDED_KEY, '1');
    }

    if (window.localStorage.getItem(WORK31_SEEDED_KEY) !== '1') {
      const staticW31 = STATIC_SITE_CONTENT.works.find((w) => w.id === 'work-onebox-app');
      const alreadyInDraft = parsed.works.some(
        (w) => w.id === 'work-onebox-app' || w.code === '31'
      );
      if (staticW31 && !alreadyInDraft) {
        parsed.works.push(JSON.parse(JSON.stringify(staticW31)) as WorkEntry);
        draftChanged = true;
      }
      window.localStorage.setItem(WORK31_SEEDED_KEY, '1');
    }

    if (
      STATIC_SITE_CONTENT.selectedWorkConfig?.keywords &&
      (!parsed.selectedWorkConfig?.keywords ||
        Object.keys(parsed.selectedWorkConfig.keywords).length === 0)
    ) {
      parsed.selectedWorkConfig = {
        ...parsed.selectedWorkConfig,
        keywords: { ...STATIC_SITE_CONTENT.selectedWorkConfig.keywords },
      };
      draftChanged = true;
    }

    if (draftChanged) {
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(parsed));
    }

    return parsed;
  } catch {
    return null;
  }
}

export function saveDraftContent(content: SiteContent, autoEnablePreview = true): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(content));
    if (autoEnablePreview) {
      window.localStorage.setItem(PREVIEW_MODE_KEY, '1');
    }
    window.dispatchEvent(new CustomEvent('ellay:content-updated'));
    scheduleWorkspaceContentSync(content);
  } catch {
    // ignore storage quota errors
  }
}

export function discardDraftContent(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    window.localStorage.setItem(PREVIEW_MODE_KEY, '0');
    window.dispatchEvent(new CustomEvent('ellay:content-updated'));
    void syncWorkspaceContentNow(STATIC_SITE_CONTENT);
  } catch {
    // ignore
  }
}

export function getActiveSiteContent(): SiteContent {
  if (isDraftPreviewEnabled()) {
    const draft = loadDraftContent();
    if (draft) return draft;
  }
  return STATIC_SITE_CONTENT;
}

export function useSiteContent(): {
  content: SiteContent;
  isPreviewingDraft: boolean;
} {
  const [content, setContent] = useState<SiteContent>(() => getActiveSiteContent());
  const [isPreviewingDraft, setIsPreviewingDraft] = useState<boolean>(() =>
    isDraftPreviewEnabled()
  );

  useEffect(() => {
    let lastSignature = '';
    const readSignature = () => {
      try {
        return `${window.localStorage.getItem(PREVIEW_MODE_KEY) || '0'}::${
          window.localStorage.getItem(DRAFT_STORAGE_KEY) || ''
        }`;
      } catch {
        return '';
      }
    };
    lastSignature = readSignature();

    const sync = (event?: Event) => {
      if (event instanceof StorageEvent) {
        if (
          event.key !== null &&
          event.key !== DRAFT_STORAGE_KEY &&
          event.key !== PREVIEW_MODE_KEY
        ) {
          return;
        }
      }
      const nextSig = readSignature();
      if (nextSig && nextSig === lastSignature) return;
      lastSignature = nextSig;
      setIsPreviewingDraft(isDraftPreviewEnabled());
      setContent(getActiveSiteContent());
    };
    window.addEventListener('ellay:content-updated', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('ellay:content-updated', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return { content, isPreviewingDraft };
}

let cachedPendingAssetsMap: Record<string, string> = {};
let pendingAssetsLoaded = false;
let pendingAssetsInFlight: Promise<Record<string, string>> | null = null;
const pendingAssetsListeners = new Set<(map: Record<string, string>) => void>();
let pendingAssetsWindowBound = false;

let devMissingSyncAttempted = false;
let devContentSyncAttempted = false;

function syncExistingDraftToWorkspace(): void {
  if (typeof window === 'undefined' || !import.meta.env.DEV || devContentSyncAttempted) return;
  devContentSyncAttempted = true;
  if (!isDraftPreviewEnabled()) return;
  const draft = loadDraftContent();
  if (!draft) return;
  try {
    if (JSON.stringify(draft) !== JSON.stringify(STATIC_SITE_CONTENT)) {
      void syncWorkspaceContentNow(draft);
    }
  } catch {
    // ignore serialization errors
  }
}

function refreshSharedPendingAssets(): Promise<Record<string, string>> {
  if (pendingAssetsInFlight) return pendingAssetsInFlight;
  if (import.meta.env.DEV) {
    syncExistingDraftToWorkspace();
  }
  pendingAssetsInFlight = getAllPendingAssets()
    .then((list: PendingUploadAsset[]) => {
      const next: Record<string, string> = {};
      for (const item of list) {
        next[item.publicPath] = item.previewDataUrl;
      }
      cachedPendingAssetsMap = next;
      pendingAssetsLoaded = true;
      pendingAssetsListeners.forEach((cb) => cb(next));

      if (import.meta.env.DEV && !devMissingSyncAttempted && list.length > 0) {
        devMissingSyncAttempted = true;
        let activeJson = '';
        try {
          activeJson = JSON.stringify(getActiveSiteContent());
        } catch {
          activeJson = '';
        }
        for (const item of list) {
          const stillReferenced =
            Boolean(item.preserveUnreferenced) ||
            (activeJson ? activeJson.includes(item.publicPath) : true);
          if (stillReferenced && item.repoPath && item.base64Content) {
            void fetch('/__local-cms/save-asset', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                repoPath: item.repoPath,
                base64Content: item.base64Content,
                onlyIfMissing: true,
              }),
            }).catch(() => {});
          }
        }
      }

      return next;
    })
    .finally(() => {
      pendingAssetsInFlight = null;
    });
  return pendingAssetsInFlight;
}

export function usePendingAssetsMap(): Record<string, string> {
  const [assetMap, setAssetMap] = useState<Record<string, string>>(
    () => cachedPendingAssetsMap
  );

  useEffect(() => {
    if (typeof window !== 'undefined' && !pendingAssetsWindowBound) {
      pendingAssetsWindowBound = true;
      window.addEventListener('ellay:assets-updated', () => {
        void refreshSharedPendingAssets();
      });
    }

    const listener = (next: Record<string, string>) => setAssetMap(next);
    pendingAssetsListeners.add(listener);

    if (!pendingAssetsLoaded) {
      void refreshSharedPendingAssets();
    } else if (assetMap !== cachedPendingAssetsMap) {
      setAssetMap(cachedPendingAssetsMap);
    }

    return () => {
      pendingAssetsListeners.delete(listener);
    };
  }, [assetMap]);

  return assetMap;
}

export function resolveAssetSrc(
  src: string | undefined,
  pendingMap: Record<string, string>
): string {
  if (!src) return '';
  return pendingMap[src] || src;
}

export const DEFAULT_WORK_CATEGORIES: string[] = [
  'UX/UI',
  '品牌视觉',
  'AI探索',
  '动态设计',
];

export const DEFAULT_CAPABILITY_OPTIONS: string[] = [
  'UX 设计',
  '产品设计',
  '交互原型',
  '设计系统',
  '数据可视化',
  'AI 产品',
];

export function getWorkCategoryList(work: WorkEntry): string[] {
  const list = [
    ...(Array.isArray(work.categories) ? work.categories : []),
    work.category || '',
  ]
    .map((s) => s.trim())
    .filter(Boolean);
  return Array.from(new Set(list));
}

export function getWorkCategories(content: SiteContent): string[] {
  const base =
    content.taxonomies?.categories && content.taxonomies.categories.length > 0
      ? content.taxonomies.categories
      : DEFAULT_WORK_CATEGORIES;
  const merged = new Set<string>(base.map((s) => s.trim()).filter(Boolean));
  for (const w of content.works) {
    for (const c of getWorkCategoryList(w)) {
      merged.add(c);
    }
  }
  return Array.from(merged);
}

export function getCapabilityOptions(content: SiteContent): string[] {
  const base =
    content.taxonomies?.capabilities && content.taxonomies.capabilities.length > 0
      ? content.taxonomies.capabilities
      : DEFAULT_CAPABILITY_OPTIONS;
  const merged = new Set<string>(base.map((s) => s.trim()).filter(Boolean));
  for (const w of content.works) {
    for (const c of w.capabilities || []) {
      if (c?.trim()) merged.add(c.trim());
    }
  }
  return Array.from(merged);
}

export function getPublishedWorks(content: SiteContent): WorkEntry[] {
  return content.works.filter((w) => w.published);
}

export function getHeroOrbitalWorks(content: SiteContent): WorkEntry[] {
  const published = getPublishedWorks(content);
  const byId = new Map(published.map((w) => [w.id, w]));
  const picked = (content.heroConfig?.orbitalWorkIds || [])
    .map((id) => byId.get(id))
    .filter((w): w is WorkEntry => Boolean(w));
  return picked.length > 0 ? picked.slice(0, 3) : published.slice(0, 3);
}

export function getSelectedWorks(content: SiteContent): WorkEntry[] {
  const published = getPublishedWorks(content);
  const byId = new Map(published.map((w) => [w.id, w]));
  const picked = content.selectedWorkConfig.workIds
    .map((id) => byId.get(id))
    .filter((w): w is WorkEntry => Boolean(w));
  return picked.length > 0 ? picked : published.slice(0, 5);
}

export function findWorkByParam(
  content: SiteContent,
  param: string
): WorkEntry | undefined {
  const clean = decodeURIComponent(param).trim();
  return content.works.find(
    (w) =>
      w.code === clean ||
      w.legacySlug === clean ||
      w.id === clean
  );
}

export function generateNextWorkCode(works: WorkEntry[]): string {
  const existing = new Set<string>();
  for (const w of works) {
    if (w.code) existing.add(w.code.toLowerCase());
    if (w.legacySlug) existing.add(w.legacySlug.toLowerCase());
    if (w.id) existing.add(w.id.toLowerCase());
  }
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  for (let attempt = 0; attempt < 20; attempt++) {
    let slug = '';
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(8);
      crypto.getRandomValues(bytes);
      for (let i = 0; i < 8; i++) {
        slug += chars[bytes[i] % chars.length];
      }
    } else {
      for (let i = 0; i < 8; i++) {
        slug += chars[Math.floor(Math.random() * chars.length)];
      }
    }
    if (!existing.has(slug)) return slug;
  }
  return `w${Date.now().toString(36)}`;
}
