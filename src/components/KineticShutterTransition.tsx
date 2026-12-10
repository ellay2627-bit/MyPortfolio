import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

interface KineticShutterTransitionProps {
  active: boolean;
  label?: string;
}

const BANDS = [0, 1, 2, 3];

/**
 * Shortscut.com/launches-inspired 4-column staggered architectural shutter transition.
 * Runs cleanly during route/view swaps without blocking pointer events at rest.
 */
export function KineticShutterTransition({
  active,
  label,
}: KineticShutterTransitionProps) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) return null;

  return (
    <AnimatePresence>
      {active && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[95] pointer-events-none grid grid-cols-4"
        >
          {BANDS.map((band) => (
            <motion.div
              key={band}
              initial={{ scaleY: 0 }}
              animate={{ scaleY: 1 }}
              exit={{ scaleY: 0 }}
              transition={{
                duration: 0.38,
                delay: band * 0.045,
                ease: [0.77, 0, 0.175, 1],
              }}
              style={{ transformOrigin: band % 2 === 0 ? 'bottom' : 'top' }}
              className="w-full h-full bg-[#111111]"
            />
          ))}

          {label && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22 }}
              className="fixed inset-0 flex items-center justify-center text-white font-mono text-xs sm:text-sm tracking-[0.22em] uppercase"
            >
              {label}
            </motion.div>
          )}
        </div>
      )}
    </AnimatePresence>
  );
}
