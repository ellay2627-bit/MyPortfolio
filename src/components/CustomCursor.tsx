import { useEffect, useState } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react';

type CursorVariant = 'default' | 'pointer' | 'view';

export function CustomCursor() {
  const [enabled, setEnabled] = useState(false);
  const [visible, setVisible] = useState(false);
  const [variant, setVariant] = useState<CursorVariant>('default');
  const [darkSurface, setDarkSurface] = useState(false);
  const [prominentSurface, setProminentSurface] = useState(false);
  const prefersReduced = useReducedMotion();

  const cursorX = useMotionValue(-100);
  const cursorY = useMotionValue(-100);

  const springX = useSpring(cursorX, { stiffness: 640, damping: 38, mass: 0.35 });
  const springY = useSpring(cursorY, { stiffness: 640, damping: 38, mass: 0.35 });

  useEffect(() => {
    if (prefersReduced) {
      setEnabled(false);
      document.documentElement.classList.remove('custom-cursor-active');
      return;
    }

    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const updateMatch = () => {
      const ok = mq.matches;
      setEnabled(ok);
      if (ok) {
        document.documentElement.classList.add('custom-cursor-active');
      } else {
        document.documentElement.classList.remove('custom-cursor-active');
      }
    };

    updateMatch();
    mq.addEventListener('change', updateMatch);
    return () => {
      mq.removeEventListener('change', updateMatch);
      document.documentElement.classList.remove('custom-cursor-active');
    };
  }, [prefersReduced]);

  useEffect(() => {
    if (!enabled) return;

    const handleMove = (e: MouseEvent) => {
      cursorX.set(e.clientX);
      cursorY.set(e.clientY);
      if (!visible) setVisible(true);

      const target = e.target as HTMLElement | null;
      if (!target) {
        setVariant('default');
        setDarkSurface(false);
        setProminentSurface(false);
        return;
      }

      const themeHost = target.closest('[data-cursor-theme]');
      const isDark = themeHost?.getAttribute('data-cursor-theme') === 'dark';
      setDarkSurface(isDark);

      const isProminent = Boolean(target.closest('[data-cursor-prominent="true"]'));
      setProminentSurface(isProminent);

      const explicitInteractive = target.closest(
        'a, button, input, textarea, [role="button"]'
      );
      const viewHost = target.closest('[data-cursor="view"]');

      if (
        viewHost &&
        (!explicitInteractive ||
          viewHost === explicitInteractive ||
          explicitInteractive.contains(viewHost))
      ) {
        setVariant('view');
        return;
      }

      if (explicitInteractive) {
        setVariant('pointer');
        return;
      }

      setVariant('default');
    };

    const handleLeave = () => setVisible(false);

    window.addEventListener('mousemove', handleMove, { passive: true });
    document.addEventListener('mouseleave', handleLeave);

    return () => {
      window.removeEventListener('mousemove', handleMove);
      document.removeEventListener('mouseleave', handleLeave);
    };
  }, [enabled, visible, cursorX, cursorY]);

  if (!enabled || !visible) return null;

  const size =
    variant === 'view'
      ? 60
      : variant === 'pointer'
      ? prominentSurface
        ? 28
        : 24
      : prominentSurface
      ? 18
      : 8;

  const bgColor =
    variant === 'view'
      ? darkSurface
        ? '#FFFFFF'
        : '#111111'
      : variant === 'pointer'
      ? darkSurface
        ? 'rgba(255, 255, 255, 0.2)'
        : 'rgba(17, 17, 17, 0.1)'
      : prominentSurface
      ? darkSurface
        ? 'rgba(255, 255, 255, 0.22)'
        : 'rgba(17, 17, 17, 0.12)'
      : darkSurface
      ? '#FFFFFF'
      : '#111111';

  const borderColor = darkSurface ? '#FFFFFF' : '#111111';
  const viewTextColor = darkSurface ? 'text-[#111111]' : 'text-white';
  const contrastShadow = darkSurface
    ? '0 0 0 1.5px rgba(17, 17, 17, 0.6), 0 4px 14px rgba(0, 0, 0, 0.35)'
    : prominentSurface
    ? '0 0 0 1.5px rgba(255, 255, 255, 0.8), 0 4px 12px rgba(0, 0, 0, 0.16)'
    : 'none';

  return (
    <motion.div
      aria-hidden="true"
      className="fixed top-0 left-0 z-[99999] pointer-events-none flex items-center justify-center rounded-full"
      style={{
        x: springX,
        y: springY,
        translateX: '-50%',
        translateY: '-50%',
        boxShadow: contrastShadow,
      }}
      animate={{
        width: size,
        height: size,
        backgroundColor: bgColor,
        borderWidth: variant === 'pointer' || prominentSurface ? 1.5 : 0,
        borderColor,
      }}
      transition={{ type: 'spring', stiffness: 580, damping: 34 }}
    >
      {prominentSurface && variant !== 'view' && (
        <span
          className={`w-1.5 h-1.5 rounded-full pointer-events-none ${
            darkSurface ? 'bg-white' : 'bg-[#111111]'
          }`}
        />
      )}

      {variant === 'view' && (
        <motion.span
          initial={{ opacity: 0, scale: 0.7 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.15 }}
          className={`text-[11px] font-mono tracking-wider uppercase select-none ${viewTextColor}`}
        >
          View
        </motion.span>
      )}
    </motion.div>
  );
}

