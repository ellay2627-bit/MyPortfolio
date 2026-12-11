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

export function Navbar({ onOpenArchive, onNavigateHomeSection }: NavbarProps) {
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);
  const prefersReduced = useReducedMotion();

  const logoX = useMotionValue(0);
  const logoY = useMotionValue(0);
  const smoothLogoX = useSpring(logoX, { stiffness: 320, damping: 24 });
  const smoothLogoY = useSpring(logoY, { stiffness: 320, damping: 24 });

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
      if (window.scrollY < 200) {
        setActiveSection('');
        return;
      }
      const offsets = NAV_LINKS.map((link) => {
        const el = document.querySelector(link.href);
        if (!el) return { id: link.href, dist: Infinity };
        return { id: link.href, dist: Math.abs(el.getBoundingClientRect().top - 140) };
      });
      const nearest = offsets.reduce((a, b) => (b.dist < a.dist ? b : a));
      setActiveSection(nearest.id);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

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
      className={`fixed top-0 left-0 right-0 z-40 transition-colors duration-300 ${
        scrolled
          ? 'bg-[#FAFAFA]/88 backdrop-blur-md border-b border-[#E5E5E5]'
          : 'bg-[#FAFAFA]/65 backdrop-blur-sm border-b border-transparent'
      }`}
    >
      <div className="max-w-[1460px] mx-auto px-5 sm:px-10 xl:px-20 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-Element Magnetic Wordmark */}
        <motion.a
          href="#"
          onClick={(e) => {
            e.preventDefault();
            handleLinkClick('#top');
          }}
          onMouseMove={(e) => {
            if (prefersReduced) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const dx = (e.clientX - (rect.left + rect.width / 2)) * 0.25;
            const dy = (e.clientY - (rect.top + rect.height / 2)) * 0.25;
            logoX.set(dx);
            logoY.set(dy);
          }}
          onMouseLeave={() => {
            logoX.set(0);
            logoY.set(0);
          }}
          style={prefersReduced ? undefined : { x: smoothLogoX, y: smoothLogoY }}
          className="text-base sm:text-lg font-semibold tracking-tight text-[#111111] whitespace-nowrap shrink-0 hover:text-[#595959] transition-colors"
        >
          Ellay
        </motion.a>

        {/* Zone 2: Center Anchor Menu (Without Contact) */}
        <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-[#595959]">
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
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors duration-150 ${
                  isActive ? 'text-[#111111]' : 'hover:text-[#111111]'
                }`}
              >
                {link.label}
                {isActive && (
                  <motion.span
                    layoutId="top-nav-underline"
                    className="absolute left-0 right-0 -bottom-0.5 h-[1.5px] bg-[#111111]"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  />
                )}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Right Actions ("我的作品" Opens Works List, "联系" Scrolls to Contact) */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenArchive}
            className="hidden md:inline-flex items-center justify-center px-5 py-2 text-xs font-medium text-[#111111] bg-white hover:bg-[#F2F2F2] border border-[#D4D4D4] hover:border-[#111111] rounded-full transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            我的作品
          </button>

          <button
            type="button"
            onClick={() => handleLinkClick('#contact')}
            className="hidden md:inline-flex items-center justify-center px-5 py-2 text-xs font-medium text-white bg-[#111111] hover:bg-[#333333] rounded-full transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            联系
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((p) => !p)}
            aria-label={mobileOpen ? '关闭菜单' : '打开菜单'}
            aria-expanded={mobileOpen}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-full text-[#111111] hover:bg-[#F2F2F2] transition-colors"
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
            className="md:hidden border-b border-[#E5E5E5] bg-[#FAFAFA] px-5 pb-5 pt-2"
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
                  className="py-3 text-base font-medium text-[#111111] border-b border-[#E5E5E5]/70 last:border-none"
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
                  className="w-full py-3 px-4 text-sm font-medium text-[#111111] bg-white border border-[#D4D4D4] hover:border-[#111111] rounded-full transition-colors"
                >
                  我的作品
                </button>
                <button
                  type="button"
                  onClick={() => handleLinkClick('#contact')}
                  className="w-full py-3 px-4 text-sm font-medium text-white bg-[#111111] hover:bg-[#333333] rounded-full transition-colors"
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
