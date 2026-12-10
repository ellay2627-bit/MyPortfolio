import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

interface EditorialRailsProps {
  annotationsOn: boolean;
  onToggleAnnotations: () => void;
}

export function EditorialRails({
  annotationsOn,
  onToggleAnnotations,
}: EditorialRailsProps) {
  return (
    <>
      {/* Left Vertical Monograph Rail (Desktop >= 1280px) */}
      <aside
        aria-hidden="true"
        className="hidden xl:flex fixed left-0 top-16 bottom-0 w-10 z-30 border-r border-[#E5E5E5]/80 bg-[#FAFAFA]/80 backdrop-blur-xs flex-col items-center justify-between py-8 pointer-events-none select-none"
      >
        <span className="[writing-mode:vertical-rl] rotate-180 font-mono text-[10px] tracking-[0.2em] text-[#858585] uppercase">
          ELLAY LI · UX ARCHITECT
        </span>
        <span className="[writing-mode:vertical-rl] rotate-180 font-mono text-[10px] tracking-[0.2em] text-[#858585] uppercase tabular-nums">
          16+ YRS · EDU × AI
        </span>
      </aside>

      {/* Right Vertical Rail with Interactive Annotations Toggle (Desktop >= 1280px) */}
      <aside className="hidden xl:flex fixed right-0 top-16 bottom-0 w-10 z-30 border-l border-[#E5E5E5]/80 bg-[#FAFAFA]/80 backdrop-blur-xs flex-col items-center justify-between py-8 select-none">
        <span className="[writing-mode:vertical-rl] font-mono text-[10px] tracking-[0.2em] text-[#858585] uppercase pointer-events-none">
          2026 EDITION
        </span>

        <button
          type="button"
          onClick={onToggleAnnotations}
          aria-pressed={annotationsOn}
          title="切换设计师构图批注显示"
          className={`[writing-mode:vertical-rl] py-3 px-1.5 font-mono text-[10px] tracking-[0.18em] uppercase transition-colors cursor-pointer ${
            annotationsOn
              ? 'text-[#111111] font-semibold bg-[#EDEDED]'
              : 'text-[#595959] hover:text-[#111111]'
          }`}
        >
          {annotationsOn ? '批注 · ON' : '批注 · OFF'}
        </button>
      </aside>
    </>
  );
}

interface AnnotationNoteProps {
  visible: boolean;
  code: string;
  text: string;
  className?: string;
}

export function AnnotationNote({
  visible,
  code,
  text,
  className = '',
}: AnnotationNoteProps) {
  const prefersReduced = useReducedMotion();

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReduced ? undefined : { opacity: 0, y: 4 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className={`pointer-events-none border border-dashed border-[#858585] bg-[#FAFAFA]/95 backdrop-blur-xs px-3 py-2 text-[11px] leading-snug text-[#595959] font-mono max-w-[240px] ${className}`}
        >
          <span className="block font-semibold text-[#111111] mb-0.5">{code}</span>
          <span>{text}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
