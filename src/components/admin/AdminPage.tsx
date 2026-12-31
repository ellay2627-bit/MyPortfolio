import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronDown,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileUp,
  GitCommit,
  GripVertical,
  Loader2,
  Lock,
  LogOut,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import { ADMIN_CONFIG } from '../../config/adminConfig';
import {
  cloneSiteContent,
  discardDraftContent,
  generateNextWorkCode,
  getCapabilityOptions,
  getWorkCategories,
  getWorkCategoryList,
  isDraftPreviewEnabled,
  loadDraftContent,
  resolveAssetSrc,
  saveDraftContent,
  setDraftPreviewEnabled,
  STATIC_SITE_CONTENT,
  syncWorkspaceContentNow,
  usePendingAssetsMap,
} from '../../data/siteStore';
import { SiteContent, WorkEntry } from '../../types/cms';
import {
  clearAllPendingAssets,
  getAllPendingAssets,
  PendingUploadAsset,
  removePendingAsset,
} from '../../utils/pendingAssetDb';
import {
  publishSiteToGitHub,
  PublishResult,
  verifyGitHubConnection,
} from '../../utils/githubPublisher';
import { AdminWorkEditor } from './AdminWorkEditor';
import { AdminBlockEditor } from './AdminBlockEditor';
import { AdminImageField } from './AdminImageField';
import { AdminMediaLibraryTab } from './AdminMediaLibraryTab';
import { AdminConfirmProvider, useAdminConfirm } from './AdminConfirmDialog';
import { findOrphanedStaticRepoPaths } from '../../utils/assetScanner';

interface AdminPageProps {
  onExitToSite: () => void;
}

type AdminTab = 'works' | 'home' | 'ai' | 'site' | 'media' | 'publish';

const SESSION_AUTH_KEY = 'ellay_admin_unlocked_v1';
const GH_SETTINGS_KEY = 'ellay_admin_gh_settings_v1';

interface StoredGhSettings {
  owner: string;
  repo: string;
  branch: string;
  token: string;
  contentFilePath: string;
  uploadDir: string;
}

function loadGhSettings(): StoredGhSettings {
  const defaults: StoredGhSettings = {
    owner: ADMIN_CONFIG.defaultGitHub.owner,
    repo: ADMIN_CONFIG.defaultGitHub.repo,
    branch: ADMIN_CONFIG.defaultGitHub.branch,
    token: '',
    contentFilePath: ADMIN_CONFIG.defaultGitHub.contentFilePath,
    uploadDir: ADMIN_CONFIG.defaultGitHub.uploadDir,
  };
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(GH_SETTINGS_KEY);
    if (!raw) return defaults;
    return { ...defaults, ...(JSON.parse(raw) as Partial<StoredGhSettings>) };
  } catch {
    return defaults;
  }
}

export function AdminPage({ onExitToSite }: AdminPageProps) {
  return (
    <AdminConfirmProvider>
      <AdminPageContent onExitToSite={onExitToSite} />
    </AdminConfirmProvider>
  );
}

function AdminPageContent({ onExitToSite }: AdminPageProps) {
  const confirm = useAdminConfirm();
  const [unlocked, setUnlocked] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.sessionStorage.getItem(SESSION_AUTH_KEY) === '1';
  });
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState('');

  const [publishedBaseline, setPublishedBaseline] = useState<SiteContent>(() =>
    cloneSiteContent(STATIC_SITE_CONTENT)
  );
  const [draft, setDraft] = useState<SiteContent>(() => {
    return loadDraftContent() || cloneSiteContent(STATIC_SITE_CONTENT);
  });
  const [previewEnabled, setPreviewEnabled] = useState<boolean>(() => isDraftPreviewEnabled());
  const [activeTab, setActiveTab] = useState<AdminTab>('works');
  const [editingWorkId, setEditingWorkId] = useState<string | null>(null);
  const [draggedWorkId, setDraggedWorkId] = useState<string | null>(null);
  const [dragOverState, setDragOverState] = useState<{
    workId: string;
    position: 'before' | 'after';
  } | null>(null);
  const wasDraggedRef = useRef(false);
  const [openCategoryDropdownWorkId, setOpenCategoryDropdownWorkId] = useState<string | null>(null);
  const [workSearch, setWorkSearch] = useState('');
  const [workStatusFilter, setWorkStatusFilter] = useState<'all' | 'published' | 'hidden'>('all');
  const [workCategoryFilter, setWorkCategoryFilter] = useState<string>('all');
  const [showTaxonomyPanel, setShowTaxonomyPanel] = useState(false);
  const [newCategoryInput, setNewCategoryInput] = useState('');
  const [newCapInput, setNewCapInput] = useState('');
  const [renamingTax, setRenamingTax] = useState<{
    kind: 'category' | 'capability';
    oldName: string;
    nextName: string;
  } | null>(null);

  const [ghSettings, setGhSettings] = useState<StoredGhSettings>(() => loadGhSettings());
  const [showToken, setShowToken] = useState(false);
  const [commitMessage, setCommitMessage] = useState('');
  const [pendingAssetsList, setPendingAssetsList] = useState<PendingUploadAsset[]>([]);
  const [publishing, setPublishing] = useState(false);
  const [publishProgress, setPublishProgress] = useState('');
  const [publishError, setPublishError] = useState('');
  const [publishSuccess, setPublishSuccess] = useState<PublishResult | null>(null);
  const [verifyingGh, setVerifyingGh] = useState(false);
  const [verifyFeedback, setVerifyFeedback] = useState<string | null>(null);
  const [cleanOrphanedOnPublish, setCleanOrphanedOnPublish] = useState(true);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const pendingMap = usePendingAssetsMap();
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const categories = useMemo(() => getWorkCategories(draft), [draft]);
  const capabilityOptions = useMemo(() => getCapabilityOptions(draft), [draft]);

  const orphanedRepoPaths = useMemo(
    () => findOrphanedStaticRepoPaths(publishedBaseline, draft),
    [publishedBaseline, draft]
  );

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2400);
  };

  useEffect(() => {
    const syncPending = async () => {
      const list = await getAllPendingAssets();
      setPendingAssetsList(list);
    };
    syncPending();
    window.addEventListener('ellay:assets-updated', syncPending);
    return () => window.removeEventListener('ellay:assets-updated', syncPending);
  }, []);

  useEffect(() => {
    if (!openCategoryDropdownWorkId) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-category-dropdown]')) return;
      setOpenCategoryDropdownWorkId(null);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenCategoryDropdownWorkId(null);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [openCategoryDropdownWorkId]);

  const handleManualSaveDraft = async () => {
    saveDraftContent(draft, true);
    setPreviewEnabled(true);
    const synced = await syncWorkspaceContentNow(draft);
    showToast(
      synced
        ? '已保存草稿并同步写入工作区 src/data/siteContent.json'
        : '已保存到本地草稿（开启前台预览即可查看，正式上线请点右侧「一键推送到 GitHub」）'
    );
  };

  const updateDraft = (updater: (prev: SiteContent) => SiteContent) => {
    setDraft((prev) => {
      const next = updater(prev);
      queueMicrotask(() => saveDraftContent(next, true));
      return next;
    });
    setPreviewEnabled(true);
  };

  const updateGhSettings = (partial: Partial<StoredGhSettings>) => {
    setGhSettings((prev) => {
      const next = { ...prev, ...partial };
      try {
        window.localStorage.setItem(GH_SETTINGS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const baselineJson = useMemo(() => JSON.stringify(publishedBaseline), [publishedBaseline]);

  const hasUnsavedChanges = useMemo(() => {
    return pendingAssetsList.length > 0 || JSON.stringify(draft) !== baselineJson;
  }, [draft, baselineJson, pendingAssetsList.length]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordInput.trim() === ADMIN_CONFIG.password.trim()) {
      window.sessionStorage.setItem(SESSION_AUTH_KEY, '1');
      setUnlocked(true);
      setAuthError('');
    } else {
      setAuthError('密码不正确，请核对 src/config/adminConfig.ts 中的密码配置（修改后需刷新预览或重新构建生效）');
    }
  };

  const handleLogout = () => {
    window.sessionStorage.removeItem(SESSION_AUTH_KEY);
    setUnlocked(false);
    setPasswordInput('');
  };

  const handleResetToRepo = async () => {
    const ok = await confirm({
      title: '确认恢复为线上仓库版本？',
      description: `此操作将清空当前所有未推送的本地草稿修改${
        pendingAssetsList.length > 0 ? `及 ${pendingAssetsList.length} 张「待推送原图」` : ''
      }，且无法撤销！`,
      confirmLabel: '确认覆盖并恢复',
    });
    if (!ok) return;
    discardDraftContent();
    await clearAllPendingAssets();
    const fresh = cloneSiteContent(publishedBaseline);
    setDraft(fresh);
    setPreviewEnabled(false);
    setEditingWorkId(null);
    showToast('已还原为仓库线上版本');
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `siteContent-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('已导出 siteContent.json 备份');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as SiteContent;
      if (!parsed || !Array.isArray(parsed.works)) {
        throw new Error('JSON 格式不匹配');
      }
      saveDraftContent(parsed, true);
      setDraft(parsed);
      setPreviewEnabled(true);
      showToast('已导入并加载到本地草稿');
    } catch {
      showToast('导入失败：请确认是有效的 siteContent.json 文件');
    } finally {
      if (importInputRef.current) importInputRef.current.value = '';
    }
  };

  const handleAddWork = () => {
    const nextCode = generateNextWorkCode(draft.works);
    const defaultCat = categories[0] || 'UX/UI';
    const newWork: WorkEntry = {
      id: `w-${Date.now().toString(36)}`,
      code: nextCode,
      published: true,
      title: '新作品案例',
      summary: '一句话概括该项目解决的核心问题与可衡量的设计价值',
      category: defaultCat,
      categories: [defaultCat],
      client: '合作客户 / 独立项目',
      year: String(new Date().getFullYear()),
      roleTag: 'UX / Product Design',
      capabilities: capabilityOptions.slice(0, 2),
      coverSquare: '',
      coverBanner: '',
      coverAlt: '新作品',
      bilibiliUrl: '',
      bilibiliLabel: '在 Bilibili 观看项目演示',
      meta: {
        project: '新作品案例',
        industry: '数字产品 / AI',
        year: String(new Date().getFullYear()),
        role: '主设计师 / 全链路体验架构',
        platform: 'Web · 移动端',
        deliverables: '体验架构、交互原型、视觉规范',
      },
      backgroundAndProblem: {
        summary: '',
        painPoints: [],
        constraints: [],
      },
      roleAndResponsibility: {
        leadRole: '',
        collaborators: '',
        decisionBoundary: '',
      },
      designProcess: {
        steps: [],
        rejectedComparison: {
          rejectedTitle: 'V1 早期方案',
          rejectedReason: '初期探索版本与问题拆解',
          finalTitle: 'V2 终稿方案',
          finalReason: '最终落地结构与体验提升',
        },
      },
      solutionScreens: [],
      contentBlocks: [
        {
          id: `blk-${Date.now().toString(36)}`,
          type: 'paragraph',
          text: '在这里输入你的作品图文详情介绍，也可以在上方添加图片、双图对比或直接粘贴 Bilibili 视频链接。',
        },
      ],
      outcomes: [],
      feedbackQuote: { text: '', source: '' },
    };

    updateDraft((prev) => ({
      ...prev,
      works: [newWork, ...prev.works],
    }));
    setEditingWorkId(newWork.id);
    showToast('已新建作品');
  };

  const swapWorksById = (fromId: string, targetId: string) => {
    if (!fromId || !targetId || fromId === targetId) return;
    updateDraft((prev) => {
      const fromIdx = prev.works.findIndex((w) => w.id === fromId);
      const targetIdx = prev.works.findIndex((w) => w.id === targetId);
      if (fromIdx === -1 || targetIdx === -1) return prev;
      const next = [...prev.works];
      [next[fromIdx], next[targetIdx]] = [next[targetIdx], next[fromIdx]];
      return { ...prev, works: next };
    });
  };

  const reorderWork = (
    fromWorkId: string,
    targetWorkId: string,
    position: 'before' | 'after'
  ) => {
    if (!fromWorkId || fromWorkId === targetWorkId) return;
    const fromIdx = draft.works.findIndex((w) => w.id === fromWorkId);
    const targetIdx = draft.works.findIndex((w) => w.id === targetWorkId);
    if (fromIdx === -1 || targetIdx === -1) return;
    const rawInsertIdx = position === 'before' ? targetIdx : targetIdx + 1;
    const insertIdx = fromIdx < rawInsertIdx ? rawInsertIdx - 1 : rawInsertIdx;
    if (insertIdx === fromIdx) return;

    const movedWork = draft.works[fromIdx];
    updateDraft((prev) => {
      const next = [...prev.works];
      const curFrom = next.findIndex((w) => w.id === fromWorkId);
      const curTarget = next.findIndex((w) => w.id === targetWorkId);
      if (curFrom === -1 || curTarget === -1) return prev;
      const curRaw = position === 'before' ? curTarget : curTarget + 1;
      const curInsert = curFrom < curRaw ? curRaw - 1 : curRaw;
      if (curInsert === curFrom) return prev;
      const [moved] = next.splice(curFrom, 1);
      next.splice(curInsert, 0, moved);
      return { ...prev, works: next };
    });
    showToast(`已将「${movedWork.title}」调整至新位置`);
  };

  const handleToggleWorkCategory = (workId: string, cat: string) => {
    const targetWork = draft.works.find((w) => w.id === workId);
    if (!targetWork) return;
    const currentCats = getWorkCategoryList(targetWork);
    const exists = currentCats.includes(cat);
    if (exists && currentCats.length <= 1) {
      showToast('至少保留 1 个作品分类');
      return;
    }
    const nextCats = exists
      ? currentCats.filter((c) => c !== cat)
      : [...currentCats, cat];

    updateDraft((prev) => ({
      ...prev,
      works: prev.works.map((w) =>
        w.id === workId
          ? { ...w, category: nextCats[0] || cat, categories: nextCats }
          : w
      ),
    }));
  };

  const deleteWork = async (id: string, title: string) => {
    const ok = await confirm({
      title: `确认永久删除作品「${title}」？`,
      description:
        '删除后该作品的所有案例正文、配置与首页引用（代表作品）将被移除；如需彻底删除仓库图片可随后在「静态图片库」中清理。',
      confirmLabel: '确认删除作品',
    });
    if (!ok) return;
    updateDraft((prev) => ({
      ...prev,
      works: prev.works.filter((w) => w.id !== id),
      selectedWorkConfig: {
        workIds: prev.selectedWorkConfig.workIds.filter((wid) => wid !== id),
      },
    }));
    if (editingWorkId === id) setEditingWorkId(null);
    showToast(`已删除作品「${title}」`);
  };

  const addCategoryToTaxonomy = (rawName: string) => {
    const name = rawName.trim();
    if (!name) return;
    if (categories.includes(name)) {
      showToast(`分类「${name}」已存在`);
      return;
    }
    updateDraft((prev) => ({
      ...prev,
      taxonomies: {
        categories: [...getWorkCategories(prev), name],
        capabilities: getCapabilityOptions(prev),
      },
    }));
    showToast(`已新增分类「${name}」`);
  };

  const addCapabilityToTaxonomy = (rawName: string) => {
    const name = rawName.trim();
    if (!name) return;
    if (capabilityOptions.includes(name)) {
      showToast(`能力标签「${name}」已存在`);
      return;
    }
    updateDraft((prev) => ({
      ...prev,
      taxonomies: {
        categories: getWorkCategories(prev),
        capabilities: [...getCapabilityOptions(prev), name],
      },
    }));
    showToast(`已新增能力标签「${name}」`);
  };

  const commitTaxonomyRename = () => {
    if (!renamingTax) return;
    const nextName = renamingTax.nextName.trim();
    const { kind, oldName } = renamingTax;
    if (!nextName || nextName === oldName) {
      setRenamingTax(null);
      return;
    }
    updateDraft((prev) => {
      if (kind === 'category') {
        const nextCats = Array.from(
          new Set(getWorkCategories(prev).map((c) => (c === oldName ? nextName : c)))
        );
        return {
          ...prev,
          taxonomies: {
            categories: nextCats,
            capabilities: getCapabilityOptions(prev),
          },
          works: prev.works.map((w) => {
            const list = getWorkCategoryList(w);
            if (!list.includes(oldName)) return w;
            const renamed = Array.from(new Set(list.map((c) => (c === oldName ? nextName : c))));
            return {
              ...w,
              categories: renamed,
              category: renamed[0] || nextName,
            };
          }),
        };
      }
      const nextCaps = Array.from(
        new Set(getCapabilityOptions(prev).map((c) => (c === oldName ? nextName : c)))
      );
      return {
        ...prev,
        taxonomies: {
          categories: getWorkCategories(prev),
          capabilities: nextCaps,
        },
        works: prev.works.map((w) => ({
          ...w,
          capabilities: Array.from(
            new Set(w.capabilities.map((c) => (c === oldName ? nextName : c)))
          ),
        })),
      };
    });
    if (kind === 'category' && workCategoryFilter === oldName) {
      setWorkCategoryFilter(nextName);
    }
    setRenamingTax(null);
    showToast(`已将「${oldName}」重命名为「${nextName}」`);
  };

  const removeCategoryFromTaxonomy = async (name: string) => {
    if (categories.length <= 1) {
      showToast('至少需保留 1 个作品分类');
      return;
    }
    const usedCount = draft.works.filter((w) => getWorkCategoryList(w).includes(name)).length;
    const fallbackCat = categories.find((c) => c !== name) || 'UX/UI';
    const ok = await confirm({
      title: `确认删除作品分类「${name}」？`,
      description:
        usedCount > 0
          ? `当前有 ${usedCount} 个作品包含此分类，删除后将自动从这些作品中移除（若无其他分类则归入「${fallbackCat}」）。`
          : '确认后将从全站分类词库中移除此分类标签。',
      confirmLabel: '确认删除分类',
    });
    if (!ok) return;
    updateDraft((prev) => ({
      ...prev,
      taxonomies: {
        categories: getWorkCategories(prev).filter((c) => c !== name),
        capabilities: getCapabilityOptions(prev),
      },
      works: prev.works.map((w) => {
        const list = getWorkCategoryList(w);
        if (!list.includes(name)) return w;
        const filtered = list.filter((c) => c !== name);
        const nextCats = filtered.length > 0 ? filtered : [fallbackCat];
        return {
          ...w,
          categories: nextCats,
          category: nextCats[0],
        };
      }),
    }));
    if (workCategoryFilter === name) setWorkCategoryFilter('all');
    showToast(`已删除分类「${name}」`);
  };

  const removeCapabilityFromTaxonomy = async (name: string) => {
    const usedCount = draft.works.filter((w) => w.capabilities.includes(name)).length;
    const ok = await confirm({
      title: `确认删除能力标签「${name}」？`,
      description:
        usedCount > 0
          ? `当前有 ${usedCount} 个作品已勾选此能力标签，删除后将同步从这些作品中移除。`
          : '确认后将从全站能力标签词库中移除此项。',
      confirmLabel: '确认删除标签',
    });
    if (!ok) return;
    updateDraft((prev) => ({
      ...prev,
      taxonomies: {
        categories: getWorkCategories(prev),
        capabilities: getCapabilityOptions(prev).filter((c) => c !== name),
      },
      works: prev.works.map((w) => ({
        ...w,
        capabilities: w.capabilities.filter((c) => c !== name),
      })),
    }));
    showToast(`已删除能力标签「${name}」`);
  };

  const toggleWorkInList = (
    _listKey: 'selectedWorkConfig',
    workId: string
  ) => {
    updateDraft((prev) => {
      const ids = prev.selectedWorkConfig.workIds;
      return {
        ...prev,
        selectedWorkConfig: {
          workIds: ids.includes(workId)
            ? ids.filter((x) => x !== workId)
            : [...ids, workId],
        },
      };
    });
  };

  const moveConfigWorkId = (
    _listKey: 'selectedWorkConfig',
    idx: number,
    dir: -1 | 1
  ) => {
    updateDraft((prev) => {
      const list = [...prev.selectedWorkConfig.workIds];
      const target = idx + dir;
      if (target < 0 || target >= list.length) return prev;
      [list[idx], list[target]] = [list[target], list[idx]];
      return { ...prev, selectedWorkConfig: { workIds: list } };
    });
  };

  const handleTestGitHub = async () => {
    setVerifyingGh(true);
    setVerifyFeedback(null);
    try {
      const res = await verifyGitHubConnection(ghSettings);
      setVerifyFeedback(`连接成功：${res.fullName} (默认分支: ${res.defaultBranch})`);
    } catch (err) {
      setVerifyFeedback(err instanceof Error ? err.message : '连接验证失败');
    } finally {
      setVerifyingGh(false);
    }
  };

  const handlePublishToGitHub = async () => {
    if (!ghSettings.token.trim()) {
      setActiveTab('publish');
      setPublishError('请先填写 GitHub Personal Access Token (Fine-grained PAT)');
      return;
    }
    setPublishing(true);
    setPublishError('');
    setPublishSuccess(null);
    setPublishProgress('准备提交...');

    const contentSnapshot = cloneSiteContent(draft);
    try {
      const result = await publishSiteToGitHub({
        config: ghSettings,
        content: contentSnapshot,
        pendingAssets: pendingAssetsList,
        deleteRepoPaths: cleanOrphanedOnPublish ? orphanedRepoPaths : [],
        commitMessage,
        onProgress: setPublishProgress,
      });
      await clearAllPendingAssets();
      setPublishedBaseline(contentSnapshot);
      setPublishSuccess(result);
      setCommitMessage('');
      showToast('推送成功！Vercel 正在自动更新部署');
    } catch (err) {
      setPublishError(err instanceof Error ? err.message : '推送失败，请检查网络与 Token 权限');
      setActiveTab('publish');
    } finally {
      setPublishing(false);
      setPublishProgress('');
    }
  };

  const editingWork = editingWorkId
    ? draft.works.find((w) => w.id === editingWorkId) || null
    : null;

  if (!unlocked) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] text-[#111111] flex items-center justify-center p-5">
        <div className="w-full max-w-sm rounded-2xl bg-white border border-[#E5E5E5] p-7 shadow-sm space-y-6">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-mono text-[#737373]">
              <Lock className="w-3.5 h-3.5" />
              <span>ELLAY · STATIC CMS</span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-[#111111]">
              作品集后台管理
            </h1>
            <p className="text-xs text-[#737373] leading-relaxed">
              静态内容管理台。密码配置文件位于仓库{' '}
              <code className="px-1 py-0.5 rounded bg-[#F2F2F2] text-[#111111]">
                src/config/adminConfig.ts
              </code>
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#111111] mb-1.5">
                输入后台管理密码
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoFocus
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="请输入密码..."
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-[#D4D4D4] text-sm focus:outline-none focus:border-[#111111]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? '隐藏密码' : '显示密码'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#737373] hover:text-[#111111]"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {authError && <p className="text-xs text-red-600">{authError}</p>}

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="submit"
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#111111] hover:bg-[#2E2E2E] text-white text-sm font-medium transition-colors"
              >
                进入管理台
              </button>
              <button
                type="button"
                onClick={onExitToSite}
                className="py-2.5 px-4 rounded-xl border border-[#E5E5E5] hover:border-[#111111] text-xs font-medium text-[#595959] hover:text-[#111111] transition-colors"
              >
                返回首页
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#111111] pb-24">
      {/* Top Sticky Admin Bar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#E5E5E5]">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-sm sm:text-base font-semibold tracking-tight whitespace-nowrap">
              Ellay · 静态后台
            </span>
            <button
              type="button"
              onClick={() => {
                const next = !previewEnabled;
                setDraftPreviewEnabled(next);
                setPreviewEnabled(next);
                showToast(next ? '已开启前台实时草稿预览' : '已切换为线上仓库内容预览');
              }}
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                previewEnabled
                  ? 'bg-[#111111] text-white border-[#111111]'
                  : 'bg-[#F4F4F4] text-[#595959] border-[#E5E5E5]'
              }`}
            >
              <span>{previewEnabled ? '草稿实时预览中' : '线上版本'}</span>
            </button>
            {hasUnsavedChanges && (
              <span className="hidden md:inline-block text-[11px] font-mono text-[#737373]">
                有未推送修改{pendingAssetsList.length > 0 ? ` · ${pendingAssetsList.length}张待传原图` : ''}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleManualSaveDraft}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E5E5] hover:border-[#111111] bg-white text-xs font-medium text-[#111111] transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              <span>保存草稿</span>
            </button>

            <button
              type="button"
              onClick={onExitToSite}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E5E5] hover:border-[#111111] bg-white text-xs font-medium text-[#111111] transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">预览前台</span>
            </button>

            <button
              type="button"
              onClick={handlePublishToGitHub}
              disabled={publishing}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#111111] hover:bg-[#2E2E2E] text-white text-xs font-medium transition-colors disabled:opacity-50"
            >
              {publishing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <GitCommit className="w-3.5 h-3.5" />
              )}
              <span>{publishing ? '推送中...' : '一键推送到 GitHub'}</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              title="锁定退出后台"
              className="p-2 rounded-lg border border-[#E5E5E5] hover:border-[#111111] text-[#595959] hover:text-[#111111]"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 px-4 py-2.5 rounded-xl bg-[#111111] text-white text-xs font-medium shadow-lg">
          {toastMsg}
        </div>
      )}

      <div className="max-w-[1320px] mx-auto px-4 sm:px-8 pt-6 space-y-6">
        {/* Main Navigation Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#EFEFEF] border border-[#E5E5E5]">
            {[
              { id: 'works' as const, label: `作品管理 (${draft.works.length})` },
              { id: 'home' as const, label: '首页 Hero 与代表作品' },
              { id: 'ai' as const, label: 'AI 与我专题' },
              { id: 'site' as const, label: '关于 / 荣誉 / 联系' },
              {
                id: 'media' as const,
                label: `静态图片库${
                  orphanedRepoPaths.length > 0 ? ` (${orphanedRepoPaths.length} 待清理)` : ''
                }`,
              },
              { id: 'publish' as const, label: '发布与 GitHub 设置' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  if (tab.id !== 'works') setEditingWorkId(null);
                }}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                  activeTab === tab.id
                    ? 'bg-white text-[#111111] shadow-xs'
                    : 'text-[#595959] hover:text-[#111111]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <input
              ref={importInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportJson}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E5E5E5] bg-white hover:border-[#111111] text-xs text-[#595959] hover:text-[#111111]"
            >
              <FileUp className="w-3.5 h-3.5" />
              <span>导入 JSON</span>
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E5E5E5] bg-white hover:border-[#111111] text-xs text-[#595959] hover:text-[#111111]"
            >
              <Download className="w-3.5 h-3.5" />
              <span>导出备份</span>
            </button>
            <button
              type="button"
              onClick={handleResetToRepo}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E5E5E5] bg-white hover:border-[#111111] text-xs text-[#595959] hover:text-[#111111]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>恢复线上版</span>
            </button>
          </div>
        </div>

        {/* TAB 1: Works List & Detail Editor */}
        {activeTab === 'works' &&
          (editingWork ? (
            <AdminWorkEditor
              work={editingWork}
              categories={categories}
              capabilityOptions={capabilityOptions}
              isSelectedWork={draft.selectedWorkConfig.workIds.includes(editingWork.id)}
              onToggleSelectedWork={() =>
                toggleWorkInList('selectedWorkConfig', editingWork.id)
              }
              onAddCapability={addCapabilityToTaxonomy}
              onChange={(updated) =>
                updateDraft((prev) => ({
                  ...prev,
                  works: prev.works.map((w) => (w.id === updated.id ? updated : w)),
                }))
              }
              onClose={() => setEditingWorkId(null)}
              uploadDir={ghSettings.uploadDir}
            />
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
                  <div className="relative flex-1 max-w-xs">
                    <Search className="w-3.5 h-3.5 text-[#858585] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={workSearch}
                      onChange={(e) => setWorkSearch(e.target.value)}
                      placeholder="搜索作品标题或分类..."
                      className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-[#E5E5E5] bg-white text-xs focus:outline-none focus:border-[#111111]"
                    />
                  </div>
                  <select
                    value={workCategoryFilter}
                    onChange={(e) => setWorkCategoryFilter(e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl border border-[#E5E5E5] bg-white text-xs text-[#111111] focus:outline-none focus:border-[#111111]"
                  >
                    <option value="all">全部分类</option>
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <div className="inline-flex items-center gap-1 p-0.5 rounded-xl bg-[#EFEFEF] border border-[#E5E5E5]">
                    {(
                      [
                        ['all', '全部'],
                        ['published', '已上架'],
                        ['hidden', '已下架'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setWorkStatusFilter(key)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                          workStatusFilter === key
                            ? 'bg-white text-[#111111] shadow-xs'
                            : 'text-[#595959]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowTaxonomyPanel((v) => !v)}
                    className={`px-3 py-2 rounded-xl border text-xs font-medium transition-colors ${
                      showTaxonomyPanel
                        ? 'bg-[#111111] text-white border-[#111111]'
                        : 'bg-white text-[#111111] border-[#E5E5E5] hover:border-[#111111]'
                    }`}
                  >
                    分类与标签管理 ({categories.length} / {capabilityOptions.length})
                  </button>
                  <button
                    type="button"
                    onClick={handleAddWork}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#111111] hover:bg-[#2E2E2E] text-white text-xs font-medium"
                  >
                    <Plus className="w-4 h-4" />
                    <span>新建作品</span>
                  </button>
                </div>
              </div>

              {showTaxonomyPanel && (
                <div className="bg-white p-5 rounded-2xl border border-[#E5E5E5] grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Categories Manager */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-semibold text-[#111111]">
                          作品分类管理（同步前台「我的作品」筛选栏）
                        </h3>
                        <p className="text-[11px] text-[#737373]">
                          重命名会批量同步所有作品；删除分类时原属作品将自动移至首个分类。
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {categories.map((cat) => {
                        const count = draft.works.filter((w) =>
                          getWorkCategoryList(w).includes(cat)
                        ).length;
                        const isEditingThis =
                          renamingTax?.kind === 'category' && renamingTax.oldName === cat;
                        return isEditingThis ? (
                          <div key={cat} className="inline-flex items-center gap-1">
                            <input
                              type="text"
                              autoFocus
                              value={renamingTax.nextName}
                              onChange={(e) =>
                                setRenamingTax({ ...renamingTax, nextName: e.target.value })
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitTaxonomyRename();
                                if (e.key === 'Escape') setRenamingTax(null);
                              }}
                              className="w-24 px-2 py-1 rounded-lg border border-[#111111] text-xs"
                            />
                            <button
                              type="button"
                              onClick={commitTaxonomyRename}
                              className="px-2 py-1 rounded-lg bg-[#111111] text-white text-[11px]"
                            >
                              保存
                            </button>
                          </div>
                        ) : (
                          <div
                            key={cat}
                            className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg border border-[#E5E5E5] bg-[#FAFAFA] text-xs"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setRenamingTax({ kind: 'category', oldName: cat, nextName: cat })
                              }
                              title="点击重命名"
                              className="font-medium text-[#111111] hover:underline"
                            >
                              {cat}
                            </button>
                            <span className="font-mono text-[10px] text-[#858585]">({count})</span>
                            {categories.length > 1 && (
                              <button
                                type="button"
                                onClick={() => removeCategoryFromTaxonomy(cat)}
                                title="删除分类"
                                className="p-0.5 text-[#858585] hover:text-[#111111]"
                              >
                                ×
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={newCategoryInput}
                        onChange={(e) => setNewCategoryInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addCategoryToTaxonomy(newCategoryInput);
                            setNewCategoryInput('');
                          }
                        }}
                        placeholder="输入新分类名称..."
                        className="flex-1 max-w-xs px-3 py-1.5 rounded-lg border border-[#E5E5E5] text-xs focus:outline-none focus:border-[#111111]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          addCategoryToTaxonomy(newCategoryInput);
                          setNewCategoryInput('');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#111111] text-white text-xs font-medium"
                      >
                        新增分类
                      </button>
                    </div>
                  </div>

                  {/* Capabilities Manager */}
                  <div className="space-y-3">
                    <div>
                      <h3 className="text-xs font-semibold text-[#111111]">
                        能力标签词库管理（同步作品编辑页与前台详情/列表展示）
                      </h3>
                      <p className="text-[11px] text-[#737373]">
                        点击标签名可直接重命名，同步刷新所有已勾选该标签的作品。
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {capabilityOptions.map((cap) => {
                        const count = draft.works.filter((w) =>
                          w.capabilities.includes(cap)
                        ).length;
                        const isEditingThis =
                          renamingTax?.kind === 'capability' && renamingTax.oldName === cap;
                        return isEditingThis ? (
                          <div key={cap} className="inline-flex items-center gap-1">
                            <input
                              type="text"
                              autoFocus
                              value={renamingTax.nextName}
                              onChange={(e) =>
                                setRenamingTax({ ...renamingTax, nextName: e.target.value })
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitTaxonomyRename();
                                if (e.key === 'Escape') setRenamingTax(null);
                              }}
                              className="w-24 px-2 py-1 rounded-lg border border-[#111111] text-xs"
                            />
                            <button
                              type="button"
                              onClick={commitTaxonomyRename}
                              className="px-2 py-1 rounded-lg bg-[#111111] text-white text-[11px]"
                            >
                              保存
                            </button>
                          </div>
                        ) : (
                          <div
                            key={cap}
                            className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full border border-[#E5E5E5] bg-[#FAFAFA] text-xs"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setRenamingTax({ kind: 'capability', oldName: cap, nextName: cap })
                              }
                              title="点击重命名"
                              className="font-medium text-[#111111] hover:underline"
                            >
                              {cap}
                            </button>
                            <span className="font-mono text-[10px] text-[#858585]">({count})</span>
                            <button
                              type="button"
                              onClick={() => removeCapabilityFromTaxonomy(cap)}
                              title="删除标签"
                              className="p-0.5 text-[#858585] hover:text-[#111111]"
                            >
                              ×
                            </button>
                          </div>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={newCapInput}
                        onChange={(e) => setNewCapInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addCapabilityToTaxonomy(newCapInput);
                            setNewCapInput('');
                          }
                        }}
                        placeholder="输入新能力标签名称..."
                        className="flex-1 max-w-xs px-3 py-1.5 rounded-lg border border-[#E5E5E5] text-xs focus:outline-none focus:border-[#111111]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          addCapabilityToTaxonomy(newCapInput);
                          setNewCapInput('');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#111111] text-white text-xs font-medium"
                      >
                        新增标签
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="bg-white rounded-2xl border border-[#E5E5E5] divide-y divide-[#EFEFEF] [&>*:first-child]:rounded-t-2xl [&>*:last-child]:rounded-b-2xl">
                {(() => {
                  const filteredWorks = draft.works
                    .map((work, realIdx) => ({ work, realIdx }))
                    .filter(({ work }) => {
                      if (workStatusFilter === 'published' && !work.published) return false;
                      if (workStatusFilter === 'hidden' && work.published) return false;
                      const workCats = getWorkCategoryList(work);
                      if (workCategoryFilter !== 'all' && !workCats.includes(workCategoryFilter)) {
                        return false;
                      }
                      const q = workSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        work.title.toLowerCase().includes(q) ||
                        workCats.some((c) => c.toLowerCase().includes(q)) ||
                        work.roleTag.toLowerCase().includes(q)
                      );
                    });

                  return filteredWorks.map(({ work }, visibleIdx) => {
                    const thumb = resolveAssetSrc(work.coverSquare || work.coverBanner, pendingMap);
                    const isFeatured = draft.selectedWorkConfig.workIds.includes(work.id);
                    const workCats = getWorkCategoryList(work);
                    const rowCatOptions = Array.from(
                      new Set([...categories, ...workCats].filter(Boolean))
                    );
                    const isCatMenuOpen = openCategoryDropdownWorkId === work.id;
                    const openUpward =
                      filteredWorks.length > 4 && visibleIdx >= filteredWorks.length - 3;
                    const isDragging = draggedWorkId === work.id;
                    const dropPosition =
                      dragOverState?.workId === work.id && draggedWorkId !== work.id
                        ? dragOverState.position
                        : null;

                    return (
                      <div
                        key={work.id}
                        draggable
                        onDragStart={(e) => {
                          const target = e.target as HTMLElement;
                          if (target.closest('button, select, input, textarea, a, [data-category-dropdown]')) {
                            e.preventDefault();
                            return;
                          }
                          wasDraggedRef.current = true;
                          setDraggedWorkId(work.id);
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData('text/plain', work.id);
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          const fromId = draggedWorkId;
                          if (!fromId || fromId === work.id) {
                            if (dragOverState?.workId === work.id) setDragOverState(null);
                            return;
                          }
                          e.dataTransfer.dropEffect = 'move';
                          const rect = e.currentTarget.getBoundingClientRect();
                          const position: 'before' | 'after' =
                            e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                          if (
                            dragOverState?.workId !== work.id ||
                            dragOverState.position !== position
                          ) {
                            setDragOverState({ workId: work.id, position });
                          }
                        }}
                        onDragLeave={(e) => {
                          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                            setDragOverState((prev) => (prev?.workId === work.id ? null : prev));
                          }
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          const fromId = draggedWorkId || e.dataTransfer.getData('text/plain');
                          const rect = e.currentTarget.getBoundingClientRect();
                          const position: 'before' | 'after' =
                            e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                          setDragOverState(null);
                          setDraggedWorkId(null);
                          if (fromId && fromId !== work.id) {
                            reorderWork(fromId, work.id, position);
                          }
                        }}
                        onDragEnd={() => {
                          setDraggedWorkId(null);
                          setDragOverState(null);
                          window.setTimeout(() => {
                            wasDraggedRef.current = false;
                          }, 80);
                        }}
                        onClick={() => {
                          if (wasDraggedRef.current) return;
                          setEditingWorkId(work.id);
                        }}
                        className={`group relative p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 cursor-pointer transition-colors ${
                          isCatMenuOpen ? 'z-30' : ''
                        } ${
                          isDragging ? 'opacity-45 bg-[#F4F4F4]' : 'hover:bg-[#FAFAFA]'
                        }`}
                      >
                        {dropPosition && (
                          <div
                            className={`pointer-events-none absolute left-0 right-0 z-20 flex items-center ${
                              dropPosition === 'before' ? 'top-0 -translate-y-1/2' : 'bottom-0 translate-y-1/2'
                            }`}
                          >
                            <span className="w-2 h-2 rounded-full bg-[#111111] ml-1 shrink-0" />
                            <span className="h-[2px] flex-1 bg-[#111111]" />
                          </div>
                        )}

                        <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
                          <div
                            className="flex items-center gap-1 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div
                              data-drag-handle="true"
                              title="按住鼠标拖拽调整顺序"
                              className="p-1.5 rounded-lg text-[#9A9A9A] hover:text-[#111111] hover:bg-[#EFEFEF] cursor-grab active:cursor-grabbing"
                            >
                              <GripVertical className="w-4 h-4" />
                            </div>
                            <div className="flex flex-col gap-0.5">
                              <button
                                type="button"
                                disabled={visibleIdx === 0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const prevItem = filteredWorks[visibleIdx - 1];
                                  if (prevItem) swapWorksById(work.id, prevItem.work.id);
                                }}
                                className="p-0.5 rounded hover:bg-[#EFEFEF] text-[#737373] disabled:opacity-25"
                                title="上移（按当前列表顺序）"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={visibleIdx === filteredWorks.length - 1}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const nextItem = filteredWorks[visibleIdx + 1];
                                  if (nextItem) swapWorksById(work.id, nextItem.work.id);
                                }}
                                className="p-0.5 rounded hover:bg-[#EFEFEF] text-[#737373] disabled:opacity-25"
                                title="下移（按当前列表顺序）"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                            </div>
                          </div>

                          <div className="w-14 h-14 rounded-xl overflow-hidden border border-[#E5E5E5] bg-[#F4F4F4] shrink-0">
                            {thumb && (
                              <img
                                src={thumb}
                                alt={work.title}
                                draggable={false}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            )}
                          </div>

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-[#111111] group-hover:underline truncate">
                                {work.title}
                              </span>
                              <div
                                data-category-dropdown="true"
                                className="relative inline-flex items-center"
                                onClick={(e) => e.stopPropagation()}
                                onMouseDown={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  aria-expanded={isCatMenuOpen}
                                  aria-label={`修改作品 ${work.title} 分类`}
                                  onClick={() =>
                                    setOpenCategoryDropdownWorkId((prev) =>
                                      prev === work.id ? null : work.id
                                    )
                                  }
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-[11px] font-medium transition-colors ${
                                    isCatMenuOpen
                                      ? 'bg-white border-[#111111] text-[#111111]'
                                      : 'bg-[#F2F2F2] hover:bg-[#E7E7E7] border-transparent hover:border-[#D4D4D4] text-[#404040]'
                                  }`}
                                >
                                  <span>{workCats.join(' / ')}</span>
                                  <ChevronDown
                                    className={`w-3 h-3 text-[#737373] transition-transform ${
                                      isCatMenuOpen ? 'rotate-180 text-[#111111]' : ''
                                    }`}
                                  />
                                </button>

                                {isCatMenuOpen && (
                                  <div
                                    role="listbox"
                                    aria-multiselectable="true"
                                    className={`absolute left-0 ${
                                      openUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
                                    } w-44 rounded-xl bg-white border border-[#E5E5E5] shadow-lg p-1.5 z-40`}
                                  >
                                    <div className="flex items-center justify-between px-2 py-1 text-[10px] text-[#858585]">
                                      <span>选择分类（可多选）</span>
                                      <span className="font-mono">{workCats.length}</span>
                                    </div>
                                    <div className="space-y-0.5 max-h-56 overflow-y-auto">
                                      {rowCatOptions.map((catOpt) => {
                                        const checked = workCats.includes(catOpt);
                                        return (
                                          <button
                                            key={catOpt}
                                            type="button"
                                            role="option"
                                            aria-selected={checked}
                                            onClick={() => handleToggleWorkCategory(work.id, catOpt)}
                                            className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-xs transition-colors ${
                                              checked
                                                ? 'bg-[#F5F5F5] text-[#111111] font-medium'
                                                : 'text-[#595959] hover:bg-[#FAFAFA] hover:text-[#111111]'
                                            }`}
                                          >
                                            <span
                                              className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                                                checked
                                                  ? 'bg-[#111111] border-[#111111] text-white'
                                                  : 'border-[#CCCCCC] bg-white'
                                              }`}
                                            >
                                              {checked && <Check className="w-2.5 h-2.5 stroke-[2.5]" />}
                                            </span>
                                            <span className="truncate">{catOpt}</span>
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}
                              </div>
                              <span className="font-mono text-[11px] text-[#858585]">
                                {work.year}
                              </span>
                            </div>
                            <p className="text-xs text-[#737373] truncate">{work.summary}</p>
                          </div>
                        </div>

                        <div
                          className="flex flex-wrap items-center gap-2 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => toggleWorkInList('selectedWorkConfig', work.id)}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                              isFeatured
                                ? 'bg-[#111111] text-white border-[#111111]'
                                : 'bg-white text-[#737373] border-[#E5E5E5] hover:border-[#111111]'
                            }`}
                          >
                            代表作品
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              updateDraft((prev) => ({
                                ...prev,
                                works: prev.works.map((w) =>
                                  w.id === work.id ? { ...w, published: !w.published } : w
                                ),
                              }))
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border ${
                              work.published
                                ? 'bg-white text-[#111111] border-[#D4D4D4]'
                                : 'bg-[#F4F4F4] text-[#858585] border-[#E5E5E5]'
                            }`}
                          >
                            {work.published ? (
                              <Eye className="w-3 h-3" />
                            ) : (
                              <EyeOff className="w-3 h-3" />
                            )}
                            <span>{work.published ? '上架' : '已下架'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => deleteWork(work.id, work.title)}
                            className="p-1.5 rounded-lg border border-[#E5E5E5] hover:border-[#111111] text-[#737373] hover:text-[#111111]"
                            title="删除作品"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
          ))}

        {/* TAB 2: Home Hero & Selected Works Ordering */}
        {activeTab === 'home' && (
          <div className="space-y-6">
            {/* Hero Copy & Identities */}
            <div className="bg-white p-6 rounded-2xl border border-[#E5E5E5] space-y-5">
              <div>
                <h2 className="text-base font-semibold text-[#111111]">首屏 Hero 文案与身份轮播</h2>
                <p className="text-xs text-[#737373] mt-0.5">
                  首行问候语中包含字母 <span className="font-mono">O</span> 时，前台会自动在该位置嵌入旋转笑脸图标。
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium mb-1.5">首行问候语</label>
                    <input
                      type="text"
                      value={draft.profile.heroGreeting}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          profile: { ...prev.profile, heroGreeting: e.target.value },
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1.5">首屏按钮文案</label>
                    <input
                      type="text"
                      value={draft.homeCopy?.heroCtaLabel ?? '代表作'}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          homeCopy: { ...prev.homeCopy, heroCtaLabel: e.target.value },
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1.5">
                    轮播大字词条（每行一个词条）
                  </label>
                  <textarea
                    rows={5}
                    value={draft.profile.heroRotatingIdentities.join('\n')}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        profile: {
                          ...prev.profile,
                          heroRotatingIdentities: e.target.value
                            .split('\n')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5">
                  首屏右侧介绍文案（支持换行，每行一段）
                </label>
                <textarea
                  rows={3}
                  value={draft.profile.heroSubtitle}
                  onChange={(e) =>
                    updateDraft((prev) => ({
                      ...prev,
                      profile: { ...prev.profile, heroSubtitle: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-sm leading-relaxed"
                />
              </div>
            </div>

            {/* Homepage Section Headings & CTA Copy */}
            <div className="bg-white p-6 rounded-2xl border border-[#E5E5E5] space-y-5">
              <div>
                <h2 className="text-base font-semibold text-[#111111]">首页各板块标题与按钮文案</h2>
                <p className="text-xs text-[#737373] mt-0.5">
                  对应最新改版的代表作品、联系区分割大字与底部操作按钮；留空时会自动回退到默认文案。
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1.5">代表作品区大标题</label>
                  <input
                    type="text"
                    value={draft.homeCopy?.worksHeading ?? '我的代表作品'}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        homeCopy: { ...prev.homeCopy, worksHeading: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1.5">代表作品按钮文案</label>
                  <input
                    type="text"
                    value={draft.homeCopy?.worksCtaLabel ?? '查看更多'}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        homeCopy: { ...prev.homeCopy, worksCtaLabel: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1.5">联系区电话大字</label>
                  <input
                    type="text"
                    value={draft.homeCopy?.contactPhoneLabel ?? '我的电话'}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        homeCopy: { ...prev.homeCopy, contactPhoneLabel: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1.5">联系区邮箱大字</label>
                  <input
                    type="text"
                    value={draft.homeCopy?.contactEmailLabel ?? '我的邮箱'}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        homeCopy: { ...prev.homeCopy, contactEmailLabel: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1.5">底部作品集按钮</label>
                  <input
                    type="text"
                    value={draft.homeCopy?.contactWorksCta ?? '我的作品集'}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        homeCopy: { ...prev.homeCopy, contactWorksCta: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1.5">底部简历按钮</label>
                  <input
                    type="text"
                    value={draft.homeCopy?.contactResumeCta ?? '我的简历'}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        homeCopy: { ...prev.homeCopy, contactResumeCta: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Selected Works Ordering */}
            <div className="bg-white p-6 rounded-2xl border border-[#E5E5E5] space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-semibold text-[#111111]">
                    首页「代表作品」精选排序（当前 {draft.selectedWorkConfig.workIds.length} 个）
                  </h3>
                  <p className="text-xs text-[#737373]">
                    支持自由选配 5 个、6 个或任意数量；封面比例为 4:3，前台将自动适配横向弧形轨道。
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                {draft.selectedWorkConfig.workIds.map((id, idx) => {
                  const w = draft.works.find((item) => item.id === id);
                  if (!w) return null;
                  const kwVal = draft.selectedWorkConfig.keywords?.[id] ?? '';
                  return (
                    <div
                      key={id}
                      className="p-3 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] space-y-2"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-mono text-xs text-[#737373]">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span className="text-xs font-medium text-[#111111] truncate">
                            {w.title}
                          </span>
                          {!w.published && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#EFEFEF] text-[#737373]">
                              未上架
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveConfigWorkId('selectedWorkConfig', idx, -1)}
                            className="p-1 rounded hover:bg-[#EFEFEF] disabled:opacity-30"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === draft.selectedWorkConfig.workIds.length - 1}
                            onClick={() => moveConfigWorkId('selectedWorkConfig', idx, 1)}
                            className="p-1 rounded hover:bg-[#EFEFEF] disabled:opacity-30"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleWorkInList('selectedWorkConfig', id)}
                            className="px-2 py-1 text-[11px] text-[#595959] hover:text-[#111111]"
                          >
                            移出
                          </button>
                        </div>
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-start gap-1.5 sm:gap-3 pl-6">
                        <label className="text-[11px] text-[#737373] shrink-0 sm:pt-1.5">
                          3D 大字关键词
                        </label>
                        <textarea
                          rows={2}
                          value={kwVal}
                          onChange={(e) => {
                            const nextVal = e.target.value;
                            updateDraft((prev) => ({
                              ...prev,
                              selectedWorkConfig: {
                                ...prev.selectedWorkConfig,
                                keywords: {
                                  ...(prev.selectedWorkConfig.keywords ?? {}),
                                  [id]: nextVal,
                                },
                              },
                            }));
                          }}
                          placeholder="如：AI助手（支持回车手动折行）"
                          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-[#E5E5E5] bg-white text-xs text-[#111111] leading-snug focus:outline-none focus:border-[#111111] resize-none"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-[#EFEFEF]">
                <p className="text-[11px] text-[#737373] mb-2">从其他作品中添加到代表作品：</p>
                <div className="flex flex-wrap gap-1.5">
                  {draft.works
                    .filter((w) => !draft.selectedWorkConfig.workIds.includes(w.id))
                    .map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => toggleWorkInList('selectedWorkConfig', w.id)}
                        className="px-2.5 py-1 rounded-lg border border-[#E5E5E5] hover:border-[#111111] text-[11px] text-[#595959] hover:text-[#111111]"
                      >
                        + {w.title}
                      </button>
                    ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: AI With Me Standalone Feature Page & Homepage Beats */}
        {activeTab === 'ai' && (
          <div className="space-y-6">
            {/* Homepage 3 Beats */}
            <div className="bg-white p-6 rounded-2xl border border-[#E5E5E5] space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-[#111111]">首页黑曜石模块（AI与我）</h2>
                  <p className="text-xs text-[#737373]">编辑开场左右拆分大字、三段滚动宣言文案及按钮文字</p>
                </div>
                <input
                  type="text"
                  value={draft.aiPhilosophy.buttonLabel}
                  onChange={(e) =>
                    updateDraft((prev) => ({
                      ...prev,
                      aiPhilosophy: { ...prev.aiPhilosophy, buttonLabel: e.target.value },
                    }))
                  }
                  placeholder="按钮文案"
                  className="px-3 py-1.5 rounded-lg border border-[#E5E5E5] text-xs font-medium"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">开场左侧大字</label>
                  <input
                    type="text"
                    value={draft.homeCopy?.aiIntroLeft ?? 'AI与我'}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        homeCopy: { ...prev.homeCopy, aiIntroLeft: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">开场右侧大字</label>
                  <input
                    type="text"
                    value={draft.homeCopy?.aiIntroRight ?? '工作生活'}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        homeCopy: { ...prev.homeCopy, aiIntroRight: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {draft.aiPhilosophy.beats.map((beat, idx) => (
                  <div key={beat.id} className="p-4 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] space-y-2.5">
                    <span className="font-mono text-xs text-[#737373]">{beat.index}</span>
                    <input
                      type="text"
                      value={beat.tag}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          aiPhilosophy: {
                            ...prev.aiPhilosophy,
                            beats: prev.aiPhilosophy.beats.map((b, i) =>
                              i === idx ? { ...b, tag: e.target.value } : b
                            ),
                          },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#E5E5E5] bg-white text-xs font-medium"
                    />
                    <textarea
                      rows={3}
                      value={beat.sentence}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          aiPhilosophy: {
                            ...prev.aiPhilosophy,
                            beats: prev.aiPhilosophy.beats.map((b, i) =>
                              i === idx ? { ...b, sentence: e.target.value } : b
                            ),
                          },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#E5E5E5] bg-white text-xs leading-relaxed"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Standalone `/ai-with-me` Page Header, Pillars, Contrast & Rich Content Blocks */}
            <div className="bg-white p-6 rounded-2xl border border-[#E5E5E5] space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-[#111111]">
                    独立专题页 `/ai-with-me` 长文内容管理
                  </h2>
                  <p className="text-xs text-[#737373] mt-0.5">
                    编辑「AI 与我」专题长文与案例；右侧重置按钮仅在改乱后需要恢复默认 5 章节范例时使用。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await confirm({
                      title: '确认重置为系统预置的 5 章节长文范例？',
                      description:
                        '仅会重置「AI 与我」专题页内容为仓库默认长文框架（不会影响你其他作品与履历的修改）。如果你自己改写过长文，请谨慎覆盖。',
                      confirmLabel: '确认重置长文',
                    });
                    if (!ok) return;
                    updateDraft((prev) => ({
                      ...prev,
                      aiPhilosophy: cloneSiteContent(STATIC_SITE_CONTENT).aiPhilosophy,
                    }));
                    showToast('已重置为预置「AI 与我」5 章节长文范例');
                  }}
                  title="当内容改乱时，一键恢复为仓库预置的 5 章节长文范例"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E5E5E5] hover:border-[#111111] text-xs font-medium text-[#595959] hover:text-[#111111]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>重置为默认长文范例</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">页面眉标</label>
                  <input
                    type="text"
                    value={draft.aiPhilosophy.detailPage.indexLabel}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        aiPhilosophy: {
                          ...prev.aiPhilosophy,
                          detailPage: {
                            ...prev.aiPhilosophy.detailPage,
                            indexLabel: e.target.value,
                          },
                        },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1">专题大标题</label>
                  <input
                    type="text"
                    value={draft.aiPhilosophy.detailPage.title}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        aiPhilosophy: {
                          ...prev.aiPhilosophy,
                          detailPage: {
                            ...prev.aiPhilosophy.detailPage,
                            title: e.target.value,
                          },
                        },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-sm font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">专题导语</label>
                <textarea
                  rows={2}
                  value={draft.aiPhilosophy.detailPage.lead}
                  onChange={(e) =>
                    updateDraft((prev) => ({
                      ...prev,
                      aiPhilosophy: {
                        ...prev.aiPhilosophy,
                        detailPage: {
                          ...prev.aiPhilosophy.detailPage,
                          lead: e.target.value,
                        },
                      },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-sm"
                />
              </div>

              {/* Meta Overview (Flexible Add / Delete) */}
              <div className="space-y-3 pt-2 border-t border-[#E5E5E5]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#111111]">
                    专题页头部概览参数（Meta · {draft.aiPhilosophy.detailPage.meta.length}）
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      updateDraft((prev) => ({
                        ...prev,
                        aiPhilosophy: {
                          ...prev.aiPhilosophy,
                          detailPage: {
                            ...prev.aiPhilosophy.detailPage,
                            meta: [
                              ...prev.aiPhilosophy.detailPage.meta,
                              { label: '新参数标签', value: '填写参数内容' },
                            ],
                          },
                        },
                      }))
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E5E5E5] hover:border-[#111111] text-xs font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>新增参数</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {draft.aiPhilosophy.detailPage.meta.map((m, idx) => (
                    <div key={idx} className="p-3 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] space-y-2">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono text-[10px] text-[#858585]">#{idx + 1}</span>
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await confirm({
                              title: `确认删除概览参数「${m.label || `#${idx + 1}`}」？`,
                              description: '删除后该参数将不再显示在「AI 与我」专题页顶部。',
                              confirmLabel: '确认删除',
                            });
                            if (!ok) return;
                            updateDraft((prev) => ({
                              ...prev,
                              aiPhilosophy: {
                                ...prev.aiPhilosophy,
                                detailPage: {
                                  ...prev.aiPhilosophy.detailPage,
                                  meta: prev.aiPhilosophy.detailPage.meta.filter(
                                    (_, i) => i !== idx
                                  ),
                                },
                              },
                            }));
                          }}
                          className="text-[11px] text-[#858585] hover:text-[#111111]"
                        >
                          删除
                        </button>
                      </div>
                      <input
                        type="text"
                        value={m.label}
                        onChange={(e) =>
                          updateDraft((prev) => ({
                            ...prev,
                            aiPhilosophy: {
                              ...prev.aiPhilosophy,
                              detailPage: {
                                ...prev.aiPhilosophy.detailPage,
                                meta: prev.aiPhilosophy.detailPage.meta.map((item, i) =>
                                  i === idx ? { ...item, label: e.target.value } : item
                                ),
                              },
                            },
                          }))
                        }
                        placeholder="参数名"
                        className="w-full px-2.5 py-1 rounded border border-[#E5E5E5] bg-white text-[11px] font-mono"
                      />
                      <input
                        type="text"
                        value={m.value}
                        onChange={(e) =>
                          updateDraft((prev) => ({
                            ...prev,
                            aiPhilosophy: {
                              ...prev.aiPhilosophy,
                              detailPage: {
                                ...prev.aiPhilosophy.detailPage,
                                meta: prev.aiPhilosophy.detailPage.meta.map((item, i) =>
                                  i === idx ? { ...item, value: e.target.value } : item
                                ),
                              },
                            },
                          }))
                        }
                        placeholder="参数内容"
                        className="w-full px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs font-medium"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* 01 Key Field Cards / Cognition Pillars (Freely add / reorder / delete) */}
              <div className="space-y-3 pt-4 border-t border-[#E5E5E5]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#111111]">
                      01 · 顶部关键字段卡（{draft.aiPhilosophy.detailPage.pillars.length} 张 · 可自由增删或清空）
                    </h3>
                    <p className="text-[11px] text-[#737373]">
                      也可在下方长页混排区随时插入更多「关键字段卡」板块（与作品详情页完全统一）。
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateDraft((prev) => {
                        const nextStep = String(
                          prev.aiPhilosophy.detailPage.pillars.length + 1
                        ).padStart(2, '0');
                        return {
                          ...prev,
                          aiPhilosophy: {
                            ...prev.aiPhilosophy,
                            detailPage: {
                              ...prev.aiPhilosophy.detailPage,
                              pillars: [
                                ...prev.aiPhilosophy.detailPage.pillars,
                                {
                                  step: nextStep,
                                  title: '新观点主标题',
                                  description: '在这里输入你的观点、判断或方法论简介...',
                                },
                              ],
                            },
                          },
                        };
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E5E5E5] hover:border-[#111111] text-xs font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>新增字段卡</span>
                  </button>
                </div>
                {draft.aiPhilosophy.detailPage.pillars.length === 0 ? (
                  <div className="p-4 rounded-xl border border-dashed border-[#D4D4D4] text-center text-xs text-[#858585]">
                    当前已清空（前台将自动隐藏「01」区块），点击右上角「新增字段卡」可随时恢复添加。
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {draft.aiPhilosophy.detailPage.pillars.map((p, idx) => (
                      <div key={idx} className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <input
                            type="text"
                            value={p.step}
                            onChange={(e) =>
                              updateDraft((prev) => ({
                                ...prev,
                                aiPhilosophy: {
                                  ...prev.aiPhilosophy,
                                  detailPage: {
                                    ...prev.aiPhilosophy.detailPage,
                                    pillars: prev.aiPhilosophy.detailPage.pillars.map((item, i) =>
                                      i === idx ? { ...item, step: e.target.value } : item
                                    ),
                                  },
                                },
                              }))
                            }
                            placeholder="序号"
                            className="w-16 px-2 py-1 rounded border border-[#E5E5E5] bg-white font-mono text-xs"
                          />
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() =>
                                updateDraft((prev) => {
                                  const next = [...prev.aiPhilosophy.detailPage.pillars];
                                  [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                  return {
                                    ...prev,
                                    aiPhilosophy: {
                                      ...prev.aiPhilosophy,
                                      detailPage: {
                                        ...prev.aiPhilosophy.detailPage,
                                        pillars: next,
                                      },
                                    },
                                  };
                                })
                              }
                              className="px-1.5 py-0.5 text-[11px] text-[#737373] hover:text-[#111111] disabled:opacity-30"
                              title="前移"
                            >
                              ←
                            </button>
                            <button
                              type="button"
                              disabled={idx === draft.aiPhilosophy.detailPage.pillars.length - 1}
                              onClick={() =>
                                updateDraft((prev) => {
                                  const next = [...prev.aiPhilosophy.detailPage.pillars];
                                  [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                                  return {
                                    ...prev,
                                    aiPhilosophy: {
                                      ...prev.aiPhilosophy,
                                      detailPage: {
                                        ...prev.aiPhilosophy.detailPage,
                                        pillars: next,
                                      },
                                    },
                                  };
                                })
                              }
                              className="px-1.5 py-0.5 text-[11px] text-[#737373] hover:text-[#111111] disabled:opacity-30"
                              title="后移"
                            >
                              →
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const ok = await confirm({
                                  title: `确认删除关键字段卡「${p.title || p.step}」？`,
                                  description: '删除后该卡片内容将从「AI 与我」专题页移除。',
                                  confirmLabel: '确认删除',
                                });
                                if (!ok) return;
                                updateDraft((prev) => ({
                                  ...prev,
                                  aiPhilosophy: {
                                    ...prev.aiPhilosophy,
                                    detailPage: {
                                      ...prev.aiPhilosophy.detailPage,
                                      pillars: prev.aiPhilosophy.detailPage.pillars.filter(
                                        (_, i) => i !== idx
                                      ),
                                    },
                                  },
                                }));
                              }}
                              className="px-1.5 py-0.5 text-[11px] text-[#737373] hover:text-[#111111]"
                            >
                              删除
                            </button>
                          </div>
                        </div>
                        <input
                          type="text"
                          value={p.title}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              aiPhilosophy: {
                                ...prev.aiPhilosophy,
                                detailPage: {
                                  ...prev.aiPhilosophy.detailPage,
                                  pillars: prev.aiPhilosophy.detailPage.pillars.map((item, i) =>
                                    i === idx ? { ...item, title: e.target.value } : item
                                  ),
                                },
                              },
                            }))
                          }
                          placeholder="卡片主标题"
                          className="w-full px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs font-medium"
                        />
                        <textarea
                          rows={3}
                          value={p.description}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              aiPhilosophy: {
                                ...prev.aiPhilosophy,
                                detailPage: {
                                  ...prev.aiPhilosophy.detailPage,
                                  pillars: prev.aiPhilosophy.detailPage.pillars.map((item, i) =>
                                    i === idx ? { ...item, description: e.target.value } : item
                                  ),
                                },
                              },
                            }))
                          }
                          placeholder="简介描述..."
                          className="w-full px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs leading-relaxed"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 02 Workflow Contrast */}
              <div className="space-y-3 pt-4 border-t border-[#E5E5E5]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#111111]">
                      02 · 工作流对比（BEFORE / AFTER，留空可隐藏该模块）
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await confirm({
                        title: '确认清空「工作流对比」板块？',
                        description: '清空所有字段后，前台「AI 与我」专题页会自动隐藏该对比区块。',
                        confirmLabel: '确认清空',
                      });
                      if (!ok) return;
                      updateDraft((prev) => ({
                        ...prev,
                        aiPhilosophy: {
                          ...prev.aiPhilosophy,
                          detailPage: {
                            ...prev.aiPhilosophy.detailPage,
                            workflowContrast: {
                              beforeTitle: '',
                              beforeNote: '',
                              afterTitle: '',
                              afterNote: '',
                            },
                          },
                        },
                      }));
                    }}
                    className="text-xs text-[#737373] hover:text-[#111111] px-2 py-1 rounded-lg border border-[#E5E5E5] hover:border-[#111111]"
                  >
                    清空此对比板块
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] space-y-2">
                    <span className="font-mono text-[10px] text-[#858585]">BEFORE</span>
                    <input
                      type="text"
                      value={draft.aiPhilosophy.detailPage.workflowContrast.beforeTitle}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          aiPhilosophy: {
                            ...prev.aiPhilosophy,
                            detailPage: {
                              ...prev.aiPhilosophy.detailPage,
                              workflowContrast: {
                                ...prev.aiPhilosophy.detailPage.workflowContrast,
                                beforeTitle: e.target.value,
                              },
                            },
                          },
                        }))
                      }
                      placeholder="传统模式标题"
                      className="w-full px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs font-medium"
                    />
                    <textarea
                      rows={2}
                      value={draft.aiPhilosophy.detailPage.workflowContrast.beforeNote}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          aiPhilosophy: {
                            ...prev.aiPhilosophy,
                            detailPage: {
                              ...prev.aiPhilosophy.detailPage,
                              workflowContrast: {
                                ...prev.aiPhilosophy.detailPage.workflowContrast,
                                beforeNote: e.target.value,
                              },
                            },
                          },
                        }))
                      }
                      placeholder="传统模式说明"
                      className="w-full px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs"
                    />
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] space-y-2">
                    <span className="font-mono text-[10px] text-[#111111]">AFTER · AI NATIVE</span>
                    <input
                      type="text"
                      value={draft.aiPhilosophy.detailPage.workflowContrast.afterTitle}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          aiPhilosophy: {
                            ...prev.aiPhilosophy,
                            detailPage: {
                              ...prev.aiPhilosophy.detailPage,
                              workflowContrast: {
                                ...prev.aiPhilosophy.detailPage.workflowContrast,
                                afterTitle: e.target.value,
                              },
                            },
                          },
                        }))
                      }
                      placeholder="AI 工作流标题"
                      className="w-full px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs font-medium"
                    />
                    <textarea
                      rows={2}
                      value={draft.aiPhilosophy.detailPage.workflowContrast.afterNote}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          aiPhilosophy: {
                            ...prev.aiPhilosophy,
                            detailPage: {
                              ...prev.aiPhilosophy.detailPage,
                              workflowContrast: {
                                ...prev.aiPhilosophy.detailPage.workflowContrast,
                                afterNote: e.target.value,
                              },
                            },
                          },
                        }))
                      }
                      placeholder="AI 工作流说明"
                      className="w-full px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs"
                    />
                  </div>
                </div>
              </div>

              <hr className="border-[#E5E5E5]" />

              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-[#111111]">
                  AI 与我 · 专属图文、前后对比滑杆与 B站视频混排内容块
                </h3>
                <p className="text-xs text-[#737373]">
                  可自由添加图文实战案例、AI 工作流图片对比滑杆、Bilibili 实战视频演示等，实时呈现在「AI 与我」长页中。
                </p>
                <AdminBlockEditor
                  blocks={draft.aiPhilosophy.detailPage.contentBlocks}
                  onChange={(contentBlocks) =>
                    updateDraft((prev) => ({
                      ...prev,
                      aiPhilosophy: {
                        ...prev.aiPhilosophy,
                        detailPage: {
                          ...prev.aiPhilosophy.detailPage,
                          contentBlocks,
                        },
                      },
                    }))
                  }
                  folder="ai"
                  uploadDir={ghSettings.uploadDir}
                />
              </div>

              {/* AI 与我 · 典型案例精选 */}
              <div className="space-y-4 pt-6 border-t border-[#E5E5E5]">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-[#111111]">
                      AI 与我 · 典型案例精选模块
                    </h3>
                    <p className="text-xs text-[#737373]">
                      勾选你想在「AI 与我」长页中重点展示的代表作品，并支持调整展示顺序。
                    </p>
                  </div>
                  <span className="text-xs font-mono text-[#595959] bg-[#F5F5F5] px-2.5 py-1 rounded-full">
                    已选 {(draft.aiPhilosophy.detailPage.featuredCases?.workCodes ?? []).length} 个
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium mb-1">模块主标题</label>
                    <input
                      type="text"
                      value={draft.aiPhilosophy.detailPage.featuredCases?.title ?? '典型案例：AI 在商业实战中的落地探索'}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          aiPhilosophy: {
                            ...prev.aiPhilosophy,
                            detailPage: {
                              ...prev.aiPhilosophy.detailPage,
                              featuredCases: {
                                ...(prev.aiPhilosophy.detailPage.featuredCases ?? { workCodes: [] }),
                                title: e.target.value,
                              },
                            },
                          },
                        }))
                      }
                      className="w-full text-xs px-3 py-2 border border-[#D4D4D4] rounded-lg focus:outline-none focus:border-[#111111]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">模块副说明</label>
                    <input
                      type="text"
                      value={draft.aiPhilosophy.detailPage.featuredCases?.subtitle ?? '精选作品集中深度融合 AI 工作流、大模型交互与全链路设计的代表性项目，点击即可深入查阅完整复盘。'}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          aiPhilosophy: {
                            ...prev.aiPhilosophy,
                            detailPage: {
                              ...prev.aiPhilosophy.detailPage,
                              featuredCases: {
                                ...(prev.aiPhilosophy.detailPage.featuredCases ?? { workCodes: [] }),
                                subtitle: e.target.value,
                              },
                            },
                          },
                        }))
                      }
                      className="w-full text-xs px-3 py-2 border border-[#D4D4D4] rounded-lg focus:outline-none focus:border-[#111111]"
                    />
                  </div>
                </div>

                {(draft.aiPhilosophy.detailPage.featuredCases?.workCodes ?? []).length > 0 && (
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-medium text-[#737373]">
                      已选展示顺序：
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {(draft.aiPhilosophy.detailPage.featuredCases?.workCodes ?? []).map(
                        (code, cIdx, arr) => {
                          const matched = draft.works.find((w) => w.code === code);
                          return (
                            <div
                              key={code}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAFAFA] border border-[#E5E5E5] text-xs"
                            >
                              <span className="font-medium text-[#111111] max-w-[180px] truncate">
                                {matched?.title || '未命名作品'}
                              </span>
                              <button
                                type="button"
                                disabled={cIdx === 0}
                                onClick={() => {
                                  const next = [...arr];
                                  [next[cIdx - 1], next[cIdx]] = [next[cIdx], next[cIdx - 1]];
                                  updateDraft((prev) => ({
                                    ...prev,
                                    aiPhilosophy: {
                                      ...prev.aiPhilosophy,
                                      detailPage: {
                                        ...prev.aiPhilosophy.detailPage,
                                        featuredCases: {
                                          ...(prev.aiPhilosophy.detailPage.featuredCases ?? {}),
                                          workCodes: next,
                                        },
                                      },
                                    },
                                  }));
                                }}
                                className="p-0.5 hover:bg-[#EFEFEF] rounded disabled:opacity-30"
                                title="前移"
                              >
                                ←
                              </button>
                              <button
                                type="button"
                                disabled={cIdx === arr.length - 1}
                                onClick={() => {
                                  const next = [...arr];
                                  [next[cIdx + 1], next[cIdx]] = [next[cIdx], next[cIdx + 1]];
                                  updateDraft((prev) => ({
                                    ...prev,
                                    aiPhilosophy: {
                                      ...prev.aiPhilosophy,
                                      detailPage: {
                                        ...prev.aiPhilosophy.detailPage,
                                        featuredCases: {
                                          ...(prev.aiPhilosophy.detailPage.featuredCases ?? {}),
                                          workCodes: next,
                                        },
                                      },
                                    },
                                  }));
                                }}
                                className="p-0.5 hover:bg-[#EFEFEF] rounded disabled:opacity-30"
                                title="后移"
                              >
                                →
                              </button>
                            </div>
                          );
                        }
                      )}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <label className="block text-xs font-medium text-[#737373]">
                    作品快速勾选清单（从已有作品中勾选）：
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-80 overflow-y-auto p-2 border border-[#E5E5E5] rounded-xl bg-[#FAFAFA]">
                    {draft.works.map((work) => {
                      const selectedCodes = draft.aiPhilosophy.detailPage.featuredCases?.workCodes ?? [];
                      const isSelected = selectedCodes.includes(work.code);
                      const coverThumb = resolveAssetSrc(work.coverSquare || work.coverBanner, pendingMap);

                      return (
                        <label
                          key={work.id}
                          className={`flex items-center gap-3 p-2.5 rounded-lg border text-xs cursor-pointer transition-all ${
                            isSelected
                              ? 'bg-white border-[#111111] shadow-sm'
                              : 'bg-white/60 border-[#E5E5E5] hover:bg-white text-[#595959]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              updateDraft((prev) => {
                                const curr = prev.aiPhilosophy.detailPage.featuredCases?.workCodes ?? [];
                                const nextCodes = checked
                                  ? [...curr, work.code]
                                  : curr.filter((c) => c !== work.code);
                                return {
                                  ...prev,
                                  aiPhilosophy: {
                                    ...prev.aiPhilosophy,
                                    detailPage: {
                                      ...prev.aiPhilosophy.detailPage,
                                      featuredCases: {
                                        title: prev.aiPhilosophy.detailPage.featuredCases?.title ?? '典型案例：AI 在商业实战中的落地探索',
                                        subtitle: prev.aiPhilosophy.detailPage.featuredCases?.subtitle ?? '精选作品集中深度融合 AI 工作流、大模型交互与全链路设计的代表性项目，点击即可深入查阅完整复盘。',
                                        workCodes: nextCodes,
                                      },
                                    },
                                  },
                                };
                              });
                            }}
                            className="rounded border-[#D4D4D4] text-[#111111] focus:ring-0 shrink-0"
                          />
                          <img
                            src={coverThumb}
                            alt=""
                            className="w-9 h-7 object-cover rounded bg-[#EDEDED] shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="font-mono text-[10px] text-[#858585] truncate">
                              {getWorkCategoryList(work).join(' / ')}
                            </div>
                            <div className="font-medium text-[#111111] truncate">{work.title}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: About / Resume / Honors / Contact */}
        {activeTab === 'site' && (
          <div className="space-y-6">
            {/* About & Portrait */}
            <div className="bg-white p-6 rounded-2xl border border-[#E5E5E5] space-y-5">
              <h2 className="text-base font-semibold text-[#111111]">了解我与个人履历配置</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">板块大标题</label>
                  <textarea
                    rows={2}
                    value={draft.about.headline}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        about: { ...prev.about, headline: e.target.value },
                      }))
                    }
                    placeholder="例如：了解我 或 我是怎样的&#10;设计师"
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-sm resize-none leading-snug"
                  />
                  <p className="mt-1 text-[11px] text-[#858585]">长句自动双行排版，也可按回车手动换行</p>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">小标题副文案</label>
                  <input
                    type="text"
                    value={draft.about.subtitle}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        about: { ...prev.about, subtitle: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">履历按钮文案</label>
                  <input
                    type="text"
                    value={draft.homeCopy?.aboutCtaLabel ?? '查看履历'}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        homeCopy: { ...prev.homeCopy, aboutCtaLabel: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">个人履历弹窗右侧导语（drawerBio）</label>
                <input
                  type="text"
                  value={draft.about.drawerBio}
                  onChange={(e) =>
                    updateDraft((prev) => ({
                      ...prev,
                      about: { ...prev.about, drawerBio: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-sm"
                />
              </div>

              <AdminImageField
                label="悬浮个人形象照"
                value={draft.about.portraitImage}
                onChange={(portraitImage) =>
                  updateDraft((prev) => ({
                    ...prev,
                    about: { ...prev.about, portraitImage },
                  }))
                }
                folder="site"
                uploadDir={ghSettings.uploadDir}
              />

              <div className="space-y-3 pt-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-[#595959]">右侧 5 个观点文案</h3>
                  <span className="text-[11px] text-[#737373]">
                    已取消静默回退，改完即生效；建议大标题 2–6 字（超出自动缩小字号）、简介 ≤ 26 字。
                  </span>
                </div>
                {draft.about.pillars.map((p, idx) => (
                  <div
                    key={p.id}
                    className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] grid grid-cols-1 md:grid-cols-12 gap-3"
                  >
                    <input
                      type="text"
                      value={p.tag}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          about: {
                            ...prev.about,
                            pillars: prev.about.pillars.map((item, i) =>
                              i === idx ? { ...item, tag: e.target.value } : item
                            ),
                          },
                        }))
                      }
                      className="md:col-span-3 px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs"
                    />
                    <input
                      type="text"
                      value={p.headline}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          about: {
                            ...prev.about,
                            pillars: prev.about.pillars.map((item, i) =>
                              i === idx ? { ...item, headline: e.target.value } : item
                            ),
                          },
                        }))
                      }
                      className="md:col-span-4 px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs font-medium"
                    />
                    <input
                      type="text"
                      value={p.summary}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          about: {
                            ...prev.about,
                            pillars: prev.about.pillars.map((item, i) =>
                              i === idx ? { ...item, summary: e.target.value } : item
                            ),
                          },
                        }))
                      }
                      className="md:col-span-5 px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Resume Drawer: Work Experience Timeline */}
            <div className="bg-white p-6 rounded-2xl border border-[#E5E5E5] space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#111111]">
                  个人履历抽屉 · 工作经历（{draft.about.timeline.length}）
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    updateDraft((prev) => ({
                      ...prev,
                      about: {
                        ...prev.about,
                        timeline: [
                          {
                            period: '2026/01 - 至今',
                            company: '新单位名称',
                            industry: '所属行业',
                            role: '担任职位',
                            outcome: '核心贡献与成果描述',
                          },
                          ...prev.about.timeline,
                        ],
                      },
                    }))
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E5E5E5] hover:border-[#111111] text-xs font-medium"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>新增经历</span>
                </button>
              </div>
              <div className="space-y-3">
                {draft.about.timeline.map((t, idx) => (
                  <div key={idx} className="p-4 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs text-[#737373]">#{idx + 1}</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() =>
                            updateDraft((prev) => {
                              const next = [...prev.about.timeline];
                              [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                              return { ...prev, about: { ...prev.about, timeline: next } };
                            })
                          }
                          className="p-1 rounded hover:bg-[#EFEFEF] disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === draft.about.timeline.length - 1}
                          onClick={() =>
                            updateDraft((prev) => {
                              const next = [...prev.about.timeline];
                              [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                              return { ...prev, about: { ...prev.about, timeline: next } };
                            })
                          }
                          className="p-1 rounded hover:bg-[#EFEFEF] disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await confirm({
                              title: `确认删除工作经历「${t.company}」？`,
                              description: '删除后该履历条目将从个人履历抽屉中移除。',
                              confirmLabel: '确认删除',
                            });
                            if (!ok) return;
                            updateDraft((prev) => ({
                              ...prev,
                              about: {
                                ...prev.about,
                                timeline: prev.about.timeline.filter((_, i) => i !== idx),
                              },
                            }));
                          }}
                          className="text-xs text-[#737373] hover:text-[#111111] px-2"
                        >
                          删除
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        value={t.period}
                        onChange={(e) =>
                          updateDraft((prev) => ({
                            ...prev,
                            about: {
                              ...prev.about,
                              timeline: prev.about.timeline.map((item, i) =>
                                i === idx ? { ...item, period: e.target.value } : item
                              ),
                            },
                          }))
                        }
                        placeholder="时间段如 2022/08 - 2026/04"
                        className="px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs font-mono"
                      />
                      <input
                        type="text"
                        value={t.company}
                        onChange={(e) =>
                          updateDraft((prev) => ({
                            ...prev,
                            about: {
                              ...prev.about,
                              timeline: prev.about.timeline.map((item, i) =>
                                i === idx ? { ...item, company: e.target.value } : item
                              ),
                            },
                          }))
                        }
                        placeholder="公司名称"
                        className="px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs font-medium"
                      />
                      <input
                        type="text"
                        value={t.industry}
                        onChange={(e) =>
                          updateDraft((prev) => ({
                            ...prev,
                            about: {
                              ...prev.about,
                              timeline: prev.about.timeline.map((item, i) =>
                                i === idx ? { ...item, industry: e.target.value } : item
                              ),
                            },
                          }))
                        }
                        placeholder="行业标签"
                        className="px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs"
                      />
                    </div>
                    <input
                      type="text"
                      value={t.role}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          about: {
                            ...prev.about,
                            timeline: prev.about.timeline.map((item, i) =>
                              i === idx ? { ...item, role: e.target.value } : item
                            ),
                          },
                        }))
                      }
                      placeholder="岗位/头衔"
                      className="w-full px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs"
                    />
                    <textarea
                      rows={2}
                      value={t.outcome}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          about: {
                            ...prev.about,
                            timeline: prev.about.timeline.map((item, i) =>
                              i === idx ? { ...item, outcome: e.target.value } : item
                            ),
                          },
                        }))
                      }
                      placeholder="职责与产出说明"
                      className="w-full px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Resume Drawer: Milestones & Radar */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white p-6 rounded-2xl border border-[#E5E5E5] space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-[#111111]">
                    个人履历抽屉 · 大事记（{draft.about.milestones.length}）
                  </h2>
                  <button
                    type="button"
                    onClick={() =>
                      updateDraft((prev) => ({
                        ...prev,
                        about: {
                          ...prev.about,
                          milestones: [
                            {
                              year: String(new Date().getFullYear()),
                              tag: '新里程碑',
                              title: '重要突破事件',
                              metric: '',
                              detail: '详细背景与结果说明',
                            },
                            ...prev.about.milestones,
                          ],
                        },
                      }))
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E5E5E5] hover:border-[#111111] text-xs font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>新增大事记</span>
                  </button>
                </div>
                <div className="space-y-3">
                  {draft.about.milestones.map((m, idx) => (
                    <div key={idx} className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={m.year}
                            onChange={(e) =>
                              updateDraft((prev) => ({
                                ...prev,
                                about: {
                                  ...prev.about,
                                  milestones: prev.about.milestones.map((item, i) =>
                                    i === idx ? { ...item, year: e.target.value } : item
                                  ),
                                },
                              }))
                            }
                            placeholder="年份"
                            className="w-16 px-2 py-1 rounded border border-[#E5E5E5] bg-white text-xs font-mono"
                          />
                          <input
                            type="text"
                            value={m.tag}
                            onChange={(e) =>
                              updateDraft((prev) => ({
                                ...prev,
                                about: {
                                  ...prev.about,
                                  milestones: prev.about.milestones.map((item, i) =>
                                    i === idx ? { ...item, tag: e.target.value } : item
                                  ),
                                },
                              }))
                            }
                            placeholder="标签"
                            className="w-28 px-2 py-1 rounded border border-[#E5E5E5] bg-white text-xs"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await confirm({
                              title: `确认删除大事记「${m.title}」？`,
                              description: '删除后该大事记条目将不再显示于个人履历抽屉。',
                              confirmLabel: '确认删除',
                            });
                            if (!ok) return;
                            updateDraft((prev) => ({
                              ...prev,
                              about: {
                                ...prev.about,
                                milestones: prev.about.milestones.filter((_, i) => i !== idx),
                              },
                            }));
                          }}
                          className="text-xs text-[#737373] hover:text-[#111111]"
                        >
                          删除
                        </button>
                      </div>
                      <input
                        type="text"
                        value={m.title}
                        onChange={(e) =>
                          updateDraft((prev) => ({
                            ...prev,
                            about: {
                              ...prev.about,
                              milestones: prev.about.milestones.map((item, i) =>
                                i === idx ? { ...item, title: e.target.value } : item
                              ),
                            },
                          }))
                        }
                        placeholder="事件标题"
                        className="w-full px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs font-medium"
                      />
                      <textarea
                        rows={2}
                        value={m.detail}
                        onChange={(e) =>
                          updateDraft((prev) => ({
                            ...prev,
                            about: {
                              ...prev.about,
                              milestones: prev.about.milestones.map((item, i) =>
                                i === idx ? { ...item, detail: e.target.value } : item
                              ),
                            },
                          }))
                        }
                        placeholder="事件描述"
                        className="w-full px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white p-6 rounded-2xl border border-[#E5E5E5] space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-[#111111]">
                    个人履历抽屉 · 六维能力雷达（{draft.about.abilities.length}）
                  </h2>
                  <p className="text-xs text-[#737373]">调整雷达图各维度标题、分值（0~100）及关键描述标签</p>
                </div>
                <div className="space-y-3">
                  {draft.about.abilities.map((ab, idx) => (
                    <div key={idx} className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] space-y-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={ab.label}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              about: {
                                ...prev.about,
                                abilities: prev.about.abilities.map((item, i) =>
                                  i === idx ? { ...item, label: e.target.value } : item
                                ),
                              },
                            }))
                          }
                          className="flex-1 px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs font-medium"
                        />
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={ab.level}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              about: {
                                ...prev.about,
                                abilities: prev.about.abilities.map((item, i) =>
                                  i === idx
                                    ? { ...item, level: Math.max(0, Math.min(100, Number(e.target.value) || 0)) }
                                    : item
                                ),
                              },
                            }))
                          }
                          className="w-16 px-2 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs font-mono"
                        />
                        <label className="inline-flex items-center gap-1 text-[11px] text-[#595959] cursor-pointer shrink-0">
                          <input
                            type="checkbox"
                            checked={Boolean(ab.featured)}
                            onChange={(e) =>
                              updateDraft((prev) => ({
                                ...prev,
                                about: {
                                  ...prev.about,
                                  abilities: prev.about.abilities.map((item, i) =>
                                    i === idx ? { ...item, featured: e.target.checked } : item
                                  ),
                                },
                              }))
                            }
                            className="accent-[#111111]"
                          />
                          <span>核心</span>
                        </label>
                      </div>
                      <input
                        type="text"
                        value={ab.tags.join(' / ')}
                        onChange={(e) =>
                          updateDraft((prev) => ({
                            ...prev,
                            about: {
                              ...prev.about,
                              abilities: prev.about.abilities.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      tags: e.target.value
                                        .split('/')
                                        .map((s) => s.trim())
                                        .filter(Boolean),
                                    }
                                  : item
                              ),
                            },
                          }))
                        }
                        placeholder="能力关键词，用 / 分隔"
                        className="w-full px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs text-[#595959]"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Honors */}
            <div className="bg-white p-6 rounded-2xl border border-[#E5E5E5] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="text-base font-semibold text-[#111111]">
                    荣誉板块与奖项 ({draft.honors.length})
                  </h2>
                  <input
                    type="text"
                    value={draft.homeCopy?.honorsHeading ?? '值得信任的我'}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        homeCopy: { ...prev.homeCopy, honorsHeading: e.target.value },
                      }))
                    }
                    placeholder="板块大标题"
                    className="px-3 py-1.5 rounded-lg border border-[#E5E5E5] text-xs font-medium"
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateDraft((prev) => ({
                      ...prev,
                      honors: [
                        ...prev.honors,
                        {
                          id: `h-${Date.now().toString(36)}`,
                          prefix: '年度',
                          year: String(new Date().getFullYear()),
                          award: '新获奖项名称',
                          shortSubtitle: '获奖项目简介',
                          context: '获奖背景与核心贡献说明',
                        },
                      ],
                    }))
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E5E5E5] hover:border-[#111111] text-xs font-medium"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>新增荣誉</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {draft.honors.map((h, idx) => (
                  <div key={h.id} className="p-4 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs text-[#737373]">#{idx + 1}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await confirm({
                            title: `确认删除荣誉奖项「${h.award}」？`,
                            description: '删除后该奖项卡片将从首页「值得信任的我」板块移除。',
                            confirmLabel: '确认删除',
                          });
                          if (!ok) return;
                          updateDraft((prev) => ({
                            ...prev,
                            honors: prev.honors.filter((x) => x.id !== h.id),
                          }));
                        }}
                        className="text-xs text-[#737373] hover:text-[#111111]"
                      >
                        删除
                      </button>
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      <input
                        type="text"
                        value={h.prefix}
                        onChange={(e) =>
                          updateDraft((prev) => ({
                            ...prev,
                            honors: prev.honors.map((item, i) =>
                              i === idx ? { ...item, prefix: e.target.value } : item
                            ),
                          }))
                        }
                        placeholder="前缀"
                        className="px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs"
                      />
                      <input
                        type="text"
                        value={h.year}
                        onChange={(e) =>
                          updateDraft((prev) => ({
                            ...prev,
                            honors: prev.honors.map((item, i) =>
                              i === idx ? { ...item, year: e.target.value } : item
                            ),
                          }))
                        }
                        placeholder="年份"
                        className="px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs font-mono"
                      />
                      <input
                        type="text"
                        value={h.award}
                        onChange={(e) =>
                          updateDraft((prev) => ({
                            ...prev,
                            honors: prev.honors.map((item, i) =>
                              i === idx ? { ...item, award: e.target.value } : item
                            ),
                          }))
                        }
                        placeholder="奖项名称"
                        className="col-span-2 px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs font-medium"
                      />
                    </div>
                    <input
                      type="text"
                      value={h.shortSubtitle}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          honors: prev.honors.map((item, i) =>
                            i === idx ? { ...item, shortSubtitle: e.target.value } : item
                          ),
                        }))
                      }
                      placeholder="副标题"
                      className="w-full px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs"
                    />
                    <textarea
                      rows={2}
                      value={h.context}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          honors: prev.honors.map((item, i) =>
                            i === idx ? { ...item, context: e.target.value } : item
                          ),
                        }))
                      }
                      placeholder="悬停详情说明"
                      className="w-full px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Contact & External Links */}
            <div className="bg-white p-6 rounded-2xl border border-[#E5E5E5] space-y-4">
              <h2 className="text-base font-semibold text-[#111111]">联系方式与底部外链</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">我的电话</label>
                  <input
                    type="text"
                    value={draft.profile.phone}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        profile: { ...prev.profile, phone: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">我的邮箱</label>
                  <input
                    type="text"
                    value={draft.profile.email}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        profile: { ...prev.profile, email: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">我的作品集外链</label>
                  <input
                    type="text"
                    value={draft.profile.feishuPortfolioUrl}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        profile: { ...prev.profile, feishuPortfolioUrl: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">我的简历外链</label>
                  <input
                    type="text"
                    value={draft.profile.feishuResumeUrl}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        profile: { ...prev.profile, feishuResumeUrl: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs font-mono"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: Local Static Media Library */}
        {activeTab === 'media' && (
          <AdminMediaLibraryTab
            draft={draft}
            pendingAssetsList={pendingAssetsList}
            pendingMap={pendingMap}
            orphanedRepoPaths={orphanedRepoPaths}
            cleanOrphanedOnPublish={cleanOrphanedOnPublish}
            onToggleCleanOrphaned={setCleanOrphanedOnPublish}
            onUpdateDraft={updateDraft}
            onToast={showToast}
          />
        )}

        {/* TAB 6: GitHub Publishing Settings */}
        {activeTab === 'publish' && (
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-2xl border border-[#E5E5E5] space-y-5">
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-[#111111]">
                  GitHub 仓库直推配置（Vercel 自动同步发布）
                </h2>
                <p className="text-xs text-[#737373] leading-relaxed">
                  Token 仅保存在你当前浏览器的 LocalStorage，不会随代码公开。修改密码请直接编辑仓库根目录{' '}
                  <code className="px-1 py-0.5 rounded bg-[#F2F2F2] text-[#111111]">
                    src/config/adminConfig.ts
                  </code>
                  （详细操作指南见{' '}
                  <code className="px-1 py-0.5 rounded bg-[#F2F2F2] text-[#111111]">
                    ADMIN_GUIDE.md
                  </code>
                  ）。
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">GitHub 用户名 (Owner)</label>
                  <input
                    type="text"
                    value={ghSettings.owner}
                    onChange={(e) => updateGhSettings({ owner: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">仓库名称 (Repo)</label>
                  <input
                    type="text"
                    value={ghSettings.repo}
                    onChange={(e) => updateGhSettings({ repo: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">目标分支 (Branch)</label>
                  <input
                    type="text"
                    value={ghSettings.branch}
                    onChange={(e) => updateGhSettings({ branch: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-[#111111]">
                    GitHub Personal Access Token (需勾选仓库 Contents 读写权限)
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowToken((p) => !p)}
                    className="text-[11px] text-[#737373] hover:text-[#111111]"
                  >
                    {showToken ? '隐藏' : '显示'}
                  </button>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type={showToken ? 'text' : 'password'}
                    value={ghSettings.token}
                    onChange={(e) => updateGhSettings({ token: e.target.value })}
                    placeholder="github_pat_..."
                    className="flex-1 px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs font-mono"
                  />
                  <button
                    type="button"
                    disabled={verifyingGh}
                    onClick={handleTestGitHub}
                    className="px-4 py-2 rounded-lg border border-[#D4D4D4] hover:border-[#111111] text-xs font-medium whitespace-nowrap"
                  >
                    {verifyingGh ? '验证中...' : '测试连接'}
                  </button>
                </div>
                {verifyFeedback && (
                  <p className="mt-1.5 text-xs text-[#111111]">{verifyFeedback}</p>
                )}
              </div>

              {pendingAssetsList.length > 0 && (
                <div className="space-y-2 pt-2">
                  <h3 className="text-xs font-semibold text-[#111111]">
                    待随本次提交上传的原图文件 ({pendingAssetsList.length})
                  </h3>
                  <div className="divide-y divide-[#EFEFEF] border border-[#E5E5E5] rounded-xl overflow-hidden">
                    {pendingAssetsList.map((asset) => (
                      <div
                        key={asset.publicPath}
                        className="p-3 flex items-center justify-between gap-3 bg-[#FAFAFA]"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={asset.previewDataUrl}
                            alt={asset.filename}
                            className="w-10 h-10 rounded object-cover border border-[#E5E5E5]"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-mono text-[#111111] truncate">
                              {asset.repoPath}
                            </p>
                            <p className="text-[11px] text-[#737373]">
                              {(asset.sizeBytes / 1024).toFixed(1)} KB
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await confirm({
                              title: `确认移除待推送原图「${asset.filename}」？`,
                              description:
                                '移除后该本地缓存原图将不会被上传到 GitHub，若作品中仍引用该路径，图片可能无法显示。',
                              confirmLabel: '确认移除',
                            });
                            if (!ok) return;
                            await removePendingAsset(asset.publicPath, true);
                          }}
                          className="text-xs text-[#737373] hover:text-[#111111]"
                        >
                          移除
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {orphanedRepoPaths.length > 0 && (
                <div className="space-y-2 pt-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-[#111111]">
                      检测到已取消引用的冗余静态图片 ({orphanedRepoPaths.length})
                    </h3>
                    <label className="inline-flex items-center gap-1.5 text-xs text-[#111111] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cleanOrphanedOnPublish}
                        onChange={(e) => setCleanOrphanedOnPublish(e.target.checked)}
                        className="w-3.5 h-3.5 accent-[#111111]"
                      />
                      <span>推送时同步从仓库删除</span>
                    </label>
                  </div>
                  <div className="max-h-32 overflow-y-auto divide-y divide-[#EFEFEF] border border-[#E5E5E5] rounded-xl bg-[#FAFAFA]">
                    {orphanedRepoPaths.map((p) => (
                      <div key={p} className="px-3 py-1.5 text-[11px] font-mono text-[#595959] truncate">
                        {p}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-2 space-y-3 border-t border-[#EFEFEF]">
                <div>
                  <label className="block text-xs font-medium mb-1">Git 提交备注 (可选)</label>
                  <input
                    type="text"
                    value={commitMessage}
                    onChange={(e) => setCommitMessage(e.target.value)}
                    placeholder="例如：新增作品 #21 并更新 AI 与我专题内容"
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs"
                  />
                </div>

                {publishError && <p className="text-xs text-red-600">{publishError}</p>}
                {publishProgress && (
                  <p className="text-xs font-mono text-[#595959]">{publishProgress}</p>
                )}
                {publishSuccess && (
                  <div className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#111111] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs text-[#111111]">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        已推送至 GitHub（含 {publishSuccess.uploadedImagesCount} 张新原图
                        {publishSuccess.deletedImagesCount > 0
                          ? `，清理 ${publishSuccess.deletedImagesCount} 张冗余旧图`
                          : ''}
                        ），Vercel 通常在 20~40 秒内自动更新 ellay.top！
                      </span>
                    </div>
                    <a
                      href={publishSuccess.commitUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-mono underline text-[#111111]"
                    >
                      查看提交记录
                    </a>
                  </div>
                )}

                <button
                  type="button"
                  disabled={publishing}
                  onClick={handlePublishToGitHub}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#111111] hover:bg-[#2E2E2E] text-white text-sm font-medium disabled:opacity-50"
                >
                  {publishing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <GitCommit className="w-4 h-4" />
                  )}
                  <span>{publishing ? '正在提交推送...' : '确认提交并推送到 GitHub'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
