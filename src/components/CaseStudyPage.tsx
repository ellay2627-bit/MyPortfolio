import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion, useReducedMotion, useScroll, useSpring } from 'motion/react';
import { ArrowLeft, ArrowRight, Check, ExternalLink, Link2, MoveHorizontal } from 'lucide-react';
import { getWorkCategoryList, resolveAssetSrc, usePendingAssetsMap } from '../data/siteStore';
import { WorkEntry } from '../types/cms';
import { parseVideoSource } from '../utils/media';
import { ProjectVisualMockup } from './ProjectVisualMockup';
import { EditorialReveal } from './EditorialReveal';
import {
  InteractiveBeforeAfterSlider,
  RichContentBlocksView,
  VideoPlayerBox,
} from './RichContentBlocksView';
import { ImageViewerModal } from './ImageViewerModal';
import { FlipHoverText } from './Navbar';

interface CaseStudyPageProps {
  work: WorkEntry;
  workList: WorkEntry[];
  backLabel?: string;
  onBack: () => void;
  onSelectCase: (code: string) => void;
}

function RejectedVsFinalSlider({ work }: { work: WorkEntry }) {
  const [split, setSplit] = useState(52);
  const pendingAssets = usePendingAssetsMap();

  useEffect(() => {
    setSplit(52);
  }, [work.id]);

  const { rejectedTitle, rejectedReason, finalTitle, finalReason, beforeImage, afterImage } =
    work.designProcess.rejectedComparison;

  const resolvedBefore = resolveAssetSrc(beforeImage, pendingAssets);
  const resolvedAfter = resolveAssetSrc(afterImage, pendingAssets);
  const hasCustomImages = Boolean(resolvedBefore || resolvedAfter);

  return (
    <div className="space-y-4">
      {hasCustomImages ? (
        <InteractiveBeforeAfterSlider
          beforeSrc={resolvedBefore}
          afterSrc={resolvedAfter}
          beforeLabel={rejectedTitle || '改版前方案'}
          afterLabel={finalTitle || '改版后方案'}
          aspectRatio="auto"
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#595959]">
            <span>方案推演对比</span>
            <span className="font-mono tabular-nums text-[#737373]">{split}% 对比视图</span>
          </div>

          <div className="relative w-full aspect-[16/9] min-h-[260px] max-h-[680px] rounded-xl overflow-hidden border border-[#E5E5E5] bg-[#EDEDED] select-none">
            <div className="absolute inset-0">
              <ProjectVisualMockup slug={work.visualSlug ?? work.code} mode="rejected" />
            </div>

            <div
              className="absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
            >
              <ProjectVisualMockup
                slug={work.visualSlug ?? work.code}
                mode="hero"
                coverImage={work.coverBanner || work.coverSquare}
                coverAlt={work.coverAlt}
              />
            </div>

            <div
              aria-hidden="true"
              className="absolute top-0 bottom-0 w-[2px] bg-[#111111] pointer-events-none"
              style={{ left: `${split}%` }}
            >
              <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white text-[#111111] border border-[#E5E5E5] shadow-md flex items-center justify-center">
                <MoveHorizontal className="w-4 h-4 text-[#111111]" />
              </div>
            </div>

            <input
              type="range"
              min={6}
              max={94}
              value={split}
              onChange={(e) => setSplit(Number(e.target.value))}
              aria-label="拖动对比前后方案"
              className="absolute inset-0 w-full h-full opacity-0 z-20 cursor-ew-resize"
            />
          </div>
        </>
      )}

      {(rejectedTitle || finalTitle) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <div className="p-4 rounded-xl bg-[#F7F7F7] border border-[#E5E5E5]">
            <p className="text-xs font-semibold text-[#595959]">{rejectedTitle || '改版前方案'}</p>
            {rejectedReason && (
              <p className="mt-1.5 text-xs leading-relaxed text-[#595959]">{rejectedReason}</p>
            )}
          </div>
          <div className="p-4 rounded-xl bg-white border border-[#111111]/35">
            <p className="text-xs font-semibold text-[#111111]">{finalTitle || '改版后方案'}</p>
            {finalReason && (
              <p className="mt-1.5 text-xs leading-relaxed text-[#595959]">{finalReason}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function CaseStudyPage({
  work,
  workList,
  backLabel = '返回首页',
  onBack,
  onSelectCase,
}: CaseStudyPageProps) {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const prefersReduced = useReducedMotion();
  const [linkCopied, setLinkCopied] = useState(false);
  const [lightbox, setLightbox] = useState<{ src: string; alt?: string } | null>(null);

  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 260, damping: 32 });

  useLayoutEffect(() => {
    try {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    } catch {
      window.scrollTo(0, 0);
    }
  }, [work.id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightbox || document.querySelector('[data-fullscreen-overlay="true"]')) {
          return;
        }
        onBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onBack, lightbox]);

  const activeList = workList.length > 0 ? workList : [work];
  const currentIdx = Math.max(
    0,
    activeList.findIndex((c) => c.id === work.id || c.code === work.code)
  );
  const nextWork = activeList[(currentIdx + 1) % activeList.length];
  const parsedPrimaryVideo = parseVideoSource(work.bilibiliUrl);
  const hasRichBlocks = work.contentBlocks && work.contentBlocks.length > 0;

  const handleCopyShareLink = async () => {
    const shareUrl = `${window.location.origin}/work/${work.code}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // fallback
    }
    setLinkCopied(true);
    window.setTimeout(() => setLinkCopied(false), 1800);
  };

  return (
    <motion.article
      ref={pageRef}
      key={work.id}
      initial={
        prefersReduced
          ? { opacity: 0 }
          : {
              opacity: 0,
              clipPath: 'polygon(0 6%, 100% 0%, 100% 100%, 0% 100%)',
              y: 42,
              scale: 0.985,
            }
      }
      animate={{
        opacity: 1,
        clipPath: 'polygon(0 0%, 100% 0%, 100% 100%, 0% 100%)',
        y: 0,
        scale: 1,
      }}
      exit={
        prefersReduced
          ? { opacity: 0 }
          : { opacity: 0, clipPath: 'polygon(0 0%, 100% 6%, 100% 100%, 0% 100%)', y: 16 }
      }
      transition={{
        duration: prefersReduced ? 0.2 : 0.44,
        delay: 0,
        ease: [0.16, 1, 0.3, 1],
      }}
      className="min-h-screen bg-[#FCFCFC] text-[#111111]"
    >
      <motion.div
        aria-hidden="true"
        className="fixed top-0 left-0 right-0 h-[2px] bg-[#111111] origin-left z-50 pointer-events-none"
        style={{ scaleX }}
      />

      {/* Sticky Case Header */}
      <header className="sticky top-0 z-40 bg-[#FCFCFC]/92 backdrop-blur-md border-b border-[#EAEAEA]">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-10 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="group inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[#111111] hover:text-[#595959] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 transition-transform duration-200 group-hover:-translate-x-0.5" />
            <FlipHoverText text={backLabel} />
          </button>

          <div className="font-mono text-xs text-[#595959] truncate">
            {work.title}
          </div>

          <button
            type="button"
            onClick={handleCopyShareLink}
            className="group inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#E5E5E5] bg-white hover:border-[#111111] text-[11px] font-medium text-[#111111] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {linkCopied ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
            <FlipHoverText text={linkCopied ? '已复制' : '复制'} />
          </button>
        </div>
      </header>

      {/* Section 1: Full-Bleed Hero Cover */}
      <div className="max-w-[1200px] mx-auto px-5 sm:px-10 pt-6 sm:pt-10">
        <EditorialReveal y={34}>
          <div className="relative w-full aspect-[3/1] rounded-2xl overflow-hidden border border-[#E5E5E5] bg-[#EDEDED]">
            <ProjectVisualMockup
              slug={work.visualSlug ?? work.code}
              mode="hero"
              coverImage={work.coverBanner || work.coverSquare}
              coverAlt={work.coverAlt}
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent pointer-events-none"
            />
            <div className="absolute bottom-5 left-6 right-6 flex items-end justify-end text-white pointer-events-none">
              <span className="font-mono text-[11px] tracking-widest uppercase opacity-85">
                {work.roleTag} · {work.year}
              </span>
            </div>
          </div>
        </EditorialReveal>
      </div>

      {/* Section 2: Title, One-Line Conclusion & 6-Item Meta Table */}
      <section className="max-w-[1200px] mx-auto px-5 sm:px-10 pt-12 pb-16 border-b border-[#E5E5E5]">
        <EditorialReveal y={36} className="w-full">
          <h1 className="text-[clamp(1.75rem,7.6vw,5.25rem)] font-semibold tracking-tight leading-[1.08] text-[#111111] text-balance">
            {work.title}
          </h1>
          <p className="mt-5 text-base sm:text-xl leading-relaxed text-[#595959]">
            {work.summary}
          </p>
          {(getWorkCategoryList(work).length > 0 || (work.capabilities && work.capabilities.length > 0)) && (
            <div className="mt-6 flex flex-wrap items-center gap-2">
              {getWorkCategoryList(work).map((cat) => (
                <span
                  key={cat}
                  className="px-2.5 py-1 rounded-md bg-[#111111] text-white text-[11px] font-mono tracking-wider"
                >
                  {cat}
                </span>
              ))}
              {work.capabilities?.map((cap) => (
                <span
                  key={cap}
                  className="px-2.5 py-1 rounded-md border border-[#E0E0E0] bg-white text-[11px] font-medium text-[#595959]"
                >
                  {cap}
                </span>
              ))}
            </div>
          )}
        </EditorialReveal>

        <EditorialReveal
          y={32}
          delay={0.08}
          className="mt-10 pt-8 border-t border-[#E5E5E5] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-5 text-sm"
        >
          <div>
            <dt className="font-mono text-[11px] uppercase tracking-wider text-[#858585]">项目</dt>
            <dd className="mt-1 font-medium text-[#111111]">{work.meta.project || work.title}</dd>
          </div>
          <div>
            <dt className="font-mono text-[11px] uppercase tracking-wider text-[#858585]">行业</dt>
            <dd className="mt-1 font-medium text-[#111111]">{work.meta.industry || work.client}</dd>
          </div>
          <div>
            <dt className="font-mono text-[11px] uppercase tracking-wider text-[#858585]">年份</dt>
            <dd className="mt-1 font-mono font-medium text-[#111111] tabular-nums">
              {work.meta.year || work.year}
            </dd>
          </div>
          <div>
            <dt className="font-mono text-[11px] uppercase tracking-wider text-[#858585]">角色</dt>
            <dd className="mt-1 font-medium text-[#111111]">{work.meta.role}</dd>
          </div>
          <div>
            <dt className="font-mono text-[11px] uppercase tracking-wider text-[#858585]">平台</dt>
            <dd className="mt-1 font-medium text-[#111111]">{work.meta.platform}</dd>
          </div>
          <div>
            <dt className="font-mono text-[11px] uppercase tracking-wider text-[#858585]">交付物</dt>
            <dd className="mt-1 font-medium text-[#111111]">{work.meta.deliverables}</dd>
          </div>
        </EditorialReveal>

        {work.externalLinks && work.externalLinks.length > 0 && (
          <EditorialReveal y={20} delay={0.12} className="mt-6 flex flex-wrap items-center gap-2.5">
            {work.externalLinks.map((lnk, idx) => (
              <a
                key={`${lnk.url}-${idx}`}
                href={lnk.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#D4D4D4] bg-white hover:border-[#111111] text-xs font-medium text-[#111111] transition-colors"
              >
                <span>{lnk.label}</span>
                <ExternalLink className="w-3 h-3 text-[#737373]" />
              </a>
            ))}
          </EditorialReveal>
        )}
      </section>

      {/* Main Narrative Sections */}
      <div className="max-w-[1200px] mx-auto px-5 sm:px-10 divide-y divide-[#E5E5E5]">
        {/* Custom Rich Content Blocks (Text / Image / Pair / Media+Text / Embedded Bilibili Video / Quote) */}
        {hasRichBlocks && (
          <section className="py-16 lg:py-20">
            <RichContentBlocksView
              blocks={work.contentBlocks}
              onOpenLightbox={(src, alt) => setLightbox({ src, alt })}
            />
          </section>
        )}

        {/* Section 3: Background & Problem */}
        {work.backgroundAndProblem.summary && (
          <section className="py-16 lg:py-20">
            <EditorialReveal y={34}>
              <p className="font-mono text-xs text-[#737373] mb-3">01 · 背景与问题</p>
              <div className="w-full space-y-6">
                <p className="text-base leading-[1.8] text-[#111111]">
                  {work.backgroundAndProblem.summary}
                </p>
                {work.backgroundAndProblem.painPoints.length > 0 && (
                  <div>
                    <h2 className="text-sm font-semibold text-[#111111] mb-2.5">核心痛点</h2>
                    <ul className="space-y-2 text-sm leading-relaxed text-[#595959]">
                      {work.backgroundAndProblem.painPoints.map((p, idx) => (
                        <li key={idx} className="flex items-start gap-2.5">
                          <span aria-hidden="true" className="text-[#737373]">
                            —
                          </span>
                          <span>{p}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {work.backgroundAndProblem.constraints.length > 0 && (
                  <div>
                    <h2 className="text-sm font-semibold text-[#111111] mb-2.5">客观约束条件</h2>
                    <ul className="space-y-2 text-sm leading-relaxed text-[#595959]">
                      {work.backgroundAndProblem.constraints.map((c, idx) => (
                        <li key={idx} className="flex items-start gap-2.5">
                          <span aria-hidden="true" className="text-[#858585]">
                            ·
                          </span>
                          <span>{c}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </EditorialReveal>
          </section>
        )}

        {/* Section 4: Role & Responsibility */}
        {work.roleAndResponsibility.leadRole && (
          <section className="py-16 lg:py-20">
            <EditorialReveal y={34}>
              <p className="font-mono text-xs text-[#737373] mb-6">02 · 角色与职责</p>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 w-full">
                <div className="md:col-span-4 text-xs font-mono text-[#595959] uppercase">
                  负责边界与团队协同
                </div>
                <div className="md:col-span-8 space-y-4 text-sm sm:text-base leading-relaxed text-[#111111]">
                  <p>{work.roleAndResponsibility.leadRole}</p>
                  {work.roleAndResponsibility.collaborators && (
                    <p className="text-[#595959]">{work.roleAndResponsibility.collaborators}</p>
                  )}
                  {work.roleAndResponsibility.decisionBoundary && (
                    <p className="pt-2 border-t border-[#E5E5E5] text-sm text-[#111111]">
                      关键决策边界：{work.roleAndResponsibility.decisionBoundary}
                    </p>
                  )}
                </div>
              </div>
            </EditorialReveal>
          </section>
        )}

        {/* Section 5: Design Process & Rejected vs Final Comparison */}
        {work.designProcess.steps.length > 0 && (
          <section className="py-16 lg:py-20 space-y-10">
            <EditorialReveal y={34}>
              <p className="font-mono text-xs text-[#737373] mb-3">03 · 设计过程与方案取舍</p>
              <h2 className="text-xl sm:text-2xl font-semibold text-[#111111]">
                调研推演与关键阶段拆解
              </h2>
            </EditorialReveal>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {work.designProcess.steps.map((s, idx) => (
                <EditorialReveal
                  key={`${s.step}-${idx}`}
                  y={34}
                  delay={idx * 0.07}
                  className="pt-4 border-t border-[#111111]/20"
                >
                  <span className="font-mono text-xs text-[#737373] tabular-nums">{s.step}</span>
                  <h3 className="mt-1.5 text-base font-semibold text-[#111111]">{s.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#595959]">{s.description}</p>
                </EditorialReveal>
              ))}
            </div>

            {(work.designProcess.rejectedComparison.beforeImage ||
              work.designProcess.rejectedComparison.afterImage ||
              work.designProcess.rejectedComparison.rejectedTitle.trim() ||
              work.designProcess.rejectedComparison.finalTitle.trim()) && (
              <EditorialReveal y={36}>
                <RejectedVsFinalSlider work={work} />
              </EditorialReveal>
            )}
          </section>
        )}

        {/* Section 6: Solution Screens + Direct Inline Bilibili Video Player */}
        {(work.solutionScreens.length > 0 || parsedPrimaryVideo.kind !== 'none') && (
          <section className="py-16 lg:py-20 space-y-10">
            <EditorialReveal
              y={34}
              className="flex flex-col sm:flex-row sm:items-end justify-between gap-4"
            >
              <div>
                <p className="font-mono text-xs text-[#737373] mb-2">04 · 核心方案与界面</p>
                <h2 className="text-xl sm:text-2xl font-semibold text-[#111111]">
                  关键界面与场景落地展示
                </h2>
              </div>

              {parsedPrimaryVideo.kind === 'link' && (
                <VideoPlayerBox url={work.bilibiliUrl} label={work.bilibiliLabel} />
              )}
            </EditorialReveal>

            {(parsedPrimaryVideo.kind === 'bilibili' || parsedPrimaryVideo.kind === 'video') && (
              <EditorialReveal y={30}>
                <VideoPlayerBox
                  url={work.bilibiliUrl}
                  label={work.bilibiliLabel}
                  caption="项目动态交互实录演示（支持直接在页面内全屏播放）"
                />
              </EditorialReveal>
            )}

            {work.solutionScreens.length > 0 && (
              <div className="space-y-12">
                {work.solutionScreens.map((scr, idx) => (
                  <EditorialReveal
                    key={`${scr.title}-${idx}`}
                    y={38}
                    delay={0.05}
                    className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
                  >
                    <div
                      className={`lg:col-span-8 aspect-[16/9] rounded-2xl overflow-hidden border border-[#E5E5E5] bg-white ${
                        idx % 2 === 1 ? 'lg:order-2' : ''
                      }`}
                    >
                      <ProjectVisualMockup
                        slug={work.visualSlug ?? work.code}
                        mode="hero"
                        coverImage={scr.image || work.coverBanner || work.coverSquare}
                        coverAlt={scr.title}
                      />
                    </div>
                    <div className={`lg:col-span-4 space-y-2 ${idx % 2 === 1 ? 'lg:order-1' : ''}`}>
                      <span className="font-serif italic text-xl text-[#737373] tabular-nums">
                        0{idx + 1}
                      </span>
                      <h3 className="text-base sm:text-lg font-semibold text-[#111111]">
                        {scr.title}
                      </h3>
                      <p className="text-sm leading-relaxed text-[#595959]">{scr.caption}</p>
                    </div>
                  </EditorialReveal>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Section 7: Outcomes & Verified Metrics */}
        {(work.outcomes.length > 0 || work.feedbackQuote?.text) && (
          <section className="py-16 lg:py-20 space-y-8">
            <EditorialReveal y={16}>
              <p className="font-mono text-xs text-[#737373]">05 · 结果与可验证数据</p>
            </EditorialReveal>

            {work.outcomes.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                {work.outcomes.map((m, idx) => (
                  <EditorialReveal
                    key={`${m.label}-${idx}`}
                    y={16}
                    delay={idx * 0.05}
                    className="py-5 border-t border-[#111111]/25"
                  >
                    <div className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#111111] tabular-nums">
                      {m.value}
                    </div>
                    <div className="mt-2 text-sm font-medium text-[#111111]">{m.label}</div>
                    <div className="mt-1 text-xs text-[#595959]">{m.note}</div>
                  </EditorialReveal>
                ))}
              </div>
            )}

            {work.feedbackQuote.text && (
              <EditorialReveal y={14}>
                <blockquote className="w-full pl-5 border-l-2 border-[#111111] py-1">
                  <p className="text-base sm:text-lg leading-relaxed text-[#111111]">
                    “{work.feedbackQuote.text}”
                  </p>
                  <footer className="mt-2 text-xs text-[#595959]">{work.feedbackQuote.source}</footer>
                </blockquote>
              </EditorialReveal>
            )}
          </section>
        )}

        {/* Section 8: Next Case Study */}
        <section className="py-14">
          <EditorialReveal y={16}>
            <p className="font-mono text-xs text-[#858585] mb-4">06 · 下一案例</p>
            <button
              type="button"
              data-cursor="view"
              onClick={() => onSelectCase(nextWork.code)}
              className="w-full group py-6 px-4 rounded-2xl border border-[#E5E5E5] bg-white hover:border-[#111111] transition-colors flex items-center justify-between gap-6 text-left"
            >
              <div>
                <div className="font-mono text-xs text-[#737373]">
                  {nextWork.roleTag}
                </div>
                <h3 className="mt-1 text-xl sm:text-3xl font-semibold tracking-tight text-[#111111] group-hover:translate-x-2 transition-transform duration-300">
                  {nextWork.title}
                </h3>
              </div>
              <ArrowRight className="w-6 h-6 text-[#111111] shrink-0 group-hover:translate-x-1 transition-transform" />
            </button>
          </EditorialReveal>
        </section>
      </div>

      <ImageViewerModal
        src={lightbox?.src || null}
        alt={lightbox?.alt}
        onClose={() => setLightbox(null)}
      />
    </motion.article>
  );
}
