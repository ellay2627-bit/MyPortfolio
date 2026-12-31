import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react';
import { Menu, X } from 'lucide-react';
import { scrollToChapter } from './ParallaxChapter';

interface NavbarProps {
  onOpenArchive: () => void;
  onNavigateHomeSection?: (href: string) => void;
}

const NAV_LINKS = [
  { href: '#about', label: '了解我' },
  { href: '#work', label: '代表作品' },
  { href: '#philosophy', label: 'AI与我' },
  { href: '#honors', label: '荣誉' },
];

/**
 * Staggered Character Flip-Up Hover (inspired by davidecarusio.it)
 * Each character sits in an overflow-hidden slot and flips smoothly upward on hover.
 */
export function FlipHoverText({ text }: { text: string }) {
  const prefersReduced = useReducedMotion();
  const chars = Array.from(text);

  if (prefersReduced) {
    return <span>{text}</span>;
  }

  return (
    <span className="inline-flex items-center">
      {chars.map((ch, idx) => (
        <span
          key={`${text}-${idx}`}
          className="relative inline-block overflow-hidden h-[1.25em] leading-[1.25em]"
        >
          <span
            style={{ transitionDelay: `${idx * 22}ms` }}
            className="block transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-full"
          >
            {ch === ' ' ? '\u00A0' : ch}
          </span>
          <span
            aria-hidden="true"
            style={{ transitionDelay: `${idx * 22}ms` }}
            className="block absolute left-0 top-full w-full transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-full"
          >
            {ch === ' ' ? '\u00A0' : ch}
          </span>
        </span>
      ))}
    </span>
  );
}

export function Navbar({ onOpenArchive, onNavigateHomeSection }: NavbarProps) {
  const [activeSection, setActiveSection] = useState('');
  const [stageTheme, setStageTheme] = useState<'light' | 'dark' | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const prefersReduced = useReducedMotion();

  const logoX = useMotionValue(0);
  const logoY = useMotionValue(0);
  const smoothLogoX = useSpring(logoX, { stiffness: 320, damping: 24 });
  const smoothLogoY = useSpring(logoY, { stiffness: 320, damping: 24 });

  useEffect(() => {
    const onStageTheme = (e: Event) => {
      const detail = (e as CustomEvent<'light' | 'dark' | null>).detail;
      setStageTheme(detail);
    };
    window.addEventListener('portfolio:stage-theme', onStageTheme);
    return () => window.removeEventListener('portfolio:stage-theme', onStageTheme);
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY < 160) {
        setActiveSection('');
        return;
      }
      const probeY = Math.min(280, Math.max(140, Math.round(window.innerHeight * 0.28)));
      let current = '';
      for (const link of NAV_LINKS) {
        const el = document.querySelector(link.href);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= probeY) {
          current = link.href;
        }
      }
      const contactEl = document.querySelector('#contact');
      if (contactEl && contactEl.getBoundingClientRect().top <= probeY) {
        current = '';
      }
      setActiveSection(current);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll, { passive: true });
    handleScroll();
    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
    };
  }, []);

  const isOverDark =
    stageTheme !== null
      ? stageTheme === 'dark'
      : activeSection === '#about' || activeSection === '#philosophy';

  const handleLinkClick = (href: string) => {
    setMobileOpen(false);
    if (onNavigateHomeSection) {
      onNavigateHomeSection(href);
      return;
    }
    scrollToChapter(href);
  };

  return (
    <header
      data-cursor-theme={isOverDark ? 'dark' : 'light'}
      className={`fixed top-0 left-0 right-0 z-40 pointer-events-none ${
        mobileOpen ? 'bg-[#111111] text-white' : 'bg-transparent text-white mix-blend-difference'
      }`}
    >
      <div className="w-full max-w-[2560px] mx-auto px-5 sm:px-10 lg:px-16 xl:px-[88px] h-16 flex items-center justify-between gap-8">
        {/* Left Group: Wordmark + Navigation Links Together */}
        <div className="flex items-center gap-8 lg:gap-12">
          <motion.a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              handleLinkClick('#top');
            }}
            onMouseMove={(e) => {
              if (prefersReduced) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const dx = (e.clientX - (rect.left + rect.width / 2)) * 0.24;
              const dy = (e.clientY - (rect.top + rect.height / 2)) * 0.24;
              logoX.set(dx);
              logoY.set(dy);
            }}
            onMouseLeave={() => {
              logoX.set(0);
              logoY.set(0);
            }}
            style={prefersReduced ? undefined : { x: smoothLogoX, y: smoothLogoY }}
            className="group pointer-events-auto text-base sm:text-lg font-semibold tracking-tight whitespace-nowrap shrink-0 text-white"
          >
            <FlipHoverText text="Ellay" />
          </motion.a>

          <nav className="hidden md:flex items-center gap-7 lg:gap-8 text-sm font-medium pointer-events-auto">
            {NAV_LINKS.map((link) => {
              const isActive = activeSection === link.href;
              return (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={(e) => {
                    e.preventDefault();
                    handleLinkClick(link.href);
                  }}
                  className={`group relative py-1 whitespace-nowrap shrink-0 transition-opacity duration-200 ${
                    isActive ? 'text-white opacity-100' : 'text-white/80 hover:text-white hover:opacity-100'
                  }`}
                >
                  <FlipHoverText text={link.label} />
                  {isActive && (
                    <motion.span
                      layoutId="top-nav-underline"
                      className="absolute left-0 right-0 -bottom-0.5 h-[1.5px] bg-white"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    />
                  )}
                </a>
              );
            })}
          </nav>
        </div>

        {/* Right Actions (Inverted Per-Pixel via Header mix-blend-difference) */}
        <div className="flex items-center gap-2.5 shrink-0 pointer-events-auto">
          <button
            type="button"
            onClick={onOpenArchive}
            className="group hidden md:inline-flex items-center justify-center px-5 py-2 text-xs font-medium rounded-full border border-white/55 hover:border-white text-white bg-transparent transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FlipHoverText text="我的作品" />
          </button>

          <button
            type="button"
            onClick={() => handleLinkClick('#contact')}
            className="group hidden md:inline-flex items-center justify-center px-5 py-2 text-xs font-medium rounded-full bg-white text-[#111111] hover:bg-white/90 transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FlipHoverText text="联系" />
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((p) => !p)}
            aria-label={mobileOpen ? '关闭菜单' : '打开菜单'}
            aria-expanded={mobileOpen}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-full text-white hover:opacity-75 transition-opacity"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="md:hidden pointer-events-auto border-t border-white/10 bg-[#111111] text-white px-5 pb-5 pt-2"
          >
            <nav className="flex flex-col">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={(e) => {
                    e.preventDefault();
                    handleLinkClick(link.href);
                  }}
                  className="py-3 text-base font-medium border-b border-white/10 last:border-none text-white"
                >
                  {link.label}
                </a>
              ))}
              <div className="mt-3 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenArchive();
                  }}
                  className="w-full py-3 px-4 text-sm font-medium rounded-full border border-white/30 hover:border-white text-white transition-colors"
                >
                  我的作品
                </button>
                <button
                  type="button"
                  onClick={() => handleLinkClick('#contact')}
                  className="w-full py-3 px-4 text-sm font-medium rounded-full bg-white text-[#111111] hover:bg-[#E5E5E5] transition-colors"
                >
                  联系
                </button>
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
