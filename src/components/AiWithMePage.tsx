import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion, useScroll, useSpring } from 'motion/react';
import { ArrowLeft, ArrowUpRight, Sparkles } from 'lucide-react';
import {
  getWorkCategoryList,
  resolveAssetSrc,
  usePendingAssetsMap,
  useSiteContent,
} from '../data/siteStore';
import { WorkEntry } from '../types/cms';
import { EditorialReveal } from './EditorialReveal';
import { FlipHoverText } from './Navbar';
import { RichContentBlocksView } from './RichContentBlocksView';
import { ImageViewerModal } from './ImageViewerModal';
import { SmartImage } from './SmartImage';

interface AiWithMePageProps {
  onBack: () => void;
  onSelectCase: (code: string) => void;
  initialScrollY?: number;
  onSaveScrollY?: (y: number) => void;
  previewMode?: boolean;
  portalMode?: boolean;
  skipEnterAnimation?: boolean;
}

/**
 * Standalone Editorial Special Page for `/ai-with-me` (`AI 与我`)
 * Reads live data from static/draft CMS store and supports rich media & embedded Bilibili video blocks.
 */
export function AiWithMePage({
  onBack,
  onSelectCase,
  initialScrollY = 0,
  onSaveScrollY,
  previewMode = false,
  portalMode = false,
  skipEnterAnimation = false,
}: AiWithMePageProps) {
  const { content } = useSiteContent();
  const pendingAssets = usePendingAssetsMap();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 260, damping: 32 });
  const prefersReduced = useReducedMotion();
  const [lightbox, setLightbox] = useState<{ src: string; alt?: string } | null>(null);
  const { detailPage, beats } = content.aiPhilosophy;
  const suppressSideEffects = previewMode || portalMode;
  const noEnterMotion = Boolean(prefersReduced || previewMode || portalMode || skipEnterAnimation);

  const featuredWorks = useMemo(() => {
    const codes = detailPage.featuredCases?.workCodes ?? [];
    return codes
      .map((code) => content.works.find((w) => w.code === code && w.published))
      .filter((w): w is WorkEntry => Boolean(w));
  }, [content.works, detailPage.featuredCases]);

  const hasOverviewCards =
    (detailPage.pillars && detailPage.pillars.length > 0) ||
    Boolean(
      detailPage.workflowContrast.beforeTitle ||
        detailPage.workflowContrast.beforeNote ||
        detailPage.workflowContrast.afterTitle ||
        detailPage.workflowContrast.afterNote
    );

  useLayoutEffect(() => {
    if (suppressSideEffects) return;
    const targetY = Math.max(0, initialScrollY);
    try {
      window.scrollTo({ top: targetY, behavior: 'instant' as ScrollBehavior });
    } catch {
      window.scrollTo(0, targetY);
    }
    const raf = requestAnimationFrame(() => {
      try {
        window.scrollTo({ top: targetY, behavior: 'instant' as ScrollBehavior });
      } catch {
        window.scrollTo(0, targetY);
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [initialScrollY, suppressSideEffects]);

  useEffect(() => {
    if (suppressSideEffects) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onBack, suppressSideEffects]);

  return (
    <motion.article
      initial={noEnterMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{
        duration: noEnterMotion ? 0.08 : 0.24,
        ease: [0.16, 1, 0.3, 1],
      }}
      className="min-h-screen bg-[#FCFCFC] text-[#111111] pb-24"
    >
      {!portalMode && (
        <motion.div
          aria-hidden="true"
          className="fixed top-0 left-0 right-0 h-[2px] bg-[#111111] origin-left z-50 pointer-events-none"
          style={{ scaleX }}
        />
      )}

      <header className="sticky top-0 z-40 bg-[#FCFCFC]/92 backdrop-blur-md border-b border-[#EAEAEA]">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-10 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="group inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[#111111] hover:text-[#595959] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 transition-transform duration-200 group-hover:-translate-x-0.5" />
            <FlipHoverText text="返回首页" />
          </button>

          <div className="flex items-center gap-2 text-xs font-mono text-[#737373]">
            <Sparkles className="w-3.5 h-3.5 text-[#737373]" />
            <span>{detailPage.indexLabel}</span>
          </div>
        </div>
      </header>

      <div className="max-w-[1200px] mx-auto px-5 sm:px-10 py-14 sm:py-20 space-y-20">
        {/* Hero Intro */}
        <section className="space-y-8">
          <EditorialReveal y={18} immediate={skipEnterAnimation} className="space-y-5">
            <span className="font-mono text-xs uppercase tracking-[0.2em] text-[#737373]">
              {detailPage.indexLabel}
            </span>
            <h1 className="text-[clamp(1.75rem,5.4vw,4.15rem)] font-semibold tracking-tight leading-[1.12] text-[#111111] text-balance max-w-5xl">
              {detailPage.title}
            </h1>
            <p className="text-base sm:text-xl leading-[1.75] text-[#595959] max-w-3xl">
              {detailPage.lead}
            </p>
          </EditorialReveal>

          {detailPage.meta.length > 0 && (
            <EditorialReveal
              y={14}
              delay={0.05}
              immediate={skipEnterAnimation}
              className="grid grid-cols-2 lg:grid-cols-4 gap-6 py-6 border-y border-[#E5E5E5] text-xs sm:text-sm"
            >
              {detailPage.meta.map((m, idx) => (
                <div key={`${m.label}-${idx}`}>
                  <div className="font-mono text-[11px] uppercase tracking-wider text-[#858585] mb-1">
                    {m.label}
                  </div>
                  <div className="font-medium text-[#111111]">{m.value}</div>
                </div>
              ))}
            </EditorialReveal>
          )}

          {/* Dark Monochrome Prologue & Chapter Index Stage */}
          <EditorialReveal y={18} immediate={skipEnterAnimation}>
            <div
              data-cursor-theme="dark"
              className="relative rounded-2xl bg-[#111111] text-[#FAFAFA] p-8 sm:p-12 overflow-hidden border border-[#111111]"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-20"
                style={{
                  backgroundImage: 'radial-gradient(#999999 1px, transparent 1px)',
                  backgroundSize: '22px 22px',
                }}
              />
              <div className="relative z-10 w-full space-y-6">
                <span className="font-mono text-xs text-[#A3A3A3] uppercase tracking-widest">
                  PROLOGUE · 三重核心自述
                </span>
                <div className="space-y-6 pt-1">
                  {beats.map((b) => (
                    <div key={b.id} className="space-y-1.5 border-t border-white/15 pt-4">
                      <div className="font-mono text-xs text-white/80">
                        {b.index} · {b.tag}
                      </div>
                      <p className="text-base sm:text-lg leading-relaxed text-white/92">
                        “{b.sentence}”
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </EditorialReveal>
        </section>

        {/* Executive Overview: Pillars & Workflow Contrast (hidden if cleared) */}
        {hasOverviewCards && (
          <div className="space-y-14">
            {detailPage.pillars && detailPage.pillars.length > 0 && (
              <section className="space-y-7">
                <EditorialReveal y={16}>
                  <p className="font-mono text-xs uppercase tracking-wider text-[#737373] mb-2">
                    CORE VIEWPOINTS · 核心想法
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#111111]">
                    会用工具只是起点，懂得判断和选择才是核心
                  </h2>
                </EditorialReveal>

                <div
                  className={`grid grid-cols-1 ${
                    detailPage.pillars.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'
                  } gap-6`}
                >
                  {detailPage.pillars.map((p, idx) => (
                    <EditorialReveal
                      key={`${p.step}-${idx}`}
                      y={16}
                      delay={idx * 0.05}
                      className="p-7 rounded-2xl bg-white border border-[#E5E5E5] space-y-4 flex flex-col justify-between"
                    >
                      <span className="font-serif italic text-2xl text-[#737373]">{p.step}</span>
                      <div className="space-y-2.5">
                        <h3 className="text-lg font-semibold text-[#111111]">{p.title}</h3>
                        <p className="text-sm leading-relaxed text-[#595959]">{p.description}</p>
                      </div>
                    </EditorialReveal>
                  ))}
                </div>
              </section>
            )}

            {(detailPage.workflowContrast.beforeTitle ||
              detailPage.workflowContrast.beforeNote ||
              detailPage.workflowContrast.afterTitle ||
              detailPage.workflowContrast.afterNote) && (
              <section className="space-y-5">
                <EditorialReveal y={14}>
                  <p className="font-mono text-xs uppercase tracking-wider text-[#737373]">
                    WORKFLOW · 日常工作方式的变化
                  </p>
                </EditorialReveal>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <EditorialReveal
                    y={16}
                    className="p-7 sm:p-8 rounded-2xl bg-[#F4F4F4] border border-[#E5E5E5] space-y-3"
                  >
                    <span className="font-mono text-xs text-[#858585] uppercase">BEFORE</span>
                    <h3 className="text-xl font-semibold text-[#111111]">
                      {detailPage.workflowContrast.beforeTitle}
                    </h3>
                    <p className="text-sm leading-relaxed text-[#595959]">
                      {detailPage.workflowContrast.beforeNote}
                    </p>
                  </EditorialReveal>
                  <EditorialReveal
                    y={16}
                    delay={0.05}
                    className="p-7 sm:p-8 rounded-2xl bg-white border border-[#111111]/35 space-y-3"
                  >
                    <span className="font-mono text-xs text-[#111111] uppercase">AFTER · AI NATIVE</span>
                    <h3 className="text-xl font-semibold text-[#111111]">
                      {detailPage.workflowContrast.afterTitle}
                    </h3>
                    <p className="text-sm leading-relaxed text-[#111111]">
                      {detailPage.workflowContrast.afterNote}
                    </p>
                  </EditorialReveal>
                </div>
              </section>
            )}
          </div>
        )}

        {/* Main Long-Form Editorial Essay Body */}
        {detailPage.contentBlocks && detailPage.contentBlocks.length > 0 && (
          <section className="pt-8 border-t border-[#E5E5E5] space-y-10">
            <EditorialReveal y={14}>
              <div className="font-mono text-xs uppercase tracking-[0.16em] text-[#737373]">
                ESSAY & FIELD NOTES · 专题正文
              </div>
            </EditorialReveal>

            <RichContentBlocksView
              blocks={detailPage.contentBlocks}
              onOpenLightbox={(src, alt) => setLightbox({ src, alt })}
              variant="essay"
            />
          </section>
        )}

        {/* Featured Cases (典型案例精选) */}
        {featuredWorks.length > 0 && (
          <section className="space-y-8 pt-4">
            <EditorialReveal y={16}>
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                  <p className="font-mono text-xs uppercase tracking-wider text-[#737373] mb-2">
                    03 · 典型案例精选 / REPRESENTATIVE CASES
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#111111]">
                    {detailPage.featuredCases?.title || '典型案例：AI 在商业实战中的落地探索'}
                  </h2>
                  <p className="mt-2 text-sm sm:text-base text-[#595959] max-w-2xl">
                    {detailPage.featuredCases?.subtitle ||
                      '精选作品集中深度融合 AI 工作流、大模型交互与全链路设计的代表性项目，点击即可深入查阅完整复盘。'}
                  </p>
                </div>
                <span className="font-mono text-xs text-[#858585] shrink-0">
                  已选 {featuredWorks.length} 个典型案例
                </span>
              </div>
            </EditorialReveal>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {featuredWorks.map((work, idx) => {
                const coverUrl = resolveAssetSrc(
                  work.coverSquare || work.coverBanner,
                  pendingAssets
                );
                return (
                  <EditorialReveal
                    key={work.id}
                    y={20}
                    delay={idx * 0.05}
                    className="h-full"
                  >
                    <button
                      type="button"
                      data-cursor="view"
                      onClick={() => {
                        onSaveScrollY?.(window.scrollY);
                        onSelectCase(work.code);
                      }}
                      className="group flex flex-col h-full w-full text-left bg-white rounded-2xl border border-[#E5E5E5] hover:border-[#111111] overflow-hidden transition-all duration-300 hover:shadow-[0_16px_36px_-12px_rgba(0,0,0,0.12)] cursor-pointer"
                    >
                      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#EDEDED]">
                        <SmartImage
                          src={coverUrl}
                          alt={work.title}
                          referrerPolicy="no-referrer"
                          wrapperClassName="w-full h-full"
                          className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105"
                        />
                        <div
                          aria-hidden="true"
                          className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                        />
                      </div>

                      <div className="p-5 flex flex-col justify-between flex-1 gap-3">
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-2 text-xs font-mono text-[#737373]">
                            <span>{work.year}</span>
                            <span>·</span>
                            <span className="truncate">{getWorkCategoryList(work).join(' / ')}</span>
                          </div>
                          <h3 className="text-base sm:text-lg font-semibold tracking-tight text-[#111111] group-hover:text-[#000000] line-clamp-1">
                            {work.title}
                          </h3>
                          {work.summary && (
                            <p className="text-xs sm:text-sm text-[#595959] leading-relaxed line-clamp-2">
                              {work.summary}
                            </p>
                          )}
                          {work.capabilities && work.capabilities.length > 0 && (
                            <div className="pt-1 flex flex-wrap gap-1.5">
                              {work.capabilities.slice(0, 3).map((cap) => (
                                <span
                                  key={cap}
                                  className="px-2 py-0.5 rounded bg-[#F5F5F5] text-[10px] text-[#595959]"
                                >
                                  {cap}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="pt-2 flex items-center justify-between text-xs font-medium text-[#111111] border-t border-[#F0F0F0]">
                          <span>查看案例复盘</span>
                          <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                        </div>
                      </div>
                    </button>
                  </EditorialReveal>
                );
              })}
            </div>
          </section>
        )}
      </div>

      <ImageViewerModal
        src={lightbox?.src || null}
        alt={lightbox?.alt}
        onClose={() => setLightbox(null)}
      />
    </motion.article>
  );
}
