import { useEffect, useRef } from 'react';
import { useReducedMotion } from 'motion/react';

interface EditorialGridBackdropProps {
  containerRef: React.RefObject<HTMLDivElement | null>;
  tone?: 'light' | 'dark';
  pulseKey?: number;
  active?: boolean;
}

interface GridWave {
  startTime: number;
  duration: number;
}

interface ClickCascade {
  cx: number; // grid column coordinate (float)
  cy: number; // grid row coordinate (float)
  startTime: number;
  duration: number;
  maxRadiusCells: number;
}

/** Deterministic pseudo-random [0..1) so twinkle patterns never flicker on resize */
function hashCell(col: number, row: number, salt: number): number {
  const n = Math.sin(col * 127.1 + row * 311.7 + salt * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Hero Architectural Shape Grid combining:
 * - Refined ~46px (50px ultra-wide) crisp 0.5px monochrome square grid with radial edge fade (Fade: 1)
 * - Subtle ambient twinkle (0.15) throttled when idle for low CPU/GPU usage
 * - Silky flowing cursor trail (Radius: 1.5, Fill Opacity: 0.1, Trail: 0.25s feel) with path interpolation
 * - Iconic dramatic column-staggered upward shockwave (column wash + bright seams + lit rungs + dots)
 *   synced to Hero character flips
 * - Click Cascade Easter Egg: clicking empty Hero area launches a radial square-cell ripple outward
 */
export function EditorialGridBackdrop({
  containerRef,
  tone = 'light',
  pulseKey = 0,
  active = true,
}: EditorialGridBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wavesRef = useRef<GridWave[]>([]);
  const cascadesRef = useRef<ClickCascade[]>([]);
  const prevPulseRef = useRef(pulseKey);
  const activeRef = useRef(active);
  activeRef.current = active;
  const wakeRef = useRef<(() => void) | null>(null);
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (pulseKey !== prevPulseRef.current) {
      prevPulseRef.current = pulseKey;
      if (!prefersReduced && activeRef.current) {
        wavesRef.current.push({
          startTime: performance.now(),
          duration: 1450,
        });
        if (wavesRef.current.length > 3) {
          wavesRef.current.shift();
        }
        wakeRef.current?.();
      }
    }
  }, [pulseKey, prefersReduced]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isDark = tone === 'dark';
    const inkRgb = isDark ? '255, 255, 255' : '17, 17, 17';
    const lineColor = isDark ? 'rgba(255, 255, 255, 0.06)' : '#ECECEC';
    const borderRgb = isDark ? '255, 255, 255' : '163, 163, 163';

    const hoverRadiusCells = 1.5;
    const maxFillOpacity = 0.1;
    const maxBorderOpacity = isDark ? 0.45 : 0.92;
    const twinkleChance = 0.15;
    // Tuned for a silky ~0.25s ReactBits lingering trail decay
    const trailDecayRate = 4.2;

    let width = 0;
    let height = 0;
    let cellSize = 46;
    let cols = 0;
    let rows = 0;
    let offsetX = 0;
    let offsetY = 0;

    let cellHeat = new Float32Array(0);
    let twinklePhase = new Float32Array(0);
    let twinkleSpeed = new Float32Array(0);
    let activeTrailCount = 0;

    const prevPointer = { x: -9999, y: -9999, valid: false };
    let rafId = 0;
    let idleTimer = 0;
    let isVisible = true;
    let lastFrameTime = 0;
    let lastTwinkleDraw = 0;
    let drawFn: ((now: number) => void) | null = null;

    const clearIdleTimer = () => {
      if (idleTimer) {
        window.clearTimeout(idleTimer);
        idleTimer = 0;
      }
    };

    const ensureRunning = () => {
      if (
        !drawFn ||
        !activeRef.current ||
        !isVisible ||
        document.hidden ||
        canvas.offsetParent === null
      ) {
        return;
      }
      clearIdleTimer();
      if (!rafId) {
        rafId = requestAnimationFrame(drawFn);
      }
    };

    const stampAt = (px: number, py: number) => {
      if (cols <= 0 || rows <= 0 || cellSize <= 0) return;
      const fx = (px - offsetX) / cellSize;
      const fy = (py - offsetY) / cellSize;
      const minC = Math.max(0, Math.floor(fx - hoverRadiusCells));
      const maxC = Math.min(cols - 1, Math.ceil(fx + hoverRadiusCells));
      const minR = Math.max(0, Math.floor(fy - hoverRadiusCells));
      const maxR = Math.min(rows - 1, Math.ceil(fy + hoverRadiusCells));

      for (let r = minR; r <= maxR; r++) {
        const dy = r + 0.5 - fy;
        for (let c = minC; c <= maxC; c++) {
          const dx = c + 0.5 - fx;
          const dist = Math.hypot(dx, dy);
          if (dist > hoverRadiusCells) continue;

          const norm = 1 - dist / hoverRadiusCells;
          const energy = Math.pow(norm, 1.25);
          const idx = r * cols + c;
          if (energy > cellHeat[idx]) {
            cellHeat[idx] = energy;
          }
        }
      }
      activeTrailCount = 1;
    };

    const stampSegment = (x0: number, y0: number, x1: number, y1: number) => {
      const dist = Math.hypot(x1 - x0, y1 - y0);
      const step = Math.max(6, cellSize * 0.42);
      const steps = Math.min(18, Math.max(1, Math.ceil(dist / step)));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        stampAt(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
      }
    };

    const rebuildGrid = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Slightly denser than original 52px & aligned with user's 50px reference
      cellSize = width >= 1920 ? 50 : width < 768 ? 42 : 46;
      cols = Math.ceil(width / cellSize) + 1;
      rows = Math.ceil(height / cellSize) + 1;
      offsetX = Math.floor((width - cols * cellSize) * 0.5);
      offsetY = Math.floor((height - rows * cellSize) * 0.5);

      const total = cols * rows;
      cellHeat = new Float32Array(total);
      twinklePhase = new Float32Array(total);
      twinkleSpeed = new Float32Array(total);

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const idx = r * cols + c;
          if (hashCell(c, r, 1) < twinkleChance) {
            twinklePhase[idx] = hashCell(c, r, 2) * Math.PI * 2;
            twinkleSpeed[idx] = 0.6 + hashCell(c, r, 3) * 0.9;
          } else {
            twinkleSpeed[idx] = 0;
          }
        }
      }

      if (activeRef.current && isVisible && !document.hidden) {
        ensureRunning();
      }
    };

    const draw = (now: number) => {
      rafId = 0;
      if (!activeRef.current || document.hidden || !isVisible) {
        clearIdleTimer();
        if (!activeRef.current && width > 0 && height > 0) {
          ctx.clearRect(0, 0, width, height);
        }
        return;
      }

      if (canvas.offsetParent === null || width <= 0 || height <= 0) {
        return;
      }

      const dt = lastFrameTime
        ? Math.min(0.05, Math.max(0.001, (now - lastFrameTime) * 0.001))
        : 1 / 60;
      lastFrameTime = now;
      lastTwinkleDraw = now;

      wavesRef.current = wavesRef.current.filter((w) => now - w.startTime <= w.duration);
      cascadesRef.current = cascadesRef.current.filter((c) => now - c.startTime <= c.duration);

      const hasWaves = wavesRef.current.length > 0;
      const hasCascades = cascadesRef.current.length > 0;
      const decayFactor = Math.exp(-dt * trailDecayRate);

      ctx.clearRect(0, 0, width, height);

      // 1. Base hairline architectural square grid (0.5px, single batched stroke)
      ctx.strokeStyle = lineColor;
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      for (let c = 0; c <= cols; c++) {
        const x = offsetX + c * cellSize + 0.25;
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let r = 0; r <= rows; r++) {
        const y = offsetY + r * cellSize + 0.25;
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();

      // 2. Flowing cursor trail + ambient twinkle + Click Cascade radial square-cell ripple
      const tSec = now * 0.001;
      let stillTrailing = false;

      for (let r = 0; r < rows; r++) {
        const y = offsetY + r * cellSize;
        const rowOffset = r * cols;

        for (let c = 0; c < cols; c++) {
          const idx = rowOffset + c;
          let heat = cellHeat[idx];
          if (heat > 0.001) {
            heat *= decayFactor;
            if (heat < 0.008) {
              heat = 0;
            } else {
              stillTrailing = true;
            }
            cellHeat[idx] = heat;
          }

          let ambientAlpha = 0;
          if (!prefersReduced) {
            const sp = twinkleSpeed[idx];
            if (sp > 0) {
              const s = 0.5 + 0.5 * Math.sin(tSec * sp + twinklePhase[idx]);
              ambientAlpha = Math.pow(s, 3.2) * (isDark ? 0.04 : 0.036);
            }
          }

          let cascadeEnergy = 0;
          if (hasCascades) {
            const cellCx = c + 0.5;
            const cellCy = r + 0.5;
            for (let ki = 0; ki < cascadesRef.current.length; ki++) {
              const k = cascadesRef.current[ki];
              const p = Math.min(1, Math.max(0, (now - k.startTime) / k.duration));
              const eased = 1 - Math.pow(1 - p, 2.25);
              const waveR = eased * k.maxRadiusCells;
              const ringW = 1.65;
              const d = Math.hypot(cellCx - k.cx, cellCy - k.cy);
              const diff = Math.abs(d - waveR);
              if (diff < ringW) {
                const ringNorm = 1 - diff / ringW;
                const env =
                  Math.sin(Math.min(1, p / 0.1) * Math.PI * 0.5) *
                  Math.pow(1 - p, 1.35);
                const e = ringNorm * ringNorm * env;
                if (e > cascadeEnergy) cascadeEnergy = e;
              }
            }
          }

          const fillAlpha = Math.max(
            heat * maxFillOpacity,
            cascadeEnergy * 0.145,
            ambientAlpha
          );
          const strokeEnergy = Math.max(heat, cascadeEnergy * 1.1);

          if (fillAlpha < 0.004 && strokeEnergy < 0.035) continue;

          const x = offsetX + c * cellSize;
          if (fillAlpha >= 0.004) {
            ctx.fillStyle = `rgba(${inkRgb}, ${Math.min(0.18, fillAlpha).toFixed(4)})`;
            ctx.fillRect(x, y, cellSize, cellSize);
          }

          if (strokeEnergy >= 0.035) {
            const sAlpha = Math.min(maxBorderOpacity, strokeEnergy * maxBorderOpacity);
            ctx.strokeStyle = `rgba(${borderRgb}, ${sAlpha.toFixed(3)})`;
            ctx.lineWidth = cascadeEnergy > heat ? 0.8 : 0.65;
            ctx.strokeRect(x + 0.25, y + 0.25, cellSize - 0.5, cellSize - 0.5);
          }
        }
      }

      // 3. Original dramatic column-staggered upward shockwave synced to Hero character flip
      const colStates: { waveY: number; life: number; bandHalfH: number }[] = [];
      const bandHalfH = Math.max(135, height * 0.22);

      if (hasWaves) {
        const totalCols = Math.max(1, cols);
        for (let c = 0; c < totalCols; c++) {
          let bestLife = 0;
          let bestY = height + 200;
          const colNorm = c / Math.max(1, totalCols - 1);
          const organicRipple = ((c * 17) % 5) * 0.018;

          for (let wi = 0; wi < wavesRef.current.length; wi++) {
            const wave = wavesRef.current[wi];
            const delayRatio = colNorm * 0.34 + organicRipple;
            const localWindow = 0.62;
            const rawTotalT = (now - wave.startTime) / wave.duration;
            const colT = (rawTotalT - delayRatio) / localWindow;
            if (colT <= 0 || colT >= 1) continue;

            const eased = 1 - Math.pow(1 - colT, 2.35);
            const waveY = height * (1.04 - eased * 1.14);
            const life =
              Math.sin(Math.min(1, colT * 1.55) * Math.PI * 0.5) *
              (1 - Math.pow(colT, 1.45));

            if (life > bestLife) {
              bestLife = life;
              bestY = waveY;
            }
          }

          colStates.push({ waveY: bestY, life: bestLife, bandHalfH });

          if (bestLife > 0.01) {
            const x0 = offsetX + c * cellSize;
            const yTop = Math.max(0, bestY - bandHalfH);
            const yBot = Math.min(height, bestY + bandHalfH);

            // Dramatic illuminated vertical column slice wash
            const cellGrad = ctx.createLinearGradient(0, yTop, 0, yBot);
            cellGrad.addColorStop(0, `rgba(${inkRgb}, 0)`);
            cellGrad.addColorStop(0.52, `rgba(${inkRgb}, ${(0.09 * bestLife).toFixed(4)})`);
            cellGrad.addColorStop(1, `rgba(${inkRgb}, 0)`);
            ctx.fillStyle = cellGrad;
            ctx.fillRect(x0, yTop, cellSize - 1, yBot - yTop);

            // Luminous left vertical grid seam tracking the rising wave
            const seamGrad = ctx.createLinearGradient(0, yTop, 0, yBot);
            seamGrad.addColorStop(0, `rgba(${inkRgb}, 0)`);
            seamGrad.addColorStop(0.5, `rgba(${inkRgb}, ${(0.46 * bestLife).toFixed(3)})`);
            seamGrad.addColorStop(1, `rgba(${inkRgb}, 0)`);
            ctx.lineWidth = 1.15;
            ctx.strokeStyle = seamGrad;
            ctx.beginPath();
            ctx.moveTo(x0, yTop);
            ctx.lineTo(x0, yBot);
            ctx.stroke();
          }
        }

        // Lit horizontal grid rungs inside each rising vertical slice
        ctx.lineWidth = 1.1;
        for (let r = 0; r <= rows; r++) {
          const gy = offsetY + r * cellSize;
          for (let c = 0; c < cols; c++) {
            const st = colStates[c];
            if (st.life <= 0.01) continue;
            const dy = Math.abs(gy - st.waveY);
            if (dy > st.bandHalfH) continue;
            const norm = 1 - dy / st.bandHalfH;
            const strength = norm * norm * st.life;
            if (strength <= 0.015) continue;

            const x0 = offsetX + c * cellSize;
            ctx.strokeStyle = `rgba(${inkRgb}, ${(strength * 0.48).toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(x0, gy);
            ctx.lineTo(Math.min(width, x0 + cellSize), gy);
            ctx.stroke();
          }
        }
      }

      // 4. Crisp micro intersection nodes (very faint at rest, dramatic along wave & click cascade)
      for (let r = 0; r <= rows; r++) {
        const gy = offsetY + r * cellSize;
        for (let c = 0; c <= cols; c++) {
          const gx = offsetX + c * cellSize;
          let boost = 0;

          if (hasWaves && c < colStates.length) {
            const st = colStates[c];
            if (st.life > 0.01) {
              const dy = Math.abs(gy - st.waveY);
              if (dy < st.bandHalfH) {
                const norm = 1 - dy / st.bandHalfH;
                boost = norm * norm * st.life;
              }
            }
          }

          if (hasCascades) {
            for (let ki = 0; ki < cascadesRef.current.length; ki++) {
              const k = cascadesRef.current[ki];
              const p = Math.min(1, Math.max(0, (now - k.startTime) / k.duration));
              const eased = 1 - Math.pow(1 - p, 2.25);
              const waveR = eased * k.maxRadiusCells;
              const d = Math.hypot(c - k.cx, r - k.cy);
              const diff = Math.abs(d - waveR);
              if (diff < 1.25) {
                const rn = 1 - diff / 1.25;
                const env =
                  Math.sin(Math.min(1, p / 0.1) * Math.PI * 0.5) *
                  Math.pow(1 - p, 1.3);
                const cb = rn * rn * env * 0.92;
                if (cb > boost) boost = cb;
              }
            }
          }

          const dotRadius = 0.85 + boost * 1.95;
          const alpha = (isDark ? 0.11 : 0.085) + boost * 0.66;
          ctx.fillStyle = `rgba(${inkRgb}, ${Math.min(0.92, alpha).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(gx, gy, dotRadius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      activeTrailCount = stillTrailing ? 1 : 0;

      // Full 60fps during trail, pulse wave, or click cascade; gentle ~18fps throttle for idle twinkle
      if (prefersReduced) return;
      if (activeTrailCount > 0 || hasWaves || hasCascades) {
        rafId = requestAnimationFrame(draw);
      } else {
        const delayMs = Math.max(40, 56 - Math.max(0, now - lastTwinkleDraw));
        clearIdleTimer();
        idleTimer = window.setTimeout(() => {
          idleTimer = 0;
          if (activeRef.current && isVisible && !document.hidden && !rafId) {
            rafId = requestAnimationFrame(draw);
          }
        }, delayMs);
      }
    };

    const onMove = (e: MouseEvent) => {
      if (
        prefersReduced ||
        !activeRef.current ||
        !isVisible ||
        document.hidden ||
        canvas.offsetParent === null
      ) {
        prevPointer.valid = false;
        return;
      }
      const rect = container.getBoundingClientRect();
      if (
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom
      ) {
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        if (prevPointer.valid) {
          stampSegment(prevPointer.x, prevPointer.y, x, y);
        } else {
          stampAt(x, y);
        }
        prevPointer.x = x;
        prevPointer.y = y;
        prevPointer.valid = true;
        ensureRunning();
      } else {
        prevPointer.valid = false;
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (
        prefersReduced ||
        !activeRef.current ||
        !isVisible ||
        document.hidden ||
        canvas.offsetParent === null
      ) {
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target &&
        target.closest('button, a, input, textarea, select, [role="button"], nav')
      ) {
        return;
      }
      const rect = container.getBoundingClientRect();
      if (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      ) {
        return;
      }
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const cx = (px - offsetX) / cellSize;
      const cy = (py - offsetY) / cellSize;
      const maxCornerDist = Math.max(
        Math.hypot(cx, cy),
        Math.hypot(cols - cx, cy),
        Math.hypot(cx, rows - cy),
        Math.hypot(cols - cx, rows - cy)
      );

      stampAt(px, py);
      cascadesRef.current.push({
        cx,
        cy,
        startTime: performance.now(),
        duration: 1300,
        maxRadiusCells: maxCornerDist + 2,
      });
      if (cascadesRef.current.length > 4) {
        cascadesRef.current.shift();
      }
      ensureRunning();
    };

    const onLeave = () => {
      prevPointer.valid = false;
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        clearIdleTimer();
        prevPointer.valid = false;
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        lastFrameTime = 0;
        ensureRunning();
      }
    };

    drawFn = draw;

    rebuildGrid();
    const ro = new ResizeObserver(rebuildGrid);
    ro.observe(container);

    const io = new IntersectionObserver(
      ([entry]) => {
        isVisible = entry.isIntersecting;
        if (isVisible && activeRef.current) {
          lastFrameTime = 0;
          ensureRunning();
        } else {
          clearIdleTimer();
          if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
          }
        }
      },
      { threshold: 0.05 }
    );
    io.observe(container);

    window.addEventListener('mousemove', onMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    document.addEventListener('mouseleave', onLeave);
    document.addEventListener('visibilitychange', onVisibilityChange);

    wakeRef.current = () => {
      if (activeRef.current) {
        lastFrameTime = 0;
        ensureRunning();
      } else {
        clearIdleTimer();
        prevPointer.valid = false;
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        ctx.clearRect(0, 0, width, height);
      }
    };

    if (activeRef.current && !document.hidden) {
      ensureRunning();
    }

    return () => {
      drawFn = null;
      wakeRef.current = null;
      clearIdleTimer();
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('mouseleave', onLeave);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [containerRef, tone, prefersReduced]);

  useEffect(() => {
    wakeRef.current?.();
  }, [active]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        maskImage:
          'radial-gradient(ellipse 92% 88% at 50% 50%, #000000 54%, transparent 100%)',
        WebkitMaskImage:
          'radial-gradient(ellipse 92% 88% at 50% 50%, #000000 54%, transparent 100%)',
      }}
      className="pointer-events-none absolute inset-0 z-0"
    />
  );
}
