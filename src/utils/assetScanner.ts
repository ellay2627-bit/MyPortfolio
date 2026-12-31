import { RichContentBlock, SiteContent } from '../types/cms';
import { buildImageRowPatch, getImageRowColumns, getImageRowItems } from './imageRow';

export interface StaticAssetRef {
  kind: 'work-cover' | 'work-banner' | 'work-screen' | 'work-block' | 'about' | 'ai-block';
  label: string;
  workId?: string;
  workCode?: string;
}

export interface StaticAssetUsage {
  publicPath: string;
  repoPath: string | null;
  filename: string;
  isManageableRepoFile: boolean;
  refs: StaticAssetRef[];
}

/**
 * Converts a local public URL (`/images/...` or `/uploads/...`) into its repository path (`public/...`).
 * Returns null for bundled src assets or external URLs so non-public files are never deleted accidentally.
 */
export function publicPathToRepoPath(publicPath: string): string | null {
  const clean = (publicPath || '').trim();
  if (clean.startsWith('/images/') || clean.startsWith('/uploads/')) {
    return `public${clean}`;
  }
  return null;
}

export function isLocalStaticAssetPath(src: string | undefined): boolean {
  if (!src) return false;
  const clean = src.trim();
  return (
    clean.startsWith('/images/') ||
    clean.startsWith('/uploads/') ||
    clean.startsWith('/src/assets/') ||
    clean.startsWith('/assets/')
  );
}

function collectBlocksRefs(
  blocks: RichContentBlock[] | undefined,
  kind: 'work-block' | 'ai-block',
  labelPrefix: string,
  workId: string | undefined,
  workCode: string | undefined,
  addRef: (src: string | undefined, ref: StaticAssetRef) => void
) {
  if (!Array.isArray(blocks)) return;
  for (const blk of blocks) {
    if (blk.type === 'image') {
      addRef(blk.src, { kind, label: `${labelPrefix} · 单图`, workId, workCode });
    } else if (blk.type === 'image_pair') {
      const cols = getImageRowColumns(blk);
      getImageRowItems(blk).forEach((item, idx) => {
        addRef(item.src, {
          kind,
          label: `${labelPrefix} · ${cols}图并排 #${idx + 1}`,
          workId,
          workCode,
        });
      });
    } else if (blk.type === 'before_after') {
      addRef(blk.beforeSrc, { kind, label: `${labelPrefix} · 前后对比(前)`, workId, workCode });
      addRef(blk.afterSrc, { kind, label: `${labelPrefix} · 前后对比(后)`, workId, workCode });
    } else if (blk.type === 'media_text') {
      addRef(blk.src, { kind, label: `${labelPrefix} · 图文混排`, workId, workCode });
    } else if (blk.type === 'flipbook') {
      (blk.pages || []).forEach((p, idx) => {
        addRef(p.src, {
          kind,
          label: `${labelPrefix} · 翻页书 ${idx + 1}P`,
          workId,
          workCode,
        });
      });
    } else if (blk.type === 'device_preview') {
      addRef(blk.src, {
        kind,
        label: `${labelPrefix} · ${blk.device === 'phone' ? '手机' : '电脑'}长图展示`,
        workId,
        workCode,
      });
    } else if (blk.type === 'ppt_stage') {
      (blk.slides || []).forEach((s, idx) => {
        addRef(s.src, {
          kind,
          label: `${labelPrefix} · PPT 第 ${idx + 1} 页`,
          workId,
          workCode,
        });
      });
    }
  }
}

export function scanSiteAssets(content: SiteContent): StaticAssetUsage[] {
  const map = new Map<string, StaticAssetUsage>();

  const addRef = (rawSrc: string | undefined, ref: StaticAssetRef) => {
    const clean = (rawSrc || '').trim();
    if (!clean) return;
    const repoPath = publicPathToRepoPath(clean);
    const filename = clean.split('/').pop() || clean;
    const existing = map.get(clean);
    if (existing) {
      existing.refs.push(ref);
      return;
    }
    map.set(clean, {
      publicPath: clean,
      repoPath,
      filename,
      isManageableRepoFile: Boolean(repoPath),
      refs: [ref],
    });
  };

  if (content.about?.portraitImage) {
    addRef(content.about.portraitImage, { kind: 'about', label: '关于我 · 形象照' });
  }

  collectBlocksRefs(
    content.aiPhilosophy?.detailPage?.contentBlocks,
    'ai-block',
    'AI 与我专题',
    undefined,
    undefined,
    addRef
  );

  for (const work of content.works) {
    const prefix = work.title || '未命名作品';
    addRef(work.coverSquare, {
      kind: 'work-cover',
      label: `${prefix} · 封面`,
      workId: work.id,
      workCode: work.code,
    });
    if (work.coverBanner && work.coverBanner !== work.coverSquare) {
      addRef(work.coverBanner, {
        kind: 'work-banner',
        label: `${prefix} · 横幅主图`,
        workId: work.id,
        workCode: work.code,
      });
    }
    for (const scr of work.solutionScreens || []) {
      addRef(scr.image, {
        kind: 'work-screen',
        label: `${prefix} · 关键界面`,
        workId: work.id,
        workCode: work.code,
      });
    }
    if (work.designProcess?.rejectedComparison?.beforeImage) {
      addRef(work.designProcess.rejectedComparison.beforeImage, {
        kind: 'work-screen',
        label: `${prefix} · 方案对比前`,
        workId: work.id,
        workCode: work.code,
      });
    }
    if (work.designProcess?.rejectedComparison?.afterImage) {
      addRef(work.designProcess.rejectedComparison.afterImage, {
        kind: 'work-screen',
        label: `${prefix} · 方案对比后`,
        workId: work.id,
        workCode: work.code,
      });
    }
    collectBlocksRefs(work.contentBlocks, 'work-block', prefix, work.id, work.code, addRef);
  }

  return Array.from(map.values());
}

/**
 * Finds static `/images/...` or `/uploads/...` files that existed in the published repo JSON
 * but are no longer referenced anywhere in the current admin draft (safe to delete from GitHub).
 */
export function findOrphanedStaticRepoPaths(
  publishedContent: SiteContent,
  draftContent: SiteContent,
  extraQueuedRepoPaths: string[] = []
): string[] {
  const publishedAssets = scanSiteAssets(publishedContent);
  const draftPaths = new Set(scanSiteAssets(draftContent).map((a) => a.publicPath));

  const orphanedRepoSet = new Set<string>();
  for (const item of publishedAssets) {
    if (item.repoPath && !draftPaths.has(item.publicPath)) {
      orphanedRepoSet.add(item.repoPath);
    }
  }

  for (const extra of extraQueuedRepoPaths) {
    if (extra.startsWith('public/images/') || extra.startsWith('public/uploads/')) {
      // Only keep queued deletion if it is no longer referenced in draft
      const publicPath = `/${extra.replace(/^public\//, '')}`;
      if (!draftPaths.has(publicPath)) {
        orphanedRepoSet.add(extra);
      }
    }
  }

  return Array.from(orphanedRepoSet).sort();
}

function stripAssetFromBlocks(
  blocks: RichContentBlock[],
  targetPath: string
): RichContentBlock[] {
  const next: RichContentBlock[] = [];
  for (const blk of blocks) {
    if (blk.type === 'image') {
      if (blk.src === targetPath) {
        if (blk.caption?.trim()) {
          next.push({ ...blk, src: '' });
        }
        // If pure image block with no caption, remove the empty image block cleanly
        continue;
      }
      next.push(blk);
    } else if (blk.type === 'image_pair') {
      const cols = getImageRowColumns(blk);
      const nextItems = getImageRowItems(blk).map((item) =>
        item.src === targetPath ? { ...item, src: '' } : item
      );
      next.push({
        ...blk,
        ...buildImageRowPatch(cols, nextItems),
      });
    } else if (blk.type === 'before_after') {
      next.push({
        ...blk,
        beforeSrc: blk.beforeSrc === targetPath ? '' : blk.beforeSrc,
        afterSrc: blk.afterSrc === targetPath ? '' : blk.afterSrc,
      });
    } else if (blk.type === 'media_text') {
      next.push({
        ...blk,
        src: blk.src === targetPath ? '' : blk.src,
      });
    } else if (blk.type === 'flipbook') {
      next.push({
        ...blk,
        pages: (blk.pages || []).filter((p) => p.src !== targetPath),
      });
    } else if (blk.type === 'device_preview') {
      next.push({
        ...blk,
        src: blk.src === targetPath ? '' : blk.src,
      });
    } else if (blk.type === 'ppt_stage') {
      next.push({
        ...blk,
        slides: (blk.slides || []).filter((s) => s.src !== targetPath),
      });
    } else {
      next.push(blk);
    }
  }
  return next;
}

/**
 * Removes all references to a static image path across a SiteContent draft.
 */
export function removeAssetReferencesFromContent(
  content: SiteContent,
  targetPublicPath: string
): SiteContent {
  return {
    ...content,
    about: {
      ...content.about,
      portraitImage:
        content.about.portraitImage === targetPublicPath ? '' : content.about.portraitImage,
    },
    aiPhilosophy: {
      ...content.aiPhilosophy,
      detailPage: {
        ...content.aiPhilosophy.detailPage,
        contentBlocks: stripAssetFromBlocks(
          content.aiPhilosophy.detailPage.contentBlocks || [],
          targetPublicPath
        ),
      },
    },
    works: content.works.map((w) => ({
      ...w,
      coverSquare: w.coverSquare === targetPublicPath ? '' : w.coverSquare,
      coverBanner: w.coverBanner === targetPublicPath ? '' : w.coverBanner,
      designProcess: w.designProcess
        ? {
            ...w.designProcess,
            rejectedComparison: {
              ...w.designProcess.rejectedComparison,
              beforeImage:
                w.designProcess.rejectedComparison?.beforeImage === targetPublicPath
                  ? ''
                  : w.designProcess.rejectedComparison?.beforeImage,
              afterImage:
                w.designProcess.rejectedComparison?.afterImage === targetPublicPath
                  ? ''
                  : w.designProcess.rejectedComparison?.afterImage,
            },
          }
        : w.designProcess,
      solutionScreens: (w.solutionScreens || []).map((s) =>
        s.image === targetPublicPath ? { ...s, image: '' } : s
      ),
      contentBlocks: stripAssetFromBlocks(w.contentBlocks || [], targetPublicPath),
    })),
  };
}
