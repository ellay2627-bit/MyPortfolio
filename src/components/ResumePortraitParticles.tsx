import { useEffect, useRef } from 'react';
import { useReducedMotion } from 'motion/react';
import { drawBokehParticle, getBokehAtlas } from '../utils/bokehSprites';

interface BustVertex {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  row: number;
  col: number;
  cols: number;
  group: number; // 0 = Head, 1 = Neck & Draped Upper Torso/Shoulders
  phase: number;
  isContourHighlight: boolean;
  // Live transformed coordinates
  px: number;
  py: number;
  pz: number;
  light: number;
}

function createSculptedBustMesh(): {
  vertices: BustVertex[];
  edges: [number, number][];
} {
  const vertices: BustVertex[] = [];
  const edges: [number, number][] = [];

  // ---------------------------------------------------------------------------
  // 1. Sculpted 3D Head Ellipsoid (with subtle brow/nose ridge & jaw taper)
  // ---------------------------------------------------------------------------
  const headRows = 14;
  const headCols = 22;
  const headOffset = 0;

  for (let r = 0; r < headRows; r++) {
    const v = r / (headRows - 1); // 0 = top of crown, 1 = jawline/chin
    const phi = v * Math.PI; // 0 -> PI
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);

    // Subtle human cranium vs jaw taper
    const jawTaper = v > 0.55 ? 1 - (v - 0.55) * 0.42 : 1;
    const rx = 0.34 * sinPhi * jawTaper;
    const rzBase = 0.38 * sinPhi * jawTaper;
    const y = -0.58 - cosPhi * 0.42; // spans roughly -1.00 to -0.16

    for (let c = 0; c < headCols; c++) {
      const u = (c / headCols) * Math.PI * 2;
      const sinU = Math.sin(u);
      const cosU = Math.cos(u);

      // Subtle facial nose/brow contour relief on front (+Z when sinU > 0)
      const faceFront = Math.max(0, sinU);
      const browBand = Math.exp(-Math.pow((v - 0.52) * 5.2, 2));
      const noseRidge = Math.exp(-Math.pow(cosU * 4.5, 2)) * browBand * faceFront * 0.055;
      const rz = rzBase + noseRidge;

      const x = cosU * rx;
      const z = sinU * rz;

      // Approximate unit outward surface normal
      const nLen = Math.hypot(x / 0.34, (y + 0.58) / 0.42, z / 0.38) || 1;
      vertices.push({
        x,
        y,
        z,
        nx: (x / 0.34) / nLen,
        ny: ((y + 0.58) / 0.42) / nLen,
        nz: (z / 0.38) / nLen,
        row: r,
        col: c,
        cols: headCols,
        group: 0,
        phase: r * 0.27 + c * 0.14,
        isContourHighlight: r % 2 === 0 && c % 2 === 0,
        px: 0,
        py: 0,
        pz: 0,
        light: 0.5,
      });
    }
  }

  for (let r = 0; r < headRows; r++) {
    for (let c = 0; c < headCols; c++) {
      const idx = headOffset + r * headCols + c;
      const nextCol = headOffset + r * headCols + ((c + 1) % headCols);
      edges.push([idx, nextCol]);
      if (r < headRows - 1) {
        const nextRow = headOffset + (r + 1) * headCols + c;
        edges.push([idx, nextRow]);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 2. Sculpted Neck + Broad Curved Shoulders & Upper Chest Bust
  // ---------------------------------------------------------------------------
  const torsoRows = 13;
  const torsoCols = 28;
  const torsoOffset = vertices.length;

  for (let r = 0; r < torsoRows; r++) {
    const t = r / (torsoRows - 1); // 0 = neck base, 1 = broad chest/shoulder bottom
    const y = -0.22 + t * 1.18; // spans -0.22 down to +0.96

    // Smooth S-curve flare from neck cylinder into wide sculptural shoulders
    const shoulderBlend = Math.pow(Math.min(1, t / 0.48), 1.45);
    const chestFullness = Math.sin(Math.min(1, t * 1.1) * Math.PI * 0.65);

    const rx = 0.165 + shoulderBlend * 0.88 + Math.max(0, t - 0.45) * 0.22;
    const rz = 0.155 + chestFullness * 0.32 + shoulderBlend * 0.12;

    for (let c = 0; c < torsoCols; c++) {
      const u = (c / torsoCols) * Math.PI * 2;
      const cosU = Math.cos(u);
      const sinU = Math.sin(u);

      // Gentle shoulder droop toward the outer sides (|cosU| near 1)
      const sideDroop = Math.pow(Math.abs(cosU), 1.8) * shoulderBlend * 0.16;
      const x = cosU * rx;
      const py = y + sideDroop;
      const z = sinU * rz * (sinU > 0 ? 1.06 : 0.84);

      const nLen = Math.hypot(x / Math.max(0.2, rx), (t - 0.2) * 0.4, z / Math.max(0.2, rz)) || 1;
      vertices.push({
        x,
        y: py,
        z,
        nx: (x / Math.max(0.2, rx)) / nLen,
        ny: ((t - 0.2) * 0.4) / nLen,
        nz: (z / Math.max(0.2, rz)) / nLen,
        row: r,
        col: c,
        cols: torsoCols,
        group: 1,
        phase: (r + 6) * 0.23 + c * 0.11,
        isContourHighlight: r % 2 === 0 && c % 3 === 0,
        px: 0,
        py: 0,
        pz: 0,
        light: 0.5,
      });
    }
  }

  for (let r = 0; r < torsoRows; r++) {
    for (let c = 0; c < torsoCols; c++) {
      const idx = torsoOffset + r * torsoCols + c;
      const nextCol = torsoOffset + r * torsoCols + ((c + 1) % torsoCols);
      edges.push([idx, nextCol]);
      if (r < torsoRows - 1) {
        const nextRow = torsoOffset + (r + 1) * torsoCols + c;
        edges.push([idx, nextRow]);
      }
    }
  }

  return { vertices, edges };
}

/**
 * Monumental 3D Monochrome Upper-Body Bust Sculpture Particle Field
 * - Pure upper-body 3D silhouette (no circular ring), large scale bleeding past right & bottom edges
 * - Depth-sorted 3D volumetric shading with top-left rim lighting + structured mesh filaments
 * - Smooth ambient 3D turntable rotation & AI Philosophy pointer scatter physics
 */
export function ResumePortraitParticles() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({
    x: -9999,
    y: -9999,
    active: false,
  });
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { vertices, edges } = createSculptedBustMesh();
    const sortedIndices = vertices.map((_, idx) => idx);
    const lightAtlas = getBokehAtlas('light');
    const silverAtlas = getBokehAtlas('silver');
    const haloOffsets = vertices.map((_, idx) => {
      const s1 = Math.sin(idx * 43.13 + 7.1) * 43758.5453;
      const r1 = s1 - Math.floor(s1);
      const s2 = Math.sin(idx * 91.7 + 19.3) * 19283.4123;
      const r2 = s2 - Math.floor(s2);
      const s3 = Math.sin(idx * 17.9 + 5.7) * 84721.113;
      const r3 = s3 - Math.floor(s3);
      return {
        ox: (r1 - 0.5) * 18,
        oy: (r2 - 0.5) * 18,
        radiusBoost: 1 + r3 * 2.2,
        blurBias: r3,
        alphaMul: 0.28 + r1 * 0.4,
      };
    });

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;

    const handleResize = () => {
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const handlePointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const localX = e.clientX - rect.left;
      const localY = e.clientY - rect.top;
      const inside =
        localX >= -60 &&
        localX <= rect.width + 60 &&
        localY >= -60 &&
        localY <= rect.height + 60;
      pointerRef.current = {
        x: localX,
        y: localY,
        active: inside,
      };
    };

    const handlePointerLeave = () => {
      pointerRef.current.active = false;
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('pointerleave', handlePointerLeave);

    const startTime = performance.now();

    // Directional studio rim light vector (upper-left-front)
    const lx = -0.52;
    const ly = -0.44;
    const lz = 0.73;

    const renderFrame = (now: number) => {
      const elapsed = prefersReduced ? 0 : (now - startTime) * 0.001;

      ctx.clearRect(0, 0, width, height);
      if (width <= 0 || height <= 0) {
        if (!prefersReduced) rafId = requestAnimationFrame(renderFrame);
        return;
      }

      // Monumental scale intentionally bleeding/cropped at the right & bottom borders
      const centerX = width * 0.62;
      const centerY = height * 0.76;
      const baseScale = Math.max(width * 0.68, height * 0.36);

      // Soft studio depth glow behind the bust sculpture
      const auraGrad = ctx.createRadialGradient(
        centerX - baseScale * 0.12,
        centerY - baseScale * 0.32,
        0,
        centerX,
        centerY - baseScale * 0.2,
        baseScale * 1.45
      );
      auraGrad.addColorStop(0, 'rgba(255, 255, 255, 0.12)');
      auraGrad.addColorStop(0.5, 'rgba(180, 180, 180, 0.04)');
      auraGrad.addColorStop(1, 'rgba(17, 17, 17, 0)');
      ctx.fillStyle = auraGrad;
      ctx.fillRect(0, 0, width, height);

      // Smooth sculptural 3D turntable yaw + subtle nodding pitch
      const yaw = Math.sin(elapsed * 0.38) * 0.56 + 0.24;
      const pitch = Math.cos(elapsed * 0.3) * 0.11 - 0.08;
      const floatY = Math.sin(elapsed * 0.65) * 0.025;

      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const cosX = Math.cos(pitch);
      const sinX = Math.sin(pitch);

      for (let i = 0; i < vertices.length; i++) {
        const v = vertices[i];

        // Gentle ambient sculptural surface ripple
        const ripple = Math.sin(elapsed * 1.15 + v.phase) * 0.009;
        const vx = v.x * (1 + ripple);
        const vy = v.y + floatY + Math.cos(elapsed * 0.9 + v.phase) * 0.006;
        const vz = v.z * (1 + ripple);

        // Rotate position (Y yaw -> X pitch)
        const px0 = vx * cosY - vz * sinY;
        const pz0 = vx * sinY + vz * cosY;
        const py = vy * cosX - pz0 * sinX;
        const pz = vy * sinX + pz0 * cosX;
        const px = px0;

        // Rotate surface normal for true 3D rim/lambert shading
        const nx0 = v.nx * cosY - v.nz * sinY;
        const nz0 = v.nx * sinY + v.nz * cosY;
        const ny = v.ny * cosX - nz0 * sinX;
        const nz = v.ny * sinX + nz0 * cosX;
        const nx = nx0;

        const lambert = Math.max(0, nx * lx + ny * ly + nz * lz);
        const rim = Math.pow(1 - Math.abs(nz), 1.8) * 0.52;
        const depthFactor = Math.max(0, Math.min(1, (pz + 0.55) / 1.1));
        v.light = Math.max(0.08, Math.min(1, 0.14 + lambert * 0.72 + rim * 0.45) * (0.42 + depthFactor * 0.58));

        const perspective = 3.1 / (3.1 - pz * 0.75);
        let screenX = centerX + px * baseScale * perspective;
        let screenY = centerY + py * baseScale * perspective;

        // Interactive cursor scatter matching AiParticleField
        if (pointerRef.current.active && !prefersReduced) {
          const dx = screenX - pointerRef.current.x;
          const dy = screenY - pointerRef.current.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < 19600 && distSq > 1) {
            const dist = Math.sqrt(distSq);
            const push = (1 - dist / 140) * 28;
            screenX += (dx / dist) * push;
            screenY += (dy / dist) * push;
          }
        }

        v.px = screenX;
        v.py = screenY;
        v.pz = pz;
      }

      // Draw structured 3D geodesic wireframe mesh edges with depth fade
      ctx.lineWidth = 0.65;
      for (let i = 0; i < edges.length; i++) {
        const [ia, ib] = edges[i];
        const a = vertices[ia];
        const b = vertices[ib];
        const avgLight = (a.light + b.light) * 0.5;
        const avgZ = (a.pz + b.pz) * 0.5;
        if (avgZ < -0.28) continue; // soften hidden rear shell clutter for crisp 3D read

        const lineAlpha = Math.max(0.025, Math.min(0.26, avgLight * 0.25));
        ctx.strokeStyle = `rgba(240, 240, 240, ${lineAlpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(a.px, a.py);
        ctx.lineTo(b.px, b.py);
        ctx.stroke();
      }

      // Painter's algorithm depth sort (back-to-front) with dreamy aperture bokeh blur
      sortedIndices.sort((a, b) => vertices[a].pz - vertices[b].pz);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      for (let s = 0; s < sortedIndices.length; s++) {
        const idx = sortedIndices[s];
        const v = vertices[idx];
        const halo = haloOffsets[idx];
        const depthScale = 0.65 + Math.max(0, (v.pz + 0.5) * 0.8);
        const dof = Math.min(1, Math.abs(v.pz - 0.14) * 1.15 + halo.blurBias * 0.4);

        // Organic secondary out-of-focus bokeh dust floating softly around the bust mesh
        const dustRadius = (1.6 + halo.radiusBoost * 1.85) * depthScale;
        const dustAlpha = (0.06 + v.light * 0.2) * halo.alphaMul;
        drawBokehParticle(
          ctx,
          silverAtlas,
          v.px + halo.ox * depthScale,
          v.py + halo.oy * depthScale,
          dustRadius,
          dustAlpha,
          Math.max(0.58, dof)
        );

        // Core sculptural vertex bokeh point (sharper along illuminated focal contours)
        const baseRadius = (v.isContourHighlight ? 2.1 : 1.45) * depthScale;
        const coreBlur = v.light > 0.58 ? dof * 0.45 : Math.max(0.28, dof * 0.82);
        const coreAlpha = Math.min(0.92, 0.14 + v.light * 0.72);
        drawBokehParticle(
          ctx,
          v.light > 0.55 ? lightAtlas : silverAtlas,
          v.px,
          v.py,
          baseRadius * (1 + coreBlur * 0.65),
          coreAlpha,
          coreBlur
        );
      }

      ctx.restore();
      ctx.globalAlpha = 1;

      if (!prefersReduced) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('pointerleave', handlePointerLeave);
    };
  }, [prefersReduced]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full"
    />
  );
}
