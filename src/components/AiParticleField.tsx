import { useEffect, useRef } from 'react';
import { MotionValue, useReducedMotion } from 'motion/react';

interface AiParticleFieldProps {
  scrollYProgress: MotionValue<number>;
}

interface Particle {
  // Shape 1 (Left): Bold 3D "AI" Typography
  x1: number;
  y1: number;
  z1: number;
  g1: number; // 0 = 'A', 1 = 'I'
  // Shape 2 (Right): Twin 4-Point AI Sparkle Stars (1 large + 1 small, stored in local star coords + center)
  x2Local: number;
  y2Local: number;
  z2Local: number;
  cx2: number;
  cy2: number;
  cz2: number;
  g2: number; // 0 = Large Star, 1 = Small Star
  // Shape 3 (Left): Rotating 3D Earth Globe + Tilted Orbital Ring
  x3: number;
  y3: number;
  z3: number;
  g3: number; // 0 = Globe, 1 = Orbital Ring
  isContinent: boolean;
  // Live screen coordinates
  px: number;
  py: number;
  size: number;
  alpha: number;
  phase: number;
  isBrightNode: boolean;
}

const PARTICLE_COUNT = 560;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Deterministic pseudo-random helper [0, 1) so silhouettes stay crisp & consistent
function hash01(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function sampleSegmentRibbon(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  halfWidth: number,
  tAlong: number,
  tAcross: number,
  tDepth: number
) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  // Bias slightly toward outer contour edges so letter silhouettes read razor-sharp
  const acrossBias =
    Math.sign(tAcross - 0.5) * Math.pow(Math.abs((tAcross - 0.5) * 2), 0.72) * halfWidth;
  return {
    x: x0 + dx * tAlong + nx * acrossBias,
    y: y0 + dy * tAlong + ny * acrossBias,
    z: (tDepth - 0.5) * 0.30,
  };
}

// Procedural spherical Earth continent lobes (lat in [-PI/2, PI/2], lon in [-PI, PI])
function isEarthContinent(lat: number, lon: number): boolean {
  const degLat = (lat * 180) / Math.PI;
  const degLon = (lon * 180) / Math.PI;

  const blobs: [number, number, number, number][] = [
    // North America
    [48, -104, 24, 34],
    [25, -96, 14, 18],
    // South America
    [-14, -60, 22, 16],
    [-34, -66, 16, 8],
    // Europe
    [52, 18, 16, 22],
    // Africa
    [12, 16, 22, 22],
    [-16, 24, 18, 12],
    // Asia (Eurasia main + India + East Asia)
    [54, 78, 22, 46],
    [34, 106, 18, 24],
    [20, 78, 13, 12],
    // Australia
    [-25, 135, 13, 18],
  ];

  for (let i = 0; i < blobs.length; i++) {
    const [bLat, bLon, rLat, rLon] = blobs[i];
    const dLat = (degLat - bLat) / rLat;
    const dLon = (degLon - bLon) / rLon;
    const ripple = Math.sin(degLat * 0.14 + degLon * 0.11) * 0.22;
    if (dLat * dLat + dLon * dLon < 1.0 + ripple) {
      return true;
    }
  }
  return false;
}

function astroidPoint(theta: number, radius: number) {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  return {
    x: radius * Math.sign(c) * Math.pow(Math.abs(c), 2.75),
    y: radius * Math.sign(s) * Math.pow(Math.abs(s), 2.75),
  };
}

function createParticles(): Particle[] {
  const list: Particle[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  // Shape 1 allocations: 340 for 'A', 220 for 'I'
  const aCount = 340;
  // Shape 2 allocations: 390 for Big Star, 170 for Small Star
  const bigStarCount = 390;
  // Shape 3 allocations: 455 for Earth Globe, 105 for Orbital Ring
  const globeCount = 455;

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    // =========================================================================
    // 1. BOLD MONUMENTAL "AI" TYPOGRAPHY
    // =========================================================================
    let x1 = 0;
    let y1 = 0;
    let z1 = 0;
    let g1 = 0;

    if (i < aCount) {
      g1 = 0; // Letter "A" centered around x = -0.46
      const u1 = hash01(i * 3 + 1);
      const u2 = hash01(i * 3 + 2);
      const u3 = hash01(i * 3 + 3);
      const seg = i % 10;
      if (seg < 4) {
        // Left diagonal leg of A
        const pt = sampleSegmentRibbon(-0.92, 0.72, -0.46, -0.72, 0.115, u1, u2, u3);
        x1 = pt.x;
        y1 = pt.y;
        z1 = pt.z;
      } else if (seg < 8) {
        // Right diagonal leg of A
        const pt = sampleSegmentRibbon(-0.46, -0.72, 0.0, 0.72, 0.115, u1, u2, u3);
        x1 = pt.x;
        y1 = pt.y;
        z1 = pt.z;
      } else {
        // Crossbar of A
        const pt = sampleSegmentRibbon(-0.74, 0.22, -0.18, 0.22, 0.085, u1, u2, u3);
        x1 = pt.x;
        y1 = pt.y;
        z1 = pt.z;
      }
    } else {
      g1 = 1; // Letter "I" centered at x = +0.62
      const j = i - aCount;
      const u1 = hash01(j * 5 + 11);
      const u2 = hash01(j * 5 + 13);
      const u3 = hash01(j * 5 + 17);
      const seg = j % 5;
      if (seg < 3) {
        // Main vertical stem of I
        const pt = sampleSegmentRibbon(0.62, -0.68, 0.62, 0.68, 0.115, u1, u2, u3);
        x1 = pt.x;
        y1 = pt.y;
        z1 = pt.z;
      } else if (seg === 3) {
        // Top cap bar
        const pt = sampleSegmentRibbon(0.32, -0.68, 0.92, -0.68, 0.082, u1, u2, u3);
        x1 = pt.x;
        y1 = pt.y;
        z1 = pt.z;
      } else {
        // Bottom cap bar
        const pt = sampleSegmentRibbon(0.32, 0.68, 0.92, 0.68, 0.082, u1, u2, u3);
        x1 = pt.x;
        y1 = pt.y;
        z1 = pt.z;
      }
    }

    // =========================================================================
    // 2. TWIN 3D FACETED 4-POINT AI CRYSTALS (1 LARGE + 1 SMALL)
    // =========================================================================
    let x2Local = 0;
    let y2Local = 0;
    let z2Local = 0;
    let cx2 = 0;
    let cy2 = 0;
    let cz2 = 0;
    let g2 = 0;

    if (i < bigStarCount) {
      g2 = 0;
      cx2 = -0.2;
      cy2 = 0.14;
      cz2 = 0;
      const maxR = 1.06;
      const theta = (i / bigStarCount) * Math.PI * 2;
      const shellChoice = i % 12;
      const shellR =
        shellChoice < 6
          ? maxR
          : shellChoice < 9
          ? 0.72
          : shellChoice < 11
          ? 0.42
          : 0.14;
      const starPt = astroidPoint(theta, shellR);
      const rNorm = shellR / maxR;
      const bevelDepth = (1 - rNorm) * 0.44;
      x2Local = starPt.x;
      y2Local = starPt.y;
      z2Local = (i % 2 === 0 ? 1 : -1) * bevelDepth;
    } else {
      g2 = 1;
      cx2 = 0.74;
      cy2 = -0.64;
      cz2 = 0.18;
      const j = i - bigStarCount;
      const smallTotal = PARTICLE_COUNT - bigStarCount;
      const maxR = 0.46;
      const theta = (j / smallTotal) * Math.PI * 2;
      const shellChoice = j % 6;
      const shellR = shellChoice < 3 ? maxR : shellChoice < 5 ? 0.28 : 0.1;
      const starPt = astroidPoint(theta, shellR);
      const rNorm = shellR / maxR;
      const bevelDepth = (1 - rNorm) * 0.22;
      x2Local = starPt.x;
      y2Local = starPt.y;
      z2Local = (j % 2 === 0 ? 1 : -1) * bevelDepth;
    }

    // =========================================================================
    // 3. ROTATING 3D AI EARTH GLOBE + ORBITAL SATELLITE RING
    // =========================================================================
    let x3 = 0;
    let y3 = 0;
    let z3 = 0;
    let g3 = 0;
    let isContinent = false;

    if (i < globeCount) {
      g3 = 0;
      const yUnit = 1 - (i / (globeCount - 1)) * 2;
      const radiusAtLat = Math.sqrt(Math.max(0, 1 - yUnit * yUnit));
      const lon = ((goldenAngle * i) % (Math.PI * 2)) - Math.PI;
      const lat = Math.asin(yUnit);
      isContinent = isEarthContinent(lat, lon);
      const R = isContinent ? 1.12 : 1.09;
      x3 = Math.cos(lon) * radiusAtLat * R;
      y3 = yUnit * R;
      z3 = Math.sin(lon) * radiusAtLat * R;
    } else {
      g3 = 1;
      const j = i - globeCount;
      const ringTotal = PARTICLE_COUNT - globeCount;
      const ang = (j / ringTotal) * Math.PI * 2;
      const ringR = 1.48 + ((j % 3) - 1) * 0.03;
      x3 = Math.cos(ang) * ringR;
      y3 = Math.sin(ang) * 0.28;
      z3 = Math.sin(ang) * ringR * 0.92;
    }

    list.push({
      x1,
      y1,
      z1,
      g1,
      x2Local,
      y2Local,
      z2Local,
      cx2,
      cy2,
      cz2,
      g2,
      x3,
      y3,
      z3,
      g3,
      isContinent,
      px: 0,
      py: 0,
      size: 1.4 + (i % 4) * 0.45,
      alpha: 0.5 + (i % 6) * 0.09,
      phase: i * 0.13,
      isBrightNode: i % 4 === 0,
    });
  }

  return list;
}

/**
 * Semantic 60fps Canvas 2D Particle Choreography (560 particles):
 * - Beat 1 (0.00 -> 0.34): LEFT (0.24W) Monumental 3D "AI" Letters
 * - Beat 2 (0.34 -> 0.68): RIGHT (0.76W) Twin Rotating 4-Point AI Sparkle Stars (1 large + 1 small)
 * - Beat 3 (0.68 -> 1.00): LEFT (0.24W) Rotating 3D Earth Globe with Continent Glow & Orbital Ring
 */
export function AiParticleField({ scrollYProgress }: AiParticleFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const progressRef = useRef(0);
  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({
    x: -9999,
    y: -9999,
    active: false,
  });
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    progressRef.current = scrollYProgress.get();
    return scrollYProgress.on('change', (v) => {
      progressRef.current = v;
    });
  }, [scrollYProgress]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const particles = createParticles();
    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    let isVisible = true;

    const handleResize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      width = rect.width;
      height = rect.height;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (!isVisible || canvas.offsetParent === null) return;
      const rect = canvas.getBoundingClientRect();
      pointerRef.current = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        active: true,
      };
    };

    const handlePointerLeave = () => {
      pointerRef.current.active = false;
    };

    handleResize();
    const ro = new ResizeObserver(handleResize);
    ro.observe(canvas);
    window.addEventListener('resize', handleResize);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    canvas.addEventListener('pointerleave', handlePointerLeave);

    const startTime = performance.now();

    const renderFrame = (now: number) => {
      if (!isVisible || canvas.offsetParent === null || width <= 0 || height <= 0) {
        rafId = 0;
        return;
      }
      const elapsed = prefersReduced ? 0 : (now - startTime) * 0.001;
      const p = prefersReduced ? 0 : progressRef.current;

      ctx.clearRect(0, 0, width, height);

      // Left (0.24W) -> Right (0.76W) -> Left (0.24W)
      const goRight = smoothstep(0.28, 0.42, p);
      const returnLeft = smoothstep(0.62, 0.76, p);
      const xRatio = 0.24 + (goRight - returnLeft) * 0.52;
      const centerX = width * xRatio;
      const centerY = height * 0.5;
      const baseScale = Math.min(width, height) * 0.265;

      // Soft localized luminous aura anchored behind the active constellation
      const auraGrad = ctx.createRadialGradient(
        centerX,
        centerY,
        0,
        centerX,
        centerY,
        baseScale * 1.7
      );
      auraGrad.addColorStop(0, 'rgba(255, 255, 255, 0.11)');
      auraGrad.addColorStop(0.55, 'rgba(180, 180, 180, 0.045)');
      auraGrad.addColorStop(1, 'rgba(15, 15, 15, 0)');
      ctx.fillStyle = auraGrad;
      ctx.fillRect(0, 0, width, height);

      // Smooth morph blending weights
      const w2 = smoothstep(0.27, 0.42, p);
      const w3 = smoothstep(0.61, 0.76, p);
      const w1Weight = 1 - w2;
      const w2Weight = w2 * (1 - w3);
      const w3Weight = w3;

      // Shape-specific transforms keep each silhouette iconic & sculptural:
      // 1) "AI" breathes softly with subtle floating hover & neural depth ripple
      const aiYaw = Math.sin(elapsed * 0.72) * 0.26;
      const aiPitch = Math.sin(elapsed * 0.98) * 0.13;
      const aiFloatY = Math.sin(elapsed * 1.15) * 0.045;
      const cosAiY = Math.cos(aiYaw);
      const sinAiY = Math.sin(aiYaw);
      const cosAiX = Math.cos(aiPitch);
      const sinAiX = Math.sin(aiPitch);
      // Traveling subtle luminous neural wave sweeping left-to-right across "AI"
      const aiPulseX = -1.35 + ((elapsed * 0.34) % 1) * 2.75;

      // 2) Twin 3D faceted 4-point crystals rotate gently in 3D space (yaw + pitch, NO clockwise Z spin)
      const bigYaw = Math.sin(elapsed * 0.78) * 0.44;
      const bigPitch = Math.cos(elapsed * 0.62) * 0.28;
      const cosBigY = Math.cos(bigYaw);
      const sinBigY = Math.sin(bigYaw);
      const cosBigX = Math.cos(bigPitch);
      const sinBigX = Math.sin(bigPitch);

      const smallYaw = Math.sin(elapsed * 0.96 + 1.35) * 0.5;
      const smallPitch = Math.cos(elapsed * 0.8 + 0.7) * 0.32;
      const smallFloatY = Math.sin(elapsed * 1.35 + 0.6) * 0.04;
      const cosSmallY = Math.cos(smallYaw);
      const sinSmallY = Math.sin(smallYaw);
      const cosSmallX = Math.cos(smallPitch);
      const sinSmallX = Math.sin(smallPitch);

      // 3) Rotating 3D Earth with authentic 23.4 deg axial tilt
      const earthSpin = elapsed * 0.36;
      const earthTilt = 0.38;
      const cosEY = Math.cos(earthSpin);
      const sinEY = Math.sin(earthSpin);
      const cosET = Math.cos(earthTilt);
      const sinET = Math.sin(earthTilt);

      // Swirling transition dispersion when moving Left <-> Right
      const travelEnergy =
        Math.sin(goRight * Math.PI) * 0.26 + Math.sin(returnLeft * Math.PI) * 0.26;

      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];

        // --- Transformed Coord 1: Living Sculptural "AI" ---
        const aiBreath = 1 + Math.sin(elapsed * 1.9 + pt.phase) * 0.014;
        const x1b = pt.x1 * aiBreath;
        const y1b = pt.y1 * aiBreath + aiFloatY;
        const z1b = pt.z1 + Math.sin(elapsed * 2.1 - pt.x1 * 2.5) * 0.032;
        const ax = x1b * cosAiY - z1b * sinAiY;
        const az0 = x1b * sinAiY + z1b * cosAiY;
        const ay = y1b * cosAiX - az0 * sinAiX;
        const az = y1b * sinAiX + az0 * cosAiX;

        // --- Transformed Coord 2: Twin 3D Oscillating 4-Point AI Crystals ---
        const isBig = pt.g2 === 0;
        const cyYaw = isBig ? cosBigY : cosSmallY;
        const syYaw = isBig ? sinBigY : sinSmallY;
        const cxPitch = isBig ? cosBigX : cosSmallX;
        const sxPitch = isBig ? sinBigX : sinSmallX;

        const sx1 = pt.x2Local * cyYaw - pt.z2Local * syYaw;
        const sz1 = pt.x2Local * syYaw + pt.z2Local * cyYaw;
        const sy1 = pt.y2Local * cxPitch - sz1 * sxPitch;
        const sz2 = pt.y2Local * sxPitch + sz1 * cxPitch;

        const sx = sx1 + pt.cx2;
        const sy = sy1 + pt.cy2 + (isBig ? 0 : smallFloatY);
        const sz = sz2 + pt.cz2;

        // --- Transformed Coord 3: Rotating Earth + Orbital Ring ---
        const spinSpeed = pt.g3 === 0 ? 1 : -0.65;
        const cosE = spinSpeed === 1 ? cosEY : Math.cos(earthSpin * spinSpeed);
        const sinE = spinSpeed === 1 ? sinEY : Math.sin(earthSpin * spinSpeed);
        const ex0 = pt.x3 * cosE - pt.z3 * sinE;
        const ez0 = pt.x3 * sinE + pt.z3 * cosE;
        const ey = pt.y3 * cosET - ez0 * sinET;
        const ez = pt.y3 * sinET + ez0 * cosET;
        const ex = ex0;

        // Blend across the 3 semantic shapes
        let mx = ax * w1Weight + sx * w2Weight + ex * w3Weight;
        let my = ay * w1Weight + sy * w2Weight + ey * w3Weight;
        let mz = az * w1Weight + sz * w2Weight + ez * w3Weight;

        if (travelEnergy > 0.01) {
          mx += Math.cos(pt.phase + elapsed * 2.5) * travelEnergy;
          my += Math.sin(pt.phase * 1.3 + elapsed * 2.5) * travelEnergy;
        }

        const perspective = 2.8 / (2.8 - mz * 0.65);
        let screenX = centerX + mx * baseScale * perspective;
        let screenY = centerY + my * baseScale * perspective;

        if (pointerRef.current.active && !prefersReduced) {
          const dx = screenX - pointerRef.current.x;
          const dy = screenY - pointerRef.current.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < 19000 && distSq > 1) {
            const dist = Math.sqrt(distSq);
            const push = (1 - dist / 138) * 28;
            screenX += (dx / dist) * push;
            screenY += (dy / dist) * push;
          }
        }

        pt.px = screenX;
        pt.py = screenY;
      }

      // Draw crisp short filaments ONLY within the same letter/star/globe group to preserve sharp edges
      ctx.lineWidth = 0.72;
      const inTransition = travelEnergy > 0.08;
      for (let i = 0; i < particles.length; i++) {
        const a = particles[i];
        const b = particles[(i + 3) % particles.length];
        if (!inTransition) {
          const sameGroup =
            w1Weight > 0.6
              ? a.g1 === b.g1
              : w2Weight > 0.6
              ? a.g2 === b.g2
              : a.g3 === b.g3;
          if (!sameGroup) continue;
        }
        const dx = a.px - b.px;
        const dy = a.py - b.py;
        const d2 = dx * dx + dy * dy;
        const maxDistSq = w1Weight > 0.6 ? 2600 : 4800;
        if (d2 < maxDistSq) {
          const lineAlpha = (1 - d2 / maxDistSq) * 0.26;
          ctx.strokeStyle = a.isBrightNode
            ? `rgba(255, 255, 255, ${(lineAlpha * 0.92).toFixed(3)})`
            : `rgba(195, 195, 195, ${lineAlpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(a.px, a.py);
          ctx.lineTo(b.px, b.py);
          ctx.stroke();
        }
      }

      // Render luminous monochrome particles (crisp white continents over subtle charcoal-gray oceans)
      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];
        const continentBoost = w3Weight * (pt.isContinent ? 1 : -0.35);

        if (w3Weight > 0.6 && pt.g3 === 0) {
          if (pt.isContinent) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
            ctx.beginPath();
            ctx.arc(pt.px, pt.py, pt.size * 2.0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
            ctx.beginPath();
            ctx.arc(pt.px, pt.py, pt.size * 1.18, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = 'rgba(145, 145, 145, 0.42)';
            ctx.beginPath();
            ctx.arc(pt.px, pt.py, pt.size * 0.85, 0, Math.PI * 2);
            ctx.fill();
          }
          continue;
        }

        const aiNeuralWave =
          w1Weight > 0.5
            ? Math.max(0, 1 - Math.abs(pt.x1 - aiPulseX) * 2.4) * w1Weight
            : 0;

        if (pt.isBrightNode || continentBoost > 0.3 || aiNeuralWave > 0.35) {
          ctx.fillStyle = `rgba(245, 245, 245, ${(0.16 + aiNeuralWave * 0.22).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(pt.px, pt.py, pt.size * (1.95 + aiNeuralWave * 0.45), 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(
            1,
            pt.alpha + 0.36 + aiNeuralWave * 0.2
          ).toFixed(2)})`;
        } else if (i % 3 === 0) {
          ctx.fillStyle = `rgba(232, 232, 232, ${Math.min(0.95, pt.alpha + 0.2).toFixed(2)})`;
        } else {
          ctx.fillStyle = `rgba(176, 176, 176, ${Math.min(0.88, pt.alpha + 0.08).toFixed(2)})`;
        }
        ctx.beginPath();
        ctx.arc(pt.px, pt.py, pt.size * (1 + aiNeuralWave * 0.2), 0, Math.PI * 2);
        ctx.fill();
      }

      if (!prefersReduced) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    const ensureRunning = () => {
      if (isVisible && canvas.offsetParent !== null) {
        handleResize();
        if (!rafId) {
          rafId = requestAnimationFrame(renderFrame);
        }
      }
    };

    const io = new IntersectionObserver(
      ([entry]) => {
        isVisible = entry.isIntersecting;
        if (isVisible) {
          ensureRunning();
        } else if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      },
      { threshold: 0.02 }
    );
    io.observe(canvas);

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('pointermove', handlePointerMove);
      canvas.removeEventListener('pointerleave', handlePointerLeave);
    };
  }, [prefersReduced]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none"
    />
  );
}
