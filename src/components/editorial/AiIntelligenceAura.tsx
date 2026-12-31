import { motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';

export const AI_SIRI_CONIC_GRADIENT =
  'conic-gradient(from var(--ai-aurora-angle), #4DC4FF 0deg, #6F7BFF 54deg, #B86BFF 118deg, #FF5EA8 182deg, #FF9466 238deg, #FFE18D 284deg, #55E6C1 324deg, #4DC4FF 360deg)';

// High-luminance Apple Intelligence light spectrum tuned for screen-blending on deep obsidian
const AI_LIQUID_PRIMARY =
  'conic-gradient(from var(--ai-aurora-angle), #2ECFFF 0deg, #5865FF 58deg, #B452FF 118deg, #FF4D9E 182deg, #FF9650 242deg, #FFE394 282deg, #4CF2C8 322deg, #2ECFFF 360deg)';

const AI_LIQUID_SECONDARY =
  'conic-gradient(from var(--ai-aurora-angle), #FF4D9E 0deg, #FF9E5A 68deg, #3ED4FF 150deg, #6E62FF 228deg, #C75CFF 296deg, #FF4D9E 360deg)';

const AI_LIQUID_HOT_CORE =
  'conic-gradient(from var(--ai-aurora-angle), rgba(235,250,255,1) 0deg, rgba(160,185,255,0.92) 55deg, rgba(255,255,255,1) 118deg, rgba(255,176,220,0.92) 182deg, rgba(255,236,195,1) 252deg, rgba(235,250,255,1) 360deg)';

export interface PulseOrigin {
  id: number;
  x: number;
  y: number;
}

interface AiIntelligenceAuraProps {
  active: boolean;
  pulse: PulseOrigin | null;
  prefersReduced: boolean;
}

interface EdgeMote {
  id: number;
  left?: string;
  right?: string;
  top?: string;
  bottom?: string;
  size: number;
  color: string;
  dx: string;
  dy: string;
  delay: number;
  duration: number;
}

const MOTE_COLORS = ['#4DCFFF', '#B882FF', '#FF78BE', '#FFAD70', '#6DF0D0', '#E8F4FF'];

/**
 * Ultra-refined Apple-Intelligence-Inspired Wake-Up Aura
 * - Reliable single smooth radial light sweep on every hover (never cancelled early by jitter)
 * - Soft inner perimeter haze with a crisp, gleaming outermost bezel rim
 * - 36 ultra-fine twinkling dust motes drifting softly inward along all 4 edges
 */
export function AiIntelligenceAura({
  active,
  pulse,
  prefersReduced,
}: AiIntelligenceAuraProps) {
  const [livePulses, setLivePulses] = useState<PulseOrigin[]>([]);

  useEffect(() => {
    if (!pulse || prefersReduced) return;
    const newId = pulse.id;
    setLivePulses((prev) => [...prev.slice(-1), { id: newId, x: pulse.x, y: pulse.y }]);
    const cleanupTimer = window.setTimeout(() => {
      setLivePulses((prev) => prev.filter((item) => item.id !== newId));
    }, 1250);

    return () => {
      window.clearTimeout(cleanupTimer);
    };
  }, [pulse, prefersReduced]);

  // 36 ultra-fine floating luminous dust specks (1px - 2px) around all 4 edges
  const motes = useMemo<EdgeMote[]>(() => {
    const list: EdgeMote[] = [];
    for (let i = 0; i < 36; i++) {
      const edge = i % 4;
      const pct = ((i * 29 + 7) % 90) + 5;
      const color = MOTE_COLORS[i % MOTE_COLORS.length];
      const size = i % 4 === 0 ? 2 : i % 3 === 0 ? 1.5 : 1;
      const delay = 0.16 + ((i * 0.19) % 2.4);
      const duration = 2.0 + (i % 5) * 0.42;
      const dist = 22 + (i % 4) * 10;

      if (edge === 0) {
        list.push({ id: i, bottom: `${0.6 + (i % 3) * 0.7}%`, left: `${pct}%`, size, color, dx: `${((i % 5) - 2) * 5}px`, dy: `-${dist}px`, delay, duration });
      } else if (edge === 1) {
        list.push({ id: i, right: `${0.6 + (i % 3) * 0.7}%`, top: `${pct}%`, size, color, dx: `-${dist}px`, dy: `${((i % 5) - 2) * 4}px`, delay, duration });
      } else if (edge === 2) {
        list.push({ id: i, left: `${0.6 + (i % 3) * 0.7}%`, top: `${pct}%`, size, color, dx: `${dist}px`, dy: `${((i % 5) - 2) * 4}px`, delay, duration });
      } else {
        list.push({ id: i, top: `${0.6 + (i % 3) * 0.7}%`, left: `${pct}%`, size, color, dx: `${((i % 5) - 2) * 5}px`, dy: `${dist - 4}px`, delay, duration });
      }
    }
    return list;
  }, []);

  const ringMaskStyle = {
    maskImage: 'linear-gradient(#000 0 0), linear-gradient(#000 0 0)',
    WebkitMaskImage: 'linear-gradient(#000 0 0), linear-gradient(#000 0 0)',
    maskClip: 'content-box, border-box',
    WebkitMaskClip: 'content-box, border-box',
    maskComposite: 'exclude' as const,
    WebkitMaskComposite: 'xor' as const,
  };

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[5] overflow-hidden"
      style={{ mixBlendMode: 'screen' }}
    >
      {/* 1. Single unbroken smooth radial spectrum sweep (triggers cleanly on every hover) */}
      {!prefersReduced &&
        livePulses.map((p) => (
          <div
            key={p.id}
            style={{
              left: `${p.x}px`,
              top: `${p.y}px`,
              width: '176vmax',
              height: '176vmax',
              marginLeft: '-88vmax',
              marginTop: '-88vmax',
              background:
                'radial-gradient(circle, transparent 0%, transparent 35%, rgba(77,207,255,0.42) 42%, rgba(255,255,255,0.78) 45.8%, rgba(188,92,255,0.48) 49.5%, rgba(255,82,162,0.28) 53.5%, transparent 60%)',
              filter: 'blur(26px)',
              animation: 'ai-pulse-wave 1.08s cubic-bezier(0.18, 0.9, 0.28, 1) forwards',
            }}
            className="ai-aurora-animated pointer-events-none absolute rounded-full opacity-0 will-change-[transform,opacity]"
          />
        ))}

      {/* 2. Slim, Refined Liquid Light Perimeter — soft inside, crisp bright outermost edge */}
      <motion.div
        initial={false}
        animate={{
          opacity: active ? 1 : 0,
          scale: active ? 1 : 1.024,
        }}
        transition={
          active
            ? { duration: 0.48, delay: 0.12, ease: [0.16, 1, 0.3, 1] }
            : { duration: 0.38, delay: 0, ease: [0.4, 0, 0.2, 1] }
        }
        className="pointer-events-none absolute inset-0 will-change-[opacity,transform]"
      >
        {/* Layer A: Soft outer aurora haze */}
        <div
          style={{ filter: 'blur(30px) saturate(1.42)' }}
          className="pointer-events-none absolute -inset-[8px]"
        >
          <div
            style={{
              padding: '18px',
              background: AI_LIQUID_PRIMARY,
              animation: prefersReduced ? undefined : 'ai-aurora-spin 5.8s linear infinite',
              ...ringMaskStyle,
            }}
            className="ai-aurora-animated absolute inset-0 opacity-90"
          />
        </div>

        {/* Layer B: Counter-rotating fluid chromatic ribbon */}
        <div
          style={{ filter: 'blur(14px) saturate(1.48)' }}
          className="pointer-events-none absolute -inset-[2px]"
        >
          <div
            style={{
              padding: '9px',
              background: AI_LIQUID_SECONDARY,
              animation: prefersReduced
                ? undefined
                : 'ai-aurora-spin 4.4s linear infinite reverse, ai-edge-tremble 2.8s ease-in-out infinite',
              ...ringMaskStyle,
            }}
            className="ai-aurora-animated absolute inset-0 opacity-85"
          />
        </div>

        {/* Layer C: Bright luminous edge rim hugging the very outer screen bezel */}
        <div
          style={{ filter: 'blur(3.5px) saturate(1.38) brightness(1.18)' }}
          className="pointer-events-none absolute inset-0"
        >
          <div
            style={{
              padding: '4.5px',
              background: AI_LIQUID_HOT_CORE,
              animation: prefersReduced ? undefined : 'ai-aurora-spin 3.8s linear infinite',
              ...ringMaskStyle,
            }}
            className="ai-aurora-animated absolute inset-0 opacity-100"
          />
        </div>

        {/* Layer C+: Ultra-fine bright outer highlight lip */}
        <div
          style={{ filter: 'blur(1.2px) saturate(1.42) brightness(1.28)' }}
          className="pointer-events-none absolute inset-0"
        >
          <div
            style={{
              padding: '2.2px',
              background: AI_LIQUID_HOT_CORE,
              animation: prefersReduced ? undefined : 'ai-aurora-spin 3.2s linear infinite reverse',
              ...ringMaskStyle,
            }}
            className="ai-aurora-animated absolute inset-0 opacity-100"
          />
        </div>

        {/* Layer D: 36 ultra-fine twinkling luminous dust specks drifting inward along the edges */}
        {!prefersReduced &&
          active &&
          motes.map((m) => (
            <span
              key={m.id}
              style={{
                left: m.left,
                right: m.right,
                top: m.top,
                bottom: m.bottom,
                width: `${m.size}px`,
                height: `${m.size}px`,
                backgroundColor: m.color,
                boxShadow: `0 0 ${m.size * 3.5 + 2}px ${m.color}`,
                ['--mote-dx' as string]: m.dx,
                ['--mote-dy' as string]: m.dy,
                animation: `ai-mote-float ${m.duration}s ease-out ${m.delay}s infinite`,
              }}
              className="ai-aurora-animated pointer-events-none absolute rounded-full opacity-0"
            />
          ))}
      </motion.div>
    </div>
  );
}
