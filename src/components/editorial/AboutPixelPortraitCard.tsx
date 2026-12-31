import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { drawBokehParticle, getBokehAtlas } from '../../utils/bokehSprites';

interface AboutPixelPortraitCardProps {
  src: string;
  fallbackSrc: string;
  interactive: boolean;
  prefersReduced: boolean;
  active: boolean;
  onHoverChange?: (hovered: boolean) => void;
}

interface StippleDot {
  nx: number;
  ny: number;
  lum: number;
  radius: number;
  alpha: number;
  blur: number;
  phase: number;
  driftAmp: number;
  driftSpeed: number;
  twinkleSpeed: number;
  twinkleDepth: number;
  sparkle: boolean;
  /** Threshold of the mosaic tile covering this particle [0..1] */
  tileThreshold: number;
}

interface AmbientBokeh {
  nx: number;
  ny: number;
  radius: number;
  alpha: number;
  blur: number;
  phase: number;
  driftAmp: number;
  driftSpeed: number;
  twinkleSpeed: number;
}

interface MosaicTile {
  col: number;
  row: number;
  threshold: number;
}

const MOSAIC_COLS = 18;
const MOSAIC_ROWS = 24;

function seededRand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Smooth feathered head-and-shoulders silhouette factor [0 = background .. 1 = person]
 * so the beanie, glasses, face, collar, and puffy shoulders remain crisply dense
 * while the surrounding sky/horizon/beach read as airy organic background stardust.
 */
function portraitSubjectMask(nx: number, ny: number): number {
  const headDx = (nx - 0.515) / 0.21;
  const headDy = (ny - 0.37) / 0.175;
  const headMask = 1 - smoothstep(0.84, 1.12, Math.hypot(headDx, headDy));

  const neckHalfW = 0.165 + smoothstep(0.45, 0.58, ny) * 0.065;
  const neckD = Math.abs(nx - 0.505) / neckHalfW;
  const neckV = smoothstep(0.41, 0.49, ny) * (1 - smoothstep(0.62, 0.72, ny));
  const neckMask = (1 - smoothstep(0.8, 1.12, neckD)) * neckV;

  const torsoT = clamp01((ny - 0.51) / 0.22);
  const shoulderHalfW = 0.17 + Math.pow(torsoT, 0.72) * 0.29 + smoothstep(0.68, 0.96, ny) * 0.04;
  const shoulderCenterX = 0.495 - torsoT * 0.015;
  const torsoD = Math.abs(nx - shoulderCenterX) / shoulderHalfW;
  const torsoV = smoothstep(0.5, 0.58, ny);
  const torsoMask = (1 - smoothstep(0.82, 1.08, torsoD)) * torsoV;

  return Math.max(headMask, neckMask, torsoMask);
}

/** Build randomized square tile reveal thresholds biased gently from face outward */
function buildMosaicTiles(): { tiles: MosaicTile[]; thresholdGrid: Float32Array } {
  const tiles: MosaicTile[] = [];
  const thresholdGrid = new Float32Array(MOSAIC_COLS * MOSAIC_ROWS);

  for (let r = 0; r < MOSAIC_ROWS; r++) {
    const ny = (r + 0.5) / MOSAIC_ROWS;
    for (let c = 0; c < MOSAIC_COLS; c++) {
      const nx = (c + 0.5) / MOSAIC_COLS;
      const distFace = Math.hypot((nx - 0.48) * 1.15, (ny - 0.38) * 1.05);
      const rand = seededRand(r * 137 + c * 59 + 29);
      const threshold = Math.max(0, Math.min(0.86, rand * 0.68 + distFace * 0.26));
      tiles.push({ col: c, row: r, threshold });
      thresholdGrid[r * MOSAIC_COLS + c] = threshold;
    }
  }
  return { tiles, thresholdGrid };
}

/**
 * Monochrome 3:4 portrait composed by default of a crisp high-resolution positive
 * particle portrait framed by rich randomized starry background particles.
 * Hovering decodes the sharp real monochrome photo tile-by-tile through a
 * randomized square pixel-block transition mask (with subtle tile flash glints).
 */
export const AboutPixelPortraitCard = forwardRef<HTMLDivElement | null, AboutPixelPortraitCardProps>(
  function AboutPixelPortraitCard(
    { src, fallbackSrc, interactive, prefersReduced, active, onHoverChange },
    ref
  ) {
    const outerBoxRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const frameRef = useRef<HTMLDivElement | null>(null);
    const imgRef = useRef<HTMLImageElement | null>(null);

    const dotsRef = useRef<StippleDot[]>([]);
    const orbsRef = useRef<AmbientBokeh[]>([]);
    const mosaicRef = useRef<{ tiles: MosaicTile[]; thresholdGrid: Float32Array } | null>(null);
    const decodedPhotoCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const hoveredRef = useRef(false);
    const revealRef = useRef(0);
    const readyRef = useRef(false);

    const [hovered, setHovered] = useState(false);
    const [failedSrc, setFailedSrc] = useState<string | null>(null);
    const [particlesReady, setParticlesReady] = useState(false);

    useImperativeHandle<HTMLDivElement | null, HTMLDivElement | null>(
      ref,
      () => outerBoxRef.current,
      []
    );

    const effectiveSrc = failedSrc === src ? fallbackSrc : src;

    useEffect(() => {
      const next = hovered && interactive;
      hoveredRef.current = next;
      onHoverChange?.(next);
    }, [hovered, interactive, onHoverChange]);

    useEffect(() => {
      if (!interactive) {
        setHovered(false);
        hoveredRef.current = false;
      }
    }, [interactive]);

    useEffect(() => {
      let cancelled = false;
      const img = new Image();
      if (/^https?:\/\//i.test(effectiveSrc)) {
        img.crossOrigin = 'anonymous';
      }
      img.referrerPolicy = 'no-referrer';

      img.onload = () => {
        if (cancelled) return;
        try {
          const mosaic = buildMosaicTiles();
          mosaicRef.current = mosaic;

          // Prepare crisp pre-cropped monochrome photo canvas for razor-sharp square-block clipping
          const photoW = 584;
          const photoH = 778;
          const pCanvas = document.createElement('canvas');
          pCanvas.width = photoW;
          pCanvas.height = photoH;
          const pCtx = pCanvas.getContext('2d');
          if (pCtx) {
            const targetAspect = photoW / photoH;
            const srcW = img.naturalWidth || 1;
            const srcH = img.naturalHeight || 1;
            const srcAspect = srcW / srcH;
            let dw = srcW;
            let dh = srcH;
            let sx = 0;
            let sy = 0;
            if (srcAspect > targetAspect) {
              dw = srcH * targetAspect;
              sx = (srcW - dw) * 0.5;
            } else {
              dh = srcW / targetAspect;
              sy = 0;
            }
            pCtx.filter = 'grayscale(1) contrast(1.07)';
            pCtx.drawImage(img, sx, sy, dw, dh, 0, 0, photoW, photoH);
            pCtx.filter = 'none';
            decodedPhotoCanvasRef.current = pCanvas;
          }

          // Sample crisp positive stipple particle grid
          const cols = 82;
          const rows = 110;
          const off = document.createElement('canvas');
          off.width = cols;
          off.height = rows;
          const octx = off.getContext('2d', { willReadFrequently: true });
          if (!octx) return;

          const targetAspect = cols / rows;
          const srcW = img.naturalWidth || 1;
          const srcH = img.naturalHeight || 1;
          const srcAspect = srcW / srcH;
          let drawW = srcW;
          let drawH = srcH;
          let sx = 0;
          let sy = 0;
          if (srcAspect > targetAspect) {
            drawW = srcH * targetAspect;
            sx = (srcW - drawW) * 0.5;
          } else {
            drawH = srcW / targetAspect;
            sy = 0;
          }

          octx.drawImage(img, sx, sy, drawW, drawH, 0, 0, cols, rows);
          const data = octx.getImageData(0, 0, cols, rows).data;

          const lumArr = new Float32Array(cols * rows);
          for (let i = 0; i < cols * rows; i++) {
            const p = i * 4;
            lumArr[i] = (0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]) / 255;
          }

          const nextDots: StippleDot[] = [];
          const cellW = 1 / cols;
          const cellH = 1 / rows;

          for (let r = 0; r < rows; r++) {
            const baseNy = (r + 0.5) / rows;
            for (let c = 0; c < cols; c++) {
              const baseNx = (c + 0.5) / cols;
              const idx = r * cols + c;
              const rawLum = lumArr[idx];

              const lL = c > 0 ? lumArr[idx - 1] : rawLum;
              const lR = c < cols - 1 ? lumArr[idx + 1] : rawLum;
              const lU = r > 0 ? lumArr[idx - cols] : rawLum;
              const lD = r < rows - 1 ? lumArr[idx + cols] : rawLum;
              const avgNeighbor = (lL + lR + lU + lD) * 0.25;
              const sharpened = Math.max(0, Math.min(1, rawLum + (rawLum - avgNeighbor) * 1.65));

              const edgeX = Math.min(baseNx, 1 - baseNx);
              const edgeY = Math.min(baseNy, 1 - baseNy);
              const rectFadeX = edgeX < 0.06 ? 0.38 + (edgeX / 0.06) * 0.62 : 1;
              const rectFadeY = edgeY < 0.05 ? 0.38 + (edgeY / 0.05) * 0.62 : 1;
              const edgeFade = rectFadeX * rectFadeY;

              const subject = portraitSubjectMask(baseNx, baseNy);
              const seed = r * 149 + c * 53 + 17;
              const microRand = seededRand(seed + 23);
              const sizeRand = seededRand(seed + 37);
              const alphaRand = seededRand(seed + 59);
              const isBackground = subject < 0.28;

              // Rich, organic background veil with wider size/opacity randomness (stays clearly secondary to crisp portrait)
              if (isBackground && microRand > 0.9) continue;

              const bgFade = isBackground
                ? 0.64
                : subject < 0.85
                ? 0.64 + ((subject - 0.28) / 0.57) * 0.36
                : 1;

              const tone = Math.max(0, Math.min(1, (sharpened - 0.06) / 0.88));
              const curved = Math.pow(tone, 0.9) * edgeFade * bgFade;

              if (curved < (isBackground ? 0.02 : 0.055)) continue;

              const jx = (seededRand(seed) - 0.5) * cellW * (isBackground ? 1.15 : 0.24);
              const jy = (seededRand(seed + 7) - 0.5) * cellH * (isBackground ? 1.15 : 0.24);
              const nx = Math.max(0, Math.min(1, baseNx + jx));
              const ny = Math.max(0, Math.min(1, baseNy + jy));

              const faceDist = Math.hypot((nx - 0.46) / 0.25, (ny - 0.35) / 0.23);
              const edgeBlur = isBackground
                ? 0.08 + sizeRand * 0.72
                : faceDist < 0.98
                ? 0
                : Math.min(0.42, (faceDist - 0.98) * 0.28);

              // Strong size randomness: ultra-fine micro-specks mixed with softer varied ambient grains
              const sizeJitter = Math.pow(sizeRand, 2.25);
              const radiusNorm = isBackground
                ? 0.1 + sizeJitter * 0.96
                : faceDist < 0.95
                ? 0.14 + curved * 0.78 + Math.pow(microRand, 1.85) * 0.36
                : 0.11 + curved * 0.68 + Math.pow(microRand, 1.85) * 0.48;
              const sparkle = microRand > 0.84;

              // Wider random transparency range in background so it truly reads as subtle organic atmosphere
              const alphaBase = isBackground
                ? 0.08 + Math.pow(alphaRand, 1.35) * 0.46
                : Math.min(0.98, 0.18 + curved * 0.82);
              const randomAlphaScale = isBackground
                ? 0.45 + seededRand(seed + 61) * 0.55
                : 0.68 + alphaRand * 0.34;

              // Map particle to its exact mosaic reveal tile threshold
              const mCol = Math.min(MOSAIC_COLS - 1, Math.floor(nx * MOSAIC_COLS));
              const mRow = Math.min(MOSAIC_ROWS - 1, Math.floor(ny * MOSAIC_ROWS));
              const tileThreshold = mosaic.thresholdGrid[mRow * MOSAIC_COLS + mCol];

              nextDots.push({
                nx,
                ny,
                lum: curved,
                radius: Math.max(0.1, radiusNorm),
                alpha: Math.min(0.98, alphaBase * randomAlphaScale),
                blur: Math.min(0.9, edgeBlur + (isBackground ? 0.08 : 0.05 * microRand)),
                phase: seededRand(seed + 41) * Math.PI * 2,
                driftAmp: isBackground
                  ? 1.0 + sizeRand * 2.0
                  : faceDist < 0.95
                  ? 0.26 + microRand * 0.32
                  : 0.62 + microRand * 0.95,
                driftSpeed: 0.5 + microRand * 0.85,
                twinkleSpeed: 1.0 + seededRand(seed + 71) * 2.8,
                twinkleDepth: sparkle ? 0.64 : isBackground ? 0.7 : 0.22 + seededRand(seed + 83) * 0.26,
                sparkle,
                tileThreshold,
              });
            }
          }

          // Extra subtle soft bokeh orbs around all 4 edges for lush background depth
          const nextOrbs: AmbientBokeh[] = [];
          const orbCount = 380;
          for (let i = 0; i < orbCount; i++) {
            const s = i * 73 + 29;
            const sidePick = seededRand(s);
            let nx: number;
            let ny: number;
            if (sidePick < 0.65) {
              const edgeIdx = Math.floor(seededRand(s + 3) * 4);
              const along = seededRand(s + 7) * 1.14 - 0.07;
              const depth = seededRand(s + 11) * 0.22 - 0.08;
              if (edgeIdx === 0) {
                nx = along;
                ny = depth;
              } else if (edgeIdx === 1) {
                nx = along;
                ny = 1 - depth;
              } else if (edgeIdx === 2) {
                nx = depth;
                ny = along;
              } else {
                nx = 1 - depth;
                ny = along;
              }
            } else {
              nx = seededRand(s + 17) * 1.1 - 0.05;
              ny = seededRand(s + 19) * 1.1 - 0.05;
              const distFace = Math.hypot((nx - 0.46) / 0.24, (ny - 0.35) / 0.22);
              if (distFace < 0.96) continue;
            }

            const rSize = seededRand(s + 23);
            nextOrbs.push({
              nx,
              ny,
              radius: 1.4 + Math.pow(rSize, 1.4) * 6.4,
              alpha: 0.04 + seededRand(s + 37) * 0.14,
              blur: 0.44 + rSize * 0.56,
              phase: seededRand(s + 31) * Math.PI * 2,
              driftAmp: 1.2 + rSize * 2.8,
              driftSpeed: 0.35 + rSize * 0.65,
              twinkleSpeed: 0.9 + rSize * 2.2,
            });
          }

          dotsRef.current = nextDots;
          orbsRef.current = nextOrbs;
          readyRef.current = true;
          setParticlesReady(true);
        } catch {
          readyRef.current = false;
          setParticlesReady(false);
        }
      };

      img.onerror = () => {
        if (cancelled) return;
        if (effectiveSrc !== fallbackSrc) {
          setFailedSrc(src);
        } else {
          readyRef.current = false;
          setParticlesReady(false);
        }
      };

      img.src = effectiveSrc;

      return () => {
        cancelled = true;
      };
    }, [effectiveSrc, fallbackSrc, src]);

    // 60fps Particle Portrait + Square Pixel-Block Mosaic Decode Reveal on Hover
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas || !particlesReady) return;
      const ctx = canvas.getContext('2d', { alpha: true });
      if (!ctx) return;

      const whiteAtlas = getBokehAtlas('light');
      const silverAtlas = getBokehAtlas('silver');

      let width = 0;
      let height = 0;
      let rafId = 0;
      const pad = 28;

      const resize = () => {
        const rect = canvas.getBoundingClientRect();
        width = Math.max(1, Math.round(rect.width));
        height = Math.max(1, Math.round(rect.height));
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      };

      const draw = (now: number) => {
        const target = hoveredRef.current ? 1 : 0;
        if (prefersReduced) {
          revealRef.current = target;
        } else {
          const speed = target > revealRef.current ? 0.068 : 0.058;
          const diff = target - revealRef.current;
          revealRef.current = Math.abs(diff) < 0.002 ? target : revealRef.current + diff * speed;
        }

        const reveal = revealRef.current;
        const innerW = Math.max(1, width - pad * 2);
        const innerH = Math.max(1, height - pad * 2);
        const tSec = now * 0.001;
        const cellStep = innerW / 82;
        const baseDotUnit = cellStep * 0.68;

        if (frameRef.current) {
          frameRef.current.style.borderColor = `rgba(255, 255, 255, ${(reveal * 0.22).toFixed(3)})`;
        }
        // Fallback <img> stays hidden whenever canvas tile-mask decoding is active
        if (imgRef.current) {
          const useFallbackImg = !decodedPhotoCanvasRef.current;
          imgRef.current.style.opacity = useFallbackImg ? `${reveal.toFixed(3)}` : '0';
        }

        ctx.clearRect(0, 0, width, height);
        if (!readyRef.current) {
          ctx.globalAlpha = 1;
          return;
        }

        const mosaic = mosaicRef.current;
        const photoCanvas = decodedPhotoCanvasRef.current;
        const band = 0.14;

        // Layer 1: Outer atmospheric bokeh orbs (fade gently away once decoded)
        if (reveal < 0.99) {
          const orbFade = 1 - Math.pow(reveal, 1.3);
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const orbs = orbsRef.current;
          for (let i = 0; i < orbs.length; i++) {
            const o = orbs[i];
            const driftX = prefersReduced ? 0 : Math.sin(tSec * o.driftSpeed + o.phase) * o.driftAmp;
            const driftY = prefersReduced
              ? 0
              : Math.cos(tSec * o.driftSpeed * 0.88 + o.phase * 1.2) * o.driftAmp;
            const x = pad + o.nx * innerW + driftX;
            const y = pad + o.ny * innerH + driftY;
            const twinkle = prefersReduced
              ? 1
              : 0.4 + 0.6 * Math.pow(0.5 + 0.5 * Math.sin(tSec * o.twinkleSpeed + o.phase), 1.5);
            drawBokehParticle(ctx, silverAtlas, x, y, o.radius, o.alpha * twinkle * orbFade, o.blur);
          }
          ctx.restore();
        }

        // Layer 2: Crisp POSITIVE particle portrait (particles inside decoded mosaic tiles cleanly hide!)
        if (reveal < 0.995) {
          const dots = dotsRef.current;
          for (let i = 0; i < dots.length; i++) {
            const d = dots[i];
            const tileP = clamp01((reveal - d.tileThreshold) / band);
            if (tileP >= 0.85) continue;

            const dotFade = 1 - tileP;
            const driftX = prefersReduced ? 0 : Math.sin(tSec * d.driftSpeed + d.phase) * d.driftAmp;
            const driftY = prefersReduced
              ? 0
              : Math.cos(tSec * d.driftSpeed * 0.9 + d.phase * 1.15) * d.driftAmp;

            const x = pad + d.nx * innerW + driftX;
            const y = pad + d.ny * innerH + driftY;

            const twWave = prefersReduced
              ? 1
              : 0.5 + 0.5 * Math.sin(tSec * d.twinkleSpeed + d.phase);
            const twinkle = prefersReduced
              ? 1
              : 1 - d.twinkleDepth + d.twinkleDepth * (d.sparkle ? twWave * twWave : twWave);

            const r = baseDotUnit * d.radius;
            const a = d.alpha * twinkle * dotFade;

            if (d.blur < 0.24 && r < 1.95) {
              ctx.globalAlpha = a;
              ctx.fillStyle = d.lum > 0.62 || d.sparkle ? '#FFFFFF' : '#D5D9E2';
              ctx.beginPath();
              ctx.arc(x, y, r, 0, Math.PI * 2);
              ctx.fill();
            } else {
              drawBokehParticle(
                ctx,
                d.lum > 0.58 ? whiteAtlas : silverAtlas,
                x,
                y,
                r * 1.5,
                a,
                d.blur
              );
            }
          }
          ctx.globalAlpha = 1;
        }

        // Layer 3: Randomized Square Pixel-Block Mosaic Decode Mask revealing sharp real photo!
        if (mosaic && photoCanvas && reveal > 0.005) {
          const tileW = innerW / MOSAIC_COLS;
          const tileH = innerH / MOSAIC_ROWS;
          const pTileW = photoCanvas.width / MOSAIC_COLS;
          const pTileH = photoCanvas.height / MOSAIC_ROWS;

          // Rounded frame clip once full reveal nears completion
          ctx.save();
          if (reveal > 0.92) {
            const rr = 12;
            ctx.beginPath();
            ctx.moveTo(pad + rr, pad);
            ctx.lineTo(pad + innerW - rr, pad);
            ctx.quadraticCurveTo(pad + innerW, pad, pad + innerW, pad + rr);
            ctx.lineTo(pad + innerW, pad + innerH - rr);
            ctx.quadraticCurveTo(pad + innerW, pad + innerH, pad + innerW - rr, pad + innerH);
            ctx.lineTo(pad + rr, pad + innerH);
            ctx.quadraticCurveTo(pad, pad + innerH, pad, pad + innerH - rr);
            ctx.lineTo(pad, pad + rr);
            ctx.quadraticCurveTo(pad, pad, pad + rr, pad);
            ctx.closePath();
            ctx.clip();
          }

          if (reveal >= 0.995) {
            ctx.drawImage(photoCanvas, pad, pad, innerW, innerH);
          } else {
            const tiles = mosaic.tiles;
            for (let i = 0; i < tiles.length; i++) {
              const t = tiles[i];
              const localP = clamp01((reveal - t.threshold) / band);
              if (localP <= 0.01) continue;

              const dx = pad + t.col * tileW;
              const dy = pad + t.row * tileH;

              // Each decoding square blooms smoothly from 35% -> 100% tile scale (overlap 0.6px avoids seams)
              const scale = localP >= 0.99 ? 1 : 0.35 + 0.65 * (1 - Math.pow(1 - localP, 2.2));
              const dw = tileW * scale + 0.6;
              const dh = tileH * scale + 0.6;
              const cx = dx + tileW * 0.5;
              const cy = dy + tileH * 0.5;

              ctx.globalAlpha = Math.min(1, localP * 1.25);
              ctx.drawImage(
                photoCanvas,
                t.col * pTileW,
                t.row * pTileH,
                pTileW,
                pTileH,
                cx - dw * 0.5,
                cy - dh * 0.5,
                dw,
                dh
              );

              // Brief crisp white monochrome flash glint on active decoding squares
              if (localP > 0.05 && localP < 0.78) {
                const flash = Math.sin(((localP - 0.05) / 0.73) * Math.PI) * 0.28;
                ctx.globalAlpha = flash;
                ctx.fillStyle = '#FFFFFF';
                ctx.fillRect(cx - dw * 0.5, cy - dh * 0.5, dw, dh);
              }
            }
          }
          ctx.restore();
          ctx.globalAlpha = 1;
        }
      };

      const tick = (now: number) => {
        rafId = 0;
        if (!active || document.hidden) return;
        draw(now);
        if (active && !document.hidden) {
          rafId = requestAnimationFrame(tick);
        }
      };

      const onVisibilityChange = () => {
        if (document.hidden) {
          if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
          }
        } else if (active && !rafId) {
          rafId = requestAnimationFrame(tick);
        }
      };
      document.addEventListener('visibilitychange', onVisibilityChange);

      resize();
      draw(performance.now());

      if (active && !document.hidden) {
        rafId = requestAnimationFrame(tick);
      }

      const ro = new ResizeObserver(() => {
        resize();
        draw(performance.now());
      });
      ro.observe(canvas);

      return () => {
        if (rafId) cancelAnimationFrame(rafId);
        document.removeEventListener('visibilitychange', onVisibilityChange);
        ro.disconnect();
      };
    }, [particlesReady, active, prefersReduced]);

    return (
      <div
        ref={outerBoxRef}
        tabIndex={interactive ? 0 : -1}
        role="img"
        aria-label="设计师粒子肖像"
        onMouseEnter={() => {
          if (interactive) setHovered(true);
        }}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => {
          if (interactive) setHovered(true);
        }}
        onBlur={() => setHovered(false)}
        className={`relative w-[clamp(130px,min(24vw,30svh),292px)] aspect-[3/4] select-none focus-visible:outline-2 focus-visible:outline-offset-6 focus-visible:outline-white/60 rounded-[12px] ${
          interactive ? 'cursor-crosshair pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        <div
          ref={frameRef}
          style={{ borderColor: 'rgba(255,255,255,0)' }}
          className="absolute inset-0 rounded-[12px] overflow-hidden border pointer-events-none"
        >
          <img
            ref={imgRef}
            src={effectiveSrc}
            alt="设计师肖像"
            referrerPolicy="no-referrer"
            draggable={false}
            style={{ opacity: 0 }}
            onError={() => {
              if (effectiveSrc !== fallbackSrc) {
                setFailedSrc(src);
              }
            }}
            className="w-full h-full object-cover object-top grayscale contrast-[1.07]"
          />
        </div>

        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute -inset-[28px] w-[calc(100%+56px)] h-[calc(100%+56px)]"
        />
      </div>
    );
  }
);
