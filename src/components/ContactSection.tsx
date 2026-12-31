import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowUpRight, Check, Copy } from 'lucide-react';
import { useSiteContent } from '../data/siteStore';
import { FlipHoverText } from './Navbar';

interface KineticSplitRowProps {
  leftText: string;
  rightText: string;
  revealedValue: string;
  copyFeedbackLabel: string;
  ariaLabel: string;
  rowRef?: React.Ref<HTMLDivElement>;
  leftPeekRef?: React.Ref<HTMLDivElement>;
  rightPeekRef?: React.Ref<HTMLDivElement>;
}

function clamp01(v: number) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeOutCubic(t: number) {
  return 1 - Math.pow(1 - t, 3);
}

function KineticSplitContactRow({
  leftText,
  rightText,
  revealedValue,
  copyFeedbackLabel,
  ariaLabel,
  rowRef,
  leftPeekRef,
  rightPeekRef,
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
    <div ref={rowRef} className="will-change-[transform,opacity]">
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
          <div ref={leftPeekRef} className="will-change-transform">
            <motion.span
              animate={{ x: isOpen ? -splitShift : 0 }}
              transition={springTransition}
              className={`inline-block text-[clamp(1.75rem,7.6vw,5.25rem)] font-semibold tracking-tight leading-none whitespace-nowrap transition-colors duration-300 ${
                isOpen ? 'text-[#000000]' : 'text-[#111111]'
              }`}
            >
              {leftText}
            </motion.span>
          </div>

          <div ref={rightPeekRef} className="will-change-transform">
            <motion.span
              animate={{ x: isOpen ? splitShift : 0 }}
              transition={springTransition}
              className={`inline-block relative text-[clamp(1.75rem,7.6vw,5.25rem)] font-semibold tracking-tight leading-none whitespace-nowrap transition-colors duration-300 ${
                isOpen ? 'text-[#000000]' : 'text-[#111111]'
              }`}
            >
              {rightText}
            </motion.span>
          </div>

          {/* Center Pop-In Monochrome Action Block */}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 flex flex-col items-center">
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
    </div>
  );
}

/**
 * Curtain-Revealed Parallax Contact Section:
 * Tucked directly beneath Honors (z-[10] behind z-[24]). Uses direct getBoundingClientRect()
 * lift measurement so text and buttons NEVER get stuck invisible/grey and cleanly enter/exit with Honors.
 */
function splitContactLabel(label: string, fallbackLeft: string, fallbackRight: string): [string, string] {
  const clean = (label || '').trim();
  const chars = Array.from(clean);
  if (chars.length < 2) return [fallbackLeft, fallbackRight];
  const mid = Math.ceil(chars.length / 2);
  return [chars.slice(0, mid).join(''), chars.slice(mid).join('')];
}

export function ContactSection() {
  const { content } = useSiteContent();
  const profile = content.profile;
  const copy = content.homeCopy;
  const [phoneLeft, phoneRight] = splitContactLabel(copy?.contactPhoneLabel || '我的电话', '我的', '电话');
  const [emailLeft, emailRight] = splitContactLabel(copy?.contactEmailLabel || '我的邮箱', '我的', '邮箱');
  const phoneLabelFull = `${phoneLeft}${phoneRight}`;
  const emailLabelFull = `${emailLeft}${emailRight}`;
  const worksCta = (copy?.contactWorksCta || '我的作品集').trim() || '我的作品集';
  const resumeCta = (copy?.contactResumeCta || '我的简历').trim() || '我的简历';
  const prefersReduced = useReducedMotion();
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(min-width: 1024px)').matches
      : true
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = () => setIsDesktop(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const enableCurtainMotion = isDesktop && !prefersReduced;
  const trackRef = useRef<HTMLDivElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const footerWrapRef = useRef<HTMLElement | null>(null);
  const row1Ref = useRef<HTMLDivElement | null>(null);
  const row2Ref = useRef<HTMLDivElement | null>(null);
  const ctaRef = useRef<HTMLDivElement | null>(null);
  const row1LeftRef = useRef<HTMLDivElement | null>(null);
  const row1RightRef = useRef<HTMLDivElement | null>(null);
  const row2LeftRef = useRef<HTMLDivElement | null>(null);
  const row2RightRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!enableCurtainMotion) {
      if (gridRef.current) gridRef.current.style.opacity = '1';
      if (footerWrapRef.current) footerWrapRef.current.style.transform = 'none';
      [row1Ref.current, row2Ref.current, ctaRef.current].forEach((el) => {
        if (!el) return;
        el.style.transform = 'none';
        el.style.opacity = '1';
      });
      [row1LeftRef.current, row1RightRef.current, row2LeftRef.current, row2RightRef.current].forEach((el) => {
        if (el) el.style.transform = 'none';
      });
      return;
    }

    let rafId = 0;
    const syncCurtain = () => {
      rafId = 0;
      const track = trackRef.current;
      if (!track) return;
      const rect = track.getBoundingClientRect();
      const vh = window.innerHeight || 900;
      const liftDistance = Math.max(1, rect.height - vh);
      // revealP: 0 when Honors sits flush over Contact (rect.top === 0), 1 when Honors lifts off top (rect.top === -liftDistance)
      const revealP = clamp01(-rect.top / liftDistance);

      if (gridRef.current) {
        const gAlpha = easeOutCubic(clamp01((revealP - 0.08) / 0.50));
        gridRef.current.style.opacity = `${gAlpha.toFixed(3)}`;
      }

      if (footerWrapRef.current) {
        const depthT = easeOutCubic(clamp01((revealP - 0.04) / 0.72));
        const yPx = (1 - depthT) * 56;
        const scale = 0.96 + depthT * 0.04;
        footerWrapRef.current.style.transform = `translate3d(0, ${yPx.toFixed(
          1
        )}px, 0) scale(${scale.toFixed(4)})`;
      }

      const t1 = easeOutCubic(clamp01((revealP - 0.06) / 0.42));
      if (row1Ref.current) {
        row1Ref.current.style.transform = `translate3d(0, ${((1 - t1) * 44).toFixed(1)}px, 0)`;
        row1Ref.current.style.opacity = `${t1.toFixed(3)}`;
      }

      const t2 = easeOutCubic(clamp01((revealP - 0.14) / 0.44));
      if (row2Ref.current) {
        row2Ref.current.style.transform = `translate3d(0, ${((1 - t2) * 52).toFixed(1)}px, 0)`;
        row2Ref.current.style.opacity = `${t2.toFixed(3)}`;
      }

      const t3 = easeOutCubic(clamp01((revealP - 0.22) / 0.44));
      if (ctaRef.current) {
        ctaRef.current.style.transform = `translate3d(0, ${((1 - t3) * 38).toFixed(1)}px, 0)`;
        ctaRef.current.style.opacity = `${t3.toFixed(3)}`;
      }

      const peek1 = Math.sin(clamp01((revealP - 0.28) / 0.68) * Math.PI) * 22;
      const peek2 = Math.sin(clamp01((revealP - 0.34) / 0.64) * Math.PI) * 22;
      if (row1LeftRef.current) row1LeftRef.current.style.transform = `translate3d(${(-peek1).toFixed(1)}px, 0, 0)`;
      if (row1RightRef.current) row1RightRef.current.style.transform = `translate3d(${peek1.toFixed(1)}px, 0, 0)`;
      if (row2LeftRef.current) row2LeftRef.current.style.transform = `translate3d(${(-peek2).toFixed(1)}px, 0, 0)`;
      if (row2RightRef.current) row2RightRef.current.style.transform = `translate3d(${peek2.toFixed(1)}px, 0, 0)`;
    };

    const requestSync = () => {
      if (!rafId) rafId = requestAnimationFrame(syncCurtain);
    };

    syncCurtain();
    window.addEventListener('scroll', requestSync, { passive: true });
    window.addEventListener('resize', requestSync, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', requestSync);
      window.removeEventListener('resize', requestSync);
    };
  }, [enableCurtainMotion]);

  return (
    <div
      ref={trackRef}
      className="relative z-[10] lg:-mt-[100svh] lg:h-[200svh]"
    >
      {/* Sentinel positioned right when Honors finishes lifting off top of viewport */}
      <div
        id="contact"
        data-chapter-sentinel="contact"
        className="lg:absolute lg:left-0 lg:top-[100svh] h-0 w-full pointer-events-none"
        aria-hidden="true"
      />

      <section
        data-cursor-theme="light"
        className="relative min-h-[100svh] lg:sticky lg:top-0 lg:h-[100svh] flex flex-col justify-center overflow-hidden bg-[#FCFCFC] py-20 lg:py-24"
      >
        {/* Echoing Architectural Grid Backdrop */}
        <div
          ref={gridRef}
          aria-hidden="true"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(17, 17, 17, 0.065) 1px, transparent 1px), linear-gradient(to bottom, rgba(17, 17, 17, 0.065) 1px, transparent 1px)',
            backgroundSize: 'clamp(44px, 5.2vw, 76px) clamp(44px, 5.2vw, 76px)',
            backgroundPosition: 'center center',
          }}
          className="pointer-events-none absolute inset-0 z-0 will-change-[opacity]"
        />

        {/* Parallax Depth Container Uncovered Under Honors */}
        <footer
          ref={footerWrapRef}
          className="relative z-10 w-full max-w-[2560px] mx-auto px-5 sm:px-10 lg:px-16 xl:px-[88px] flex flex-col items-center justify-center will-change-transform"
        >
          <div className="w-full max-w-[1040px] mx-auto">
            <KineticSplitContactRow
              leftText={phoneLeft}
              rightText={phoneRight}
              revealedValue={profile.phone}
              copyFeedbackLabel={`已复制${phoneRight}`}
              ariaLabel={`${phoneLabelFull}：${profile.phone}`}
              rowRef={row1Ref}
              leftPeekRef={row1LeftRef}
              rightPeekRef={row1RightRef}
            />
            <KineticSplitContactRow
              leftText={emailLeft}
              rightText={emailRight}
              revealedValue={profile.email}
              copyFeedbackLabel={`已复制${emailRight}`}
              ariaLabel={`${emailLabelFull}：${profile.email}`}
              rowRef={row2Ref}
              leftPeekRef={row2LeftRef}
              rightPeekRef={row2RightRef}
            />
          </div>

          <div
            ref={ctaRef}
            className="mt-12 sm:mt-14 flex flex-wrap items-center justify-center gap-4 sm:gap-5 will-change-[transform,opacity]"
          >
            <a
              href={profile.feishuPortfolioUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-cursor="view"
              className="group inline-flex items-center justify-center gap-2.5 h-11 px-6 rounded-full bg-[#111111] hover:bg-[#2E2E2E] text-white text-xs sm:text-sm font-medium tracking-wide transition-all duration-300 shadow-[0_14px_30px_-14px_rgba(0,0,0,0.35)] whitespace-nowrap shrink-0"
            >
              <FlipHoverText text={worksCta} />
              <ArrowUpRight className="w-4 h-4 shrink-0 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </a>

            <a
              href={profile.feishuResumeUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-cursor="view"
              className="group inline-flex items-center justify-center gap-2.5 h-11 px-6 rounded-full bg-white hover:bg-[#F7F7F7] text-[#111111] border border-[#D4D4D4] hover:border-[#111111] text-xs sm:text-sm font-medium tracking-wide transition-all duration-300 whitespace-nowrap shrink-0"
            >
              <FlipHoverText text={resumeCta} />
              <ArrowUpRight className="w-4 h-4 shrink-0 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </a>
          </div>
        </footer>
      </section>
    </div>
  );
}
