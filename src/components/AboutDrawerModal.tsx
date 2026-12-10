import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Flame, X } from 'lucide-react';
import { AbilityRadarItem } from '../types/cms';
import { useSiteContent } from '../data/siteStore';
import { ResumePortraitParticles } from './ResumePortraitParticles';

interface AboutDrawerModalProps {
  open: boolean;
  onClose: () => void;
}

type ResumeTab = 'experience' | 'milestones' | 'abilities';

const TABS: { id: ResumeTab; label: string }[] = [
  { id: 'experience', label: '工作经历' },
  { id: 'milestones', label: '大事记' },
  { id: 'abilities', label: '能力分析' },
];

const RADAR_RINGS = [0.2, 0.4, 0.6, 0.8, 1];
const RADAR_CX = 190;
const RADAR_CY = 165;
const RADAR_R = 114;

/**
 * Interactive Monochrome 6-Axis Radar Chart matching legacy site layout & proportions
 * Axes start at 0° (Right: 设计经验) -> 60° (学习/自驱) -> 120° (职业素养) -> 180° (沟通能力) -> 240° (设计/产品/AI能力) -> 300° (管理能力)
 */
function MonochromeAbilityRadar({ items }: { items: AbilityRadarItem[] }) {
  const prefersReduced = useReducedMotion();
  const [activeIdx, setActiveIdx] = useState<number>(() =>
    Math.max(
      0,
      items.findIndex((i) => i.featured)
    )
  );

  const vertices = useMemo(() => {
    return items.map((item, idx) => {
      const angleRad = (idx * 60 * Math.PI) / 180;
      const cos = Math.cos(angleRad);
      const sin = Math.sin(angleRad);
      const valRatio = item.level / 100;

      const outerX = RADAR_CX + RADAR_R * cos;
      const outerY = RADAR_CY + RADAR_R * sin;
      const pointX = RADAR_CX + RADAR_R * valRatio * cos;
      const pointY = RADAR_CY + RADAR_R * valRatio * sin;

      const labelR = RADAR_R + 22;
      const labelX = RADAR_CX + labelR * cos;
      const labelY = RADAR_CY + labelR * sin;

      return {
        item,
        idx,
        cos,
        sin,
        outerX,
        outerY,
        pointX,
        pointY,
        labelX,
        labelY,
      };
    });
  }, [items]);

  const polygonPoints = vertices.map((v) => `${v.pointX.toFixed(1)},${v.pointY.toFixed(1)}`).join(' ');
  const centerCollapsedPoints = vertices.map(() => `${RADAR_CX},${RADAR_CY}`).join(' ');
  const activeItem = items[activeIdx] ?? items[0];

  return (
    <div className="flex flex-col items-center justify-center py-2">
      <div className="relative w-full max-w-[490px]">
        <svg
          viewBox="-45 -10 470 355"
          className="w-full h-auto overflow-visible select-none"
          role="img"
          aria-label="个人六维能力雷达图"
        >
          <defs>
            <radialGradient id="mono-radar-fill" cx="46%" cy="42%" r="65%">
              <stop offset="0%" stopColor="#111111" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#111111" stopOpacity="0.06" />
            </radialGradient>
          </defs>

          {/* 5 Concentric Hexagonal Web Rings */}
          {RADAR_RINGS.map((ratio) => {
            const ringPts = Array.from({ length: 6 }, (_, i) => {
              const a = (i * 60 * Math.PI) / 180;
              return `${(RADAR_CX + RADAR_R * ratio * Math.cos(a)).toFixed(1)},${(
                RADAR_CY +
                RADAR_R * ratio * Math.sin(a)
              ).toFixed(1)}`;
            }).join(' ');
            return (
              <polygon
                key={ratio}
                points={ringPts}
                fill="none"
                stroke="#E5E5E5"
                strokeWidth={ratio === 1 ? '1.15' : '0.85'}
              />
            );
          })}

          {/* 6 Radial Spokes */}
          {vertices.map((v) => (
            <line
              key={v.item.label}
              x1={RADAR_CX}
              y1={RADAR_CY}
              x2={v.outerX}
              y2={v.outerY}
              stroke={activeIdx === v.idx ? '#A3A3A3' : '#EAEAEA'}
              strokeWidth="1"
            />
          ))}

          {/* Animated Monochrome Radar Value Area */}
          <motion.polygon
            initial={prefersReduced ? { points: polygonPoints } : { points: centerCollapsedPoints, opacity: 0.2 }}
            animate={{ points: polygonPoints, opacity: 1 }}
            transition={{ duration: 0.72, ease: [0.16, 1, 0.3, 1] }}
            fill="url(#mono-radar-fill)"
            stroke="#111111"
            strokeWidth="2"
            strokeLinejoin="round"
          />

          {/* Interactive Vertex Dots */}
          {vertices.map((v) => {
            const isSelected = activeIdx === v.idx;
            return (
              <g
                key={v.item.label}
                onMouseEnter={() => setActiveIdx(v.idx)}
                onClick={() => setActiveIdx(v.idx)}
                className="cursor-pointer"
              >
                <circle cx={v.pointX} cy={v.pointY} r={14} fill="transparent" />
                {isSelected && (
                  <circle
                    cx={v.pointX}
                    cy={v.pointY}
                    r={7.5}
                    fill="rgba(17,17,17,0.12)"
                  />
                )}
                <circle
                  cx={v.pointX}
                  cy={v.pointY}
                  r={isSelected ? 4 : 2.75}
                  fill={isSelected ? '#111111' : '#FFFFFF'}
                  stroke="#111111"
                  strokeWidth="1.75"
                />
              </g>
            );
          })}

          {/* 6 Axis Labels */}
          {vertices.map((v) => {
            const isSelected = activeIdx === v.idx;
            const isRight = v.cos > 0.35;
            const isLeft = v.cos < -0.35;
            const textAnchor = isRight ? 'start' : isLeft ? 'end' : 'middle';
            const dx = isRight ? 4 : isLeft ? -4 : 0;
            const dy = v.sin > 0.5 ? 12 : v.sin < -0.5 ? -4 : 4;

            return (
              <g
                key={`${v.item.label}-label`}
                transform={`translate(${v.labelX + dx}, ${v.labelY + dy})`}
                onMouseEnter={() => setActiveIdx(v.idx)}
                onClick={() => setActiveIdx(v.idx)}
                className="cursor-pointer"
              >
                <text
                  textAnchor={textAnchor}
                  className={`text-[13px] transition-colors ${
                    isSelected || v.item.featured
                      ? 'fill-[#111111] font-semibold'
                      : 'fill-[#666666] font-normal'
                  }`}
                >
                  {v.item.label}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Top-left subtle monochrome Flame badge mirroring legacy emphasis */}
        <div
          aria-hidden="true"
          className="hidden sm:flex items-center gap-1 absolute top-2 left-[14%] px-2 py-0.5 rounded-full bg-[#111111] text-white text-[10px] font-mono"
        >
          <Flame className="w-3 h-3" />
          <span>CORE</span>
        </div>
      </div>

      {/* Selected Axis Detail Bar */}
      {activeItem && (
        <div className="w-full mt-2 p-4 rounded-xl bg-white border border-[#E5E5E5] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <span className="text-sm font-semibold text-[#111111]">{activeItem.label}</span>
              <span className="font-mono text-xs text-[#737373] tabular-nums">
                {activeItem.level}%
              </span>
            </div>
            <div className="flex flex-wrap gap-x-2.5 gap-y-1 text-xs text-[#595959]">
              {activeItem.tags.map((tag, i) => (
                <span key={tag} className="inline-flex items-center gap-2">
                  {i > 0 && <span aria-hidden="true">·</span>}
                  <span>{tag}</span>
                </span>
              ))}
            </div>
          </div>

          <div className="w-full sm:w-28 h-1.5 rounded-full bg-[#EFEFEF] overflow-hidden shrink-0">
            <motion.div
              animate={{ width: `${activeItem.level}%` }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className="h-full rounded-full bg-[#111111]"
            />
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Legacy-faithful Interactive Resume Modal (`工作经历 / 大事记 / 能力分析`)
 * Strictly monochrome Black / White / Neutral Gray.
 */
export function AboutDrawerModal({ open, onClose }: AboutDrawerModalProps) {
  const { content } = useSiteContent();
  const aboutData = content.about;
  const [activeTab, setActiveTab] = useState<ResumeTab>('experience');
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="about-drawer-title"
          data-cursor-theme="dark"
          data-lenis-prevent=""
          data-lenis-prevent-wheel=""
          data-lenis-prevent-touch=""
          initial={prefersReduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReduced ? undefined : { opacity: 0 }}
          transition={{ duration: 0.25 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-[#111111]/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
        >
          <motion.div
            data-lenis-prevent=""
            data-lenis-prevent-wheel=""
            data-lenis-prevent-touch=""
            onWheel={(e) => e.stopPropagation()}
            initial={prefersReduced ? false : { opacity: 0, y: 24, scale: 0.965 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? undefined : { opacity: 0, y: 14, scale: 0.975 }}
            transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl h-[84vh] max-h-[780px] min-h-[480px] rounded-2xl bg-[#FAFAFA] border border-[#E5E5E5] shadow-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-0"
          >
            {/* Left Main Content (8 cols) */}
            <div
              data-cursor-theme="light"
              className="md:col-span-8 flex flex-col h-full min-h-0 overflow-hidden"
            >
              {/* Fixed Top Tabs Header */}
              <div className="shrink-0 px-5 sm:px-8 pt-6 pb-4 border-b border-[#E5E5E5] bg-white flex items-center justify-between gap-4">
                <div
                  role="tablist"
                  aria-label="个人履历切换"
                  className="inline-flex items-center gap-1.5"
                >
                  {TABS.map((tab) => {
                    const isSelected = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        onClick={() => setActiveTab(tab.id)}
                        className={`relative px-4 py-1.5 rounded-full text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                          isSelected
                            ? 'text-white'
                            : 'text-[#595959] bg-[#F2F2F2] hover:text-[#111111]'
                        }`}
                      >
                        {isSelected && (
                          <motion.span
                            layoutId="resume-modal-tab-pill"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="absolute inset-0 rounded-full bg-[#111111]"
                          />
                        )}
                        <span className="relative z-10">{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="关闭我的履历"
                  className="md:hidden w-9 h-9 rounded-full border border-[#E5E5E5] bg-[#FAFAFA] flex items-center justify-center text-[#111111]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Tab Body */}
              <div
                tabIndex={0}
                data-lenis-prevent=""
                data-lenis-prevent-wheel=""
                data-lenis-prevent-touch=""
                onWheel={(e) => e.stopPropagation()}
                onTouchMove={(e) => e.stopPropagation()}
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-6 sm:p-8 focus-visible:outline-none"
              >
                <AnimatePresence mode="wait">
                  {activeTab === 'experience' && (
                    <motion.div
                      key="tab-experience"
                      initial={prefersReduced ? false : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReduced ? undefined : { opacity: 0, y: -6 }}
                      transition={{ duration: 0.24 }}
                      className="relative pl-6 border-l border-[#DFDFDF] space-y-7 pb-4"
                    >
                      {aboutData.timeline.map((item, idx) => (
                        <div key={`${item.period}-${item.company}`} className="relative">
                          <span
                            aria-hidden="true"
                            className={`absolute -left-[29px] top-1.5 w-2.5 h-2.5 rounded-full border-2 border-[#FAFAFA] ${
                              idx === 0
                                ? 'bg-[#111111] ring-4 ring-black/[0.08]'
                                : 'bg-[#737373]'
                            }`}
                          />
                          <p className="font-mono text-xs text-[#737373] tabular-nums">
                            {item.period}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-2.5">
                            <h3 className="text-base sm:text-lg font-semibold text-[#111111]">
                              {item.company}
                            </h3>
                            <span className="px-2 py-0.5 rounded bg-[#EFEFEF] border border-[#E2E2E2] text-[#404040] text-[11px] font-medium">
                              {item.industry}
                            </span>
                          </div>
                          <p className="mt-1 text-xs sm:text-sm font-medium text-[#262626]">
                            {item.role}
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-[#737373]">
                            {item.outcome}
                          </p>
                        </div>
                      ))}
                    </motion.div>
                  )}

                  {activeTab === 'milestones' && (
                    <motion.div
                      key="tab-milestones"
                      initial={prefersReduced ? false : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReduced ? undefined : { opacity: 0, y: -6 }}
                      transition={{ duration: 0.24 }}
                      className="space-y-8 pb-4"
                    >
                      {aboutData.milestones.map((m) => (
                        <div key={m.year + m.title} className="space-y-1.5">
                          <div className="text-3xl sm:text-4xl font-bold tracking-tight text-[#D8D8D8] leading-none tabular-nums select-none">
                            {m.year}
                          </div>
                          <div className="flex flex-wrap items-center gap-2.5 pt-1">
                            <span className="px-2 py-0.5 rounded bg-[#EFEFEF] border border-[#E0E0E0] text-[#111111] text-[11px] font-medium whitespace-nowrap">
                              {m.tag}
                            </span>
                            <h3 className="text-base sm:text-lg font-semibold text-[#111111]">
                              {m.title}
                            </h3>
                          </div>
                          <p className="text-xs sm:text-sm leading-relaxed text-[#595959]">
                            {m.detail}
                          </p>
                        </div>
                      ))}
                    </motion.div>
                  )}

                  {activeTab === 'abilities' && (
                    <motion.div
                      key="tab-abilities"
                      initial={prefersReduced ? false : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReduced ? undefined : { opacity: 0, y: -6 }}
                      transition={{ duration: 0.24 }}
                      className="pb-2"
                    >
                      <MonochromeAbilityRadar items={aboutData.abilities} />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Right Dark Monochrome Editorial Column (4 cols) */}
            <div
              data-cursor-theme="dark"
              className="hidden md:flex md:col-span-4 h-full min-h-0 bg-[#111111] text-[#FAFAFA] p-7 flex-col justify-start relative overflow-hidden"
            >
              {/* Interactive Rotating Sculptural 3D Upper-Body Portrait Particle Field */}
              <ResumePortraitParticles />

              {/* Soft Top Scrim Keeping Monumental Display Title Crisp Over Overlapping 3D Bust */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-[54%] bg-gradient-to-b from-[#111111]/90 via-[#111111]/45 to-transparent"
              />

              <div className="relative z-10 flex items-center justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="关闭我的履历"
                  className="w-9 h-9 rounded-full border border-white/20 hover:border-white hover:bg-white hover:text-[#111111] flex items-center justify-center text-white transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="relative z-10 mt-4 space-y-4 pointer-events-none">
                <h2
                  id="about-drawer-title"
                  className="text-[clamp(2.25rem,5.4vw,5.25rem)] font-semibold tracking-tight leading-[1.06] text-white"
                >
                  我的
                  <br />
                  履历
                </h2>
                <p className="text-xs leading-relaxed text-[#B8B8B8] max-w-[24ch]">
                  {aboutData.drawerBio}
                </p>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
