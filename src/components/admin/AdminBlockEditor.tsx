import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Images,
  Loader2,
  Monitor,
  Plus,
  Presentation,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { RichContentBlock } from '../../types/cms';
import { parseVideoSource } from '../../utils/media';
import { stageImageUpload } from '../../utils/pendingAssetDb';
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
  image_pair: '双图并排',
  before_after: '前后对比滑杆',
  media_text: '图文混排',
  flipbook: '真实翻页书本',
  device_preview: '设备长图展示壳',
  ppt_stage: '白板 PPT 放映',
  video: 'B站 / 视频',
  quote: '引用金句',
};

function makeId() {
  return `blk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function AdminBlockEditor({
  blocks,
  onChange,
  folder = 'works',
  uploadDir = 'public/images',
}: AdminBlockEditorProps) {
  const batchInputRef = useRef<HTMLInputElement | null>(null);
  const [batchUploading, setBatchUploading] = useState(false);
  const confirm = useAdminConfirm();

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
      onChange([...blocks, ...createdBlocks]);
    } finally {
      setBatchUploading(false);
      if (batchInputRef.current) batchInputRef.current.value = '';
    }
  };

  const addBlock = (type: RichContentBlock['type']) => {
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
      case 'image_pair':
        created = {
          id: makeId(),
          type: 'image_pair',
          leftSrc: '',
          leftCaption: '',
          rightSrc: '',
          rightCaption: '',
        };
        break;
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
        created = { id: makeId(), type: 'quote', text: '', source: '' };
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
    }
    onChange([...blocks, created]);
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
    const next = [...blocks];
    [next[idx], next[target]] = [next[target], next[idx]];
    onChange(next);
  };

  const removeAt = async (idx: number) => {
    const target = blocks[idx];
    const ok = await confirm({
      title: `确认删除第 #${idx + 1} 块「${BLOCK_TYPE_LABELS[target.type]}」？`,
      description: '删除后该板块内的文字、图片或配置内容将一并移除，若误删可通过右上角「恢复线上版」或未保存前撤回。',
      confirmLabel: '确认删除板块',
    });
    if (ok) {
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
        <button
          type="button"
          disabled={batchUploading}
          onClick={() => batchInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111111] hover:bg-[#2E2E2E] text-white text-xs font-medium transition-colors disabled:opacity-50 ml-auto"
        >
          {batchUploading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Images className="w-3.5 h-3.5" />
          )}
          <span>{batchUploading ? '批量读取中...' : '批量传图'}</span>
        </button>
      </div>

      {blocks.length === 0 ? (
        <div className="py-10 px-4 rounded-xl border border-dashed border-[#D4D4D4] text-center text-xs text-[#737373]">
          暂未添加自定义图文/视频积木。上方任意点击即可插入图文混排、双图对比或 Bilibili 视频块。
        </div>
      ) : (
        <div className="space-y-4">
          {blocks.map((block, idx) => {
            const parsedVideo = block.type === 'video' ? parseVideoSource(block.url) : null;
            return (
              <div
                key={block.id}
                className="p-4 rounded-xl border border-[#E5E5E5] bg-white space-y-3"
              >
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#F0F0F0]">
                  <span className="font-mono text-[11px] font-medium text-[#595959]">
                    #{idx + 1} · {BLOCK_TYPE_LABELS[block.type]}
                  </span>
                  <div className="flex items-center gap-1">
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
                      className="p-1.5 rounded hover:bg-[#F4F4F4] text-[#737373] hover:text-[#111111]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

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
                  <textarea
                    rows={4}
                    value={block.text}
                    onChange={(e) => updateAt(idx, { text: e.target.value })}
                    placeholder="输入正文段落内容（支持换行）..."
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-sm leading-relaxed focus:outline-none focus:border-[#111111]"
                  />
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

                {block.type === 'image_pair' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <AdminImageField
                        label="左侧图片"
                        value={block.leftSrc}
                        onChange={(leftSrc) => updateAt(idx, { leftSrc })}
                        folder={folder}
                        uploadDir={uploadDir}
                      />
                      <input
                        type="text"
                        value={block.leftCaption || ''}
                        onChange={(e) => updateAt(idx, { leftCaption: e.target.value })}
                        placeholder="左侧图注（可选）"
                        className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs focus:outline-none focus:border-[#111111]"
                      />
                    </div>
                    <div className="space-y-2">
                      <AdminImageField
                        label="右侧图片"
                        value={block.rightSrc}
                        onChange={(rightSrc) => updateAt(idx, { rightSrc })}
                        folder={folder}
                        uploadDir={uploadDir}
                      />
                      <input
                        type="text"
                        value={block.rightCaption || ''}
                        onChange={(e) => updateAt(idx, { rightCaption: e.target.value })}
                        placeholder="右侧图注（可选）"
                        className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs focus:outline-none focus:border-[#111111]"
                      />
                    </div>
                  </div>
                )}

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
                    <input
                      type="text"
                      value={block.source || ''}
                      onChange={(e) => updateAt(idx, { source: e.target.value })}
                      placeholder="出处（可选）"
                      className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs focus:outline-none focus:border-[#111111]"
                    />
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
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
