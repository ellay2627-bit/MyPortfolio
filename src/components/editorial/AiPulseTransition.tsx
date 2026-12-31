import { ReactNode, useEffect, useLayoutEffect, useRef } from 'react';
import { useReducedMotion } from 'motion/react';
import { EditorialRevealImmediateContext } from '../EditorialReveal';

export interface AiPortalOrigin {
  x: number;
  y: number;
}

interface AiPulseTransitionProps {
  active: boolean;
  direction: 'open' | 'close';
  origin: AiPortalOrigin;
  frozenScrollY?: number;
  children: ReactNode;
  onCovered?: () => void;
  onComplete: () => void;
}

// Fast deterministic hash for crisp pixel-mosaic dissolution along the circular frontier
function hash2(ix: number, iy: number): number {
  const s = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

const CELL = 10;
const HALF = CELL * 0.5;
const BAND = 112;

/**
 * Generates a single-string CSS `clip-path: path(...)` composed of strictly
 * non-overlapping horizontal scanline rectangles on a crisp 10px grid.
 * Because subpaths never overlap, nonzero winding renders a razor-sharp GPU clip
 * over real interactive DOM (Home underneath, live AiWithMePage inside).
 */
function buildMosaicCirclePath(
  ox: number,
  oy: number,
  radius: number,
  vw: number,
  vh: number,
  maxCorner: number
): string {
  if (radius <= 0.5) return 'path("M0 0h0v0h0z")';

  const innerR = radius - BAND * 0.45;
  if (innerR >= maxCorner + CELL) return 'none';

  const outerR = radius + BAND * 0.55;
  const maxGridX = Math.ceil(vw / CELL) * CELL;
  const minY = Math.max(0, Math.floor((oy - outerR) / CELL) * CELL);
  const maxY = Math.min(vh, Math.ceil((oy + outerR) / CELL) * CELL);

  const parts: string[] = [];

  for (let py = minY; py < maxY; py += CELL) {
    const dy = py + HALF - oy;
    const absDy = Math.abs(dy);
    if (absDy >= outerR) continue;

    const maxDxOuter = Math.sqrt(outerR * outerR - dy * dy);
    const xStart = Math.max(0, Math.floor((ox - maxDxOuter) / CELL) * CELL);
    const xEnd = Math.min(maxGridX, Math.ceil((ox + maxDxOuter) / CELL) * CELL);
    if (xEnd <= xStart) continue;

    let solidLeft = -1;
    let solidRight = -1;
    if (innerR > absDy) {
      const maxDxInner = Math.sqrt(innerR * innerR - dy * dy);
      const sl = Math.max(xStart, Math.ceil((ox - maxDxInner) / CELL) * CELL);
      const sr = Math.min(xEnd, Math.floor((ox + maxDxInner) / CELL) * CELL);
      if (sr > sl) {
        solidLeft = sl;
        solidRight = sr;
      }
    }

    let runStart = -1;
    for (let px = xStart; px < xEnd; px += CELL) {
      if (solidRight > solidLeft && px >= solidLeft && px < solidRight) {
        if (runStart < 0) runStart = px;
        px = solidRight - CELL;
        continue;
      }

      const dx = px + HALF - ox;
      const d = Math.hypot(dx, dy);
      const keep =
        d < innerR ||
        (d <= outerR &&
          hash2(px * 0.19, py * 0.29) >
            Math.pow((d - innerR) / BAND, 1.35) * 0.96 + 0.02);

      if (keep) {
        if (runStart < 0) runStart = px;
      } else if (runStart >= 0) {
        const w = px - runStart;
        parts.push(`M${runStart} ${py}h${w}v${CELL}h-${w}z`);
        runStart = -1;
      }
    }

    if (runStart >= 0) {
      const w = xEnd - runStart;
      parts.push(`M${runStart} ${py}h${w}v${CELL}h-${w}z`);
    }
  }

  return parts.length > 0 ? `path("${parts.join('')}")` : 'path("M0 0h0v0h0z")';
}

/**
 * True Real-Time Dual-Page Clipped Mosaic Portal:
 * - OPEN  (`home -> ai-story`):
 *     Homepage stays 100% live underneath while the REAL live `AiWithMePage`
 *     expands out from the clicked button inside a crisp 10px mosaic circle.
 * - CLOSE (`ai-story -> home`):
 *     Live Homepage is mounted & restored immediately underneath while the live
 *     `AiWithMePage` shrinks smoothly back into the button — every square mosaic
 *     aperture reveals the live dark particle homepage behind it in real time.
 */
export function AiPulseTransition({
  active,
  direction,
  origin,
  frozenScrollY = 0,
  children,
  onCovered,
  onComplete,
}: AiPulseTransitionProps) {
  const prefersReduced = useReducedMotion();
  const portalRef = useRef<HTMLDivElement | null>(null);
  const scrollBoxRef = useRef<HTMLDivElement | null>(null);
  const onCoveredRef = useRef(onCovered);
  const onCompleteRef = useRef(onComplete);
  onCoveredRef.current = onCovered;
  onCompleteRef.current = onComplete;

  // Apply initial clip & scroll offset synchronously BEFORE first paint — zero 1-frame flash
  useLayoutEffect(() => {
    if (!active) return;
    if (scrollBoxRef.current) {
      scrollBoxRef.current.scrollTop = Math.max(0, frozenScrollY);
    }
    if (portalRef.current) {
      portalRef.current.style.clipPath =
        direction === 'close' ? 'none' : 'path("M0 0h0v0h0z")';
    }
  }, [active, direction, frozenScrollY]);

  useEffect(() => {
    if (!active) return;

    if (prefersReduced) {
      if (direction === 'open') onCoveredRef.current?.();
      onCompleteRef.current();
      return;
    }

    const portal = portalRef.current;
    if (!portal) return;

    const rect = portal.getBoundingClientRect();
    const vw = Math.ceil(rect.width) || window.innerWidth;
    const vh = Math.ceil(rect.height) || window.innerHeight;
    const ox = origin.x;
    const oy = origin.y;
    const maxCorner = Math.max(
      Math.hypot(ox, oy),
      Math.hypot(vw - ox, oy),
      Math.hypot(ox, vh - oy),
      Math.hypot(vw - ox, vh - oy)
    );
    const isClose = direction === 'close';
    const maxRadius = maxCorner + BAND * 0.65;
    const DURATION_MS = isClose ? 560 : 600;

    let rafId = 0;
    let cancelled = false;
    let coveredSignaled = false;

    const startAnimation = () => {
      const startTime = performance.now();

      const step = (now: number) => {
        if (cancelled) return;
        const elapsed = now - startTime;
        const t = Math.min(1, Math.max(0, elapsed / DURATION_MS));
        const eased = isClose ? 1 - Math.pow(t, 2.05) : 1 - Math.pow(1 - t, 2.35);
        const radius = eased * maxRadius;

        portal.style.clipPath = buildMosaicCirclePath(
          ox,
          oy,
          radius,
          vw,
          vh,
          maxCorner
        );

        if (t < 1) {
          rafId = requestAnimationFrame(step);
          return;
        }

        if (isClose) {
          portal.style.clipPath = 'path("M0 0h0v0h0z")';
          rafId = requestAnimationFrame(() => {
            if (cancelled) return;
            onCompleteRef.current();
          });
        } else {
          portal.style.clipPath = 'none';
          if (!coveredSignaled) {
            coveredSignaled = true;
            onCoveredRef.current?.();
          }
          // Wait 2 frames for real route underneath to paint identically, then unmount portal cleanly
          rafId = requestAnimationFrame(() => {
            if (cancelled) return;
            rafId = requestAnimationFrame(() => {
              if (cancelled) return;
              onCompleteRef.current();
            });
          });
        }
      };

      rafId = requestAnimationFrame(step);
    };

    if (isClose) {
      // Hold full-screen article cover for 2 RAFs (~32ms) so live Home + particle canvas paints underneath first
      rafId = requestAnimationFrame(() => {
        if (cancelled) return;
        rafId = requestAnimationFrame(() => {
          if (cancelled) return;
          startAnimation();
        });
      });
    } else {
      // Hold 0px clip (live Home 100% visible) until AiWithMePage DOM commits & paints its first frame
      const waitForArticleAndStart = () => {
        if (cancelled) return;
        const hasArticle = Boolean(scrollBoxRef.current?.querySelector('article'));
        if (!hasArticle) {
          rafId = requestAnimationFrame(waitForArticleAndStart);
          return;
        }
        rafId = requestAnimationFrame(() => {
          if (cancelled) return;
          startAnimation();
        });
      };
      rafId = requestAnimationFrame(waitForArticleAndStart);
    }

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [active, direction, origin.x, origin.y, prefersReduced]);

  if (!active || prefersReduced) return null;

  return (
    <div
      ref={portalRef}
      aria-hidden="true"
      className="fixed inset-0 z-[96] overflow-hidden pointer-events-none"
      style={{ transform: 'translateZ(0)', willChange: 'clip-path' }}
    >
      <div
        ref={scrollBoxRef}
        className="w-full h-full overflow-y-auto overscroll-none bg-[#FCFCFC]"
      >
        <EditorialRevealImmediateContext.Provider value={true}>
          {children}
        </EditorialRevealImmediateContext.Provider>
      </div>
    </div>
  );
}
