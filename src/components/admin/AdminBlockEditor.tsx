import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  Globe,
  GripVertical,
  Images,
  Link2,
  Loader2,
  Monitor,
  Plus,
  Presentation,
  Smartphone,
  Trash2,
  Undo2,
} from 'lucide-react';
import { RichContentBlock } from '../../types/cms';
import { parseVideoSource } from '../../utils/media';
import { stageImageUpload } from '../../utils/pendingAssetDb';
import {
  ImageRowColumns,
  buildImageRowPatch,
  getImageRowColumns,
  getImageRowItems,
  makeImageRowItemId,
} from '../../utils/imageRow';
import { AdminImageField } from './AdminImageField';
import { useAdminConfirm } from './AdminConfirmDialog';

interface AdminBlockEditorProps {
  blocks: RichContentBlock[];
  onChange: (nextBlocks: RichContentBlock[]) => void;
  folder?: 'works' | 'ai';
  uploadDir?: string;
}

const BLOCK_TYPE_LABELS: Record<RichContentBlock['type'], string> = {
  heading: '小节标题',
  paragraph: '正文段落',
  key_cards: '关键字段卡',
  image: '单图展示',
  image_pair: '多图并排',
  before_after: '前后对比滑杆',
  media_text: '图文混排',
  flipbook: '真实翻页书本',
  device_preview: '设备长图展示壳',
  ppt_stage: '白板 PPT 放映',
  live_preview: '网页 / 手机实时浏览',
  video: 'B站 / 视频',
  quote: '引用金句',
  links: '参考链接 / 附录',
};

function makeId() {
  return `blk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function cloneBlockWithFreshIds(block: RichContentBlock): RichContentBlock {
  const newId = makeId();
  switch (block.type) {
    case 'image_pair': {
      const cols = getImageRowColumns(block);
      const clonedItems = getImageRowItems(block).map((item, i) => ({
        ...item,
        id: makeImageRowItemId(i),
      }));
      return {
        ...block,
        id: newId,
        ...buildImageRowPatch(cols, clonedItems),
      };
    }
    case 'key_cards':
      return {
        ...block,
        id: newId,
        cards: (block.cards || []).map((card) => ({ ...card })),
      };
    case 'flipbook':
      return {
        ...block,
        id: newId,
        pages: (block.pages || []).map((page) => ({ ...page })),
      };
    case 'ppt_stage':
      return {
        ...block,
        id: newId,
        slides: (block.slides || []).map((slide) => ({ ...slide })),
      };
    case 'links':
      return {
        ...block,
        id: newId,
        items: (block.items || []).map((item) => ({ ...item })),
      };
    default:
      return { ...block, id: newId };
  }
}

function getBlockSummary(block: RichContentBlock): string {
  const clip = (s: string | undefined, max = 36) => {
    const clean = (s || '').replace(/\s+/g, ' ').trim();
    if (!clean) return '';
    return clean.length > max ? `${clean.slice(0, max)}…` : clean;
  };
  switch (block.type) {
    case 'heading':
      return clip(block.text) || '未填写标题';
    case 'paragraph':
      return clip(block.text) || '空段落';
    case 'quote':
      return `${clip(block.text) || '空引用'}${block.sourceUrl?.trim() ? ' · 含来源链接' : ''}`;
    case 'image':
      return clip(block.caption) || (block.src ? block.src.split('/').pop() || '已选图片' : '未上传图片');
    case 'image_pair': {
      const items = getImageRowItems(block);
      const filled = items.filter((it) => Boolean(it.src.trim())).length;
      return `${filled}/${items.length} 张已传`;
    }
    case 'before_after':
      return clip(block.caption) || `${block.beforeSrc ? '已传前图' : '缺前图'} / ${block.afterSrc ? '已传后图' : '缺后图'}`;
    case 'media_text':
      return clip(block.title) || clip(block.text) || (block.src ? '已配图' : '待完善');
    case 'key_cards':
      return clip(block.heading) || `${block.cards?.length || 0} 张卡片`;
    case 'flipbook':
      return `${clip(block.title) || '画册'} · ${block.pages?.length || 0}P`;
    case 'ppt_stage':
      return `${clip(block.title) || 'PPT'} · ${block.slides?.length || 0} 页`;
    case 'device_preview':
      return `${block.device === 'phone' ? '手机壳' : '电脑壳'}${block.title ? ` · ${clip(block.title, 24)}` : ''}${block.linkUrl?.trim() ? ' · 含体验链接' : ''}`;
    case 'live_preview':
      return clip(block.url, 42) || clip(block.title) || '未填写网址';
    case 'video':
      return clip(block.title) || clip(block.url, 40) || '未填写视频';
    case 'links':
      return `${clip(block.heading) || '参考链接'} · ${block.items?.length || 0} 条`;
  }
}

export function AdminBlockEditor({
  blocks,
  onChange,
  folder = 'works',
  uploadDir = 'public/images',
}: AdminBlockEditorProps) {
  const batchInputRef = useRef<HTMLInputElement | null>(null);
  const [batchUploading, setBatchUploading] = useState(false);
  const [openInsertSlot, setOpenInsertSlot] = useState<number | null>(null);
  const [flashBlockId, setFlashBlockId] = useState<string | null>(null);
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const [undoStack, setUndoStack] = useState<RichContentBlock[][]>([]);
  const armedDragBlockIdRef = useRef<string | null>(null);
  const [draggedBlockId, setDraggedBlockId] = useState<string | null>(null);
  const [dragOverState, setDragOverState] = useState<{
    blockId: string;
    position: 'before' | 'after';
  } | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const confirm = useAdminConfirm();

  const pushUndo = () => {
    setUndoStack((prev) => {
      const snap = blocks.map((b) => ({ ...b }));
      const next = [...prev, snap];
      return next.length > 15 ? next.slice(next.length - 15) : next;
    });
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setOpenInsertSlot(null);
    onChange(last);
  };

  const allCollapsed =
    blocks.length > 0 && blocks.every((b) => Boolean(collapsedIds[b.id]));

  const toggleCollapseAll = () => {
    if (allCollapsed) {
      setCollapsedIds({});
    } else {
      const next: Record<string, boolean> = {};
      blocks.forEach((b) => {
        next[b.id] = true;
      });
      setCollapsedIds(next);
    }
  };

  const triggerFlash = (id: string) => {
    setFlashBlockId(id);
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => {
      setFlashBlockId((prev) => (prev === id ? null : prev));
    }, 1500);
  };

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (openInsertSlot === null) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-block-insert-menu]')) return;
      setOpenInsertSlot(null);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenInsertSlot(null);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [openInsertSlot]);

  useEffect(() => {
    const disarm = () => {
      armedDragBlockIdRef.current = null;
    };
    window.addEventListener('mouseup', disarm);
    return () => window.removeEventListener('mouseup', disarm);
  }, []);

  const handleBatchImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setBatchUploading(true);
    try {
      const createdBlocks: RichContentBlock[] = [];
      for (const file of files) {
        const asset = await stageImageUpload(file, folder, uploadDir);
        createdBlocks.push({
          id: makeId(),
          type: 'image',
          src: asset.publicPath,
          caption: '',
        });
      }
      pushUndo();
      onChange([...blocks, ...createdBlocks]);
    } finally {
      setBatchUploading(false);
      if (batchInputRef.current) batchInputRef.current.value = '';
    }
  };

  const insertBlockAt = (type: RichContentBlock['type'], insertIdx?: number) => {
    let created: RichContentBlock;
    switch (type) {
      case 'heading':
        created = { id: makeId(), type: 'heading', kicker: '', text: '新章节标题' };
        break;
      case 'paragraph':
        created = { id: makeId(), type: 'paragraph', text: '' };
        break;
      case 'image':
        created = { id: makeId(), type: 'image', src: '', caption: '' };
        break;
      case 'image_pair': {
        const defaultItems = [
          { id: makeImageRowItemId(0), src: '', caption: '' },
          { id: makeImageRowItemId(1), src: '', caption: '' },
        ];
        created = {
          id: makeId(),
          type: 'image_pair',
          ...buildImageRowPatch(2, defaultItems),
          leftSrc: '',
          rightSrc: '',
        };
        break;
      }
      case 'before_after':
        created = {
          id: makeId(),
          type: 'before_after',
          beforeSrc: '',
          afterSrc: '',
          beforeLabel: '改版前 · V1',
          afterLabel: '改版后 · V2',
          caption: '',
          aspectRatio: 'auto',
        };
        break;
      case 'media_text':
        created = {
          id: makeId(),
          type: 'media_text',
          layout: 'image-left',
          src: '',
          title: '',
          text: '',
        };
        break;
      case 'video':
        created = {
          id: makeId(),
          type: 'video',
          url: '',
          title: '',
          caption: '',
        };
        break;
      case 'quote':
        created = { id: makeId(), type: 'quote', text: '', source: '', sourceUrl: '' };
        break;
      case 'key_cards':
        created = {
          id: makeId(),
          type: 'key_cards',
          kicker: '',
          heading: '',
          columns: 3,
          cards: [
            { index: '01', title: '关键观点 / 要点标题', description: '在这里填写简洁清晰的补充说明...' },
            { index: '02', title: '关键观点 / 要点标题', description: '在这里填写简洁清晰的补充说明...' },
          ],
        };
        break;
      case 'flipbook':
        created = {
          id: makeId(),
          type: 'flipbook',
          title: '互动印刷画册翻阅',
          caption: '',
          pageAspect: 'auto',
          pages: [],
        };
        break;
      case 'device_preview':
        created = {
          id: makeId(),
          type: 'device_preview',
          device: 'phone',
          src: '',
          title: '界面长图沉浸浏览',
          caption: '',
          screenLabel: '',
          linkUrl: '',
          linkLabel: '',
        };
        break;
      case 'ppt_stage':
        created = {
          id: makeId(),
          type: 'ppt_stage',
          title: '方案 PPT 演示',
          caption: '',
          aspectRatio: 'auto',
          slides: [],
        };
        break;
      case 'live_preview':
        created = {
          id: makeId(),
          type: 'live_preview',
          title: '实时交互浏览专区',
          caption: '',
          url: '',
          defaultMode: 'desktop',
          allowModeSwitch: true,
          showUrlBar: true,
          desktopHeight: 620,
        };
        break;
      case 'links':
        created = {
          id: makeId(),
          type: 'links',
          kicker: 'REFERENCES · 参考与延伸',
          heading: '参考来源与延伸阅读',
          items: [
            { label: '参考资料标题', url: 'https://', source: '来源媒体 / 机构', note: '' },
          ],
        };
        break;
    }
    pushUndo();
    const next = [...blocks];
    if (typeof insertIdx === 'number' && insertIdx >= 0 && insertIdx <= blocks.length) {
      next.splice(insertIdx, 0, created);
    } else {
      next.push(created);
    }
    onChange(next);
    setOpenInsertSlot(null);
    triggerFlash(created.id);
  };

  const addBlock = (type: RichContentBlock['type']) => insertBlockAt(type);

  const duplicateAt = (idx: number) => {
    const source = blocks[idx];
    if (!source) return;
    pushUndo();
    const cloned = cloneBlockWithFreshIds(source);
    const next = [...blocks];
    next.splice(idx + 1, 0, cloned);
    onChange(next);
    setOpenInsertSlot(null);
    triggerFlash(cloned.id);
  };

  const reorderBlock = (
    fromId: string,
    targetId: string,
    position: 'before' | 'after'
  ) => {
    if (!fromId || fromId === targetId) return;
    const curFrom = blocks.findIndex((b) => b.id === fromId);
    const curTarget = blocks.findIndex((b) => b.id === targetId);
    if (curFrom === -1 || curTarget === -1) return;
    const rawInsert = position === 'before' ? curTarget : curTarget + 1;
    const finalInsert = curFrom < rawInsert ? rawInsert - 1 : rawInsert;
    if (finalInsert === curFrom) return;
    pushUndo();
    const next = [...blocks];
    const [moved] = next.splice(curFrom, 1);
    next.splice(finalInsert, 0, moved);
    onChange(next);
    triggerFlash(moved.id);
  };

  const sortFilesNaturally = (files: File[]) =>
    [...files].sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
    );

  const handleBatchFlipbookPages = async (
    blockIdx: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = sortFilesNaturally(Array.from(e.target.files || []));
    const inputEl = e.target;
    if (files.length === 0) return;
    const target = blocks[blockIdx];
    if (!target || target.type !== 'flipbook') return;

    setBatchUploading(true);
    try {
      const startPageNo = (target.pages?.length || 0) + 1;
      const added: { src: string; label?: string }[] = [];
      for (let i = 0; i < files.length; i++) {
        const asset = await stageImageUpload(files[i], folder, uploadDir);
        const pageNum = startPageNo + i;
        added.push({
          src: asset.publicPath,
          label: pageNum === 1 ? '封面 1P' : `${pageNum}P`,
        });
      }
      updateAt(blockIdx, { pages: [...(target.pages || []), ...added] });
    } finally {
      setBatchUploading(false);
      inputEl.value = '';
    }
  };

  const handleBatchPptSlides = async (
    blockIdx: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = sortFilesNaturally(Array.from(e.target.files || []));
    const inputEl = e.target;
    if (files.length === 0) return;
    const target = blocks[blockIdx];
    if (!target || target.type !== 'ppt_stage') return;

    setBatchUploading(true);
    try {
      const added: { src: string; caption?: string }[] = [];
      for (const file of files) {
        const asset = await stageImageUpload(file, folder, uploadDir);
        added.push({
          src: asset.publicPath,
          caption: '',
        });
      }
      updateAt(blockIdx, { slides: [...(target.slides || []), ...added] });
    } finally {
      setBatchUploading(false);
      inputEl.value = '';
    }
  };

  const updateAt = (idx: number, patch: Partial<RichContentBlock>) => {
    const next = blocks.map((b, i) => (i === idx ? ({ ...b, ...patch } as RichContentBlock) : b));
    onChange(next);
  };

  const moveAt = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= blocks.length) return;
    pushUndo();
    const next = [...blocks];
    [next[idx], next[target]] = [next[target], next[idx]];
    onChange(next);
  };

  const removeAt = async (idx: number) => {
    const target = blocks[idx];
    const ok = await confirm({
      title: `确认删除第 #${idx + 1} 块「${BLOCK_TYPE_LABELS[target.type]}」？`,
      description: '删除后该板块内的文字、图片或配置内容将一并移除，若误删可点击上方「撤销」立即还原。',
      confirmLabel: '确认删除板块',
    });
    if (ok) {
      pushUndo();
      setOpenInsertSlot(null);
      onChange(blocks.filter((_, i) => i !== idx));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-[#F4F4F4] border border-[#E5E5E5]">
        <span className="text-xs font-medium text-[#595959] mr-1">插入积木：</span>
        {(Object.keys(BLOCK_TYPE_LABELS) as RichContentBlock['type'][]).map((type) => (
          <button
            key={type}
            type="button"
            onClick={() => addBlock(type)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#E5E5E5] hover:border-[#111111] text-xs font-medium text-[#111111] transition-colors"
          >
            <Plus className="w-3 h-3" />
            <span>{BLOCK_TYPE_LABELS[type]}</span>
          </button>
        ))}

        <input
          ref={batchInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleBatchImages}
          className="hidden"
        />
        <div className="flex items-center gap-2 ml-auto">
          {undoStack.length > 0 && (
            <button
              type="button"
              onClick={handleUndo}
              title={`撤销上一步积木操作（剩余 ${undoStack.length} 步）`}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#D4D4D4] hover:border-[#111111] text-xs font-medium text-[#111111] transition-colors"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>撤销 ({undoStack.length})</span>
            </button>
          )}
          {blocks.length >= 2 && (
            <button
              type="button"
              onClick={toggleCollapseAll}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#E5E5E5] hover:border-[#111111] text-xs font-medium text-[#595959] hover:text-[#111111] transition-colors"
            >
              {allCollapsed ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
              <span>{allCollapsed ? '全部展开' : '全部收起'}</span>
            </button>
          )}
          <button
            type="button"
            disabled={batchUploading}
            onClick={() => batchInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111111] hover:bg-[#2E2E2E] text-white text-xs font-medium transition-colors disabled:opacity-50"
          >
            {batchUploading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Images className="w-3.5 h-3.5" />
            )}
            <span>{batchUploading ? '批量读取中...' : '批量传图'}</span>
          </button>
        </div>
      </div>

      {blocks.length === 0 ? (
        <div className="py-10 px-4 rounded-xl border border-dashed border-[#D4D4D4] text-center text-xs text-[#737373]">
          暂未添加自定义图文/视频积木。上方任意点击即可插入图文混排、多图并排或 Bilibili 视频块。
        </div>
      ) : (
        <div className="space-y-0">
          {blocks.map((block, idx) => {
            const parsedVideo = block.type === 'video' ? parseVideoSource(block.url) : null;
            const isDragging = draggedBlockId === block.id;
            const isFlashing = flashBlockId === block.id;
            const isCollapsed = Boolean(collapsedIds[block.id]);
            const dropPosition =
              dragOverState?.blockId === block.id && draggedBlockId !== block.id
                ? dragOverState.position
                : null;

            const renderInsertDivider = (slotIdx: number, compactTop = false) => {
              const isOpen = openInsertSlot === slotIdx;
              const isEnd = slotIdx === blocks.length;
              return (
                <div
                  key={`insert-slot-${slotIdx}`}
                  data-block-insert-menu="true"
                  className={`group/insert relative flex items-center justify-center ${
                    compactTop ? 'h-6 mb-1' : 'h-8 my-0.5'
                  }`}
                >
                  <div
                    className={`absolute inset-x-2 h-px transition-colors ${
                      isOpen
                        ? 'bg-[#111111]'
                        : 'bg-transparent group-hover/insert:bg-[#D4D4D4]'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setOpenInsertSlot((prev) => (prev === slotIdx ? null : slotIdx))}
                    className={`relative z-10 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-medium transition-all ${
                      isOpen
                        ? 'bg-[#111111] text-white border-[#111111] opacity-100 shadow-xs'
                        : 'bg-white text-[#737373] border-[#E5E5E5] hover:border-[#111111] hover:text-[#111111] opacity-40 hover:opacity-100 group-hover/insert:opacity-100 focus:opacity-100'
                    }`}
                  >
                    <Plus className="w-3 h-3" />
                    <span>
                      {isEnd
                        ? '在末尾插入积木'
                        : slotIdx === 0
                        ? '在最前插入积木'
                        : '在此处插入积木'}
                    </span>
                  </button>

                  {isOpen && (
                    <div
                      role="menu"
                      aria-label="选择要插入的积木类型"
                      className={`absolute left-1/2 -translate-x-1/2 z-40 w-[min(92vw,540px)] p-3 rounded-xl bg-white border border-[#111111]/15 shadow-xl ${
                        isEnd && blocks.length >= 2 ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2 px-0.5">
                        <span className="text-[11px] font-medium text-[#595959]">
                          {isEnd
                            ? `插入到末尾（第 #${slotIdx + 1} 块）`
                            : `插入到第 #${slotIdx + 1} 块位置`}
                        </span>
                        <span className="text-[10px] font-mono text-[#999999]">ESC 关闭</span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                        {(Object.keys(BLOCK_TYPE_LABELS) as RichContentBlock['type'][]).map(
                          (type) => (
                            <button
                              key={type}
                              type="button"
                              onClick={() => insertBlockAt(type, slotIdx)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] hover:bg-[#111111] hover:text-white hover:border-[#111111] text-xs font-medium text-[#111111] transition-colors text-left"
                            >
                              <Plus className="w-3 h-3 shrink-0 opacity-60" />
                              <span className="truncate">{BLOCK_TYPE_LABELS[type]}</span>
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            };

            return (
              <div key={block.id}>
                {idx === 0 && renderInsertDivider(0, true)}

                <div
                  draggable
                  onDragStart={(e) => {
                    const target = e.target as HTMLElement | null;
                    if (
                      target?.closest('input, textarea, select, a, label') ||
                      armedDragBlockIdRef.current !== block.id
                    ) {
                      e.preventDefault();
                      return;
                    }
                    setOpenInsertSlot(null);
                    setDraggedBlockId(block.id);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', block.id);
                  }}
                  onDragOver={(e) => {
                    if (!draggedBlockId) return;
                    e.preventDefault();
                    if (draggedBlockId === block.id) {
                      if (dragOverState?.blockId === block.id) setDragOverState(null);
                      return;
                    }
                    e.dataTransfer.dropEffect = 'move';
                    const rect = e.currentTarget.getBoundingClientRect();
                    const position: 'before' | 'after' =
                      e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                    if (
                      dragOverState?.blockId !== block.id ||
                      dragOverState.position !== position
                    ) {
                      setDragOverState({ blockId: block.id, position });
                    }
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                      setDragOverState((prev) => (prev?.blockId === block.id ? null : prev));
                    }
                  }}
                  onDrop={(e) => {
                    if (!draggedBlockId) return;
                    e.preventDefault();
                    const fromId = draggedBlockId || e.dataTransfer.getData('text/plain');
                    const rect = e.currentTarget.getBoundingClientRect();
                    const position: 'before' | 'after' =
                      e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                    setDragOverState(null);
                    setDraggedBlockId(null);
                    armedDragBlockIdRef.current = null;
                    if (fromId && fromId !== block.id) {
                      reorderBlock(fromId, block.id, position);
                    }
                  }}
                  onDragEnd={() => {
                    setDraggedBlockId(null);
                    setDragOverState(null);
                    armedDragBlockIdRef.current = null;
                  }}
                  className={`relative p-4 rounded-xl border bg-white space-y-3 transition-all duration-300 ${
                    isDragging
                      ? 'opacity-45 border-[#111111] border-dashed scale-[0.995]'
                      : isFlashing
                      ? 'border-[#111111] ring-2 ring-[#111111]/12'
                      : 'border-[#E5E5E5]'
                  }`}
                >
                  {dropPosition && (
                    <div
                      className={`pointer-events-none absolute -left-1 -right-1 z-30 flex items-center ${
                        dropPosition === 'before'
                          ? '-top-2 -translate-y-1/2'
                          : '-bottom-2 translate-y-1/2'
                      }`}
                    >
                      <span className="w-2.5 h-2.5 rounded-full bg-[#111111] shrink-0 shadow-xs" />
                      <span className="h-[2.5px] flex-1 bg-[#111111] rounded-full" />
                    </div>
                  )}

                  <div
                    className={`flex items-center justify-between gap-2 ${
                      isCollapsed ? '' : 'pb-2 border-b border-[#F0F0F0]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <div
                        data-block-drag-handle="true"
                        aria-label="按住拖拽调整模块顺序"
                        onMouseDown={() => {
                          armedDragBlockIdRef.current = block.id;
                        }}
                        title="按住拖拽调整模块顺序"
                        className="p-1 -ml-1 rounded-md text-[#9A9A9A] hover:text-[#111111] hover:bg-[#F4F4F4] cursor-grab active:cursor-grabbing shrink-0 transition-colors select-none"
                      >
                        <GripVertical className="w-4 h-4" />
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedIds((prev) => ({
                            ...prev,
                            [block.id]: !prev[block.id],
                          }))
                        }
                        title={isCollapsed ? '展开此模块' : '收起此模块'}
                        className="p-1 rounded hover:bg-[#F4F4F4] text-[#737373] hover:text-[#111111] shrink-0 transition-colors"
                      >
                        {isCollapsed ? (
                          <ChevronRight className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <span className="font-mono text-[11px] font-medium text-[#595959] shrink-0">
                        #{idx + 1} ·{' '}
                        {block.type === 'image_pair'
                          ? `${getImageRowColumns(block)}图并排`
                          : BLOCK_TYPE_LABELS[block.type]}
                      </span>
                      {isCollapsed && (
                        <span className="text-xs text-[#858585] truncate ml-1">
                          — {getBlockSummary(block)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => duplicateAt(idx)}
                        title="复制此模块到下方"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-[#F4F4F4] text-[#595959] hover:text-[#111111] text-[11px] font-medium transition-colors"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">复制</span>
                      </button>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveAt(idx, -1)}
                        title="上移"
                        className="p-1.5 rounded hover:bg-[#F4F4F4] text-[#595959] disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === blocks.length - 1}
                        onClick={() => moveAt(idx, 1)}
                        title="下移"
                        className="p-1.5 rounded hover:bg-[#F4F4F4] text-[#595959] disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeAt(idx)}
                        title="删除此块"
                        className="p-1.5 rounded hover:bg-[#F4F4F4] text-[#737373] hover:text-red-600 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                {!isCollapsed && (
                <>

                {block.type === 'heading' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      value={block.kicker || ''}
                      onChange={(e) => updateAt(idx, { kicker: e.target.value })}
                      placeholder="眉标 (可选，如 01 · RESEARCH)"
                      className="px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs focus:outline-none focus:border-[#111111]"
                    />
                    <input
                      type="text"
                      value={block.text}
                      onChange={(e) => updateAt(idx, { text: e.target.value })}
                      placeholder="小节标题内容"
                      className="sm:col-span-2 px-3 py-2 rounded-lg border border-[#E5E5E5] text-sm font-medium focus:outline-none focus:border-[#111111]"
                    />
                  </div>
                )}

                {block.type === 'paragraph' && (
                  <div className="space-y-1.5">
                    <textarea
                      rows={4}
                      value={block.text}
                      onChange={(e) => updateAt(idx, { text: e.target.value })}
                      placeholder="输入正文段落内容（支持换行，内联文字链格式：[文字](https://...)）..."
                      className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-sm leading-relaxed focus:outline-none focus:border-[#111111]"
                    />
                    <p className="text-[11px] text-[#858585]">
                      提示：正文中可用 <code className="px-1 py-0.5 bg-[#F5F5F5] rounded text-[#595959]">[显示文字](https://链接)</code> 插入可点击的图标文字链。
                    </p>
                  </div>
                )}

                {block.type === 'image' && (
                  <div className="space-y-3">
                    <AdminImageField
                      label="展示图片"
                      value={block.src}
                      onChange={(src) => updateAt(idx, { src })}
                      folder={folder}
                      uploadDir={uploadDir}
                    />
                    <input
                      type="text"
                      value={block.caption || ''}
                      onChange={(e) => updateAt(idx, { caption: e.target.value })}
                      placeholder="图片说明文字（可选）"
                      className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs focus:outline-none focus:border-[#111111]"
                    />
                  </div>
                )}

                {block.type === 'image_pair' && (() => {
                  const activeCols = getImageRowColumns(block);
                  const rowItems = getImageRowItems(block);

                  const handleChangeColumns = async (nextCols: ImageRowColumns) => {
                    if (nextCols === activeCols) return;
                    if (nextCols < activeCols) {
                      const droppedWithData = rowItems
                        .slice(nextCols)
                        .some((it) => Boolean(it.src.trim() || it.caption?.trim()));
                      if (droppedWithData) {
                        const ok = await confirm({
                          title: `切换为「${nextCols} 图并排」？`,
                          description: `当前第 ${nextCols + 1}～${activeCols} 张已有内容，切换后超出数量的图片将被移除。`,
                          confirmLabel: '确认切换',
                        });
                        if (!ok) return;
                      }
                    }
                    const nextItems = [...rowItems];
                    while (nextItems.length < nextCols) {
                      nextItems.push({
                        id: makeImageRowItemId(nextItems.length),
                        src: '',
                        caption: '',
                      });
                    }
                    updateAt(idx, buildImageRowPatch(nextCols, nextItems.slice(0, nextCols)));
                  };

                  const handleUpdateItem = (itemIdx: number, patch: { src?: string; caption?: string }) => {
                    const nextItems = rowItems.map((it, i) =>
                      i === itemIdx ? { ...it, ...patch } : it
                    );
                    updateAt(idx, buildImageRowPatch(activeCols, nextItems));
                  };

                  const handleMoveItem = (itemIdx: number, dir: -1 | 1) => {
                    const targetIdx = itemIdx + dir;
                    if (targetIdx < 0 || targetIdx >= rowItems.length) return;
                    const nextItems = [...rowItems];
                    const temp = nextItems[itemIdx];
                    nextItems[itemIdx] = nextItems[targetIdx];
                    nextItems[targetIdx] = temp;
                    updateAt(idx, buildImageRowPatch(activeCols, nextItems));
                  };

                  const gridColsClass =
                    activeCols === 2
                      ? 'grid-cols-1 md:grid-cols-2'
                      : activeCols === 3
                      ? 'grid-cols-1 md:grid-cols-3'
                      : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-4';

                  return (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="inline-flex items-center p-1 rounded-lg bg-[#F4F4F4] border border-[#E5E5E5]">
                          {([2, 3, 4] as const).map((preset) => {
                            const selected = activeCols === preset;
                            return (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => void handleChangeColumns(preset)}
                                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                                  selected
                                    ? 'bg-[#111111] text-white shadow-xs'
                                    : 'text-[#595959] hover:text-[#111111]'
                                }`}
                              >
                                {preset} 图并排
                              </button>
                            );
                          })}
                        </div>
                        <p className="text-[11px] text-[#737373]">
                          自动按真实比例<strong>等高平分</strong>整行宽度（不同尺寸也不留灰边），点左右箭头即可调序
                        </p>
                      </div>

                      <div className={`grid ${gridColsClass} gap-3.5`}>
                        {rowItems.map((item, itemIdx) => (
                          <div
                            key={item.id}
                            className="p-3 rounded-xl border border-[#EAEAEA] bg-[#FCFCFC] space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[11px] font-medium text-[#595959]">
                                第 {itemIdx + 1} 张
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={itemIdx === 0}
                                  onClick={() => handleMoveItem(itemIdx, -1)}
                                  title="向左移动"
                                  className="p-1 rounded border border-[#E5E5E5] bg-white hover:border-[#111111] text-[#595959] hover:text-[#111111] disabled:opacity-30 transition-colors"
                                >
                                  <ArrowLeft className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={itemIdx === rowItems.length - 1}
                                  onClick={() => handleMoveItem(itemIdx, 1)}
                                  title="向右移动"
                                  className="p-1 rounded border border-[#E5E5E5] bg-white hover:border-[#111111] text-[#595959] hover:text-[#111111] disabled:opacity-30 transition-colors"
                                >
                                  <ArrowRight className="w-3 h-3" />
                                </button>
                              </div>
                            </div>

                            <AdminImageField
                              label={`图片 ${itemIdx + 1}`}
                              value={item.src}
                              onChange={(src) => handleUpdateItem(itemIdx, { src })}
                              folder={folder}
                              uploadDir={uploadDir}
                              compact={activeCols >= 3}
                            />

                            <input
                              type="text"
                              value={item.caption || ''}
                              onChange={(e) => handleUpdateItem(itemIdx, { caption: e.target.value })}
                              placeholder={`第 ${itemIdx + 1} 张图注（可选）`}
                              className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] bg-white text-xs focus:outline-none focus:border-[#111111]"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {block.type === 'before_after' && (
                  <div className="space-y-4">
                    <p className="text-[11px] text-[#737373] leading-relaxed">
                      上传两张<strong>相同尺寸/比例</strong>的前后对比图，前台将自动生成可左右拖动竖向分割线的交互对比模块。
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <AdminImageField
                          label="改版前 / 左侧图片 (Before)"
                          value={block.beforeSrc}
                          onChange={(beforeSrc) => updateAt(idx, { beforeSrc })}
                          folder={folder}
                          uploadDir={uploadDir}
                        />
                        <input
                          type="text"
                          value={block.beforeLabel || ''}
                          onChange={(e) => updateAt(idx, { beforeLabel: e.target.value })}
                          placeholder="左侧标签，如：改版前 · 1.0"
                          className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                      <div className="space-y-2">
                        <AdminImageField
                          label="改版后 / 右侧图片 (After)"
                          value={block.afterSrc}
                          onChange={(afterSrc) => updateAt(idx, { afterSrc })}
                          folder={folder}
                          uploadDir={uploadDir}
                        />
                        <input
                          type="text"
                          value={block.afterLabel || ''}
                          onChange={(e) => updateAt(idx, { afterLabel: e.target.value })}
                          placeholder="右侧标签，如：改版后 · 2.0"
                          className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                      <div>
                        <label className="block text-[11px] text-[#737373] mb-1">容器显示比例</label>
                        <select
                          value={block.aspectRatio || 'auto'}
                          onChange={(e) =>
                            updateAt(idx, {
                              aspectRatio: e.target.value as 'auto' | '16/9' | '4/3' | '3/1',
                            })
                          }
                          className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] bg-white text-xs focus:outline-none focus:border-[#111111]"
                        >
                          <option value="auto">自适应图片比例（智能限高 240–680px，推荐）</option>
                          <option value="16/9">16:9 宽屏</option>
                          <option value="4/3">4:3 标准</option>
                          <option value="3/1">3:1 超宽横幅</option>
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] text-[#737373] mb-1">底部对比说明（可选）</label>
                        <input
                          type="text"
                          value={block.caption || ''}
                          onChange={(e) => updateAt(idx, { caption: e.target.value })}
                          placeholder="说明改版前后的核心体验变化..."
                          className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {block.type === 'media_text' && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-[#595959]">排版方向：</span>
                      <button
                        type="button"
                        onClick={() => updateAt(idx, { layout: 'image-left' })}
                        className={`px-3 py-1 rounded-md text-xs ${
                          block.layout === 'image-left'
                            ? 'bg-[#111111] text-white'
                            : 'bg-[#F4F4F4] text-[#595959]'
                        }`}
                      >
                        左图右文
                      </button>
                      <button
                        type="button"
                        onClick={() => updateAt(idx, { layout: 'image-right' })}
                        className={`px-3 py-1 rounded-md text-xs ${
                          block.layout === 'image-right'
                            ? 'bg-[#111111] text-white'
                            : 'bg-[#F4F4F4] text-[#595959]'
                        }`}
                      >
                        左文右图
                      </button>
                    </div>
                    <AdminImageField
                      label="混排配图"
                      value={block.src}
                      onChange={(src) => updateAt(idx, { src })}
                      folder={folder}
                      uploadDir={uploadDir}
                    />
                    <input
                      type="text"
                      value={block.title}
                      onChange={(e) => updateAt(idx, { title: e.target.value })}
                      placeholder="混排小标题"
                      className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-sm font-medium focus:outline-none focus:border-[#111111]"
                    />
                    <textarea
                      rows={3}
                      value={block.text}
                      onChange={(e) => updateAt(idx, { text: e.target.value })}
                      placeholder="混排说明文案..."
                      className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs leading-relaxed focus:outline-none focus:border-[#111111]"
                    />
                  </div>
                )}

                {block.type === 'video' && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-[#111111] mb-1">
                        Bilibili 视频链接 / BV号 / 直链 MP4
                      </label>
                      <input
                        type="text"
                        value={block.url}
                        onChange={(e) => updateAt(idx, { url: e.target.value })}
                        placeholder="粘贴如 https://www.bilibili.com/video/BV1xxxxxx 或 BV1xxxxxx"
                        className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs font-mono focus:outline-none focus:border-[#111111]"
                      />
                      {parsedVideo && block.url && (
                        <p className="mt-1 text-[11px] font-mono text-[#595959]">
                          {parsedVideo.kind === 'bilibili'
                            ? `已识别 Bilibili 视频 (${parsedVideo.bvid || 'AV'})，前台将直接嵌入播放器播放`
                            : parsedVideo.kind === 'video'
                            ? '已识别视频直链，前台将直接嵌入播放器播放'
                            : '未检测到具体 BV 号，将展示为外部跳转链接'}
                        </p>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={block.title || ''}
                        onChange={(e) => updateAt(idx, { title: e.target.value })}
                        placeholder="视频模块标题（可选）"
                        className="px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs focus:outline-none focus:border-[#111111]"
                      />
                      <input
                        type="text"
                        value={block.caption || ''}
                        onChange={(e) => updateAt(idx, { caption: e.target.value })}
                        placeholder="视频补充说明（可选）"
                        className="px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs focus:outline-none focus:border-[#111111]"
                      />
                    </div>
                  </div>
                )}

                {block.type === 'quote' && (
                  <div className="space-y-2.5">
                    <textarea
                      rows={2}
                      value={block.text}
                      onChange={(e) => updateAt(idx, { text: e.target.value })}
                      placeholder="引用金句或关键结论..."
                      className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-sm focus:outline-none focus:border-[#111111]"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        value={block.source || ''}
                        onChange={(e) => updateAt(idx, { source: e.target.value })}
                        placeholder="出处文字（可选）"
                        className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs focus:outline-none focus:border-[#111111]"
                      />
                      <div className="flex items-center gap-2">
                        <input
                          type="url"
                          value={block.sourceUrl || ''}
                          onChange={(e) => updateAt(idx, { sourceUrl: e.target.value })}
                          placeholder="出处链接 https://...（可选，点击跳转）"
                          className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs focus:outline-none focus:border-[#111111]"
                        />
                        {block.sourceUrl?.trim() && /^https?:\/\//i.test(block.sourceUrl.trim()) && (
                          <a
                            href={block.sourceUrl.trim()}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="shrink-0 inline-flex items-center gap-1 px-2 py-2 rounded-lg border border-[#E5E5E5] text-[11px] text-[#595959] hover:text-[#111111] hover:border-[#111111]"
                            title="测试打开来源链接"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {block.type === 'key_cards' && (
                  <div className="space-y-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                      <input
                        type="text"
                        value={block.kicker || ''}
                        onChange={(e) => updateAt(idx, { kicker: e.target.value })}
                        placeholder="眉标（可选，如 01 · 工作实战）"
                        className="sm:col-span-4 px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs font-mono focus:outline-none focus:border-[#111111]"
                      />
                      <input
                        type="text"
                        value={block.heading || ''}
                        onChange={(e) => updateAt(idx, { heading: e.target.value })}
                        placeholder="板块主标题（可选）"
                        className="sm:col-span-5 px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs font-medium focus:outline-none focus:border-[#111111]"
                      />
                      <div className="sm:col-span-3 flex items-center gap-1 justify-end">
                        <span className="text-[11px] text-[#737373] mr-1">排布：</span>
                        {([2, 3] as const).map((cols) => (
                          <button
                            key={cols}
                            type="button"
                            onClick={() => updateAt(idx, { columns: cols })}
                            className={`px-2.5 py-1.5 rounded-lg text-xs border transition-colors ${
                              (block.columns || 3) === cols
                                ? 'bg-[#111111] text-white border-[#111111]'
                                : 'bg-white text-[#595959] border-[#E5E5E5] hover:border-[#111111]'
                            }`}
                          >
                            {cols}列
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {(block.cards || []).map((card, cIdx) => (
                        <div
                          key={cIdx}
                          className="p-3 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <input
                              type="text"
                              value={card.index}
                              onChange={(e) => {
                                const nextCards = block.cards.map((c, i) =>
                                  i === cIdx ? { ...c, index: e.target.value } : c
                                );
                                updateAt(idx, { cards: nextCards });
                              }}
                              placeholder="01"
                              className="w-14 px-2 py-1 rounded border border-[#E5E5E5] bg-white font-mono text-xs focus:outline-none focus:border-[#111111]"
                            />
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={cIdx === 0}
                                onClick={() => {
                                  const nextCards = [...block.cards];
                                  [nextCards[cIdx - 1], nextCards[cIdx]] = [
                                    nextCards[cIdx],
                                    nextCards[cIdx - 1],
                                  ];
                                  updateAt(idx, { cards: nextCards });
                                }}
                                className="p-1 rounded hover:bg-[#EFEFEF] disabled:opacity-30"
                                title="前移"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={cIdx === block.cards.length - 1}
                                onClick={() => {
                                  const nextCards = [...block.cards];
                                  [nextCards[cIdx + 1], nextCards[cIdx]] = [
                                    nextCards[cIdx],
                                    nextCards[cIdx + 1],
                                  ];
                                  updateAt(idx, { cards: nextCards });
                                }}
                                className="p-1 rounded hover:bg-[#EFEFEF] disabled:opacity-30"
                                title="后移"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  const ok = await confirm({
                                    title: `确认删除字段卡「${card.title || card.index || cIdx + 1}」？`,
                                    description: '删除后该卡片的序号、主标题与简介将被永久移除。',
                                    confirmLabel: '确认删除卡片',
                                  });
                                  if (ok) {
                                    updateAt(idx, {
                                      cards: block.cards.filter((_, i) => i !== cIdx),
                                    });
                                  }
                                }}
                                className="p-1 rounded hover:bg-[#EFEFEF] text-[#737373] hover:text-red-600"
                                title="删除此卡片"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                          <input
                            type="text"
                            value={card.title}
                            onChange={(e) => {
                              const nextCards = block.cards.map((c, i) =>
                                i === cIdx ? { ...c, title: e.target.value } : c
                              );
                              updateAt(idx, { cards: nextCards });
                            }}
                            placeholder="卡片主标题"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-[#E5E5E5] bg-white text-xs font-medium focus:outline-none focus:border-[#111111]"
                          />
                          <textarea
                            rows={3}
                            value={card.description}
                            onChange={(e) => {
                              const nextCards = block.cards.map((c, i) =>
                                i === cIdx ? { ...c, description: e.target.value } : c
                              );
                              updateAt(idx, { cards: nextCards });
                            }}
                            placeholder="卡片简介内容..."
                            className="w-full px-2.5 py-1.5 rounded-lg border border-[#E5E5E5] bg-white text-xs leading-relaxed focus:outline-none focus:border-[#111111]"
                          />
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        updateAt(idx, {
                          cards: [
                            ...(block.cards || []),
                            {
                              index: String((block.cards?.length || 0) + 1).padStart(2, '0'),
                              title: '新观点 / 要点卡片',
                              description: '',
                            },
                          ],
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed border-[#D4D4D4] hover:border-[#111111] text-xs font-medium text-[#111111] bg-[#FAFAFA]"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>新增一张字段卡</span>
                    </button>
                  </div>
                )}

                {block.type === 'flipbook' && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-[#FAFAFA] border border-[#EAEAEA]">
                      <div className="flex items-center gap-2 text-xs text-[#595959]">
                        <BookOpen className="w-4 h-4 text-[#111111] shrink-0" />
                        <span>
                          按 <strong>1P（封面）→ 2P → 3P...</strong> 顺序上传单页，前台默认合上仅展示封面，支持点击与拽动翻页。
                        </span>
                      </div>
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111111] hover:bg-[#2B2B2B] text-white text-xs font-medium cursor-pointer shrink-0">
                        <Images className="w-3.5 h-3.5" />
                        <span>批量按顺序传页</span>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          disabled={batchUploading}
                          onChange={(e) => handleBatchFlipbookPages(idx, e)}
                          className="hidden"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        type="text"
                        value={block.title || ''}
                        onChange={(e) => updateAt(idx, { title: e.target.value })}
                        placeholder="翻页书标题（如：2022 商越官方画册交互翻阅）"
                        className="sm:col-span-2 px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs font-medium focus:outline-none focus:border-[#111111]"
                      />
                      <select
                        value={block.pageAspect || 'auto'}
                        onChange={(e) =>
                          updateAt(idx, {
                            pageAspect: e.target.value as 'auto' | '4/3' | '3/4' | '1/1',
                          })
                        }
                        className="px-3 py-2 rounded-lg border border-[#E5E5E5] bg-white text-xs focus:outline-none focus:border-[#111111]"
                      >
                        <option value="auto">单页比例：自适应封面图</option>
                        <option value="4/3">4:3 横版印刷画册</option>
                        <option value="3/4">3:4 竖版印刷手册</option>
                        <option value="1/1">1:1 方形画册</option>
                      </select>
                    </div>

                    {(block.pages || []).length > 0 && (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {(block.pages || []).map((pageItem, pIdx) => (
                          <div
                            key={`${block.id}-page-${pIdx}`}
                            className="p-3 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[11px] font-semibold text-[#111111]">
                                {pIdx === 0 ? '1P · 封面' : `${pIdx + 1}P`}
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={pIdx === 0}
                                  onClick={() => {
                                    const nextPages = [...block.pages];
                                    [nextPages[pIdx - 1], nextPages[pIdx]] = [
                                      nextPages[pIdx],
                                      nextPages[pIdx - 1],
                                    ];
                                    updateAt(idx, { pages: nextPages });
                                  }}
                                  className="p-1 rounded hover:bg-[#EFEFEF] disabled:opacity-30"
                                  title="往前移一页"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={pIdx === block.pages.length - 1}
                                  onClick={() => {
                                    const nextPages = [...block.pages];
                                    [nextPages[pIdx + 1], nextPages[pIdx]] = [
                                      nextPages[pIdx],
                                      nextPages[pIdx + 1],
                                    ];
                                    updateAt(idx, { pages: nextPages });
                                  }}
                                  className="p-1 rounded hover:bg-[#EFEFEF] disabled:opacity-30"
                                  title="往后移一页"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const ok = await confirm({
                                      title: `确认删除翻页书第 ${pIdx + 1} 页？`,
                                      description: '删除后该单页将从画册序列中移除（可在发布前或通过「恢复线上版」撤销）。',
                                      confirmLabel: '确认删除页码',
                                    });
                                    if (ok) {
                                      updateAt(idx, {
                                        pages: block.pages.filter((_, i) => i !== pIdx),
                                      });
                                    }
                                  }}
                                  className="p-1 rounded hover:bg-[#EFEFEF] text-[#737373] hover:text-red-600"
                                  title="删除此页"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>

                            <AdminImageField
                              label={pIdx === 0 ? '封面图片' : `第 ${pIdx + 1} 页图片`}
                              value={pageItem.src}
                              onChange={(src) => {
                                const nextPages = block.pages.map((p, i) =>
                                  i === pIdx ? { ...p, src } : p
                                );
                                updateAt(idx, { pages: nextPages });
                              }}
                              folder={folder}
                              uploadDir={uploadDir}
                            />
                            <input
                              type="text"
                              value={pageItem.label || ''}
                              onChange={(e) => {
                                const nextPages = block.pages.map((p, i) =>
                                  i === pIdx ? { ...p, label: e.target.value } : p
                                );
                                updateAt(idx, { pages: nextPages });
                              }}
                              placeholder={pIdx === 0 ? '页面备注（如：封面）' : `页码说明（可选）`}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-[#E5E5E5] bg-white text-xs focus:outline-none focus:border-[#111111]"
                            />
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          updateAt(idx, {
                            pages: [
                              ...(block.pages || []),
                              {
                                src: '',
                                label:
                                  (block.pages?.length || 0) === 0
                                    ? '封面 1P'
                                    : `${(block.pages?.length || 0) + 1}P`,
                              },
                            ],
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed border-[#D4D4D4] hover:border-[#111111] text-xs font-medium text-[#111111] bg-[#FAFAFA]"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>手动新增单页 ({(block.pages?.length || 0) + 1}P)</span>
                      </button>
                      <input
                        type="text"
                        value={block.caption || ''}
                        onChange={(e) => updateAt(idx, { caption: e.target.value })}
                        placeholder="画册底部补充说明（可选）"
                        className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-[#E5E5E5] text-xs focus:outline-none focus:border-[#111111]"
                      />
                    </div>
                  </div>
                )}

                {block.type === 'device_preview' && (
                  <div className="space-y-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs text-[#595959]">黑色设备外壳比例：</span>
                      <button
                        type="button"
                        onClick={() => updateAt(idx, { device: 'phone' })}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border transition-colors ${
                          block.device === 'phone'
                            ? 'bg-[#111111] text-white border-[#111111]'
                            : 'bg-white text-[#595959] border-[#E5E5E5] hover:border-[#111111]'
                        }`}
                      >
                        <Smartphone className="w-3.5 h-3.5" />
                        <span>手机黑色外壳 (长图竖滑)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => updateAt(idx, { device: 'desktop' })}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border transition-colors ${
                          block.device === 'desktop'
                            ? 'bg-[#111111] text-white border-[#111111]'
                            : 'bg-white text-[#595959] border-[#E5E5E5] hover:border-[#111111]'
                        }`}
                      >
                        <Monitor className="w-3.5 h-3.5" />
                        <span>电脑黑色外壳 (网页滚动)</span>
                      </button>
                    </div>

                    <AdminImageField
                      label={block.device === 'phone' ? '移动端 UI 长图' : '桌面端完整网页 / UI 长图'}
                      value={block.src}
                      onChange={(src) => updateAt(idx, { src })}
                      folder={folder}
                      uploadDir={uploadDir}
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        type="text"
                        value={block.title || ''}
                        onChange={(e) => updateAt(idx, { title: e.target.value })}
                        placeholder="展示模块标题（可选）"
                        className="px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs font-medium focus:outline-none focus:border-[#111111]"
                      />
                      <input
                        type="text"
                        value={block.screenLabel || ''}
                        onChange={(e) => updateAt(idx, { screenLabel: e.target.value })}
                        placeholder={
                          block.device === 'desktop' ? '顶部极简域名/标签（可选）' : '屏幕备注（可选）'
                        }
                        className="px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs font-mono focus:outline-none focus:border-[#111111]"
                      />
                      <input
                        type="text"
                        value={block.caption || ''}
                        onChange={(e) => updateAt(idx, { caption: e.target.value })}
                        placeholder="底部说明文案（可选）"
                        className="px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs focus:outline-none focus:border-[#111111]"
                      />
                    </div>

                    <div className="p-3 rounded-xl bg-[#FAFAFA] border border-[#EAEAEA] space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-[#595959]">
                          真实跳转体验链接（可选 · 留空则前台不显示按钮）
                        </span>
                        {block.linkUrl?.trim() &&
                          (block.linkUrl.trim().startsWith('https://') ||
                            block.linkUrl.trim().startsWith('http://') ||
                            block.linkUrl.trim().startsWith('/')) && (
                            <a
                              href={block.linkUrl.trim()}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#111111] hover:underline"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>测试打开</span>
                            </a>
                          )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <input
                          type="url"
                          value={block.linkUrl || ''}
                          onChange={(e) => updateAt(idx, { linkUrl: e.target.value })}
                          placeholder="https://... 或站内路径 /..."
                          className="sm:col-span-2 px-3 py-2 rounded-lg border border-[#E5E5E5] bg-white text-xs font-mono focus:outline-none focus:border-[#111111]"
                        />
                        <input
                          type="text"
                          value={block.linkLabel || ''}
                          onChange={(e) => updateAt(idx, { linkLabel: e.target.value })}
                          placeholder="按钮文案（默认：访问线上体验）"
                          className="px-3 py-2 rounded-lg border border-[#E5E5E5] bg-white text-xs focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {block.type === 'ppt_stage' && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-[#FAFAFA] border border-[#EAEAEA]">
                      <div className="flex items-center gap-2 text-xs text-[#595959]">
                        <Presentation className="w-4 h-4 text-[#111111] shrink-0" />
                        <span>
                          白板比例将默认按首张 PPT 图片尺寸自动适配，前台支持逐页点击翻页与全屏放映。
                        </span>
                      </div>
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111111] hover:bg-[#2B2B2B] text-white text-xs font-medium cursor-pointer shrink-0">
                        <Images className="w-3.5 h-3.5" />
                        <span>批量传 PPT 页面</span>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          disabled={batchUploading}
                          onChange={(e) => handleBatchPptSlides(idx, e)}
                          className="hidden"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        type="text"
                        value={block.title || ''}
                        onChange={(e) => updateAt(idx, { title: e.target.value })}
                        placeholder="PPT 演示标题（如：项目汇报方案）"
                        className="sm:col-span-2 px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs font-medium focus:outline-none focus:border-[#111111]"
                      />
                      <select
                        value={block.aspectRatio || 'auto'}
                        onChange={(e) =>
                          updateAt(idx, {
                            aspectRatio: e.target.value as 'auto' | '16/9' | '4/3',
                          })
                        }
                        className="px-3 py-2 rounded-lg border border-[#E5E5E5] bg-white text-xs focus:outline-none focus:border-[#111111]"
                      >
                        <option value="auto">画布比例：按 PPT 尺寸自适应</option>
                        <option value="16/9">16:9 宽屏演示</option>
                        <option value="4/3">4:3 标准演示</option>
                      </select>
                    </div>

                    {(block.slides || []).length > 0 && (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {(block.slides || []).map((slide, sIdx) => (
                          <div
                            key={`${block.id}-slide-${sIdx}`}
                            className="p-3 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[11px] font-semibold text-[#111111]">
                                Slide {String(sIdx + 1).padStart(2, '0')}
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={sIdx === 0}
                                  onClick={() => {
                                    const nextSlides = [...block.slides];
                                    [nextSlides[sIdx - 1], nextSlides[sIdx]] = [
                                      nextSlides[sIdx],
                                      nextSlides[sIdx - 1],
                                    ];
                                    updateAt(idx, { slides: nextSlides });
                                  }}
                                  className="p-1 rounded hover:bg-[#EFEFEF] disabled:opacity-30"
                                  title="往前移"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={sIdx === block.slides.length - 1}
                                  onClick={() => {
                                    const nextSlides = [...block.slides];
                                    [nextSlides[sIdx + 1], nextSlides[sIdx]] = [
                                      nextSlides[sIdx],
                                      nextSlides[sIdx + 1],
                                    ];
                                    updateAt(idx, { slides: nextSlides });
                                  }}
                                  className="p-1 rounded hover:bg-[#EFEFEF] disabled:opacity-30"
                                  title="往后移"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const ok = await confirm({
                                      title: `确认删除第 ${sIdx + 1} 页 PPT？`,
                                      description: '删除后该幻灯片将从白板演示序列中移除。',
                                      confirmLabel: '确认删除幻灯片',
                                    });
                                    if (ok) {
                                      updateAt(idx, {
                                        slides: block.slides.filter((_, i) => i !== sIdx),
                                      });
                                    }
                                  }}
                                  className="p-1 rounded hover:bg-[#EFEFEF] text-[#737373] hover:text-red-600"
                                  title="删除此页 PPT"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>

                            <AdminImageField
                              label={`第 ${sIdx + 1} 页画面`}
                              value={slide.src}
                              onChange={(src) => {
                                const nextSlides = block.slides.map((s, i) =>
                                  i === sIdx ? { ...s, src } : s
                                );
                                updateAt(idx, { slides: nextSlides });
                              }}
                              folder={folder}
                              uploadDir={uploadDir}
                            />
                            <input
                              type="text"
                              value={slide.caption || ''}
                              onChange={(e) => {
                                const nextSlides = block.slides.map((s, i) =>
                                  i === sIdx ? { ...s, caption: e.target.value } : s
                                );
                                updateAt(idx, { slides: nextSlides });
                              }}
                              placeholder="当前页备注（可选）"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-[#E5E5E5] bg-white text-xs focus:outline-none focus:border-[#111111]"
                            />
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          updateAt(idx, {
                            slides: [...(block.slides || []), { src: '', caption: '' }],
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed border-[#D4D4D4] hover:border-[#111111] text-xs font-medium text-[#111111] bg-[#FAFAFA]"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>手动新增一页 PPT</span>
                      </button>
                      <input
                        type="text"
                        value={block.caption || ''}
                        onChange={(e) => updateAt(idx, { caption: e.target.value })}
                        placeholder="白板底部整体说明（可选）"
                        className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-[#E5E5E5] text-xs focus:outline-none focus:border-[#111111]"
                      />
                    </div>
                  </div>
                )}

                {block.type === 'live_preview' && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-[#FAFAFA] border border-[#EAEAEA]">
                      <div className="flex items-center gap-2 text-xs text-[#595959]">
                        <Globe className="w-4 h-4 text-[#111111] shrink-0" />
                        <span>
                          填入线上可访问的真实网址（https://），前台将以拟真浏览器容器呈现，支持点击交互及网页端 / 手机端视口切换。
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                      <div className="sm:col-span-5">
                        <label className="block text-[11px] font-medium text-[#595959] mb-1">
                          模块标题（可选）
                        </label>
                        <input
                          type="text"
                          value={block.title || ''}
                          onChange={(e) => updateAt(idx, { title: e.target.value })}
                          placeholder="如：实时交互浏览专区"
                          className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs font-medium focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                      <div className="sm:col-span-7">
                        <label className="block text-[11px] font-medium text-[#595959] mb-1">
                          预览网址 URL（支持 https:// / http:// 或站内路径）
                        </label>
                        <input
                          type="url"
                          value={block.url || ''}
                          onChange={(e) => updateAt(idx, { url: e.target.value })}
                          placeholder="https://example.com"
                          className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs font-mono focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-[#595959] mb-1">
                          默认展示视口
                        </label>
                        <select
                          value={block.defaultMode || 'desktop'}
                          onChange={(e) =>
                            updateAt(idx, {
                              defaultMode: e.target.value as 'desktop' | 'phone',
                            })
                          }
                          className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] bg-white text-xs focus:outline-none focus:border-[#111111]"
                        >
                          <option value="desktop">网页端（桌面宽屏）</option>
                          <option value="phone">手机端（390px 拟真壳）</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#595959] mb-1">
                          桌面视口高度 (px)
                        </label>
                        <input
                          type="number"
                          min={360}
                          max={960}
                          step={20}
                          value={block.desktopHeight ?? 620}
                          onChange={(e) =>
                            updateAt(idx, {
                              desktopHeight: Number(e.target.value) || 620,
                            })
                          }
                          className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs font-mono focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                      <div className="flex flex-col justify-end gap-2 pb-1">
                        <label className="inline-flex items-center gap-2 text-xs text-[#111111] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={block.allowModeSwitch !== false}
                            onChange={(e) =>
                              updateAt(idx, { allowModeSwitch: e.target.checked })
                            }
                            className="rounded border-[#D4D4D4] text-[#111111] focus:ring-0"
                          />
                          <span>允许用户切换网页端 / 手机端</span>
                        </label>
                        <label className="inline-flex items-center gap-2 text-xs text-[#111111] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={block.showUrlBar !== false}
                            onChange={(e) =>
                              updateAt(idx, { showUrlBar: e.target.checked })
                            }
                            className="rounded border-[#D4D4D4] text-[#111111] focus:ring-0"
                          />
                          <span>顶部显示网址栏</span>
                        </label>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <input
                        type="text"
                        value={block.caption || ''}
                        onChange={(e) => updateAt(idx, { caption: e.target.value })}
                        placeholder="底部说明文案（可选）"
                        className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs focus:outline-none focus:border-[#111111]"
                      />
                      <p className="text-[11px] text-[#858585]">
                        提示：部分第三方网站设置了 X-Frame-Options / CSP 或内置 JS 防内嵌脚本（如检测被嵌入后自动清空页面导致突然白屏），属于目标站自身的安全限制，访客仍可点击右上角「新窗口」直接打开浏览。
                      </p>
                    </div>
                  </div>
                )}

                {block.type === 'links' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        value={block.kicker || ''}
                        onChange={(e) => updateAt(idx, { kicker: e.target.value })}
                        placeholder="眉标（如 REFERENCES · 参考与延伸）"
                        className="px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs font-mono focus:outline-none focus:border-[#111111]"
                      />
                      <input
                        type="text"
                        value={block.heading || ''}
                        onChange={(e) => updateAt(idx, { heading: e.target.value })}
                        placeholder="板块标题（如 参考来源与延伸阅读）"
                        className="sm:col-span-2 px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs font-medium focus:outline-none focus:border-[#111111]"
                      />
                    </div>
                    <div className="space-y-2.5">
                      {(block.items || []).map((item, itemIdx) => (
                        <div
                          key={`${block.id}-lnk-${itemIdx}`}
                          className="p-3 rounded-lg border border-[#EAEAEA] bg-[#FAFAFA] space-y-2"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                            <div className="sm:col-span-5 flex items-center gap-1.5">
                              <Link2 className="w-3.5 h-3.5 text-[#737373] shrink-0" />
                              <input
                                type="text"
                                value={item.label}
                                onChange={(e) => {
                                  const nextItems = [...(block.items || [])];
                                  nextItems[itemIdx] = { ...item, label: e.target.value };
                                  updateAt(idx, { items: nextItems });
                                }}
                                placeholder="链接显示文字"
                                className="w-full px-2.5 py-1.5 rounded-md border border-[#E5E5E5] bg-white text-xs focus:outline-none focus:border-[#111111]"
                              />
                            </div>
                            <input
                              type="url"
                              value={item.url}
                              onChange={(e) => {
                                const nextItems = [...(block.items || [])];
                                nextItems[itemIdx] = { ...item, url: e.target.value };
                                updateAt(idx, { items: nextItems });
                              }}
                              placeholder="https://..."
                              className="sm:col-span-4 px-2.5 py-1.5 rounded-md border border-[#E5E5E5] bg-white text-xs font-mono focus:outline-none focus:border-[#111111]"
                            />
                            <input
                              type="text"
                              value={item.source || ''}
                              onChange={(e) => {
                                const nextItems = [...(block.items || [])];
                                nextItems[itemIdx] = { ...item, source: e.target.value };
                                updateAt(idx, { items: nextItems });
                              }}
                              placeholder="来源 / 媒体名"
                              className="sm:col-span-2 px-2.5 py-1.5 rounded-md border border-[#E5E5E5] bg-white text-xs focus:outline-none focus:border-[#111111]"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const nextItems = (block.items || []).filter((_, i) => i !== itemIdx);
                                updateAt(idx, { items: nextItems });
                              }}
                              className="sm:col-span-1 inline-flex items-center justify-center p-1.5 rounded-md text-[#858585] hover:text-red-600 hover:bg-red-50 transition-colors"
                              title="删除链接"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <input
                            type="text"
                            value={item.note || ''}
                            onChange={(e) => {
                              const nextItems = [...(block.items || [])];
                              nextItems[itemIdx] = { ...item, note: e.target.value };
                              updateAt(idx, { items: nextItems });
                            }}
                            placeholder="一句话补充说明（可选）"
                            className="w-full px-2.5 py-1.5 rounded-md border border-[#E5E5E5] bg-white text-xs text-[#595959] focus:outline-none focus:border-[#111111]"
                          />
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          const nextItems = [
                            ...(block.items || []),
                            { label: '', url: 'https://', source: '', note: '' },
                          ];
                          updateAt(idx, { items: nextItems });
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed border-[#D4D4D4] text-xs text-[#595959] hover:text-[#111111] hover:border-[#111111] transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>添加一条链接</span>
                      </button>
                    </div>
                  </div>
                )}
                </>
                )}
                </div>

                {renderInsertDivider(idx + 1)}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
