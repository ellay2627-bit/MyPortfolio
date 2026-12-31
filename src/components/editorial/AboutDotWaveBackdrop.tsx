import { useEffect, useRef } from 'react';

interface AboutDotWaveBackdropProps {
  active: boolean;
  prefersReduced: boolean;
  /** Live ref to the portrait card element so rectangular pulses expand directly from its exact border */
  portraitRef?: React.RefObject<HTMLElement | null>;
  /** True while pointer hovers the portrait — sustains intensified fluid ripples */
  energized?: boolean;
  /** Incremented on each hover enter to trigger an instant Siri/Apple Intelligence shockwave */
  pulseTrigger?: number;
}

/**
 * Signed distance outside an axis-aligned rounded rectangle centered at (cx, cy)
 * with half-extents (hw, hh) and corner radius `corner`.
 */
function roundedRectDist(
  px: number,
  py: number,
  cx: number,
  cy: number,
  hw: number,
  hh: number,
  corner: number
): number {
  const dx = Math.abs(px - cx) - hw + corner;
  const dy = Math.abs(py - cy) - hh + corner;
  const outside = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  const inside = Math.min(Math.max(dx, dy), 0);
  return outside + inside - corner;
}

/**
 * Monochrome micro-dot matrix backdrop featuring:
 * - Calm proportional rectangular dot pulse resting ~2s between waves
 * - Instant Apple Intelligence / Siri–inspired monochrome fluid water-ripple
 *   and soft viewport-edge sheen triggered immediately when hovering the portrait
 */
export function AboutDotWaveBackdrop({
  active,
  prefersReduced,
  portraitRef,
  energized = false,
  pulseTrigger = 0,
}: AboutDotWaveBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const energizedRef = useRef(energized);
  const smoothBoostRef = useRef(0);
  const burstStartRef = useRef<number>(-99999);
  const hoverPulseStartRef = useRef<number>(0);
  const wakeFnRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    energizedRef.current = energized;
    if (energized) {
      hoverPulseStartRef.current = performance.now();
    }
    wakeFnRef.current?.();
  }, [energized]);

  useEffect(() => {
    if (pulseTrigger > 0) {
      const now = performance.now();
      burstStartRef.current = now;
      hoverPulseStartRef.current = now;
      wakeFnRef.current?.();
    }
  }, [pulseTrigger]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let spacing = 24;
    let cols = 0;
    let rows = 0;
    let offsetX = 0;
    let offsetY = 0;
    let cx = 240;
    let cy = 360;
    let hw = 130;
    let hh = 173;
    let dotRectDist: Float32Array = new Float32Array(0);
    let dotRadialDist: Float32Array = new Float32Array(0);
    let edgeFade: Float32Array = new Float32Array(0);
    let maxDist = 1100;
    let maxRadial = 1300;
    let rafId = 0;
    let startTime = performance.now();

    const measurePortraitBox = (pRect: DOMRect) => {
      const portraitEl = portraitRef?.current;
      if (portraitEl) {
        const r = portraitEl.getBoundingClientRect();
        if (r.width > 40 && r.height > 40) {
          return {
            nextCx: r.left - pRect.left + r.width * 0.5,
            nextCy: r.top - pRect.top + r.height * 0.5,
            nextHw: r.width * 0.5,
            nextHh: r.height * 0.5,
          };
        }
      }
      const fallbackHw = width < 768 ? 102 : Math.min(146, width * 0.095);
      return {
        nextCx: width * 0.21,
        nextCy: height * 0.42,
        nextHw: fallbackHw,
        nextHh: fallbackHw * (4 / 3),
      };
    };

    const rebuildGrid = () => {
      const parent = canvas.parentElement;
      const pRect = parent ? parent.getBoundingClientRect() : canvas.getBoundingClientRect();
      width = Math.max(1, Math.round(pRect.width));
      height = Math.max(1, Math.round(pRect.height));
      dpr = Math.min(2, window.devicePixelRatio || 1);

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      spacing = width < 768 ? 22 : width >= 1800 ? 28 : 24;
      cols = Math.ceil(width / spacing) + 1;
      rows = Math.ceil(height / spacing) + 1;
      offsetX = (width - (cols - 1) * spacing) * 0.5;
      offsetY = (height - (rows - 1) * spacing) * 0.5;

      const box = measurePortraitBox(pRect);
      cx = box.nextCx;
      cy = box.nextCy;
      hw = box.nextHw;
      hh = box.nextHh;

      const corner = 12;
      const total = cols * rows;
      dotRectDist = new Float32Array(total);
      dotRadialDist = new Float32Array(total);
      edgeFade = new Float32Array(total);

      const safeTop = Math.min(92, height * 0.11);
      const safeBottom = Math.min(68, height * 0.08);
      const safeSide = Math.min(44, width * 0.04);

      let farRect = 0;
      let farRad = 0;
      let idx = 0;
      for (let r = 0; r < rows; r++) {
        const y = offsetY + r * spacing;
        const vy =
          y < safeTop
            ? Math.max(0.22, y / safeTop)
            : y > height - safeBottom
            ? Math.max(0.25, (height - y) / safeBottom)
            : 1;
        for (let c = 0; c < cols; c++) {
          const x = offsetX + c * spacing;
          const vx =
            x < safeSide
              ? Math.max(0.28, x / safeSide)
              : x > width - safeSide
              ? Math.max(0.28, (width - x) / safeSide)
              : 1;
          const dRect = roundedRectDist(x, y, cx, cy, hw, hh, corner);
          const dRad = Math.hypot(x - cx, y - cy);
          dotRectDist[idx] = dRect;
          dotRadialDist[idx] = dRad;
          edgeFade[idx] = vx * vy;
          if (dRect > farRect) farRect = dRect;
          if (dRad > farRad) farRad = dRad;
          idx++;
        }
      }
      maxDist = Math.max(600, farRect + 100);
      maxRadial = Math.max(760, farRad + 160);
    };

    const drawFrame = (now: number) => {
      ctx.clearRect(0, 0, width, height);

      // Smoothly ramp energized hover boost [0 = calm .. 1 = active hover]
      const targetBoost = energizedRef.current ? 1 : 0;
      smoothBoostRef.current += (targetBoost - smoothBoostRef.current) * (energizedRef.current ? 0.14 : 0.045);
      const boost = smoothBoostRef.current;

      const elapsedSec = (now - startTime) * 0.001;
      const burstAgeSec = (now - burstStartRef.current) * 0.001;
      const burstActive = burstAgeSec >= 0 && burstAgeSec <= 1.65;

      // Subtle Apple Intelligence / Siri–inspired fluid monochrome screen ripple during hover / burst
      if (!prefersReduced && (burstActive || boost > 0.02)) {
        const edgeGlowAlpha = (burstActive ? 0.055 * (1 - burstAgeSec / 1.65) : 0) + boost * 0.032;
        if (edgeGlowAlpha > 0.004) {
          // Soft translucent perimeter light sheen hugging all 4 screen edges
          const topG = ctx.createLinearGradient(0, 0, 0, Math.min(180, height * 0.24));
          topG.addColorStop(0, `rgba(244, 247, 255, ${edgeGlowAlpha.toFixed(4)})`);
          topG.addColorStop(1, 'rgba(244, 247, 255, 0)');
          ctx.fillStyle = topG;
          ctx.fillRect(0, 0, width, Math.min(180, height * 0.24));

          const botG = ctx.createLinearGradient(0, height, 0, height - Math.min(180, height * 0.24));
          botG.addColorStop(0, `rgba(244, 247, 255, ${(edgeGlowAlpha * 0.85).toFixed(4)})`);
          botG.addColorStop(1, 'rgba(244, 247, 255, 0)');
          ctx.fillStyle = botG;
          ctx.fillRect(0, height - Math.min(180, height * 0.24), width, Math.min(180, height * 0.24));

          const leftG = ctx.createLinearGradient(0, 0, Math.min(180, width * 0.16), 0);
          leftG.addColorStop(0, `rgba(244, 247, 255, ${(edgeGlowAlpha * 0.85).toFixed(4)})`);
          leftG.addColorStop(1, 'rgba(244, 247, 255, 0)');
          ctx.fillStyle = leftG;
          ctx.fillRect(0, 0, Math.min(180, width * 0.16), height);

          const rightG = ctx.createLinearGradient(width, 0, width - Math.min(180, width * 0.16), 0);
          rightG.addColorStop(0, `rgba(244, 247, 255, ${(edgeGlowAlpha * 0.85).toFixed(4)})`);
          rightG.addColorStop(1, 'rgba(244, 247, 255, 0)');
          ctx.fillStyle = rightG;
          ctx.fillRect(width - Math.min(180, width * 0.16), 0, Math.min(180, width * 0.16), height);
        }

        // Expanding soft liquid-light radial water ripple launched from the exact portrait center
        if (burstActive) {
          const bp = burstAgeSec / 1.65;
          const eased = 1 - Math.pow(1 - bp, 2.4);
          const ringR = Math.max(20, eased * maxRadial);
          const ringW = Math.max(90, Math.min(190, width * 0.13));
          const ringAlpha = 0.088 * Math.sin(Math.min(1, bp / 0.12) * (Math.PI * 0.5)) * Math.pow(1 - bp, 1.45);
          const rInner = Math.max(0, ringR - ringW);
          const rOuter = ringR + ringW;
          const rg = ctx.createRadialGradient(cx, cy, rInner, cx, cy, rOuter);
          rg.addColorStop(0, 'rgba(255, 255, 255, 0)');
          rg.addColorStop(0.45, `rgba(242, 246, 255, ${ringAlpha.toFixed(4)})`);
          rg.addColorStop(0.55, `rgba(255, 255, 255, ${(ringAlpha * 1.15).toFixed(4)})`);
          rg.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.fillStyle = rg;
          ctx.fillRect(0, 0, width, height);
        }
      }

      // 1. Delicate base micro-dot matrix
      const baseAlpha = 0.055 + boost * 0.03;
      ctx.fillStyle = `rgba(255, 255, 255, ${baseAlpha.toFixed(3)})`;
      ctx.beginPath();
      let idx = 0;
      for (let r = 0; r < rows; r++) {
        const y = offsetY + r * spacing;
        for (let c = 0; c < cols; c++) {
          const d = dotRectDist[idx];
          const fade = edgeFade[idx];
          idx++;
          if (fade <= 0.16 || d < -2) continue;
          const x = offsetX + c * spacing;
          ctx.moveTo(x + 0.65, y);
          ctx.arc(x, y, 0.65, 0, Math.PI * 2);
        }
      }
      ctx.fill();

      if (prefersReduced) {
        return { animating: false, sleepMs: 0 };
      }

      // Compute idle rectangular pulse (3.0s active + 2.0s pause)
      const activeDuration = 3.0;
      const restDuration = 2.0;
      const totalCycle = activeDuration + restDuration;
      const cycleTime = elapsedSec % totalCycle;
      const idleActive = cycleTime <= activeDuration;
      const idlePhase = idleActive ? cycleTime / activeDuration : 0;
      const idleWaveD = (1 - Math.pow(1 - idlePhase, 2.65)) * maxDist;
      const idleBand = Math.max(104, Math.min(165, width * 0.115));
      const invIdleBandSq = 1 / (idleBand * idleBand);
      const idleEnv = idleActive
        ? Math.sin(Math.min(1, idlePhase / 0.1) * (Math.PI * 0.5)) * Math.pow(1 - idlePhase, 1.3)
        : 0;

      // Compute sustained intensified hover pulses while cursor stays on portrait
      const hoverElapsed = Math.max(0, (now - hoverPulseStartRef.current) * 0.001);
      const hoverCycle = 1.65;
      const hPh1 = (hoverElapsed % hoverCycle) / hoverCycle;
      const hPh2 = ((hoverElapsed + hoverCycle * 0.5) % hoverCycle) / hoverCycle;
      const hD1 = (1 - Math.pow(1 - hPh1, 2.1)) * maxDist;
      const hD2 = (1 - Math.pow(1 - hPh2, 2.1)) * maxDist;
      const hBand = Math.max(88, Math.min(150, width * 0.105));
      const invHBandSq = 1 / (hBand * hBand);
      const hEnv1 = Math.sin(Math.min(1, hPh1 / 0.12) * (Math.PI * 0.5)) * Math.pow(1 - hPh1, 1.05);
      const hEnv2 = Math.sin(Math.min(1, hPh2 / 0.12) * (Math.PI * 0.5)) * Math.pow(1 - hPh2, 1.15) * 0.72;

      // Compute instant burst dot wave synchronized with the liquid water ripple
      let bWaveR = 0;
      let bEnv = 0;
      const bBand = Math.max(92, Math.min(165, width * 0.115));
      const invBBandSq = 1 / (bBand * bBand);
      if (burstActive) {
        const bp = burstAgeSec / 1.65;
        bWaveR = (1 - Math.pow(1 - bp, 2.4)) * maxRadial;
        bEnv = Math.sin(Math.min(1, bp / 0.1) * (Math.PI * 0.5)) * Math.pow(1 - bp, 1.2);
      }

      if (!idleActive && boost <= 0.02 && !burstActive) {
        const sleepMs = Math.max(40, Math.round((totalCycle - cycleTime) * 1000));
        return { animating: false, sleepMs };
      }

      // 2. Pure dot-only waves combining calm idle + intensified hover + instant Siri-style ripple
      idx = 0;
      for (let r = 0; r < rows; r++) {
        const y = offsetY + r * spacing;
        for (let c = 0; c < cols; c++) {
          const dRect = dotRectDist[idx];
          const dRad = dotRadialDist[idx];
          const fade = edgeFade[idx];
          idx++;
          if (fade <= 0.16 || dRect < 0) continue;

          let energy = 0;
          if (idleEnv > 0.01) {
            const diff = dRect - idleWaveD;
            if (Math.abs(diff) < idleBand * 2.2) {
              energy += Math.exp(-(diff * diff) * invIdleBandSq) * idleEnv;
            }
          }

          if (boost > 0.02) {
            const diffH1 = dRect - hD1;
            if (Math.abs(diffH1) < hBand * 2.2) {
              energy += Math.exp(-(diffH1 * diffH1) * invHBandSq) * hEnv1 * boost * 1.1;
            }
            const diffH2 = dRect - hD2;
            if (Math.abs(diffH2) < hBand * 2.2) {
              energy += Math.exp(-(diffH2 * diffH2) * invHBandSq) * hEnv2 * boost * 0.9;
            }
          }

          if (bEnv > 0.01) {
            const diffB = dRad - bWaveR;
            if (Math.abs(diffB) < bBand * 2.2) {
              energy += Math.exp(-(diffB * diffB) * invBBandSq) * bEnv * 1.35;
            }
          }

          if (energy < 0.035) continue;
          if (energy > 1.25) energy = 1.25;

          const x = offsetX + c * spacing;
          const radius = 0.65 + energy * (1.5 + boost * 0.35);
          const alpha = Math.min(0.68, (0.05 + energy * (0.34 + boost * 0.14)) * fade);

          ctx.fillStyle = `rgba(248, 250, 252, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      return { animating: true, sleepMs: 0 };
    };

    let sleepTimer = 0;

    const clearSleepTimer = () => {
      if (sleepTimer) {
        window.clearTimeout(sleepTimer);
        sleepTimer = 0;
      }
    };

    const tick = (now: number) => {
      rafId = 0;
      if (!active || prefersReduced || document.hidden) return;
      const result = drawFrame(now);
      if (result.animating) {
        rafId = requestAnimationFrame(tick);
      } else if (result.sleepMs > 0) {
        clearSleepTimer();
        sleepTimer = window.setTimeout(() => {
          sleepTimer = 0;
          if (active && !prefersReduced && !document.hidden && !rafId) {
            rafId = requestAnimationFrame(tick);
          }
        }, result.sleepMs);
      }
    };

    const wake = () => {
      clearSleepTimer();
      if (active && !prefersReduced && !document.hidden && !rafId) {
        rafId = requestAnimationFrame(tick);
      }
    };
    wakeFnRef.current = wake;

    const onVisibilityChange = () => {
      if (document.hidden) {
        clearSleepTimer();
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        wake();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    rebuildGrid();
    drawFrame(performance.now());

    const syncTimer1 = window.setTimeout(() => rebuildGrid(), 180);
    const syncTimer2 = window.setTimeout(() => rebuildGrid(), 520);

    if (active && !prefersReduced && !document.hidden) {
      startTime = performance.now();
      rafId = requestAnimationFrame(tick);
    }

    const ro = new ResizeObserver(() => {
      rebuildGrid();
      drawFrame(performance.now());
    });
    if (canvas.parentElement) {
      ro.observe(canvas.parentElement);
    }
    if (portraitRef?.current) {
      ro.observe(portraitRef.current);
    }

    return () => {
      wakeFnRef.current = null;
      clearSleepTimer();
      window.clearTimeout(syncTimer1);
      window.clearTimeout(syncTimer2);
      if (rafId) cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      ro.disconnect();
    };
  }, [active, prefersReduced, portraitRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0"
    />
  );
}
