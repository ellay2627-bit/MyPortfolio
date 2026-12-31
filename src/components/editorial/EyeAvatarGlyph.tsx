import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';

interface EyeAvatarGlyphProps {
  tone?: 'light' | 'dark';
  measureRef?: React.Ref<HTMLSpanElement>;
  hidden?: boolean;
  dataAnchor?: string;
}

/**
 * Circular "O" Eye-Smile Glyph inside "HELL[O],我是":
 * - Non-clickable editorial typographic glyph matching font-light "HELL" stroke weight & cap-height
 * - Smoothly tracks cursor inside the circle orbit
 * - Playfully blinks at natural irregular intervals
 */
export function EyeAvatarGlyph({
  tone = 'light',
  measureRef,
  hidden = false,
  dataAnchor,
}: EyeAvatarGlyphProps) {
  const prefersReduced = useReducedMotion();
  const rootRef = useRef<HTMLSpanElement | null>(null);
  const eyePairRef = useRef<HTMLSpanElement | null>(null);
  const [blinking, setBlinking] = useState(false);

  const assignRef = (node: HTMLSpanElement | null) => {
    rootRef.current = node;
    if (typeof measureRef === 'function') {
      measureRef(node);
    } else if (measureRef && 'current' in measureRef) {
      (measureRef as React.MutableRefObject<HTMLSpanElement | null>).current = node;
    }
  };

  // Natural blinking loop (with occasional double-blink personality)
  useEffect(() => {
    if (prefersReduced) return;
    let blinkTimer = 0;
    let reopenTimer = 0;
    let cancelled = false;

    const scheduleNextBlink = () => {
      const delay = 2300 + Math.random() * 2300;
      blinkTimer = window.setTimeout(() => {
        if (cancelled) return;
        setBlinking(true);
        reopenTimer = window.setTimeout(() => {
          if (cancelled) return;
          setBlinking(false);
          if (Math.random() < 0.24) {
            window.setTimeout(() => {
              if (cancelled) return;
              setBlinking(true);
              window.setTimeout(() => {
                if (!cancelled) {
                  setBlinking(false);
                  scheduleNextBlink();
                }
              }, 115);
            }, 130);
          } else {
            scheduleNextBlink();
          }
        }, 125);
      }, delay);
    };

    scheduleNextBlink();
    return () => {
      cancelled = true;
      window.clearTimeout(blinkTimer);
      window.clearTimeout(reopenTimer);
    };
  }, [prefersReduced]);

  // Smooth global cursor eye tracking clamped cleanly inside the ring
  useEffect(() => {
    if (prefersReduced) return;

    const target = { x: 0, y: 0 };
    const current = { x: 0, y: 0 };
    let rafId = 0;
    let idleCounter = 0;

    const tick = () => {
      current.x += (target.x - current.x) * 0.16;
      current.y += (target.y - current.y) * 0.16;

      if (eyePairRef.current) {
        eyePairRef.current.style.transform = `translate3d(${current.x.toFixed(2)}em, ${current.y.toFixed(2)}em, 0)`;
      }

      const settled =
        Math.abs(target.x - current.x) < 0.0015 &&
        Math.abs(target.y - current.y) < 0.0015;
      if (settled) {
        idleCounter++;
        if (idleCounter > 12) {
          rafId = 0;
          return;
        }
      } else {
        idleCounter = 0;
      }
      rafId = requestAnimationFrame(tick);
    };

    const ensureRunning = () => {
      idleCounter = 0;
      if (!rafId) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const onMove = (e: MouseEvent) => {
      const el = rootRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy);
      const scale = Math.min(1, dist / 280);
      const angle = Math.atan2(dy, dx);

      target.x = Math.cos(angle) * scale * 0.12;
      target.y = Math.sin(angle) * scale * 0.085;
      ensureRunning();
    };

    const onLeave = () => {
      target.x = 0;
      target.y = 0;
      ensureRunning();
    };

    window.addEventListener('mousemove', onMove, { passive: true });
    document.addEventListener('mouseleave', onLeave);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseleave', onLeave);
    };
  }, [prefersReduced]);

  const strokeColor = tone === 'dark' ? '#FFFFFF' : '#111111';

  return (
    <span
      ref={assignRef}
      aria-hidden="true"
      data-hero-eye-anchor={dataAnchor}
      className="relative inline-flex shrink-0 items-center justify-center mx-[0.025em] rounded-full select-none pointer-events-none"
      style={{
        width: '0.79em',
        height: '0.79em',
        borderWidth: '0.075em',
        borderStyle: 'solid',
        borderColor: strokeColor,
        transform: 'translateY(-0.025em)',
        opacity: hidden ? 0 : 1,
      }}
    >
      <span
        ref={eyePairRef}
        className="inline-flex items-center justify-center gap-[0.12em] will-change-transform"
      >
        {[0, 1].map((eyeIdx) => (
          <span
            key={eyeIdx}
            className="inline-block rounded-full transition-transform duration-150 ease-out"
            style={{
              width: '0.07em',
              height: '0.195em',
              backgroundColor: strokeColor,
              transform: blinking ? 'scaleY(0.1)' : 'scaleY(1)',
            }}
          />
        ))}
      </span>
    </span>
  );
}
