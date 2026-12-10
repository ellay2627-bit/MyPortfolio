import { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Eye,
  EyeOff,
  Info,
  Link2,
  Plus,
  Trash2,
} from 'lucide-react';
import { CapabilityKey, WorkEntry } from '../../types/cms';
import { getWorkCategoryList } from '../../data/siteStore';
import { parseVideoSource } from '../../utils/media';
import { AdminImageField } from './AdminImageField';
import { AdminBlockEditor } from './AdminBlockEditor';
import { useAdminConfirm } from './AdminConfirmDialog';

interface AdminWorkEditorProps {
  work: WorkEntry;
  categories: string[];
  capabilityOptions: string[];
  isSelectedWork: boolean;
  isHeroOrbital: boolean;
  heroCount: number;
  onToggleSelectedWork: () => void;
  onToggleHeroOrbital: () => void;
  onAddCapability?: (name: string) => void;
  onChange: (nextWork: WorkEntry) => void;
  onClose: () => void;
}

type EditorSubTab = 'basic' | 'blocks' | 'structured';

export function AdminWorkEditor({
  work,
  categories,
  capabilityOptions,
  isSelectedWork,
  isHeroOrbital,
  heroCount,
  onToggleSelectedWork,
  onToggleHeroOrbital,
  onAddCapability,
  onChange,
  onClose,
}: AdminWorkEditorProps) {
  const [subTab, setSubTab] = useState<EditorSubTab>('basic');
  const [copiedCode, setCopiedCode] = useState(false);
  const [newCapInput, setNewCapInput] = useState('');
  const confirm = useAdminConfirm();

  const patch = (partial: Partial<WorkEntry>) => {
    onChange({ ...work, ...partial });
  };

  const selectedCategories = getWorkCategoryList(work);

  const toggleCategory = (cat: string) => {
    const exists = selectedCategories.includes(cat);
    if (exists && selectedCategories.length <= 1) {
      return; // 至少保留 1 个作品分类
    }
    const nextCats = exists
      ? selectedCategories.filter((c) => c !== cat)
      : [...selectedCategories, cat];
    patch({
      categories: nextCats,
      category: nextCats[0] || cat,
    });
  };

  const toggleCapability = (cap: CapabilityKey) => {
    const exists = work.capabilities.includes(cap);
    patch({
      capabilities: exists
        ? work.capabilities.filter((c) => c !== cap)
        : [...work.capabilities, cap],
    });
  };

  const handleQuickAddCapability = () => {
    const clean = newCapInput.trim();
    if (!clean) return;
    onAddCapability?.(clean);
    if (!work.capabilities.includes(clean)) {
      patch({ capabilities: [...work.capabilities, clean] });
    }
    setNewCapInput('');
  };

  const parsedVideo = parseVideoSource(work.bilibiliUrl);

  const copyShareUrl = async () => {
    const url = `${window.location.origin}/work/${work.code}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // ignore
    }
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1600);
  };

  const mergedCategories = Array.from(
    new Set([...categories, ...selectedCategories].filter(Boolean))
  );

  const mergedCapabilities = Array.from(
    new Set([...capabilityOptions, ...(work.capabilities || [])].filter(Boolean))
  );

  const steps = work.designProcess?.steps || [];
  const rejectedComp = work.designProcess?.rejectedComparison || {
    rejectedTitle: '',
    rejectedReason: '',
    finalTitle: '',
    finalReason: '',
    beforeImage: '',
    afterImage: '',
  };

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E5E5E5]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E5E5] bg-white hover:border-[#111111] text-xs font-medium text-[#111111] transition-colors shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>保存并返回列表</span>
          </button>
          <h2 className="text-base sm:text-lg font-semibold text-[#111111] truncate">
            #{work.code} · {work.title || '未命名作品'}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={copyShareUrl}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E5E5] bg-white hover:border-[#111111] text-xs font-mono text-[#111111]"
          >
            {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
            <span>{copiedCode ? '已复制分享链接' : `/work/${work.code}`}</span>
          </button>

          <button
            type="button"
            onClick={() => patch({ published: !work.published })}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              work.published
                ? 'bg-[#111111] text-white'
                : 'bg-[#EFEFEF] text-[#595959] border border-[#D4D4D4]'
            }`}
          >
            {work.published ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{work.published ? '已上架展示' : '已下架隐藏'}</span>
          </button>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#EFEFEF] border border-[#E5E5E5]">
        {[
          { id: 'basic' as const, label: '基础信息 / 封面 / 视频' },
          { id: 'blocks' as const, label: `图文混排正文 (${work.contentBlocks.length})` },
          { id: 'structured' as const, label: '案例复盘模块（背景/流程/数据）' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              subTab === t.id
                ? 'bg-white text-[#111111] shadow-xs'
                : 'text-[#595959] hover:text-[#111111]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'basic' && (
        <div className="space-y-6 bg-white p-5 sm:p-6 rounded-2xl border border-[#E5E5E5]">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-[#111111] mb-1.5">
                分享数字编码 (URL 后缀)
              </label>
              <input
                type="text"
                value={work.code}
                onChange={(e) =>
                  patch({ code: e.target.value.replace(/[^a-zA-Z0-9_-]/g, '') })
                }
                placeholder="01"
                className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-sm font-mono focus:outline-none focus:border-[#111111]"
              />
            </div>

            <div className="sm:col-span-9">
              <label className="block text-xs font-medium text-[#111111] mb-1.5">
                作品标题
              </label>
              <input
                type="text"
                value={work.title}
                onChange={(e) =>
                  patch({
                    title: e.target.value,
                    meta: { ...work.meta, project: e.target.value },
                  })
                }
                className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-sm font-medium focus:outline-none focus:border-[#111111]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#111111] mb-1.5">
              一句话简介 / 核心成果结论
            </label>
            <textarea
              rows={2}
              value={work.summary}
              onChange={(e) => patch({ summary: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-sm leading-relaxed focus:outline-none focus:border-[#111111]"
            />
          </div>

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-medium text-[#111111]">
                作品分类标签（支持多选 · 分类词库请在「作品管理」列表顶部统一维护）
              </label>
              <span className="text-[11px] text-[#737373]">
                已选 {selectedCategories.length} 个（至少保留 1 个）
              </span>
            </div>
            <div className="flex flex-wrap gap-2 items-center">
              {mergedCategories.map((c) => {
                const active = selectedCategories.includes(c);
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => toggleCategory(c)}
                    className={`px-3 py-1 rounded-lg text-xs border transition-colors ${
                      active
                        ? 'bg-[#111111] text-white border-[#111111]'
                        : 'bg-white text-[#595959] border-[#E5E5E5] hover:border-[#111111]'
                    }`}
                  >
                    {c}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#111111]">
                项目参数与展示信息（同步详情页 6 格信息栏与 Banner 角标）
              </span>
              <span className="text-[11px] text-[#737373]">
                「项目名称」与「年份」已自动同步上方标题与年份
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#111111] mb-1.5">
                  年份（同步详情页 Meta）
                </label>
                <input
                  type="text"
                  value={work.year}
                  onChange={(e) =>
                    patch({
                      year: e.target.value,
                      meta: { ...work.meta, year: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] bg-white text-xs font-mono focus:outline-none focus:border-[#111111]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#111111] mb-1.5">
                  客户 / 所属行业（同步详情页「行业」）
                </label>
                <input
                  type="text"
                  value={work.meta.industry || work.client}
                  onChange={(e) =>
                    patch({
                      client: e.target.value,
                      meta: { ...work.meta, industry: e.target.value },
                    })
                  }
                  placeholder="例如：网龙网络科技 | 智慧教育"
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] bg-white text-xs focus:outline-none focus:border-[#111111]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#111111] mb-1.5">
                  Banner 右下角短签（角标 Tag）
                </label>
                <input
                  type="text"
                  value={work.roleTag}
                  onChange={(e) => patch({ roleTag: e.target.value })}
                  placeholder="例如：UX设计"
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] bg-white text-xs focus:outline-none focus:border-[#111111]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#111111] mb-1.5">
                  担任角色（详情页 Meta）
                </label>
                <input
                  type="text"
                  value={work.meta.role}
                  onChange={(e) =>
                    patch({ meta: { ...work.meta, role: e.target.value } })
                  }
                  placeholder="例如：主设计师 / 体验与视觉负责人"
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] bg-white text-xs focus:outline-none focus:border-[#111111]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#111111] mb-1.5">
                  适配平台（详情页 Meta）
                </label>
                <input
                  type="text"
                  value={work.meta.platform}
                  onChange={(e) =>
                    patch({ meta: { ...work.meta, platform: e.target.value } })
                  }
                  placeholder="例如：Web / 客户端 / 移动端"
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] bg-white text-xs focus:outline-none focus:border-[#111111]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#111111] mb-1.5">
                  核心交付物（详情页 Meta）
                </label>
                <input
                  type="text"
                  value={work.meta.deliverables}
                  onChange={(e) =>
                    patch({ meta: { ...work.meta, deliverables: e.target.value } })
                  }
                  placeholder="例如：交互原型 / 体验规范 / 视觉体系"
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] bg-white text-xs focus:outline-none focus:border-[#111111]"
                />
              </div>
            </div>
          </div>

          {/* 首页露出位置开关 */}
          <div className="flex flex-wrap items-center gap-3 p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5]">
            <span className="text-xs font-medium text-[#111111]">首页展示位置：</span>
            <button
              type="button"
              onClick={onToggleSelectedWork}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                isSelectedWork
                  ? 'bg-[#111111] text-white border-[#111111]'
                  : 'bg-white text-[#595959] border-[#D4D4D4] hover:border-[#111111]'
              }`}
            >
              {isSelectedWork ? '✓ 已选入首页「代表作品」' : '+ 选入首页「代表作品」'}
            </button>
            <button
              type="button"
              onClick={onToggleHeroOrbital}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                isHeroOrbital
                  ? 'bg-[#111111] text-white border-[#111111]'
                  : heroCount >= 3
                  ? 'bg-[#F4F4F4] text-[#858585] border-[#E5E5E5] hover:border-[#111111]'
                  : 'bg-white text-[#595959] border-[#D4D4D4] hover:border-[#111111]'
              }`}
            >
              {isHeroOrbital
                ? '✓ 已选入首屏 Hero 精选 (上限 3 席)'
                : heroCount >= 3
                ? '首屏 Hero 精选已满 (3/3)'
                : `+ 选入首屏 Hero 精选 (${heroCount}/3)`}
            </button>
          </div>

          {/* 能力标签 */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-medium text-[#111111]">
                能力标签（将在作品详情页与列表展示）
              </label>
              <span className="text-[11px] text-[#737373]">
                已选 {work.capabilities.length} 项 · 也可在「作品管理」顶部统一增删维护词库
              </span>
            </div>
            <div className="flex flex-wrap gap-2 items-center">
              {mergedCapabilities.map((cap) => {
                const active = work.capabilities.includes(cap);
                return (
                  <button
                    key={cap}
                    type="button"
                    onClick={() => toggleCapability(cap)}
                    className={`px-3 py-1 rounded-full text-xs border transition-colors ${
                      active
                        ? 'bg-[#111111] text-white border-[#111111]'
                        : 'bg-white text-[#595959] border-[#E5E5E5] hover:border-[#111111]'
                    }`}
                  >
                    {cap}
                  </button>
                );
              })}

              <div className="inline-flex items-center gap-1 ml-1">
                <input
                  type="text"
                  value={newCapInput}
                  onChange={(e) => setNewCapInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleQuickAddCapability();
                    }
                  }}
                  placeholder="+ 新增自定义标签"
                  className="w-32 px-2.5 py-1 rounded-full border border-dashed border-[#D4D4D4] text-xs focus:outline-none focus:border-[#111111] bg-[#FAFAFA]"
                />
                {newCapInput.trim() && (
                  <button
                    type="button"
                    onClick={handleQuickAddCapability}
                    className="px-2.5 py-1 rounded-full bg-[#111111] text-white text-xs"
                  >
                    添加
                  </button>
                )}
              </div>
            </div>
          </div>

          <hr className="border-[#E5E5E5]" />

          {/* 1:1 正方形封面 & 3:1 详情横幅主图 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <AdminImageField
              label="1:1 正方形封面图"
              hint="用于首页 Hero 精选卡片、「代表作品」卡片及「我的作品」列表 Hover 预览"
              value={work.coverSquare}
              onChange={(coverSquare) => patch({ coverSquare })}
              folder="works"
              aspect="square"
            />
            <AdminImageField
              label="详情页横幅主图 (3:1 超宽横幅)"
              hint="用于作品详情页顶部 3:1 横幅大图展示（留空将自动复用正方形封面）"
              value={work.coverBanner}
              onChange={(coverBanner) => patch({ coverBanner })}
              folder="works"
              aspect="banner3x1"
            />
          </div>

          <hr className="border-[#E5E5E5]" />

          {/* Bilibili 视频设置 */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-medium text-[#111111]">
                作品演示视频链接（支持 Bilibili 链接 / BV号直嵌播放）
              </label>
              {parsedVideo.kind === 'bilibili' && (
                <span className="px-2 py-0.5 rounded bg-[#111111] text-white text-[10px] font-mono">
                  已解析 {parsedVideo.bvid || 'AV'} · 详情页将直接嵌入播放
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={work.bilibiliUrl}
                onChange={(e) => patch({ bilibiliUrl: e.target.value })}
                placeholder="https://www.bilibili.com/video/BV..."
                className="sm:col-span-2 px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs font-mono focus:outline-none focus:border-[#111111]"
              />
              <input
                type="text"
                value={work.bilibiliLabel}
                onChange={(e) => patch({ bilibiliLabel: e.target.value })}
                placeholder="按钮文案，如：在 Bilibili 观看演示"
                className="px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs focus:outline-none focus:border-[#111111]"
              />
            </div>
          </div>

          <hr className="border-[#E5E5E5]" />

          {/* 参考外链 */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-[#111111]">
                相关参考外链（官网 / 飞书文档等）
              </label>
              <button
                type="button"
                onClick={() =>
                  patch({
                    externalLinks: [
                      ...(work.externalLinks || []),
                      { label: '项目官网', url: 'https://' },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E5E5E5] hover:border-[#111111] text-[11px] font-medium"
              >
                <Plus className="w-3 h-3" />
                <span>添加外链</span>
              </button>
            </div>
            {(work.externalLinks || []).map((lnk, lIdx) => (
              <div key={lIdx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <input
                  type="text"
                  value={lnk.label}
                  onChange={(e) =>
                    patch({
                      externalLinks: (work.externalLinks || []).map((item, i) =>
                        i === lIdx ? { ...item, label: e.target.value } : item
                      ),
                    })
                  }
                  placeholder="按钮文字（如：产品官网）"
                  className="sm:col-span-4 px-3 py-1.5 rounded-lg border border-[#E5E5E5] text-xs"
                />
                <input
                  type="text"
                  value={lnk.url}
                  onChange={(e) =>
                    patch({
                      externalLinks: (work.externalLinks || []).map((item, i) =>
                        i === lIdx ? { ...item, url: e.target.value } : item
                      ),
                    })
                  }
                  placeholder="https://..."
                  className="sm:col-span-7 px-3 py-1.5 rounded-lg border border-[#E5E5E5] text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await confirm({
                      title: `确认删除外链「${lnk.label || lnk.url}」？`,
                      description: '删除后该参考外链将从详情页移除。',
                      confirmLabel: '确认删除外链',
                    });
                    if (ok) {
                      patch({
                        externalLinks: (work.externalLinks || []).filter((_, i) => i !== lIdx),
                      });
                    }
                  }}
                  className="sm:col-span-1 p-1.5 rounded-lg hover:bg-[#F4F4F4] text-[#737373] hover:text-red-600 justify-self-end"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'blocks' && (
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-[#E5E5E5] space-y-4">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-[#111111]">可视化图文与交互模块编辑器</h3>
            <p className="text-xs text-[#737373]">
              可自由组合标题、长正文、单图、双图并排、<strong>前后对比滑杆（上传两张同尺寸前后图拖动对比）</strong>、图文混排、Bilibili 内嵌视频或引用金句，按从上到下顺序呈现在作品详情页中。
            </p>
          </div>
          <AdminBlockEditor
            blocks={work.contentBlocks}
            onChange={(contentBlocks) => patch({ contentBlocks })}
            folder="works"
          />
        </div>
      )}

      {subTab === 'structured' && (
        <div className="space-y-6 bg-white p-5 sm:p-6 rounded-2xl border border-[#E5E5E5]">
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] text-xs text-[#595959] leading-relaxed">
            <Info className="w-4 h-4 text-[#111111] shrink-0 mt-0.5" />
            <div>
              这里用于编辑作品详情页中结构化的<strong>深度复盘模块</strong>（依次对应详情页的「01 背景与痛点 → 02 角色与职责 → 03 设计过程与方案取舍 → 04 核心界面卡片 → 05 成果指标与评价」）。
              项目参数表（年份、机构/行业、角色、平台、交付物）已统一归入「基础信息 / 封面 / 视频」页签维护；<strong>任意留空的模块在前台详情页会自动隐藏</strong>。
            </div>
          </div>

          {/* 01 Background & Pain points */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-[#111111]">01 · 背景与痛点</h3>
            <textarea
              rows={3}
              value={work.backgroundAndProblem.summary}
              onChange={(e) =>
                patch({
                  backgroundAndProblem: {
                    ...work.backgroundAndProblem,
                    summary: e.target.value,
                  },
                })
              }
              placeholder="背景概述（留空则前台隐藏 01 章节）"
              className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs leading-relaxed focus:outline-none focus:border-[#111111]"
            />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] text-[#737373] mb-1">
                  核心痛点（每行一条）
                </label>
                <textarea
                  rows={4}
                  value={work.backgroundAndProblem.painPoints.join('\n')}
                  onChange={(e) =>
                    patch({
                      backgroundAndProblem: {
                        ...work.backgroundAndProblem,
                        painPoints: e.target.value.split('\n').filter((s) => s.trim() !== ''),
                      },
                    })
                  }
                  placeholder="例如：教师找不到合适教材资源&#10;新用户面对空白对话框无从下手"
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs leading-relaxed focus:outline-none focus:border-[#111111]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#737373] mb-1">
                  客观约束条件（每行一条）
                </label>
                <textarea
                  rows={4}
                  value={work.backgroundAndProblem.constraints.join('\n')}
                  onChange={(e) =>
                    patch({
                      backgroundAndProblem: {
                        ...work.backgroundAndProblem,
                        constraints: e.target.value.split('\n').filter((s) => s.trim() !== ''),
                      },
                    })
                  }
                  placeholder="例如：兼容低配置教室大屏端&#10;6 周内需完成上线并保障稳定性"
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs leading-relaxed focus:outline-none focus:border-[#111111]"
                />
              </div>
            </div>
          </div>

          <hr className="border-[#E5E5E5]" />

          {/* 02 Role & Responsibility */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-[#111111]">02 · 角色与职责</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-[#737373] mb-1">
                  核心主导职责（留空则前台隐藏 02 章节）
                </label>
                <textarea
                  rows={3}
                  value={work.roleAndResponsibility.leadRole}
                  onChange={(e) =>
                    patch({
                      roleAndResponsibility: {
                        ...work.roleAndResponsibility,
                        leadRole: e.target.value,
                      },
                    })
                  }
                  placeholder="描述你在此项目中的主导工作、体验架构及端到端交付范围..."
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs leading-relaxed focus:outline-none focus:border-[#111111]"
                />
              </div>
              <div className="space-y-2.5">
                <div>
                  <label className="block text-[11px] text-[#737373] mb-1">协作团队与角色分工</label>
                  <input
                    type="text"
                    value={work.roleAndResponsibility.collaborators}
                    onChange={(e) =>
                      patch({
                        roleAndResponsibility: {
                          ...work.roleAndResponsibility,
                          collaborators: e.target.value,
                        },
                      })
                    }
                    placeholder="例如：与 2 名算法工程师、3 名产品经理及前后端团队协同"
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs focus:outline-none focus:border-[#111111]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#737373] mb-1">关键决策边界</label>
                  <input
                    type="text"
                    value={work.roleAndResponsibility.decisionBoundary}
                    onChange={(e) =>
                      patch({
                        roleAndResponsibility: {
                          ...work.roleAndResponsibility,
                          decisionBoundary: e.target.value,
                        },
                      })
                    }
                    placeholder="例如：拍板采用场景化快捷指令+结构化卡片替代纯对话输出"
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs focus:outline-none focus:border-[#111111]"
                  />
                </div>
              </div>
            </div>
          </div>

          <hr className="border-[#E5E5E5]" />

          {/* 03 Design Process & Steps */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-[#111111]">03 · 设计过程与关键步骤</h3>
                <p className="text-[11px] text-[#737373]">
                  建议配置 3 个阶段（如调研诊断 → 架构推演 → 验证落地），留空则隐藏 03 章节。
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  patch({
                    designProcess: {
                      ...work.designProcess,
                      steps: [
                        ...steps,
                        {
                          step: String(steps.length + 1).padStart(2, '0'),
                          title: '新阶段标题',
                          description: '',
                        },
                      ],
                    },
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E5E5E5] hover:border-[#111111] text-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>添加步骤</span>
              </button>
            </div>

            {steps.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {steps.map((st, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl border border-[#E5E5E5] bg-[#FAFAFA] space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={st.step}
                        onChange={(e) => {
                          const next = steps.map((s, i) =>
                            i === idx ? { ...s, step: e.target.value } : s
                          );
                          patch({ designProcess: { ...work.designProcess, steps: next } });
                        }}
                        className="w-14 px-2 py-1 rounded border border-[#E5E5E5] bg-white font-mono text-xs"
                      />
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => {
                            const next = [...steps];
                            [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                            patch({ designProcess: { ...work.designProcess, steps: next } });
                          }}
                          className="p-1 rounded hover:bg-[#EFEFEF] disabled:opacity-30"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === steps.length - 1}
                          onClick={() => {
                            const next = [...steps];
                            [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                            patch({ designProcess: { ...work.designProcess, steps: next } });
                          }}
                          className="p-1 rounded hover:bg-[#EFEFEF] disabled:opacity-30"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await confirm({
                              title: `确认删除设计阶段「${st.title || st.step}」？`,
                              description: '删除后该阶段内容将从 03 章节移除，无法自动恢复。',
                              confirmLabel: '确认删除阶段',
                            });
                            if (ok) {
                              patch({
                                designProcess: {
                                  ...work.designProcess,
                                  steps: steps.filter((_, i) => i !== idx),
                                },
                              });
                            }
                          }}
                          className="p-1 rounded hover:bg-[#EFEFEF] text-[#737373] hover:text-red-600"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <input
                      type="text"
                      value={st.title}
                      onChange={(e) => {
                        const next = steps.map((s, i) =>
                          i === idx ? { ...s, title: e.target.value } : s
                        );
                        patch({ designProcess: { ...work.designProcess, steps: next } });
                      }}
                      placeholder="阶段标题"
                      className="w-full px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs font-medium"
                    />
                    <textarea
                      rows={3}
                      value={st.description}
                      onChange={(e) => {
                        const next = steps.map((s, i) =>
                          i === idx ? { ...s, description: e.target.value } : s
                        );
                        patch({ designProcess: { ...work.designProcess, steps: next } });
                      }}
                      placeholder="阶段说明..."
                      className="w-full px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs leading-relaxed"
                    />
                  </div>
                ))}
              </div>
            )}

            {/* Optional Process Comparison (Legacy/Structured) */}
            <div className="p-4 rounded-xl border border-[#E5E5E5] bg-[#FAFAFA] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#111111]">
                  03 章节内嵌方案对比（可选 · 也可直接在「图文混排正文」中插入「前后对比滑杆」积木）
                </span>
                <span className="text-[11px] text-[#737373]">
                  仅当填写标题或上传对比图时才在前台 03 章节末尾显示
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <AdminImageField
                    label="改版前 / 被否方案图 (Left)"
                    value={rejectedComp.beforeImage || ''}
                    onChange={(beforeImage) =>
                      patch({
                        designProcess: {
                          ...work.designProcess,
                          rejectedComparison: { ...rejectedComp, beforeImage },
                        },
                      })
                    }
                    folder="works"
                  />
                  <input
                    type="text"
                    value={rejectedComp.rejectedTitle}
                    onChange={(e) =>
                      patch({
                        designProcess: {
                          ...work.designProcess,
                          rejectedComparison: {
                            ...rejectedComp,
                            rejectedTitle: e.target.value,
                          },
                        },
                      })
                    }
                    placeholder="早期方案标题（如：V1 · 纯对话空白框）"
                    className="w-full px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs font-medium"
                  />
                  <textarea
                    rows={2}
                    value={rejectedComp.rejectedReason}
                    onChange={(e) =>
                      patch({
                        designProcess: {
                          ...work.designProcess,
                          rejectedComparison: {
                            ...rejectedComp,
                            rejectedReason: e.target.value,
                          },
                        },
                      })
                    }
                    placeholder="为什么被否定 / 存在什么体验瓶颈..."
                    className="w-full px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs"
                  />
                </div>
                <div className="space-y-2">
                  <AdminImageField
                    label="改版后 / 终稿方案图 (Right)"
                    value={rejectedComp.afterImage || ''}
                    onChange={(afterImage) =>
                      patch({
                        designProcess: {
                          ...work.designProcess,
                          rejectedComparison: { ...rejectedComp, afterImage },
                        },
                      })
                    }
                    folder="works"
                  />
                  <input
                    type="text"
                    value={rejectedComp.finalTitle}
                    onChange={(e) =>
                      patch({
                        designProcess: {
                          ...work.designProcess,
                          rejectedComparison: {
                            ...rejectedComp,
                            finalTitle: e.target.value,
                          },
                        },
                      })
                    }
                    placeholder="终稿方案标题（如：V2 · 场景化指令与结构化卡片）"
                    className="w-full px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs font-medium"
                  />
                  <textarea
                    rows={2}
                    value={rejectedComp.finalReason}
                    onChange={(e) =>
                      patch({
                        designProcess: {
                          ...work.designProcess,
                          rejectedComparison: {
                            ...rejectedComp,
                            finalReason: e.target.value,
                          },
                        },
                      })
                    }
                    placeholder="终稿如何解决问题与提升体验..."
                    className="w-full px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs"
                  />
                </div>
              </div>
            </div>
          </div>

          <hr className="border-[#E5E5E5]" />

          {/* 04 Solution Screens */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#111111]">04 · 关键界面展示卡片</h3>
              <button
                type="button"
                onClick={() =>
                  patch({
                    solutionScreens: [
                      ...work.solutionScreens,
                      { title: '新界面模块', caption: '', image: '', variant: 'detail' },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E5E5E5] hover:border-[#111111] text-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>添加界面卡片</span>
              </button>
            </div>

            <div className="space-y-4">
              {work.solutionScreens.map((scr, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-xl border border-[#E5E5E5] bg-[#FAFAFA] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-[#737373]">界面 0{idx + 1}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await confirm({
                          title: `确认删除界面卡片「${scr.title || `界面 0${idx + 1}`}」？`,
                          description: '删除后该界面说明与专属配图配置将被移除。',
                          confirmLabel: '确认删除卡片',
                        });
                        if (ok) {
                          patch({
                            solutionScreens: work.solutionScreens.filter((_, i) => i !== idx),
                          });
                        }
                      }}
                      className="text-xs text-[#737373] hover:text-red-600 inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>删除</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    value={scr.title}
                    onChange={(e) => {
                      const next = work.solutionScreens.map((s, i) =>
                        i === idx ? { ...s, title: e.target.value } : s
                      );
                      patch({ solutionScreens: next });
                    }}
                    placeholder="界面标题"
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] bg-white text-xs font-medium focus:outline-none focus:border-[#111111]"
                  />
                  <textarea
                    rows={2}
                    value={scr.caption}
                    onChange={(e) => {
                      const next = work.solutionScreens.map((s, i) =>
                        i === idx ? { ...s, caption: e.target.value } : s
                      );
                      patch({ solutionScreens: next });
                    }}
                    placeholder="界面说明"
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] bg-white text-xs focus:outline-none focus:border-[#111111]"
                  />
                  <AdminImageField
                    label="专属界面配图（可选，不传则复用横幅主图）"
                    value={scr.image || ''}
                    onChange={(image) => {
                      const next = work.solutionScreens.map((s, i) =>
                        i === idx ? { ...s, image } : s
                      );
                      patch({ solutionScreens: next });
                    }}
                    folder="works"
                  />
                </div>
              ))}
            </div>
          </div>

          <hr className="border-[#E5E5E5]" />

          {/* 05 Outcomes & Quote */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#111111]">05 · 结果数据与评价</h3>
              <button
                type="button"
                onClick={() =>
                  patch({
                    outcomes: [
                      ...work.outcomes,
                      { value: '+0%', label: '新核心指标', note: '' },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E5E5E5] hover:border-[#111111] text-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>添加指标</span>
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {work.outcomes.map((m, idx) => (
                <div key={idx} className="p-3 rounded-xl border border-[#E5E5E5] bg-[#FAFAFA] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-[#737373]">指标 0{idx + 1}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await confirm({
                          title: `确认删除结果指标「${m.label || m.value || `指标 0${idx + 1}`}」？`,
                          description: '删除后该数据指标将不再显示于作品详情页 05 章节。',
                          confirmLabel: '确认删除指标',
                        });
                        if (ok) {
                          patch({ outcomes: work.outcomes.filter((_, i) => i !== idx) });
                        }
                      }}
                      className="text-[#737373] hover:text-red-600"
                      title="删除指标"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={m.value}
                    onChange={(e) => {
                      const next = work.outcomes.map((o, i) =>
                        i === idx ? { ...o, value: e.target.value } : o
                      );
                      patch({ outcomes: next });
                    }}
                    placeholder="数值如 +42%"
                    className="w-full px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-sm font-semibold"
                  />
                  <input
                    type="text"
                    value={m.label}
                    onChange={(e) => {
                      const next = work.outcomes.map((o, i) =>
                        i === idx ? { ...o, label: e.target.value } : o
                      );
                      patch({ outcomes: next });
                    }}
                    placeholder="指标名"
                    className="w-full px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs"
                  />
                  <input
                    type="text"
                    value={m.note}
                    onChange={(e) => {
                      const next = work.outcomes.map((o, i) =>
                        i === idx ? { ...o, note: e.target.value } : o
                      );
                      patch({ outcomes: next });
                    }}
                    placeholder="补充说明"
                    className="w-full px-2.5 py-1.5 rounded border border-[#E5E5E5] bg-white text-xs text-[#595959]"
                  />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <textarea
                rows={2}
                value={work.feedbackQuote.text}
                onChange={(e) =>
                  patch({
                    feedbackQuote: { ...work.feedbackQuote, text: e.target.value },
                  })
                }
                placeholder="用户/团队评价引用（留空则隐藏）"
                className="sm:col-span-2 px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs"
              />
              <input
                type="text"
                value={work.feedbackQuote.source}
                onChange={(e) =>
                  patch({
                    feedbackQuote: { ...work.feedbackQuote, source: e.target.value },
                  })
                }
                placeholder="评价来源"
                className="px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
