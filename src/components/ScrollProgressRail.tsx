import { motion, useScroll, useSpring } from 'motion/react';

export function ScrollProgressRail() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 260,
    damping: 32,
    restDelta: 0.001,
  });

  return (
    <motion.div
      aria-hidden="true"
      className="fixed top-0 left-0 right-0 h-[1.5px] bg-white mix-blend-difference origin-left z-50 pointer-events-none"
      style={{ scaleX }}
    />
  );
}
