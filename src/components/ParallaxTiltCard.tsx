import { ReactNode, useRef, useState } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react';

interface ParallaxTiltCardProps {
  children: ReactNode;
  className?: string;
  maxTilt?: number;
  glowTone?: 'light' | 'dark';
  glowSize?: number;
  disabled?: boolean;
}

/**
 * Subtle 3D perspective tilt + cursor-following monochrome light sheen.
 * Strictly grayscale/neutral alpha — zero chromatic tinting.
 */
export function ParallaxTiltCard({
  children,
  className = '',
  maxTilt = 5.5,
  glowTone = 'dark',
  glowSize = 260,
  disabled = false,
}: ParallaxTiltCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const prefersReduced = useReducedMotion();
  const [hovered, setHovered] = useState(false);
  const [glowPos, setGlowPos] = useState({ x: 50, y: 50 });

  const rawRotateX = useMotionValue(0);
  const rawRotateY = useMotionValue(0);

  const rotateX = useSpring(rawRotateX, { stiffness: 260, damping: 24, mass: 0.6 });
  const rotateY = useSpring(rawRotateY, { stiffness: 260, damping: 24, mass: 0.6 });

  const isDisabled = Boolean(disabled || prefersReduced);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isDisabled || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));

    rawRotateY.set((px - 0.5) * 2 * maxTilt);
    rawRotateX.set((0.5 - py) * 2 * maxTilt);
    setGlowPos({ x: px * 100, y: py * 100 });
  };

  const handleMouseEnter = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isDisabled) return;
    setHovered(true);
    handleMouseMove(e);
  };

  const handleMouseLeave = () => {
    setHovered(false);
    rawRotateX.set(0);
    rawRotateY.set(0);
  };

  const sheenGradient =
    glowTone === 'light'
      ? `radial-gradient(${glowSize}px circle at ${glowPos.x}% ${glowPos.y}%, rgba(255, 255, 255, 0.85), rgba(255, 255, 255, 0.25) 35%, transparent 70%)`
      : `radial-gradient(${glowSize}px circle at ${glowPos.x}% ${glowPos.y}%, rgba(255, 255, 255, 0.22), rgba(255, 255, 255, 0.06) 40%, transparent 72%)`;

  return (
    <motion.div
      ref={cardRef}
      onMouseEnter={handleMouseEnter}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={
        isDisabled
          ? undefined
          : {
              transformPerspective: 960,
              rotateX,
              rotateY,
            }
      }
      className={`relative will-change-transform ${className}`}
    >
      {children}
      {!isDisabled && (
        <div
          aria-hidden="true"
          style={{ background: sheenGradient }}
          className={`pointer-events-none absolute inset-0 z-30 rounded-[inherit] transition-opacity duration-300 ${
            hovered ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </motion.div>
  );
}
