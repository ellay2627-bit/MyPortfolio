/**
 * Pre-rendered offscreen optical bokeh sprite atlas for silky 60fps Canvas 2D
 * depth-of-field particles across dark and light monochrome themes.
 * Avoids expensive per-frame radial gradients or ctx.filter blurs.
 */
export interface BokehSpriteAtlas {
  /** Crisp pinpoint spark with tiny atmospheric glow (in-focus focal plane) */
  sharp: HTMLCanvasElement;
  /** Soft optical circle with gentle aperture halo (mid-plane bokeh) */
  medium: HTMLCanvasElement;
  /** Large dreamy out-of-focus disc with subtle optical rim (foreground/background bokeh) */
  soft: HTMLCanvasElement;
}

const cache = new Map<string, BokehSpriteAtlas>();

function createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function buildAtlas(r: number, g: number, b: number, isLightInk: boolean): BokehSpriteAtlas {
  // 1. Sharp focal pinpoint
  const [sharp, sCtx] = createCanvas(32);
  const sGrad = sCtx.createRadialGradient(16, 16, 0, 16, 16, 16);
  sGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 1)`);
  sGrad.addColorStop(0.24, `rgba(${r}, ${g}, ${b}, 0.92)`);
  sGrad.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, ${isLightInk ? 0.28 : 0.22})`);
  sGrad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 32, 32);

  // 2. Medium semi-blurred optical disc
  const [medium, mCtx] = createCanvas(48);
  const mGrad = mCtx.createRadialGradient(24, 24, 0, 24, 24, 24);
  mGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.72)`);
  mGrad.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, 0.48)`);
  mGrad.addColorStop(0.74, `rgba(${r}, ${g}, ${b}, ${isLightInk ? 0.26 : 0.34})`);
  mGrad.addColorStop(0.88, `rgba(${r}, ${g}, ${b}, ${isLightInk ? 0.08 : 0.1})`);
  mGrad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  mCtx.fillStyle = mGrad;
  mCtx.fillRect(0, 0, 48, 48);

  // 3. Soft out-of-focus aperture bokeh orb (with whisper-subtle optical edge ring)
  const [soft, bCtx] = createCanvas(64);
  const bGrad = bCtx.createRadialGradient(32, 32, 0, 32, 32, 32);
  bGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${isLightInk ? 0.26 : 0.22})`);
  bGrad.addColorStop(0.58, `rgba(${r}, ${g}, ${b}, ${isLightInk ? 0.22 : 0.2})`);
  bGrad.addColorStop(0.78, `rgba(${r}, ${g}, ${b}, ${isLightInk ? 0.26 : 0.32})`);
  bGrad.addColorStop(0.9, `rgba(${r}, ${g}, ${b}, ${isLightInk ? 0.08 : 0.09})`);
  bGrad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  bCtx.fillStyle = bGrad;
  bCtx.fillRect(0, 0, 64, 64);

  return { sharp, medium, soft };
}

export function getBokehAtlas(tone: 'light' | 'dark' | 'silver' = 'light'): BokehSpriteAtlas {
  const existing = cache.get(tone);
  if (existing) return existing;

  const atlas =
    tone === 'dark'
      ? buildAtlas(17, 17, 17, false)
      : tone === 'silver'
      ? buildAtlas(226, 232, 244, true)
      : buildAtlas(248, 249, 252, true);

  cache.set(tone, atlas);
  return atlas;
}

/**
 * Draw a single bokeh particle centered at (x, y) with radius `radius`,
 * selecting the optimal optical sprite by blur level [0 = sharp .. 1 = soft bokeh].
 */
export function drawBokehParticle(
  ctx: CanvasRenderingContext2D,
  atlas: BokehSpriteAtlas,
  x: number,
  y: number,
  radius: number,
  alpha: number,
  blur: number
) {
  if (alpha <= 0.008 || radius <= 0.2) return;
  const sprite = blur < 0.34 ? atlas.sharp : blur < 0.68 ? atlas.medium : atlas.soft;
  const size = radius * 2;
  ctx.globalAlpha = alpha > 1 ? 1 : alpha;
  ctx.drawImage(sprite, x - radius, y - radius, size, size);
}
