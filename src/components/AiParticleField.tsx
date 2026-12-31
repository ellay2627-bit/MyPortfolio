import { useEffect, useRef } from 'react';
import { MotionValue, useReducedMotion } from 'motion/react';
import { drawBokehParticle, getBokehAtlas } from '../utils/bokehSprites';

interface AiParticleFieldProps {
  scrollYProgress: MotionValue<number>;
  /**
   * When true (desktop unified sticky stage):
   * - 0.00 -> 0.29: Centered scroll-rotated monochrome stardust sphere
   * - 0.29 -> 0.51: Left (0.24W) 4-Point AI Crystal Star
   * - 0.51 -> 0.72: Right (0.76W) Swirling Stardust Vortex Funnel
   * - 0.72 -> 0.87: Left (0.24W) Volumetric Tubular 3D DNA Double Helix
   * - 0.87 -> 1.00: Center (0.50W) DNA scatters outward into ambient drifting background particles
   */
  includeIntroOrb?: boolean;
  /**
   * Normalized [0..1] ink inversion (0 = dark #111 ink on light #F4F4F4, 1 = bright #FFF starlight on dark #0F0F0F).
   */
  invertProgress?: MotionValue<number>;
  /**
   * Set to false when stage is off-screen / visibility:hidden so 6,400 particles stop burning CPU/GPU.
   */
  active?: boolean;
}

interface Particle {
  // Shape 0 (Center): Dense Clustered Stardust Sphere + Tilted Orbital Ribbon Clouds
  x0: number;
  y0: number;
  z0: number;
  g0: number;
  // Shape 1 (Left): Faceted Monochrome 4-Point AI Stars
  x1Local: number;
  y1Local: number;
  z1Local: number;
  cx1: number;
  cy1: number;
  cz1: number;
  g1: number;
  // Shape 2 (Right): 3D Swirling Stardust Vortex Funnel
  funnelY: number;
  funnelRadius: number;
  funnelAngle0: number;
  funnelNormY: number;
  g2: number;
  // Shape 3 (Left): Volumetric Tubular 3D DNA Double Helix + Cylindrical Rungs
  x3: number;
  y3: number;
  z3: number;
  g3: number;
  // Shape 4 (Full-Bleed Ambient): Dispersed Background Particles for Honors Handoff
  x4: number;
  y4: number;
  z4: number;
  driftFreqX: number;
  driftFreqY: number;
  // Rendering & enhanced sparkle modulation
  px: number;
  py: number;
  pz: number;
  size: number;
  baseAlpha: number;
  phaseA: number;
  phaseB: number;
  twinkleSpeedA: number;
  twinkleSpeedB: number;
  sparkExponent: number;
  hasFilament: boolean;
  isFocalGrain: boolean;
}

const PARTICLE_COUNT = 6400;

function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function astroidPoint(theta: number, radius: number) {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  return {
    x: radius * Math.sign(c) * Math.pow(Math.abs(c), 2.75),
    y: radius * Math.sign(s) * Math.pow(Math.abs(s), 2.75),
  };
}

function norm3(x: number, y: number, z: number): [number, number, number] {
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

function cross3(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number
): [number, number, number] {
  return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
}

function createParticles(): Particle[] {
  const list: Particle[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  const orbBodyCount = 3820;
  const bigStarCount = 4720;
  const dnaStrandCount = 4860;

  const dnaTurns = 1.65;
  const dnaR = 0.62;
  const dnaHalfH = 1.24;
  const omega = dnaTurns * Math.PI * 2;
  const vySlope = dnaHalfH * 2;
  const strandTubeR = 0.145;
  const totalRungs = 12;
  const rungTubeR = 0.044;

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const r1 = seededRand(i + 1);
    const r2 = seededRand(i + 1013);
    const r3 = seededRand(i + 2029);
    const r4 = seededRand(i + 3049);
    const r5 = seededRand(i + 4093);
    const r6 = seededRand(i + 5113);
    const r7 = seededRand(i + 6173);

    // =========================================================================
    // 0. LUSH 4,800-GRAIN SAND-CLOUD SPHERE + 4 ORBITAL RIBBON STREAMS
    // =========================================================================
    let x0 = 0;
    let y0 = 0;
    let z0 = 0;
    let g0 = 0;

    if (i < orbBodyCount) {
      g0 = 0;
      const yUnit = 1 - (i / (orbBodyCount - 1)) * 2;
      const rLat = Math.sqrt(Math.max(0, 1 - yUnit * yUnit));
      const patchOffset = Math.sin(yUnit * 8.5 + r1 * 2.4) * 0.22 + (r2 - 0.5) * 0.18;
      const lon = goldenAngle * i + patchOffset;
      const shellR = 0.88 + (r3 - 0.5) * 0.18;
      x0 = Math.cos(lon) * rLat * shellR;
      y0 = yUnit * shellR;
      z0 = Math.sin(lon) * rLat * shellR;
    } else {
      const ribbonIdx = i - orbBodyCount;
      const ribbonTotal = PARTICLE_COUNT - orbBodyCount;
      const band = (ribbonIdx % 4) + 1;
      g0 = band;
      const t = (ribbonIdx / ribbonTotal) * Math.PI * 4 + (r1 - 0.5) * 0.07;
      const ribbonRadius = 1.02 + band * 0.055 + (r2 - 0.5) * 0.05;
      const clusterJitter = (r3 - 0.5) * (0.05 + Math.pow(r4, 1.8) * 0.16);
      const rx = Math.cos(t) * (ribbonRadius + clusterJitter);
      const ry = Math.sin(t * 2 + band) * 0.17 + (r5 - 0.5) * 0.08;
      const rz = Math.sin(t) * (ribbonRadius + clusterJitter);
      const tilt = (band - 2.5) * 0.42;
      const yaw = band * 0.55;
      const tx = rx * Math.cos(tilt) - ry * Math.sin(tilt);
      const ty = rx * Math.sin(tilt) + ry * Math.cos(tilt);
      x0 = tx * Math.cos(yaw) - rz * Math.sin(yaw);
      y0 = ty;
      z0 = tx * Math.sin(yaw) + rz * Math.cos(yaw);
    }

    // =========================================================================
    // 1. VOLUMETRIC 4-POINT AI CRYSTAL STARS
    // =========================================================================
    let x1Local = 0;
    let y1Local = 0;
    let z1Local = 0;
    let cx1 = 0;
    let cy1 = 0;
    let cz1 = 0;
    let g1 = 0;

    if (i < bigStarCount) {
      g1 = 0;
      cx1 = -0.15;
      cy1 = 0.08;
      cz1 = 0;
      const maxR = 1.16;
      const theta = (i / bigStarCount) * Math.PI * 2 + (r1 - 0.5) * 0.05;
      const shellChoice = r2;
      const shellR =
        shellChoice < 0.48
          ? maxR * (0.93 + r3 * 0.1)
          : shellChoice < 0.76
          ? 0.76 * (0.88 + r3 * 0.18)
          : shellChoice < 0.92
          ? 0.46 * (0.85 + r3 * 0.22)
          : 0.18 * (0.7 + r3 * 0.5);
      const starPt = astroidPoint(theta, shellR);
      const rNorm = Math.min(1, shellR / maxR);
      const bevelDepth = (1 - rNorm) * 0.48 + (r4 - 0.5) * 0.11;
      x1Local = starPt.x + (r5 - 0.5) * 0.048;
      y1Local = starPt.y + (r6 - 0.5) * 0.048;
      z1Local = (i % 2 === 0 ? 1 : -1) * bevelDepth;
    } else {
      g1 = 1;
      cx1 = 0.76;
      cy1 = -0.64;
      cz1 = 0.2;
      const j = i - bigStarCount;
      const smallTotal = PARTICLE_COUNT - bigStarCount;
      const maxR = 0.45;
      const theta = (j / smallTotal) * Math.PI * 2 + (r1 - 0.5) * 0.07;
      const shellR =
        r2 < 0.52
          ? maxR * (0.92 + r3 * 0.11)
          : r2 < 0.85
          ? 0.25 * (0.88 + r3 * 0.18)
          : 0.11;
      const starPt = astroidPoint(theta, shellR);
      const rNorm = Math.min(1, shellR / maxR);
      const bevelDepth = (1 - rNorm) * 0.22;
      x1Local = starPt.x + (r4 - 0.5) * 0.028;
      y1Local = starPt.y + (r5 - 0.5) * 0.028;
      z1Local = (j % 2 === 0 ? 1 : -1) * bevelDepth;
    }

    // =========================================================================
    // 2. DENSE 6-STREAM 3D STARDUST VORTEX FUNNEL
    // =========================================================================
    const funnelNormY = Math.pow(i / (PARTICLE_COUNT - 1), 0.96);
    const funnelY = 1.08 - funnelNormY * 2.16 + (r1 - 0.5) * 0.055;
    const g2 = i % 6;
    const baseConeR = 0.07 + Math.pow(funnelNormY, 1.82) * 1.14;
    const funnelRadialSpread = (r2 - 0.5) * (0.055 + funnelNormY * 0.17);
    const funnelRadius = Math.max(0.045, baseConeR + funnelRadialSpread);
    const funnelAngle0 =
      funnelNormY * Math.PI * 11.4 + (g2 * Math.PI * 2) / 6 + (r3 - 0.5) * 0.34;

    // =========================================================================
    // 3. VOLUMETRIC TUBULAR 3D DNA DOUBLE HELIX + 12 CYLINDRICAL RUNGS
    // =========================================================================
    let x3 = 0;
    let y3 = 0;
    let z3 = 0;
    let g3 = 0;

    if (i < dnaStrandCount) {
      const isStrandB = i % 2 === 1;
      g3 = isStrandB ? 1 : 0;
      const strandIdx = Math.floor(i / 2);
      const strandTotal = dnaStrandCount / 2;
      const s = strandIdx / (strandTotal - 1) + (r1 - 0.5) * 0.004;
      const clampedS = Math.max(0, Math.min(1, s));
      const phaseOffset = isStrandB ? Math.PI : 0;
      const theta = clampedS * omega + phaseOffset;

      const px0 = Math.cos(theta) * dnaR;
      const py0 = -dnaHalfH + clampedS * (dnaHalfH * 2);
      const pz0 = Math.sin(theta) * dnaR;

      const tx = -dnaR * omega * Math.sin(theta);
      const ty = vySlope;
      const tz = dnaR * omega * Math.cos(theta);
      const T = norm3(tx, ty, tz);

      const rx = -Math.cos(theta);
      const rz = -Math.sin(theta);
      const B = norm3(...cross3(T[0], T[1], T[2], rx, 0, rz));
      const N = norm3(...cross3(B[0], B[1], B[2], T[0], T[1], T[2]));

      const phi = r2 * Math.PI * 2;
      const shellBias = r3 < 0.72 ? 0.8 + r4 * 0.24 : 0.25 + r4 * 0.65;
      const rad = strandTubeR * shellBias;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);

      x3 = px0 + rad * (cosP * N[0] + sinP * B[0]);
      y3 = py0 + rad * (cosP * N[1] + sinP * B[1]);
      z3 = pz0 + rad * (cosP * N[2] + sinP * B[2]);
    } else {
      g3 = 2;
      const rungParticleIdx = i - dnaStrandCount;
      const rungIndex = rungParticleIdx % totalRungs;
      const s = (rungIndex + 0.5) / totalRungs;
      const theta = s * omega;
      const yBase = -dnaHalfH + s * (dnaHalfH * 2);

      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const spanR = dnaR - strandTubeR * 0.55;
      const xA = cosT * spanR;
      const zA = sinT * spanR;
      const xB = -xA;
      const zB = -zA;

      const along = r1;
      const tangX = -sinT;
      const tangZ = cosT;
      const phi = r2 * Math.PI * 2;
      const rad = rungTubeR * (0.45 + r3 * 0.62);
      const offTang = Math.cos(phi) * rad;
      const offY = Math.sin(phi) * rad;

      x3 = xA + (xB - xA) * along + tangX * offTang;
      y3 = yBase + offY;
      z3 = zA + (zB - zA) * along + tangZ * offTang;
    }

    // =========================================================================
    // 4. DISPERSED FULL-BLEED BACKGROUND DUST (HANDOFF TO HONORS STAGE)
    // =========================================================================
    const x4 = (r1 - 0.5) * 5.6;
    const y4 = (r2 - 0.5) * 3.4;
    const z4 = (r3 - 0.5) * 1.4;

    // Dramatic Bokeh Size & Enhanced Monochrome Twinkle
    const size =
      r5 < 0.54
        ? 0.48 + r6 * 0.52
        : r5 < 0.86
        ? 1.15 + r6 * 1.05
        : 2.55 + Math.pow(r6, 1.3) * 2.55;

    const isFocalGrain = r5 >= 0.78;
    const baseAlpha =
      r5 < 0.54
        ? 0.08 + r4 * 0.30
        : r5 < 0.86
        ? 0.34 + r4 * 0.48
        : 0.58 + r4 * 0.42;

    list.push({
      x0,
      y0,
      z0,
      g0,
      x1Local,
      y1Local,
      z1Local,
      cx1,
      cy1,
      cz1,
      g1,
      funnelY,
      funnelRadius,
      funnelAngle0,
      funnelNormY,
      g2,
      x3,
      y3,
      z3,
      g3,
      x4,
      y4,
      z4,
      driftFreqX: 0.16 + r6 * 0.25,
      driftFreqY: 0.14 + r7 * 0.24,
      px: 0,
      py: 0,
      pz: 0,
      size,
      baseAlpha,
      phaseA: r1 * Math.PI * 2,
      phaseB: r2 * Math.PI * 2,
      twinkleSpeedA: 1.2 + r3 * 3.6,
      twinkleSpeedB: 1.8 + r7 * 4.2,
      sparkExponent: r7 > 0.70 ? 2.4 : 1.35,
      hasFilament: i % 20 === 0,
      isFocalGrain,
    });
  }

  return list;
}

/**
 * Monochrome 4,800-Grain Volumetric Stardust Particle Field:
 * - High density, bold bokeh contrast (0.48px..5.1px), crisp crystalline monochrome twinkle
 * - Shapes: Orb -> AI Star -> Vortex Funnel -> 3D Tubular DNA -> Dispersed Honors Background Dust
 */
export function AiParticleField({
  scrollYProgress,
  includeIntroOrb = false,
  invertProgress,
  active = true,
}: AiParticleFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const progressRef = useRef(0);
  const invertRef = useRef(includeIntroOrb ? 0 : 1);
  const activeRef = useRef(active);
  activeRef.current = active;
  const wakeRef = useRef<(() => void) | null>(null);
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
    if (!invertProgress) {
      invertRef.current = includeIntroOrb ? 0 : 1;
      return;
    }
    invertRef.current = invertProgress.get();
    return invertProgress.on('change', (v) => {
      invertRef.current = v;
    });
  }, [invertProgress, includeIntroOrb]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const particles = createParticles();
    const lightAtlas = getBokehAtlas('light');
    const silverAtlas = getBokehAtlas('silver');
    const darkAtlas = getBokehAtlas('dark');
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
      if (
        !activeRef.current ||
        !isVisible ||
        document.hidden ||
        canvas.offsetParent === null ||
        width <= 0 ||
        height <= 0
      ) {
        rafId = 0;
        return;
      }

      const elapsed = prefersReduced ? 0 : (now - startTime) * 0.001;
      const rawP = prefersReduced ? (includeIntroOrb ? 0.36 : 0) : progressRef.current;

      ctx.clearRect(0, 0, width, height);

      let w0Weight = 0;
      let w1Weight = 1;
      let w2Weight = 0;
      let w3Weight = 0;
      let w4Weight = 0;
      let centerX = width * 0.24;
      let travelEnergy = 0;
      const inkInvert = includeIntroOrb ? invertRef.current : 1;

      if (includeIntroOrb) {
        const toStar = smoothstep(0.28, 0.38, rawP);
        const toVortex = smoothstep(0.49, 0.60, rawP);
        const toDna = smoothstep(0.69, 0.79, rawP);
        const toScatter = smoothstep(0.86, 0.96, rawP);

        w0Weight = 1 - toStar;
        w1Weight = toStar * (1 - toVortex);
        w2Weight = toVortex * (1 - toDna);
        w3Weight = toDna * (1 - toScatter);
        w4Weight = toScatter;

        centerX =
          width *
          (0.50 - toStar * 0.26 + toVortex * 0.52 - toDna * 0.52 + toScatter * 0.26);

        travelEnergy =
          Math.sin(toStar * Math.PI) * 0.28 +
          Math.sin(toVortex * Math.PI) * 0.24 +
          Math.sin(toDna * Math.PI) * 0.24 +
          Math.sin(toScatter * Math.PI) * 0.20;
      } else {
        const goRight = smoothstep(0.28, 0.42, rawP);
        const returnLeft = smoothstep(0.62, 0.76, rawP);
        centerX = width * (0.24 + (goRight - returnLeft) * 0.52);
        w1Weight = 1 - goRight;
        w2Weight = goRight * (1 - returnLeft);
        w3Weight = returnLeft;
        travelEnergy =
          Math.sin(goRight * Math.PI) * 0.24 + Math.sin(returnLeft * Math.PI) * 0.24;
      }

      const centerY = height * 0.5;
      const baseScale =
        Math.min(width, height) *
        (includeIntroOrb && w0Weight > 0.5
          ? 0.282
          : w3Weight > 0.5
          ? 0.295
          : 0.272);

      const normPtrX =
        pointerRef.current.active && !prefersReduced
          ? (pointerRef.current.x / Math.max(1, width) - 0.5) * 0.55
          : 0;
      const normPtrY =
        pointerRef.current.active && !prefersReduced
          ? (pointerRef.current.y / Math.max(1, height) - 0.5) * 0.45
          : 0;

      const orbYaw = rawP * Math.PI * 7.2 + elapsed * 0.14 + normPtrX;
      const orbPitch = Math.sin(rawP * Math.PI * 2.2) * 0.35 + normPtrY + 0.18;
      const cosOrbY = Math.cos(orbYaw);
      const sinOrbY = Math.sin(orbYaw);
      const cosOrbX = Math.cos(orbPitch);
      const sinOrbX = Math.sin(orbPitch);

      const bigYaw = Math.sin(elapsed * 0.52) * 0.36 + rawP * 1.4;
      const bigPitch = Math.cos(elapsed * 0.44) * 0.22;
      const cosBigY = Math.cos(bigYaw);
      const sinBigY = Math.sin(bigYaw);
      const cosBigX = Math.cos(bigPitch);
      const sinBigX = Math.sin(bigPitch);

      const smallYaw = Math.sin(elapsed * 0.72 + 1.3) * 0.46;
      const smallPitch = Math.cos(elapsed * 0.6 + 0.7) * 0.28;
      const smallFloatY = Math.sin(elapsed * 1.1 + 0.5) * 0.04;
      const cosSmallY = Math.cos(smallYaw);
      const sinSmallY = Math.sin(smallYaw);
      const cosSmallX = Math.cos(smallPitch);
      const sinSmallX = Math.sin(smallPitch);

      const funnelTilt = 0.15;
      const cosFT = Math.cos(funnelTilt);
      const sinFT = Math.sin(funnelTilt);

      const dnaSpin = elapsed * 0.36 + rawP * 2.2;
      const dnaTilt = -0.36;
      const cosDY = Math.cos(dnaSpin);
      const sinDY = Math.sin(dnaSpin);
      const cosDT = Math.cos(dnaTilt);
      const sinDT = Math.sin(dnaTilt);

      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];

        // --- 0. Orb ---
        let mx0 = 0;
        let my0 = 0;
        let mz0 = 0;
        if (w0Weight > 0.002) {
          const ox1 = pt.x0 * cosOrbY - pt.z0 * sinOrbY;
          const oz1 = pt.x0 * sinOrbY + pt.z0 * cosOrbY;
          my0 = pt.y0 * cosOrbX - oz1 * sinOrbX;
          mz0 = pt.y0 * sinOrbX + oz1 * cosOrbX;
          mx0 = ox1;
        }

        // --- 1. AI Stars ---
        let mx1 = 0;
        let my1 = 0;
        let mz1 = 0;
        if (w1Weight > 0.002) {
          const isBig = pt.g1 === 0;
          const cyYaw = isBig ? cosBigY : cosSmallY;
          const syYaw = isBig ? sinBigY : sinSmallY;
          const cxPitch = isBig ? cosBigX : cosSmallX;
          const sxPitch = isBig ? sinBigX : sinSmallX;

          const sx1 = pt.x1Local * cyYaw - pt.z1Local * syYaw;
          const sz1 = pt.x1Local * syYaw + pt.z1Local * cyYaw;
          const sy1 = pt.y1Local * cxPitch - sz1 * sxPitch;
          const sz2 = pt.y1Local * sxPitch + sz1 * cxPitch;

          mx1 = sx1 + pt.cx1;
          my1 = sy1 + pt.cy1 + (isBig ? 0 : smallFloatY);
          mz1 = sz2 + pt.cz1;
        }

        // --- 2. Vortex Funnel ---
        let mx2 = 0;
        let my2 = 0;
        let mz2 = 0;
        if (w2Weight > 0.002) {
          const angularRate = 1.15 + (1 - pt.funnelNormY) * 1.95;
          const theta = pt.funnelAngle0 + elapsed * angularRate + rawP * 3.5;
          const swayX =
            Math.sin(elapsed * 1.1 + pt.funnelNormY * 2.8) * (1 - pt.funnelNormY) * 0.08;
          const fx0 = Math.cos(theta) * pt.funnelRadius + swayX;
          const fy0 = pt.funnelY;
          const fz0 = Math.sin(theta) * pt.funnelRadius;
          mx2 = fx0 * cosFT - fy0 * sinFT;
          my2 = fx0 * sinFT + fy0 * cosFT;
          mz2 = fz0;
        }

        // --- 3. Volumetric DNA Double Helix ---
        let mx3 = 0;
        let my3 = 0;
        let mz3 = 0;
        if (w3Weight > 0.002) {
          const dx0 = pt.x3 * cosDY - pt.z3 * sinDY;
          const dz0 = pt.x3 * sinDY + pt.z3 * cosDY;
          const dy0 = pt.y3;
          mx3 = dx0 * cosDT - dy0 * sinDT;
          my3 = dx0 * sinDT + dy0 * cosDT;
          mz3 = dz0;
        }

        // --- 4. Dispersed Ambient Dust ---
        let mx4 = 0;
        let my4 = 0;
        let mz4 = 0;
        if (w4Weight > 0.002) {
          mx4 = pt.x4 + Math.sin(elapsed * pt.driftFreqX + pt.phaseA) * 0.14;
          my4 = pt.y4 + Math.cos(elapsed * pt.driftFreqY + pt.phaseB) * 0.12;
          mz4 = pt.z4;
        }

        let mx =
          mx0 * w0Weight +
          mx1 * w1Weight +
          mx2 * w2Weight +
          mx3 * w3Weight +
          mx4 * w4Weight;
        let my =
          my0 * w0Weight +
          my1 * w1Weight +
          my2 * w2Weight +
          my3 * w3Weight +
          my4 * w4Weight;
        let mz =
          mz0 * w0Weight +
          mz1 * w1Weight +
          mz2 * w2Weight +
          mz3 * w3Weight +
          mz4 * w4Weight;

        if (travelEnergy > 0.01) {
          mx += Math.cos(pt.phaseA + elapsed * 2.6) * travelEnergy;
          my += Math.sin(pt.phaseB + elapsed * 2.6) * travelEnergy;
        }

        const perspective = 2.65 / (2.65 - mz * 0.72);
        let screenX = centerX + mx * baseScale * perspective;
        let screenY = centerY + my * baseScale * perspective;

        if (pointerRef.current.active && !prefersReduced) {
          const dx = screenX - pointerRef.current.x;
          const dy = screenY - pointerRef.current.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < 18500 && distSq > 1) {
            const dist = Math.sqrt(distSq);
            const push = (1 - dist / 136) * 22;
            screenX += (dx / dist) * push;
            screenY += (dy / dist) * push;
          }
        }

        pt.px = screenX;
        pt.py = screenY;
        pt.pz = mz;
      }

      const rgb = Math.round(17 + inkInvert * 238);
      const midRgb = Math.round(52 + inkInvert * 186);

      // Hairline filaments only on Orb / Star / Vortex
      if (w3Weight + w4Weight < 0.45) {
        ctx.lineWidth = 0.5;
        const inTransition = travelEnergy > 0.12;
        for (let i = 0; i < particles.length; i++) {
          const a = particles[i];
          if (!a.hasFilament) continue;
          const b = particles[(i + 6) % particles.length];

          if (!inTransition) {
            const sameGroup =
              w0Weight > 0.55
                ? a.g0 === b.g0 && a.g0 > 0
                : w1Weight > 0.55
                ? a.g1 === b.g1
                : a.g2 === b.g2;
            if (!sameGroup) continue;
          }

          const dx = a.px - b.px;
          const dy = a.py - b.py;
          const d2 = dx * dx + dy * dy;
          const maxDistSq = w0Weight > 0.55 ? 3600 : 2100;
          if (d2 < maxDistSq) {
            const depthFade = 0.5 + Math.max(-0.35, Math.min(0.45, a.pz * 0.35));
            const lineAlpha = (1 - d2 / maxDistSq) * 0.11 * depthFade;
            ctx.strokeStyle = `rgba(${midRgb}, ${midRgb}, ${midRgb}, ${lineAlpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.px, a.py);
            ctx.lineTo(b.px, b.py);
            ctx.stroke();
          }
        }
      }

      // Scattered background dust softens calmly into light canvas decor
      const ambientSoftener = 1 - w4Weight * 0.72;

      const isDarkBg = inkInvert >= 0.5;
      if (isDarkBg) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
      }

      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];
        const depthFactor = Math.max(0.22, Math.min(1.26, 0.72 + pt.pz * 0.44));

        // Crisp high-contrast monochrome opacity twinkle
        const rawWave =
          0.5 +
          0.5 *
            Math.sin(elapsed * pt.twinkleSpeedA + pt.phaseA) *
            Math.cos(elapsed * pt.twinkleSpeedB + pt.phaseB);
        const twinkle = Math.pow(rawWave, pt.sparkExponent);
        const alphaMod = pt.isFocalGrain
          ? 0.14 + twinkle * 0.86
          : 0.26 + twinkle * 0.74;

        // True camera depth-of-field blur: sharp near focal plane, dreamy bokeh far/near
        const randLens = (i * 0.6180339887) % 1;
        const dof = Math.min(1, Math.abs(pt.pz - 0.1) * 0.92 + randLens * 0.42);
        const isBokehOrb = dof > 0.62 && randLens > 0.36;

        const baseRadius = pt.size * (0.58 + depthFactor * 0.42);
        const radius = isBokehOrb
          ? baseRadius * (1.85 + randLens * 1.45)
          : baseRadius * (1.1 + dof * 0.55);

        // Soften alpha on large out-of-focus bokeh orbs so they glow ethereally without clutter
        const bokehSoften = isBokehOrb ? 0.34 : 0.72 + (1 - dof) * 0.28;
        const finalAlpha = Math.max(
          0.02,
          Math.min(0.95, pt.baseAlpha * depthFactor * alphaMod * ambientSoftener * bokehSoften)
        );

        const atlas = isDarkBg
          ? pt.isFocalGrain && !isBokehOrb
            ? lightAtlas
            : silverAtlas
          : darkAtlas;

        drawBokehParticle(ctx, atlas, pt.px, pt.py, radius, finalAlpha, dof);
      }

      if (isDarkBg) {
        ctx.restore();
      }
      ctx.globalAlpha = 1;

      if (!prefersReduced) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    const ensureRunning = () => {
      if (activeRef.current && isVisible && !document.hidden && canvas.offsetParent !== null) {
        handleResize();
        if (!rafId) {
          rafId = requestAnimationFrame(renderFrame);
        }
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        ensureRunning();
      }
    };

    wakeRef.current = () => {
      if (activeRef.current) {
        ensureRunning();
      } else if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const io = new IntersectionObserver(
      ([entry]) => {
        isVisible = entry.isIntersecting;
        if (isVisible && activeRef.current) {
          ensureRunning();
        } else if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      },
      { threshold: 0.02 }
    );
    io.observe(canvas);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    if (activeRef.current && !document.hidden) {
      rafId = requestAnimationFrame(renderFrame);
    }

    return () => {
      wakeRef.current = null;
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('pointermove', handlePointerMove);
      canvas.removeEventListener('pointerleave', handlePointerLeave);
    };
  }, [prefersReduced, includeIntroOrb, invertProgress]);

  useEffect(() => {
    wakeRef.current?.();
  }, [active]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none"
    />
  );
}
