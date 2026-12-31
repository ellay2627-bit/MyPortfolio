import { useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  FolderOpen,
  HardDrive,
  Loader2,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { SiteContent } from '../../types/cms';
import { resolveAssetSrc } from '../../data/siteStore';
import {
  PendingUploadAsset,
  removePendingAsset,
  stageImageUpload,
  tryDeleteWorkspaceAsset,
} from '../../utils/pendingAssetDb';
import {
  removeAssetReferencesFromContent,
  scanSiteAssets,
} from '../../utils/assetScanner';
import { useAdminConfirm } from './AdminConfirmDialog';

interface AdminMediaLibraryTabProps {
  draft: SiteContent;
  pendingAssetsList: PendingUploadAsset[];
  pendingMap: Record<string, string>;
  orphanedRepoPaths: string[];
  cleanOrphanedOnPublish: boolean;
  onToggleCleanOrphaned: (next: boolean) => void;
  onUpdateDraft: (updater: (prev: SiteContent) => SiteContent) => void;
  onToast: (msg: string) => void;
}

type MediaFilter = 'all' | 'local' | 'pending' | 'orphans';

const PAGE_SIZE = 36;

export function AdminMediaLibraryTab({
  draft,
  pendingAssetsList,
  pendingMap,
  orphanedRepoPaths,
  cleanOrphanedOnPublish,
  onToggleCleanOrphaned,
  onUpdateDraft,
  onToast,
}: AdminMediaLibraryTabProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<MediaFilter>('all');
  const [page, setPage] = useState(1);
  const [uploadTargetDir, setUploadTargetDir] = useState<'public/uploads' | 'public/images'>(
    'public/images'
  );
  const [uploading, setUploading] = useState(false);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const confirm = useAdminConfirm();

  const scannedAssets = useMemo(() => scanSiteAssets(draft), [draft]);

  const combinedItems = useMemo(() => {
    const map = new Map<
      string,
      {
        publicPath: string;
        filename: string;
        isPending: boolean;
        isManageable: boolean;
        refs: { label: string }[];
      }
    >();

    for (const item of scannedAssets) {
      map.set(item.publicPath, {
        publicPath: item.publicPath,
        filename: item.filename,
        isPending: Boolean(pendingMap[item.publicPath]),
        isManageable: item.isManageableRepoFile,
        refs: item.refs,
      });
    }

    for (const p of pendingAssetsList) {
      if (!map.has(p.publicPath)) {
        map.set(p.publicPath, {
          publicPath: p.publicPath,
          filename: p.filename,
          isPending: true,
          isManageable: true,
          refs: [],
        });
      }
    }

    return Array.from(map.values());
  }, [pendingAssetsList, pendingMap, scannedAssets]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return combinedItems.filter((item) => {
      if (filter === 'local' && !item.isManageable) return false;
      if (filter === 'pending' && !item.isPending) return false;
      if (!q) return true;
      const inPath = item.publicPath.toLowerCase().includes(q);
      const inRefs = item.refs.some((r) => r.label.toLowerCase().includes(q));
      return inPath || inRefs;
    });
  }, [combinedItems, filter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visibleItems = filteredItems.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const handleBatchUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploading(true);
    try {
      for (const f of files) {
        await stageImageUpload(f, 'works', uploadTargetDir, true);
      }
      onToast(`已暂存 ${files.length} 张静态图片（推送到 GitHub 后正式生效）`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : '读取图片失败');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleCopyPath = async (publicPath: string) => {
    try {
      await navigator.clipboard.writeText(publicPath);
    } catch {
      // ignore clipboard restrictions
    }
    setCopiedPath(publicPath);
    onToast(`已复制路径：${publicPath}`);
    window.setTimeout(() => {
      setCopiedPath((prev) => (prev === publicPath ? null : prev));
    }, 1500);
  };

  const handleDeleteAsset = async (
    publicPath: string,
    filename: string,
    isPending: boolean,
    refCount: number
  ) => {
    const ok = await confirm({
      title: `确认删除图片「${filename}」？`,
      description:
        refCount > 0
          ? isPending
            ? `该待上传图片当前正在被 ${refCount} 处作品或模块引用！删除后将立即清空引用并移除本地待上传文件 (${publicPath})。`
            : `该图片当前正在被 ${refCount} 处作品或模块引用！删除后将清空这些位置的引用，并在下次推送 GitHub 时从仓库彻底删除源文件 (${publicPath})；推送前仍可通过「恢复线上版」找回。`
          : isPending
          ? `将从浏览器待上传队列及本地工作区临时文件中移除此图片 (${publicPath})，无法恢复。`
          : `将移除图片引用并加入待清理队列，下次推送 GitHub 时才会从仓库删除源文件 (${publicPath})；推送前仍可通过「恢复线上版」恢复。`,
      confirmLabel: '确认删除图片',
    });
    if (!ok) return;

    onUpdateDraft((prev) => removeAssetReferencesFromContent(prev, publicPath));
    if (isPending) {
      await tryDeleteWorkspaceAsset(publicPath);
      await removePendingAsset(publicPath);
      onToast('已移除待上传图片及工作区对应文件');
    } else {
      onToast('已移除图片引用，并加入「待从仓库彻底删除」队列（推送前未删本地原图）');
    }
  };

  return (
    <div className="space-y-6">
      {/* Architecture & Localization Banner */}
      <div className="bg-white p-6 rounded-2xl border border-[#E5E5E5] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <div className="inline-flex items-center gap-2 text-xs font-mono text-[#737373]">
              <HardDrive className="w-3.5 h-3.5" />
              <span>LOCAL STATIC MEDIA · MAINLAND-READY</span>
            </div>
            <h2 className="text-base font-semibold text-[#111111]">
              本地静态图片库（已脱离 GitHub Raw 外链）
            </h2>
            <p className="text-xs text-[#595959] leading-relaxed">
              所有作品图片已全部本地化至仓库{' '}
              <code className="px-1 py-0.5 rounded bg-[#F2F2F2] text-[#111111]">
                public/images/works/
              </code>{' '}
              与{' '}
              <code className="px-1 py-0.5 rounded bg-[#F2F2F2] text-[#111111]">
                public/uploads/
              </code>{' '}
              目录，页面直接通过同域名路径（如{' '}
              <code className="px-1 py-0.5 rounded bg-[#F2F2F2] text-[#111111]">
                /images/works/...
              </code>
              ）高速访问，中国大陆访客无需请求 GitHub 外链。
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="px-3.5 py-2 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] text-center">
              <div className="text-lg font-semibold tabular-nums text-[#111111]">
                {combinedItems.length}
              </div>
              <div className="text-[11px] text-[#737373]">总静态图</div>
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] text-center">
              <div className="text-lg font-semibold tabular-nums text-[#111111]">
                {pendingAssetsList.length}
              </div>
              <div className="text-[11px] text-[#737373]">待传新增</div>
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] text-center">
              <div className="text-lg font-semibold tabular-nums text-[#111111]">
                {orphanedRepoPaths.length}
              </div>
              <div className="text-[11px] text-[#737373]">待清理冗余</div>
            </div>
          </div>
        </div>

        {/* Upload Bar */}
        <div className="pt-3 border-t border-[#EFEFEF] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-[#111111]">上传目标目录：</span>
            <select
              value={uploadTargetDir}
              onChange={(e) =>
                setUploadTargetDir(e.target.value as 'public/uploads' | 'public/images')
              }
              className="px-2.5 py-1.5 rounded-lg border border-[#E5E5E5] bg-white text-xs font-mono text-[#111111]"
            >
              <option value="public/images">public/images/works（作品主库推荐）</option>
              <option value="public/uploads">public/uploads/works（独立上传目录）</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleBatchUpload}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#111111] hover:bg-[#2E2E2E] text-white text-xs font-medium transition-colors disabled:opacity-50"
            >
              {uploading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              <span>{uploading ? '处理中...' : '批量上传静态图片'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Orphan Cleanup Box */}
      {orphanedRepoPaths.length > 0 && (
        <div className="bg-white p-5 rounded-2xl border border-[#111111] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[#111111]">
                检测到 {orphanedRepoPaths.length} 个已删除/无引用的冗余图片文件
              </h3>
              <p className="text-xs text-[#595959] mt-0.5">
                删除作品或清空配图后，这些旧文件已不再被站点引用，可在推送 GitHub 时自动从仓库彻底移除以节省体积。
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#111111] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={cleanOrphanedOnPublish}
                onChange={(e) => onToggleCleanOrphaned(e.target.checked)}
                className="w-4 h-4 accent-[#111111]"
              />
              <span>推送时自动删除仓库中的冗余文件</span>
            </label>
          </div>
          <div className="max-h-36 overflow-y-auto rounded-xl border border-[#E5E5E5] bg-[#FAFAFA] divide-y divide-[#EFEFEF]">
            {orphanedRepoPaths.map((repoPath) => (
              <div
                key={repoPath}
                className="px-3 py-1.5 flex items-center justify-between gap-2 text-xs font-mono text-[#595959]"
              >
                <span className="truncate">{repoPath}</span>
                <span className="shrink-0 text-[10px] text-[#737373]">
                  {cleanOrphanedOnPublish ? '将在推送时删除' : '保留'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 text-[#858585] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="搜索文件名或作品标题..."
              className="w-full pl-8 pr-3 py-2 rounded-xl border border-[#E5E5E5] bg-white text-xs focus:outline-none focus:border-[#111111]"
            />
          </div>

          <div className="inline-flex items-center gap-1 p-0.5 rounded-xl bg-[#EFEFEF] border border-[#E5E5E5]">
            {(
              [
                ['all', `全部 (${combinedItems.length})`],
                ['local', '仓库静态图'],
                ['pending', `待上传 (${pendingAssetsList.length})`],
                ['orphans', `待清理 (${orphanedRepoPaths.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setFilter(key);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
                  filter === key
                    ? 'bg-white text-[#111111] shadow-xs'
                    : 'text-[#595959] hover:text-[#111111]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {filter !== 'orphans' && totalPages > 1 && (
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1 rounded-lg border border-[#E5E5E5] bg-white disabled:opacity-40"
            >
              上一页
            </button>
            <span className="font-mono text-[#595959]">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-2.5 py-1 rounded-lg border border-[#E5E5E5] bg-white disabled:opacity-40"
            >
              下一页
            </button>
          </div>
        )}
      </div>

      {/* Orphaned View vs Media Cards Grid */}
      {filter === 'orphans' ? (
        orphanedRepoPaths.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E5E5E5] py-14 text-center text-xs text-[#737373]">
            当前草稿没有已删除待清理的冗余静态图片。
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-[#E5E5E5] divide-y divide-[#EFEFEF] overflow-hidden">
            {orphanedRepoPaths.map((repoPath) => (
              <div key={repoPath} className="p-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <FolderOpen className="w-4 h-4 text-[#737373] shrink-0" />
                  <span className="text-xs font-mono text-[#111111] truncate">{repoPath}</span>
                </div>
                <span className="px-2.5 py-1 rounded-md bg-[#F4F4F4] text-[11px] font-mono text-[#595959]">
                  推送时清理
                </span>
              </div>
            ))}
          </div>
        )
      ) : visibleItems.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E5E5E5] py-14 text-center text-xs text-[#737373]">
          没有找到匹配的静态图片。
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {visibleItems.map((item) => {
            const previewSrc = resolveAssetSrc(item.publicPath, pendingMap);
            const isCopied = copiedPath === item.publicPath;

            return (
              <div
                key={item.publicPath}
                className="bg-white rounded-xl border border-[#E5E5E5] overflow-hidden flex flex-col justify-between"
              >
                <div className="relative aspect-[4/3] bg-[#F4F4F4] border-b border-[#EFEFEF] overflow-hidden">
                  <img
                    src={previewSrc}
                    alt={item.filename}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  {item.isPending && (
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#111111] text-white text-[10px] font-mono">
                      待传原图
                    </span>
                  )}
                </div>

                <div className="p-3 space-y-2.5 flex-1 flex flex-col justify-between">
                  <div className="space-y-1">
                    <p
                      title={item.publicPath}
                      className="text-xs font-mono font-medium text-[#111111] truncate"
                    >
                      {item.filename}
                    </p>
                    <p className="text-[10px] font-mono text-[#858585] truncate">
                      {item.publicPath}
                    </p>
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {item.refs.length === 0 ? (
                        <span className="px-1.5 py-0.5 rounded bg-[#F4F4F4] text-[10px] text-[#737373]">
                          暂未在作品中引用
                        </span>
                      ) : (
                        <>
                          {item.refs.slice(0, 2).map((r, rIdx) => (
                            <span
                              key={rIdx}
                              className="px-1.5 py-0.5 rounded bg-[#F4F4F4] text-[10px] text-[#595959] truncate max-w-[160px]"
                            >
                              {r.label}
                            </span>
                          ))}
                          {item.refs.length > 2 && (
                            <span className="px-1.5 py-0.5 rounded bg-[#F4F4F4] text-[10px] text-[#737373]">
                              +{item.refs.length - 2}
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#F2F2F2] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyPath(item.publicPath)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E5E5E5] hover:border-[#111111] text-[11px] font-medium text-[#111111] transition-colors"
                    >
                      {isCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{isCopied ? '已复制' : '复制路径'}</span>
                    </button>

                    {item.isManageable && (
                      <button
                        type="button"
                        onClick={() =>
                          handleDeleteAsset(
                            item.publicPath,
                            item.filename,
                            item.isPending,
                            item.refs.length
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E5E5E5] hover:border-red-500 text-[11px] text-[#737373] hover:text-red-600 transition-colors"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>删除</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
