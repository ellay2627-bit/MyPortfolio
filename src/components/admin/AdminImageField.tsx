import { useRef, useState } from 'react';
import { Image as ImageIcon, Loader2, Upload, X } from 'lucide-react';
import { resolveAssetSrc, usePendingAssetsMap } from '../../data/siteStore';
import { stageImageUpload } from '../../utils/pendingAssetDb';
import { useAdminConfirm } from './AdminConfirmDialog';

interface AdminImageFieldProps {
  label: string;
  hint?: string;
  value: string;
  onChange: (nextVal: string) => void;
  folder?: 'works' | 'ai' | 'site';
  aspect?: 'square' | '4x3' | 'video' | 'banner3x1';
  uploadDir?: string;
  compact?: boolean;
}

export function AdminImageField({
  label,
  hint,
  value,
  onChange,
  folder = 'works',
  aspect = 'video',
  uploadDir = 'public/images',
  compact = false,
}: AdminImageFieldProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const pendingAssets = usePendingAssetsMap();
  const confirm = useAdminConfirm();

  const resolvedPreview = resolveAssetSrc(value, pendingAssets);
  const isStagedUpload = Boolean(value && pendingAssets[value]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrMsg(null);
    setUploading(true);
    try {
      const asset = await stageImageUpload(file, folder, uploadDir);
      onChange(asset.publicPath);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : '读取图片失败');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleClear = async () => {
    const ok = await confirm({
      title: `确认清除「${label}」图片？`,
      description: '清除后当前模块的配图路径将被清空，可在需要时重新上传或从图片库选择。',
      confirmLabel: '确认清除',
    });
    if (ok) onChange('');
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-medium text-[#111111]">{label}</label>
        {isStagedUpload && (
          <span
            title={
              import.meta.env.DEV
                ? '原图已直接存入本地工作区 public/images 目录，同时已加入浏览器推送队列；后续无论是从工作区直接提交还是在右上角点「一键推送到 GitHub」都会同步上线。'
                : '原图已暂存在当前浏览器本地用于预览，尚未提交到 GitHub 仓库；点击右上角「一键推送到 GitHub」即可上传并正式上线。'
            }
            className="px-2 py-0.5 rounded bg-[#111111] text-white text-[10px] font-mono cursor-help"
          >
            {import.meta.env.DEV ? '已存本地目录 · 待推GitHub' : '待推送原图'}
          </span>
        )}
      </div>

      {hint && <p className="text-[11px] text-[#737373]">{hint}</p>}

      <div className={compact ? 'flex flex-col gap-2.5 items-stretch' : 'flex flex-col sm:flex-row gap-3 items-start'}>
        <div
          className={`shrink-0 rounded-xl border border-[#E5E5E5] bg-[#F4F4F4] overflow-hidden flex items-center justify-center ${
            compact
              ? 'w-full aspect-[16/10]'
              : aspect === 'square'
              ? 'w-24 h-24'
              : aspect === '4x3'
              ? 'w-32 aspect-[4/3]'
              : aspect === 'banner3x1'
              ? 'w-44 sm:w-48 aspect-[3/1]'
              : 'w-36 aspect-[16/10]'
          }`}
        >
          {resolvedPreview ? (
            <img
              src={resolvedPreview}
              alt={label}
              referrerPolicy="no-referrer"
              className={`w-full h-full ${compact ? 'object-contain' : 'object-cover'}`}
            />
          ) : (
            <ImageIcon className="w-5 h-5 text-[#A3A3A3]" />
          )}
        </div>

        <div className="flex-1 w-full space-y-2">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder="/images/works/... 或 /uploads/works/..."
              className="w-full px-3 py-2 rounded-lg border border-[#E5E5E5] bg-white text-xs font-mono text-[#111111] focus:outline-none focus:border-[#111111]"
            />
            {value && (
              <button
                type="button"
                onClick={handleClear}
                title="清空图片（推送时可自动清理无引用旧图）"
                className="p-2 rounded-lg border border-[#E5E5E5] hover:border-red-500 text-[#737373] hover:text-red-600 transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D4D4D4] hover:border-[#111111] bg-white text-xs font-medium text-[#111111] transition-colors disabled:opacity-50"
            >
              {uploading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              <span>{uploading ? '压缩并保存中...' : '选择图片存入仓库'}</span>
            </button>
            {!compact && (
              <span className="text-[11px] text-[#858585]">
                PNG/JPG 上传将自动转 WebP 瘦身（GIF/SVG 保留原格式）
              </span>
            )}
          </div>

          {errMsg && <p className="text-xs text-red-600">{errMsg}</p>}
        </div>
      </div>
    </div>
  );
}
