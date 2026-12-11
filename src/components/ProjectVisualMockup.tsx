import { useState } from 'react';
import { Layers } from 'lucide-react';
import { resolveAssetSrc, usePendingAssetsMap } from '../data/siteStore';
import { SmartImage } from './SmartImage';

interface ProjectVisualMockupProps {
  slug: string;
  mode?: 'preview' | 'hero' | 'rejected' | 'final';
  coverImage?: string;
  coverAlt?: string;
  indexLabel?: string;
  titleLabel?: string;
  grayscaleOnRest?: boolean;
}

export function ProjectVisualMockup({
  slug,
  mode = 'preview',
  coverImage,
  coverAlt,
  indexLabel,
  titleLabel,
  grayscaleOnRest = false,
}: ProjectVisualMockupProps) {
  const pendingAssets = usePendingAssetsMap();
  const resolvedCover = resolveAssetSrc(coverImage, pendingAssets);

  if (mode === 'rejected') {
    return (
      <div className="w-full h-full bg-[#EEEEEE] text-[#595959] p-4 sm:p-6 flex flex-col justify-between select-none">
        <div className="flex items-center justify-between text-[11px] font-mono border-b border-[#D4D4D4] pb-2">
          <span>V1 · 早期被否方案</span>
          <span>信息过载 / 路径冗长</span>
        </div>

        {slug === 'ai-assistant' && (
          <div className="my-auto space-y-2.5">
            <div className="flex gap-1.5 flex-wrap">
              {['提示词库', '历史会话', '角色切换', '参数调节', '插件市场'].map((t) => (
                <span key={t} className="px-2 py-1 text-[10px] bg-white border border-[#D4D4D4] rounded">
                  {t}
                </span>
              ))}
            </div>
            <div className="bg-white border border-[#D4D4D4] rounded p-3 space-y-2">
              <div className="h-2.5 w-3/4 bg-[#D4D4D4] rounded" />
              <div className="h-2.5 w-full bg-[#E5E5E5] rounded" />
              <div className="h-2.5 w-5/6 bg-[#E5E5E5] rounded" />
            </div>
            <div className="h-7 bg-white border border-[#D4D4D4] rounded flex items-center px-2.5 text-[10px]">
              请输入完整教案提示词...（空白门槛高）
            </div>
          </div>
        )}

        {slug === 'reading-platform' && (
          <div className="my-auto grid grid-cols-4 gap-2">
            <div className="col-span-4 h-8 bg-[#D4D4D4] rounded flex items-center px-3 text-[10px]">
              多级弹窗 Banner · 运营活动叠压
            </div>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <div
                key={n}
                className="h-12 bg-white border border-[#D4D4D4] rounded p-1.5 flex flex-col justify-between"
              >
                <div className="h-2 w-3/4 bg-[#CCCCCC] rounded" />
                <div className="h-1.5 w-1/2 bg-[#E5E5E5] rounded" />
              </div>
            ))}
          </div>
        )}

        {slug === 'data-viz' && (
          <div className="my-auto bg-[#1A1A1A] text-[#A3A3A3] rounded-lg p-3 space-y-2">
            <div className="flex items-center justify-between text-[10px] font-mono">
              <span>V1 高对比密闭大屏（高视觉噪音）</span>
              <span className="text-white">10+ 冲突层级</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="h-14 rounded border border-white/40 bg-white/10" />
              <div className="h-14 rounded border border-dashed border-white/35 bg-white/5" />
              <div className="h-14 rounded border border-white/25 bg-white/15" />
            </div>
          </div>
        )}

        {slug === 'teaching-tool' && (
          <div className="my-auto space-y-2">
            <div className="grid grid-cols-8 gap-1 bg-white p-1.5 border border-[#D4D4D4] rounded">
              {Array.from({ length: 16 }).map((_, i) => (
                <div key={i} className="h-4 bg-[#E5E5E5] rounded-sm" />
              ))}
            </div>
            <div className="h-24 bg-white border border-[#D4D4D4] rounded flex items-center justify-center text-[11px]">
              工具栏占屏 28% · 易误触
            </div>
          </div>
        )}

        {!['ai-assistant', 'reading-platform', 'data-viz', 'teaching-tool'].includes(slug) && (
          <div className="my-auto space-y-2">
            <div className="h-8 bg-white border border-[#D4D4D4] rounded px-3 flex items-center text-[10px]">
              旧版结构：层级冗余 · 视觉重心分散
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="h-16 bg-white border border-[#D4D4D4] rounded" />
              <div className="h-16 bg-white border border-[#D4D4D4] rounded" />
              <div className="h-16 bg-white border border-[#D4D4D4] rounded" />
            </div>
          </div>
        )}

        <div className="text-[10px] text-[#737373]">拖动滑杆对比右侧终稿方案</div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full bg-[#EDEDED] overflow-hidden select-none">
      {resolvedCover ? (
        <SmartImage
          src={resolvedCover}
          alt={coverAlt || titleLabel || slug}
          referrerPolicy="no-referrer"
          loading={mode === 'hero' ? 'eager' : 'lazy'}
          fetchPriority={mode === 'hero' ? 'high' : undefined}
          wrapperClassName="w-full h-full"
          className={`w-full h-full object-cover transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            grayscaleOnRest ? 'grayscale-[35%] group-hover:grayscale-0 group-hover:scale-[1.04]' : ''
          }`}
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center p-6 bg-gradient-to-br from-[#EAEAEA] to-[#DCDCDC] text-[#595959]">
          <Layers className="w-7 h-7 mb-2 text-[#111111]" />
          <span className="text-xs font-medium">{titleLabel || slug}</span>
        </div>
      )}

      {mode === 'preview' && (indexLabel || titleLabel) && (
        <>
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent pointer-events-none"
          />
          <div className="absolute bottom-3 left-3.5 right-3.5 flex items-baseline justify-between gap-2 text-white pointer-events-none">
            <span className="text-xs font-medium tracking-tight truncate">{titleLabel}</span>
            {indexLabel && (
              <span className="font-serif italic text-base text-white/85 shrink-0">
                {indexLabel}
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
}
