import { useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Printer, X } from 'lucide-react';
import { useSiteContent } from '../data/siteStore';

interface ResumeModalProps {
  open: boolean;
  onClose: () => void;
}

export function ResumeModal({ open, onClose }: ResumeModalProps) {
  const prefersReduced = useReducedMotion();
  const { content } = useSiteContent();
  const { profile, about, honors } = content;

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
          aria-labelledby="resume-modal-title"
          initial={prefersReduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReduced ? undefined : { opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-[#111111]/55 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
        >
          <motion.div
            data-lenis-prevent=""
            data-lenis-prevent-wheel=""
            onWheel={(e) => e.stopPropagation()}
            initial={prefersReduced ? false : { opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? undefined : { opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-white rounded-2xl border border-[#E5E5E5] shadow-2xl overflow-hidden h-[84vh] max-h-[820px] flex flex-col min-h-0"
          >
            <div className="px-6 py-4 border-b border-[#E5E5E5] flex items-center justify-between bg-[#FAFAFA]">
              <span className="font-mono text-xs text-[#595959]">CURRICULUM VITAE · 2026</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E5E5] bg-white text-xs font-medium text-[#111111] hover:border-[#111111] transition-colors"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>打印 / 另存为 PDF</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="关闭简历预览"
                  className="w-9 h-9 rounded-lg border border-[#E5E5E5] bg-white flex items-center justify-center text-[#111111] hover:border-[#111111]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div
              data-lenis-prevent=""
              data-lenis-prevent-wheel=""
              onWheel={(e) => e.stopPropagation()}
              className="flex-1 min-h-0 p-6 sm:p-8 overflow-y-auto overscroll-contain space-y-6 text-sm text-[#111111]"
            >
              <div className="border-b border-[#E5E5E5] pb-5">
                <h2 id="resume-modal-title" className="text-2xl font-semibold tracking-tight">
                  {profile.brandName}
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-[#595959]">
                  {profile.roleLine} · {profile.email} · {profile.statusLine}
                </p>
                <p className="mt-3 text-sm leading-relaxed text-[#595959]">
                  {about.lead}
                </p>
              </div>

              <div>
                <h3 className="text-xs font-mono uppercase tracking-wider text-[#737373] mb-3">
                  核心工作履历
                </h3>
                <div className="space-y-4">
                  {about.timeline.map((t) => (
                    <div key={t.period} className="grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-4">
                      <span className="sm:col-span-3 font-mono text-xs text-[#595959] tabular-nums">
                        {t.period}
                      </span>
                      <div className="sm:col-span-9">
                        <p className="font-semibold">
                          {t.role} · {t.company}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[#595959]">{t.outcome}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-[#E5E5E5]">
                <h3 className="text-xs font-mono uppercase tracking-wider text-[#737373] mb-3">
                  荣誉与认可
                </h3>
                <div className="space-y-2">
                  {honors.map((h) => (
                    <div key={h.id || h.award} className="flex items-baseline justify-between gap-4 text-xs">
                      <span className="font-medium text-[#111111]">
                        {h.award} — <span className="font-normal text-[#595959]">{h.context}</span>
                      </span>
                      <span className="font-mono text-[#595959] tabular-nums shrink-0">
                        {h.year}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
