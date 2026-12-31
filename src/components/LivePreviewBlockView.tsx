import { useEffect, useMemo, useState } from 'react';
import {
  ExternalLink,
  Globe,
  Loader2,
  Lock,
  Monitor,
  RotateCw,
  Smartphone,
} from 'lucide-react';

interface LivePreviewBlockViewProps {
  title?: string;
  caption?: string;
  url: string;
  defaultMode?: 'desktop' | 'phone';
  allowModeSwitch?: boolean;
  showUrlBar?: boolean;
  desktopHeight?: number;
}

function sanitizePreviewUrl(raw: string): {
  safeUrl: string;
  isHttps: boolean;
  displayLabel: string;
} | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('/')) {
    return {
      safeUrl: trimmed,
      isHttps: true,
      displayLabel: trimmed,
    };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    const label = `${parsed.hostname}${parsed.pathname === '/' ? '' : parsed.pathname}${parsed.search}`;
    return {
      safeUrl: parsed.toString(),
      isHttps: parsed.protocol === 'https:',
      displayLabel: label,
    };
  } catch {
    return null;
  }
}

export function LivePreviewBlockView({
  title,
  caption,
  url,
  defaultMode = 'desktop',
  allowModeSwitch = true,
  showUrlBar = true,
  desktopHeight = 620,
}: LivePreviewBlockViewProps) {
  const [mode, setMode] = useState<'desktop' | 'phone'>(defaultMode);
  const [reloadKey, setReloadKey] = useState(0);
  const [isLoaded, setIsLoaded] = useState(false);

  const sanitized = useMemo(() => sanitizePreviewUrl(url), [url]);
  const clampedHeight = Math.max(360, Math.min(960, Number(desktopHeight) || 620));

  useEffect(() => {
    setMode(defaultMode);
  }, [defaultMode]);

  useEffect(() => {
    setIsLoaded(false);
    if (!sanitized) return;
    const timer = window.setTimeout(() => {
      setIsLoaded(true);
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [sanitized, reloadKey]);

  const handleReload = () => {
    setIsLoaded(false);
    setReloadKey((k) => k + 1);
  };

  if (!sanitized) {
    return (
      <div className="rounded-2xl border border-dashed border-[#D4D4D4] bg-[#F4F4F4] py-14 px-6 text-center text-xs text-[#737373]">
        暂未配置有效的网页预览地址（请使用 https:// 或 http:// 开头）。
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      {title && (
        <h3 className="text-lg sm:text-xl font-semibold tracking-tight text-[#111111]">
          {title}
        </h3>
      )}

      <div className="rounded-2xl border border-[#E5E5E5] bg-[#F4F4F4] overflow-hidden shadow-[0_12px_36px_-18px_rgba(0,0,0,0.12)]">
        {/* Browser Chrome Header */}
        <div className="bg-white border-b border-[#E5E5E5] px-3.5 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="hidden sm:flex items-center gap-1.5 shrink-0" aria-hidden="true">
              <span className="w-2.5 h-2.5 rounded-full bg-[#D4D4D4]" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#D4D4D4]" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#D4D4D4]" />
            </div>

            {showUrlBar ? (
              <div className="flex items-center gap-2 px-3 py-1 rounded-lg bg-[#F5F5F5] border border-[#EAEAEA] min-w-0 flex-1 max-w-md">
                {sanitized.isHttps ? (
                  <Lock className="w-3 h-3 text-[#737373] shrink-0" />
                ) : (
                  <Globe className="w-3 h-3 text-[#737373] shrink-0" />
                )}
                <span className="font-mono text-[11px] text-[#595959] truncate">
                  {sanitized.displayLabel}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-[11px] font-mono text-[#737373]">
                <Globe className="w-3.5 h-3.5 shrink-0" />
                <span>实时交互浏览</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {allowModeSwitch && (
              <div
                className="inline-flex items-center p-0.5 rounded-lg bg-[#F2F2F2] border border-[#E5E5E5]"
                role="tablist"
                aria-label="切换预览视口"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'desktop'}
                  onClick={() => setMode('desktop')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                    mode === 'desktop'
                      ? 'bg-white text-[#111111] shadow-xs'
                      : 'text-[#666666] hover:text-[#111111]'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                  <span>网页端</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'phone'}
                  onClick={() => setMode('phone')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                    mode === 'phone'
                      ? 'bg-white text-[#111111] shadow-xs'
                      : 'text-[#666666] hover:text-[#111111]'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>手机端</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleReload}
              title="重新加载"
              aria-label="重新加载预览"
              className="p-1.5 rounded-lg border border-[#E5E5E5] bg-white hover:border-[#111111] text-[#595959] hover:text-[#111111] transition-colors cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>

            <a
              href={sanitized.safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="在新窗口打开"
              aria-label="在新窗口打开"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E5E5E5] bg-white hover:border-[#111111] text-[11px] font-medium text-[#111111] transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">新窗口</span>
            </a>
          </div>
        </div>

        {/* Viewport Stage — keep a single iframe node mounted so mode switching never reloads or flashes white */}
        <div
          className={
            mode === 'desktop'
              ? 'w-full bg-white transition-colors duration-300'
              : 'w-full px-4 py-8 sm:py-10 flex justify-center bg-[#F4F4F4] transition-colors duration-300'
          }
        >
          <div
            className={
              mode === 'desktop'
                ? 'w-full transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]'
                : 'w-[min(100%,390px)] rounded-[40px] bg-[#141414] p-[10px] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.35)] ring-1 ring-black/10 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]'
            }
          >
            <div
              className={
                mode === 'desktop'
                  ? 'relative w-full overflow-hidden bg-white flex flex-col'
                  : 'relative w-full h-[min(74vh,700px)] min-h-[500px] rounded-[30px] overflow-hidden bg-white flex flex-col'
              }
              style={
                mode === 'desktop'
                  ? { height: `min(72vh, ${clampedHeight}px)`, minHeight: 360 }
                  : undefined
              }
            >
              {/* Dynamic Island notch (kept mounted & hidden in desktop mode to prevent iframe remount) */}
              <div
                aria-hidden="true"
                className={
                  mode === 'phone'
                    ? 'bg-white pt-2.5 pb-1.5 flex items-center justify-center shrink-0 border-b border-[#F2F2F2]'
                    : 'hidden'
                }
              >
                <div className="w-20 h-4 rounded-full bg-[#141414]" />
              </div>

              <div className="relative flex-1 w-full bg-white">
                {!isLoaded && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#FAFAFA] text-[#737373] pointer-events-none z-10">
                    <Loader2 className="w-5 h-5 animate-spin text-[#595959]" />
                    <span className="text-xs">
                      {mode === 'phone' ? '正在加载移动视图...' : '正在加载实时页面...'}
                    </span>
                  </div>
                )}
                <iframe
                  key={`${sanitized.safeUrl}-${reloadKey}`}
                  src={sanitized.safeUrl}
                  title={title || '实时网页预览'}
                  loading="lazy"
                  onLoad={() => setIsLoaded(true)}
                  sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads"
                  referrerPolicy="no-referrer-when-downgrade"
                  className="w-full h-full border-0 bg-white"
                />
              </div>

              {/* Home indicator (kept mounted & hidden in desktop mode to prevent iframe remount) */}
              <div
                aria-hidden="true"
                className={
                  mode === 'phone'
                    ? 'bg-white py-2 flex items-center justify-center shrink-0 border-t border-[#F2F2F2]'
                    : 'hidden'
                }
              >
                <div className="w-24 h-1 rounded-full bg-[#D4D4D4]" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#737373] px-0.5">
        <span>
          {caption ||
            '可直接点击页面内部交互；若目标站点禁止内嵌或出现突然白屏（防嵌入脚本清空页面），请点击右上角「新窗口」查看。'}
        </span>
        <span className="font-mono text-[11px] text-[#858585]">
          {mode === 'desktop' ? 'Desktop Viewport' : 'Mobile 390px'}
        </span>
      </div>
    </div>
  );
}
