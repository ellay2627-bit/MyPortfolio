import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Check, Copy } from 'lucide-react';
import { EditorialReveal } from './EditorialReveal';
import { useSiteContent } from '../data/siteStore';
import { ParallaxChapter } from './ParallaxChapter';

interface KineticSplitRowProps {
  indexLabel: string;
  leftText: string;
  rightText: string;
  revealedValue: string;
  copyFeedbackLabel: string;
  ariaLabel: string;
}

function KineticSplitContactRow({
  indexLabel,
  leftText,
  rightText,
  revealedValue,
  copyFeedbackLabel,
  ariaLabel,
}: KineticSplitRowProps) {
  const prefersReduced = useReducedMotion();
  const [isHovered, setIsHovered] = useState(false);
  const [isTappedOpen, setIsTappedOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [splitShift, setSplitShift] = useState(140);

  const revealMeasureRef = useRef<HTMLButtonElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const isOpen = isHovered || isTappedOpen;

  useEffect(() => {
    const updateShift = () => {
      const el = revealMeasureRef.current;
      if (!el) return;
      const w = el.offsetWidth;
      const gap = window.innerWidth < 640 ? 10 : 26;
      if (w > 0) {
        setSplitShift(Math.round(w / 2 + gap));
      }
    };

    updateShift();
    const ro = new ResizeObserver(updateShift);
    if (revealMeasureRef.current) {
      ro.observe(revealMeasureRef.current);
    }
    window.addEventListener('resize', updateShift, { passive: true });

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateShift);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopy = async (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    try {
      await navigator.clipboard.writeText(revealedValue);
    } catch {
      // Visual confirmation fallback
    }
    setCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopied(false);
    }, 2000);
  };

  const handleRowClick = () => {
    if (!isOpen) {
      setIsTappedOpen(true);
      return;
    }
    handleCopy();
  };

  const springTransition = prefersReduced
    ? { duration: 0 }
    : { duration: 0.48, ease: [0.16, 1, 0.3, 1] as const };

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => {
        setIsHovered(false);
        setIsTappedOpen(false);
      }}
      onFocusCapture={() => setIsHovered(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsHovered(false);
          setIsTappedOpen(false);
        }
      }}
      onClick={handleRowClick}
      role="group"
      aria-label={ariaLabel}
      className="relative py-7 sm:py-9 lg:py-10 flex items-center justify-center select-none"
    >
      <div className="relative inline-flex items-center justify-center">
        {/* Left Split Word */}
        <motion.span
          animate={{ x: isOpen ? -splitShift : 0 }}
          transition={springTransition}
          className={`text-[clamp(1.75rem,7.6vw,5.25rem)] font-semibold tracking-tight leading-none whitespace-nowrap transition-colors duration-300 ${
            isOpen ? 'text-[#000000]' : 'text-[#111111]'
          }`}
        >
          {leftText}
        </motion.span>

        {/* Right Split Word + Attached Index Superscript */}
        <motion.span
          animate={{ x: isOpen ? splitShift : 0 }}
          transition={springTransition}
          className={`relative text-[clamp(1.75rem,7.6vw,5.25rem)] font-semibold tracking-tight leading-none whitespace-nowrap transition-colors duration-300 ${
            isOpen ? 'text-[#000000]' : 'text-[#111111]'
          }`}
        >
          {rightText}
          <span
            aria-hidden="true"
            className={`absolute left-full top-0 ml-1.5 sm:ml-2.5 text-[11px] sm:text-xs font-mono font-normal tracking-normal transition-colors duration-300 ${
              isOpen ? 'text-[#111111]' : 'text-[#858585]'
            }`}
          >
            ({indexLabel})
          </span>
        </motion.span>

        {/* Center Pop-In Monochrome Action Block */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 flex flex-col items-center">
          {/* Transient Copied Micro-Feedback */}
          <span
            aria-live="polite"
            className={`pointer-events-none absolute -top-7 whitespace-nowrap rounded-md bg-white px-2.5 py-0.5 text-[11px] font-mono text-[#111111] shadow-sm border border-[#E5E5E5] transition-all duration-200 ${
              copied ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1'
            }`}
          >
            {copyFeedbackLabel}
          </span>

          <motion.button
            ref={revealMeasureRef}
            type="button"
            onClick={handleCopy}
            tabIndex={0}
            aria-label={`点击复制${leftText}${rightText}：${revealedValue}`}
            animate={{
              opacity: isOpen ? 1 : 0,
              scale: isOpen ? 1 : 0.78,
            }}
            transition={
              prefersReduced
                ? { duration: 0 }
                : { duration: 0.4, ease: [0.16, 1, 0.3, 1] }
            }
            className={`inline-flex items-center justify-center gap-2 sm:gap-3 px-3.5 py-2 sm:px-6 sm:py-3.5 lg:px-7 lg:py-4 rounded-xl bg-[#111111] hover:bg-[#262626] active:scale-[0.98] text-white font-mono text-xs sm:text-base lg:text-xl font-medium tracking-tight sm:tracking-normal whitespace-nowrap shadow-[0_20px_44px_-14px_rgba(0,0,0,0.32)] transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#111111] ${
              isOpen ? 'pointer-events-auto' : 'pointer-events-none'
            }`}
          >
            <span className="tabular-nums">{revealedValue}</span>
            {copied ? (
              <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white shrink-0" />
            ) : (
              <Copy className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white/75 shrink-0" />
            )}
          </motion.button>
        </div>
      </div>
    </div>
  );
}

export function ContactSection() {
  const { content } = useSiteContent();
  const profile = content.profile;

  const fullBleedGrid = (
    <div
      style={{
        backgroundImage:
          'linear-gradient(to right, rgba(17, 17, 17, 0.065) 1px, transparent 1px), linear-gradient(to bottom, rgba(17, 17, 17, 0.065) 1px, transparent 1px)',
        backgroundSize: 'clamp(44px, 5.2vw, 76px) clamp(44px, 5.2vw, 76px)',
        backgroundPosition: 'center center',
      }}
      className="w-full h-full"
    />
  );

  return (
    <ParallaxChapter
      id="contact"
      zIndex={6}
      backdropSlot={fullBleedGrid}
      className="relative bg-[#F4F4F4] py-20 lg:py-24"
    >
      <footer className="relative z-10 w-full max-w-[1260px] mx-auto px-5 sm:px-8 xl:px-16 flex flex-col items-center justify-center">
        <div className="w-full max-w-[1040px] mx-auto">
          <EditorialReveal y={38} delay={0.04}>
            <KineticSplitContactRow
              indexLabel="01"
              leftText="我的"
              rightText="电话"
              revealedValue={profile.phone}
              copyFeedbackLabel="已复制电话"
              ariaLabel={`我的电话：${profile.phone}`}
            />
          </EditorialReveal>
          <EditorialReveal y={38} delay={0.12}>
            <KineticSplitContactRow
              indexLabel="02"
              leftText="我的"
              rightText="邮箱"
              revealedValue={profile.email}
              copyFeedbackLabel="已复制邮箱"
              ariaLabel={`我的邮箱：${profile.email}`}
            />
          </EditorialReveal>
        </div>

        {/* Primary Feishu External Portfolio & Resume Links */}
        <EditorialReveal
          y={32}
          delay={0.2}
          className="mt-12 sm:mt-14 flex flex-wrap items-center justify-center gap-4 sm:gap-5"
        >
          <a
            href={profile.feishuPortfolioUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center px-8 py-3.5 rounded-full bg-[#111111] hover:bg-[#2E2E2E] text-white text-sm font-medium transition-all duration-200 hover:-translate-y-0.5 shadow-[0_14px_30px_-14px_rgba(0,0,0,0.35)] whitespace-nowrap shrink-0"
          >
            <span>我的作品集</span>
          </a>

          <a
            href={profile.feishuResumeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center px-8 py-3.5 rounded-full bg-white hover:bg-[#FAFAFA] text-[#111111] border border-[#D4D4D4] hover:border-[#111111] text-sm font-medium transition-all duration-200 hover:-translate-y-0.5 whitespace-nowrap shrink-0"
          >
            <span>我的简历</span>
          </a>
        </EditorialReveal>
      </footer>
    </ParallaxChapter>
  );
}
