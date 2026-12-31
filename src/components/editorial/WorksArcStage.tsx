import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { MotionValue, motion, useReducedMotion } from 'motion/react';
import { ArrowUpRight } from 'lucide-react';
import { WorkEntry } from '../../types/cms';
import { resolveAssetSrc, usePendingAssetsMap } from '../../data/siteStore';
import { ProjectVisualMockup } from '../ProjectVisualMockup';
import { FlipHoverText } from '../Navbar';

interface WorksArcStageProps {
  scrollProgress: MotionValue<number>;
  works: WorkEntry[];
  keywords?: Record<string, string>;
  heading?: string;
  ctaLabel?: string;
  onSelectCase: (code: string) => void;
  onOpenArchive: () => void;
  onJumpToWorkIndex?: (idx: number, total: number) => void;
}

function clamp(v: number, min: number, max: number) {
  return v < min ? min : v > max ? max : v;
}

function clamp01(v: number) {
  return clamp(v, 0, 1);
}

function easeOutCubic(t: number) {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function shortestAngleDeg(current: number, target: number) {
  const diff = ((((target - current) % 360) + 540) % 360) - 180;
  return current + diff;
}

function resolveShowcaseKeyword(work: WorkEntry, keywords?: Record<string, string>): string {
  const configured = keywords?.[work.id];
  if (typeof configured === 'string' && configured.trim().length > 0) {
    return configured.trim();
  }
  const rawTitle = work.title || '';
  if (/采购峰会.*物料|AI采购峰会/i.test(rawTitle)) {
    return '发布会\n物料';
  }
  const clean = rawTitle
    .replace(/^\s*(?:19|20)\d{2}\s*[·•\-—|/、]?\s*/, '')
    .replace(/[「」『』《》·•]/g, ' ')
    .trim();
  const tokens = clean.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return work.code;
  const first = tokens[0];
  return first.length > 6 ? first.slice(0, 6) : first;
}

/**
 * Pure Light Konrad-Inspired 3D Cylindrical Gallery (`#work`)
 * - Seamless pure studio white (#FAFAFA) — zero artificial floor band
 * - Cool editorial magazine deck stack entrance with generous Z-plane spacing (ZERO Z-slicing!)
 * - Fans smoothly open into a TRUE circular 3D cylindrical ring (sin/cos/rotateY) matching konrad.design
 * - Larger borderless artwork planes + bigger dark keywords tucked subtly behind each card edge
 * - Mathematically exact downward mirrored reflections under BOTH covers & keywords
 *   (outer non-flipped mask container + inner center-flipped clone)
 * - Unified scroll + mouse parallax calculation (ZERO keyword jumping)
 * - Dynamic keyword ink luminance/opacity fading cleanly with rotation angle
 * - Stationary outer hitbox with dynamic depth-ordered z-index for reliable hover/view cursor
 */
export function WorksArcStage({
  scrollProgress,
  works,
  keywords,
  heading = '我的代表作品',
  ctaLabel = '查看更多',
  onSelectCase,
  onOpenArchive,
}: WorksArcStageProps) {
  const prefersReduced = useReducedMotion();
  const pendingAssets = usePendingAssetsMap();
  const titleChars = useMemo(
    () => Array.from((heading || '我的代表作品').trim() || '我的代表作品'),
    [heading]
  );

  const stageRootRef = useRef<HTMLDivElement | null>(null);
  const wipeRibbonRef = useRef<HTMLDivElement | null>(null);
  const deckStageRef = useRef<HTMLDivElement | null>(null);
  const sceneRigRef = useRef<HTMLDivElement | null>(null);
  const titleContainerRef = useRef<HTMLDivElement | null>(null);
  const titleWrapRef = useRef<HTMLDivElement | null>(null);
  const titleArrowRef = useRef<HTMLSpanElement | null>(null);
  const titleCharRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const actionWrapRef = useRef<HTMLDivElement | null>(null);
  const edgeFeatherLeftRef = useRef<HTMLDivElement | null>(null);
  const edgeFeatherRightRef = useRef<HTMLDivElement | null>(null);

  const rawId = useId();
  const filterPrefix = useMemo(() => `vr-ca-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`, [rawId]);

  const cardSlotRefs = useRef<(HTMLDivElement | null)[]>([]);
  const cardFrameRefs = useRef<(HTMLDivElement | null)[]>([]);
  const cardChromaRefs = useRef<(HTMLDivElement | null)[]>([]);
  const rOffsetRefs = useRef<(SVGFEOffsetElement | null)[]>([]);
  const bOffsetRefs = useRef<(SVGFEOffsetElement | null)[]>([]);
  const lastChromaDxRef = useRef<number[]>([]);
  const keywordParallaxRefs = useRef<(HTMLDivElement | null)[]>([]);
  const keywordTextRefs = useRef<(HTMLDivElement | null)[]>([]);
  const metaLabelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const reflectionLayerRefs = useRef<(HTMLDivElement | null)[]>([]);

  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [isInteractive, setIsInteractive] = useState(false);
  const [cardWidthPx, setCardWidthPx] = useState(480);

  const hoveredIdxRef = useRef<number | null>(null);
  hoveredIdxRef.current = hoveredIdx;

  const arrowTargetDegRef = useRef(-28);
  const arrowCurrentDegRef = useRef(-28);

  const mouseTargetRef = useRef({ nx: 0, ny: 0 });
  const mouseCurrentRef = useRef({ nx: 0, ny: 0 });
  const thetaArrayRef = useRef<number[]>([]);
  const wakeMotionRef = useRef<(() => void) | null>(null);

  const dimsRef = useRef({
    vw: typeof window !== 'undefined' ? window.innerWidth : 1440,
    vh: typeof window !== 'undefined' ? window.innerHeight : 900,
    cardW: 480,
    titleContainerInnerW: 1280,
    titleBaseW: 440,
  });
  const updateStageRef = useRef<((p: number) => void) | null>(null);

  useEffect(() => {
    const measure = () => {
      const vw = window.innerWidth || 1440;
      const vh = window.innerHeight || 900;
      const cardW = Math.round(clamp(Math.min(vw * 0.39, vh * 0.59), 320, 600));
      setCardWidthPx(cardW);

      let titleContainerInnerW = Math.max(200, vw - (vw >= 1280 ? 176 : vw >= 1024 ? 128 : 80));
      if (titleContainerRef.current) {
        const rect = titleContainerRef.current.getBoundingClientRect();
        const cs = window.getComputedStyle(titleContainerRef.current);
        const padLeft = parseFloat(cs.paddingLeft || '0');
        const padRight = parseFloat(cs.paddingRight || '0');
        titleContainerInnerW = Math.max(200, rect.width - padLeft - padRight);
      }

      const titleBaseW = titleWrapRef.current?.offsetWidth || 440;

      dimsRef.current = {
        vw,
        vh,
        cardW,
        titleContainerInnerW,
        titleBaseW,
      };
      updateStageRef.current?.(scrollProgress.get());
    };

    measure();
    const ro = new ResizeObserver(measure);
    if (titleContainerRef.current) ro.observe(titleContainerRef.current);
    if (titleWrapRef.current) ro.observe(titleWrapRef.current);
    window.addEventListener('resize', measure, { passive: true });
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [scrollProgress]);

  // Single authoritative parallax updater shared by BOTH scroll and mouse rAF (zero jumps!)
  const applyKeywordParallax = (idx: number) => {
    const kwEl = keywordParallaxRefs.current[idx];
    if (!kwEl) return;
    const { nx, ny } = mouseCurrentRef.current;
    const theta = thetaArrayRef.current[idx] ?? 0;
    const kwShiftX = nx * 28 + Math.sin(clamp(theta, -1.2, 1.2)) * -18;
    const kwShiftY = ny * 6;
    kwEl.style.transform = `translate3d(${kwShiftX.toFixed(1)}px, ${kwShiftY.toFixed(
      1
    )}px, -42px)`;
  };

  // Single sleeping rAF loop for silky mouse 3D orbit, keyword parallax & arrow tracking
  useEffect(() => {
    if (prefersReduced || !isInteractive) {
      mouseTargetRef.current = { nx: 0, ny: 0 };
      if (prefersReduced) {
        mouseCurrentRef.current = { nx: 0, ny: 0 };
        if (sceneRigRef.current) {
          sceneRigRef.current.style.transform = 'translate3d(0, 0, 0) rotateY(0deg) rotateX(0deg)';
        }
        for (let i = 0; i < works.length; i++) {
          applyKeywordParallax(i);
        }
      }
      return;
    }

    let rafId = 0;

    const tick = () => {
      rafId = 0;
      if (document.hidden) return;

      const targetAngle = shortestAngleDeg(arrowCurrentDegRef.current, arrowTargetDegRef.current);
      const arrowDiff = targetAngle - arrowCurrentDegRef.current;
      const dx = mouseTargetRef.current.nx - mouseCurrentRef.current.nx;
      const dy = mouseTargetRef.current.ny - mouseCurrentRef.current.ny;

      const arrowSettled = Math.abs(arrowDiff) < 0.08;
      const mouseSettled = Math.abs(dx) < 0.0012 && Math.abs(dy) < 0.0012;

      arrowCurrentDegRef.current = arrowSettled
        ? targetAngle
        : arrowCurrentDegRef.current + arrowDiff * 0.14;
      mouseCurrentRef.current.nx = mouseSettled
        ? mouseTargetRef.current.nx
        : mouseCurrentRef.current.nx + dx * 0.085;
      mouseCurrentRef.current.ny = mouseSettled
        ? mouseTargetRef.current.ny
        : mouseCurrentRef.current.ny + dy * 0.085;

      if (titleArrowRef.current) {
        titleArrowRef.current.style.transform = `rotate(${arrowCurrentDegRef.current.toFixed(2)}deg)`;
      }

      if (sceneRigRef.current) {
        const { nx, ny } = mouseCurrentRef.current;
        const orbitY = -nx * 6.5;
        const orbitX = ny * 2.2;
        const shiftX = -nx * 28;
        sceneRigRef.current.style.transform = `translate3d(${shiftX.toFixed(
          1
        )}px, 0, 0) rotateY(${orbitY.toFixed(2)}deg) rotateX(${orbitX.toFixed(2)}deg)`;
      }

      for (let i = 0; i < works.length; i++) {
        applyKeywordParallax(i);
      }

      if (!arrowSettled || !mouseSettled) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const wake = () => {
      if (!document.hidden && !rafId) {
        rafId = requestAnimationFrame(tick);
      }
    };
    wakeMotionRef.current = wake;
    wake();

    return () => {
      wakeMotionRef.current = null;
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [prefersReduced, isInteractive, works.length]);

  useEffect(() => {
    const updateStage = (p: number) => {
      const { vw, vh, cardW, titleContainerInnerW, titleBaseW } = dimsRef.current;

      // 1. Hairline -> Tilt -> Fullscreen Seamless Pure White Wipe (#FAFAFA)
      const lineDraw = easeOutCubic(clamp01((p - 0.214) / 0.026));
      const aboutTiltT = clamp01((p - 0.236) / 0.088);
      const aboutAngle = aboutTiltT * 16;

      const wipeT = easeInOutCubic(clamp01((p - 0.324) / 0.088));
      const totalAngle = aboutAngle + wipeT * 28;

      const baseCompactScaleY = 0.13 * lineDraw;
      const wipeStretchT = easeOutCubic(clamp01((p - 0.324) / 0.036));
      const wipeScaleY = baseCompactScaleY + (1 - baseCompactScaleY) * wipeStretchT;
      const wipeScaleX = 0.00036 + Math.pow(wipeT, 1.42) * 1.34;
      const wipeBrightness = 0.34 + wipeStretchT * 0.66;

      if (wipeRibbonRef.current) {
        const showRibbon = p >= 0.214 && p <= 0.88;
        wipeRibbonRef.current.style.visibility = showRibbon ? 'visible' : 'hidden';
        wipeRibbonRef.current.style.opacity = `${wipeBrightness.toFixed(3)}`;
        wipeRibbonRef.current.style.transform = `translate3d(-50%, -50%, 0) rotate(${totalAngle.toFixed(
          2
        )}deg) scale(${wipeScaleX.toFixed(5)}, ${wipeScaleY.toFixed(4)})`;
      }

      // 2. Stage visibility & reliable interactive window while unfolded on the VR arc
      const deckShown = p >= 0.352 && p <= 0.678;
      const active = p >= 0.486 && p <= 0.648;
      setIsInteractive((prev) => (prev === active ? prev : active));
      if (!active && hoveredIdxRef.current !== null) {
        setHoveredIdx(null);
      }

      if (deckStageRef.current) {
        deckStageRef.current.style.visibility = deckShown ? 'visible' : 'hidden';
        deckStageRef.current.style.opacity = deckShown ? '1' : '0';
      }

      if (!deckShown) {
        for (let i = 0; i < works.length; i++) {
          const el = cardSlotRefs.current[i];
          if (el) el.style.visibility = 'hidden';
          const metaEl = metaLabelRefs.current[i];
          if (metaEl) metaEl.style.visibility = 'hidden';
          const kwEl = keywordParallaxRefs.current[i];
          if (kwEl) kwEl.style.visibility = 'hidden';
          const reflEl = reflectionLayerRefs.current[i];
          if (reflEl) reflEl.style.visibility = 'hidden';
        }
        if (titleWrapRef.current) titleWrapRef.current.style.visibility = 'hidden';
        if (actionWrapRef.current) actionWrapRef.current.style.visibility = 'hidden';
        if (edgeFeatherLeftRef.current) edgeFeatherLeftRef.current.style.visibility = 'hidden';
        if (edgeFeatherRightRef.current) edgeFeatherRightRef.current.style.visibility = 'hidden';
        return;
      }

      // 3. Poker-Deck Magazine Stack (LAST card strictly on top!)
      //    -> Beat 1: Deals cleanly rightward in exact order (top/last card peels furthest right first -> zero crossing!)
      //    -> Beat 2: The spaced row bends gently INWARD toward your eyes like a VR curved display
      const total = Math.max(1, works.length);
      const unfurlT = prefersReduced ? 1 : easeInOutCubic(clamp01((p - 0.436) / 0.068));
      const vrCurveT = prefersReduced ? 1 : easeInOutCubic(clamp01((unfurlT - 0.35) / 0.65));
      const scrubT = clamp01((p - 0.506) / 0.112);
      const departT = easeInOutCubic(clamp01((p - 0.628) / 0.048));

      // Keep peripheral white feather masks strictly hidden until the white wipe is finished & VR arc is open
      const featherAlpha = vrCurveT * (1 - departT);
      if (edgeFeatherLeftRef.current) {
        edgeFeatherLeftRef.current.style.visibility = featherAlpha <= 0.01 ? 'hidden' : 'visible';
        edgeFeatherLeftRef.current.style.opacity = `${featherAlpha.toFixed(3)}`;
      }
      if (edgeFeatherRightRef.current) {
        edgeFeatherRightRef.current.style.visibility = featherAlpha <= 0.01 ? 'hidden' : 'visible';
        edgeFeatherRightRef.current.style.opacity = `${featherAlpha.toFixed(3)}`;
      }

      // Generous non-overlapping center-to-center pitch so each card + giant keyword has clean white air
      const slotPitch = Math.max(cardW * 1.94, vw * 0.64);
      const arcSpan = Math.max(1020, vw * 0.88);
      const maxWrapZ = 225; // stronger Vision-Pro-style +Z curve wrapping toward viewer
      const centerIdx = scrubT * Math.max(0, total - 1);
      const stackHalfSpan = Math.min(96, total * 14);

      for (let i = 0; i < total; i++) {
        const el = cardSlotRefs.current[i];
        if (!el) continue;

        const normIdx = total > 1 ? i / (total - 1) : 0.5;
        const u = normIdx - 0.5;

        // Build the deck neatly from bottom (0) to top (last card on top!), blooming cleanly from 0x0
        const enterStart = 0.354 + normIdx * 0.052;
        const scaleInT = prefersReduced ? 1 : easeOutCubic(clamp01((p - enterStart) / 0.036));

        if (scaleInT <= 0.004 || departT >= 0.995) {
          el.style.visibility = 'hidden';
          continue;
        }

        // Strict parallel Z stack with LAST card (i = total - 1) sitting on TOP; grows from 0 -> 0.92!
        const stackX = u * stackHalfSpan * 2 * (0.28 + scaleInT * 0.72);
        const stackY = u * u * 16 - 10;
        const stackZ = i * 14 - (total - 1) * 7;
        const stackRotZ = (u * 7 - 0.4) * (0.4 + scaleInT * 0.6);
        const stackScale = scaleInT * 0.92;
        const popAlpha = clamp01(scaleInT / 0.25);

        // Monotonic linear X guarantees ZERO overlap, ZERO fold-back, and ZERO Z-clipping!
        const linearX = (i - centerIdx) * slotPitch;
        const uArc = linearX / arcSpan; // 0 = dead-center, ±0.75 = peeking flanks
        const absU = Math.abs(uArc);
        thetaArrayRef.current[i] = clamp(uArc, -1.2, 1.2);

        // Cleanly hide cards far off-screen after dealing out
        if (unfurlT > 0.85 && absU > 1.75) {
          el.style.visibility = 'hidden';
          continue;
        }
        el.style.visibility = 'visible';

        // Concave VR headset curve centered around your eyes:
        // - Center card (uArc = 0): farthest ahead (z = 0), straight at you (rotY = 0)
        // - Flanking cards: curve noticeably CLOSER (+Z toward eyes) and turn smoothly inward facing you!
        const arcX = linearX;
        const arcZ = Math.min(uArc * uArc, 2.0) * maxWrapZ;
        const arcRotY = -Math.tanh(uArc * 0.84) * 38;
        const arcY = -Math.min(absU, 1.3) * 8 - departT * (vh * 0.72);

        const x = stackX * (1 - unfurlT) + arcX * unfurlT;
        const y = stackY * (1 - unfurlT) + arcY * unfurlT;
        const z = stackZ * (1 - vrCurveT) + arcZ * vrCurveT;
        const rotY = arcRotY * vrCurveT;
        const rotZ = stackRotZ * (1 - unfurlT);
        const finalScale = stackScale * (1 - unfurlT) + 1.0 * unfurlT;

        // Soft atmospheric fade toward far flanks + smooth bloom-in fade from 0x0
        const flankFade = clamp(1 - Math.max(0, absU - 1.02) * 1.45, 0, 1);
        const alpha = (unfurlT * flankFade + (1 - unfurlT) * popAlpha) * (1 - departT * 0.96);

        // Restrained optical VR lens optics on peripheral cards ONLY:
        // gentle softening + noticeable yet tasteful RGB chromatic dispersion (zero heavy WebGL cost!)
        const isCardHovered = hoveredIdxRef.current === i && active;
        const edgeOpticalT = isCardHovered ? 0 : vrCurveT * clamp((absU - 0.20) / 0.65, 0, 1);
        const cardBlurPx = edgeOpticalT * 3.4;
        const kwBlurPx = edgeOpticalT * 2.8;
        const chromaPx = edgeOpticalT > 0.03 ? (uArc >= 0 ? 1 : -1) * clamp(edgeOpticalT * 4.2, 0, 4.2) : 0;

        // Strict poker-deck Z order (last card on top) during stack & deal, then hover/VR proximity
        // Keep cardSlot opacity at 1 & filter unset so preserve-3d never flattens keyword Z-depth separation!
        const vrZIndex = Math.round(50 + Math.min(absU, 1.5) * 10);
        el.style.zIndex = String(isCardHovered ? 95 : vrCurveT > 0.5 ? vrZIndex : 10 + i);
        el.style.transform = `translate3d(calc(-50% + ${x.toFixed(1)}px), calc(-50% + ${y.toFixed(
          1
        )}px), ${z.toFixed(1)}px) rotateY(${rotY.toFixed(2)}deg) rotateZ(${rotZ.toFixed(
          2
        )}deg) scale(${finalScale.toFixed(4)})`;

        const cardFrameEl = cardFrameRefs.current[i];
        if (cardFrameEl) {
          cardFrameEl.style.opacity = `${alpha.toFixed(3)}`;
          cardFrameEl.style.filter = cardBlurPx >= 0.2 ? `blur(${cardBlurPx.toFixed(1)}px)` : 'none';
        }

        const cardChromaEl = cardChromaRefs.current[i];
        if (cardChromaEl) {
          if (Math.abs(chromaPx) >= 0.18) {
            const lastDx = lastChromaDxRef.current[i] ?? 0;
            if (Math.abs(chromaPx - lastDx) >= 0.08) {
              lastChromaDxRef.current[i] = chromaPx;
              rOffsetRefs.current[i]?.setAttribute('dx', chromaPx.toFixed(2));
              bOffsetRefs.current[i]?.setAttribute('dx', (-chromaPx).toFixed(2));
            }
            cardChromaEl.style.filter = `url(#${filterPrefix}-${i})`;
          } else {
            cardChromaEl.style.filter = 'none';
          }
        }

        // Giant dark keyword: strictly revealed after deck deals rightward + subtle luminance fade, soften & edge dispersion on flanks
        const kwLayer = keywordParallaxRefs.current[i];
        if (kwLayer) {
          const kwReveal = prefersReduced ? 1 : easeOutCubic(clamp01((unfurlT - 0.56) / 0.40));
          const facing = clamp(1 - absU * 0.44, 0.28, 1);
          const lightBias = clamp(0.98 - uArc * 0.14, 0.74, 1.04);
          const kwAlpha = kwReveal * clamp(facing * lightBias, 0.24, 0.94) * flankFade * (1 - departT);
          kwLayer.style.visibility = kwAlpha <= 0.01 ? 'hidden' : 'visible';
          kwLayer.style.opacity = `${kwAlpha.toFixed(3)}`;
          kwLayer.style.filter = kwBlurPx >= 0.2 ? `blur(${kwBlurPx.toFixed(1)}px)` : 'none';
          const kwTextEl = keywordTextRefs.current[i];
          if (kwTextEl) {
            if (Math.abs(chromaPx) >= 0.2) {
              const kwDx = (chromaPx * 0.95).toFixed(1);
              const kwNegDx = (-chromaPx * 0.95).toFixed(1);
              const kwFringeA = clamp(edgeOpticalT * 0.34, 0, 0.32).toFixed(3);
              kwTextEl.style.textShadow = `${kwDx}px 0 0.8px rgba(230, 58, 78, ${kwFringeA}), ${kwNegDx}px 0 0.8px rgba(36, 156, 240, ${kwFringeA})`;
            } else {
              kwTextEl.style.textShadow = 'none';
            }
          }
          applyKeywordParallax(i);
        }

        // Quiet tiny title & index strictly hidden while stacked; fade in after fanning open
        const metaEl = metaLabelRefs.current[i];
        if (metaEl) {
          const metaReveal = prefersReduced ? 1 : easeOutCubic(clamp01((unfurlT - 0.62) / 0.34));
          const metaAlpha = metaReveal * flankFade * (1 - departT);
          metaEl.style.visibility = metaAlpha <= 0.01 ? 'hidden' : 'visible';
          metaEl.style.opacity = `${metaAlpha.toFixed(3)}`;
          metaEl.style.transform = `translate3d(0, ${((1 - metaReveal) * 8).toFixed(1)}px, 0)`;
        }

        // Soft mirrored cover reflection directly BELOW the card (strictly after fanning open!)
        const reflEl = reflectionLayerRefs.current[i];
        if (reflEl) {
          const reflReveal = prefersReduced ? 1 : easeOutCubic(clamp01((unfurlT - 0.60) / 0.36));
          const baseReflOpacity = isCardHovered ? 0.10 : 0.24;
          const reflAlpha = reflReveal * baseReflOpacity * alpha;
          reflEl.style.visibility = reflAlpha <= 0.005 ? 'hidden' : 'visible';
          reflEl.style.opacity = `${reflAlpha.toFixed(3)}`;
          reflEl.style.filter = cardBlurPx >= 0.2 ? `blur(${(cardBlurPx * 0.7).toFixed(1)}px)` : 'none';
          reflEl.style.transform = isCardHovered ? 'translateY(8px)' : 'translateY(0px)';
        }
      }

      // 4. "我的代表作品 →" starts bold & centered, shrinks gracefully into bottom-left once deck fans out
      if (titleWrapRef.current) {
        titleWrapRef.current.style.visibility = departT >= 0.995 ? 'hidden' : 'visible';

        const descendT = prefersReduced
          ? 1
          : easeInOutCubic(clamp01((p - 0.354) / 0.074));
        const shrinkT = prefersReduced
          ? 1
          : easeInOutCubic(clamp01((p - 0.436) / 0.070));

        const titleScale = 1.12 - descendT * 0.06 - shrinkT * 0.68;
        const centeredLeftX = Math.max(0, (titleContainerInnerW - titleBaseW * titleScale) * 0.5);
        const tx = centeredLeftX * (1 - shrinkT);
        const ty = -(1 - descendT) * (vh * 0.72) - departT * (vh * 0.52);
        const titleAlpha = (1 - shrinkT * 0.16) * (1 - departT);

        titleWrapRef.current.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(
          1
        )}px, 0) scale(${titleScale.toFixed(4)})`;
        titleWrapRef.current.style.opacity = `${titleAlpha.toFixed(3)}`;

        titleChars.forEach((_, cIdx) => {
          const span = titleCharRefs.current[cIdx];
          if (!span) return;
          const charStart = 0.354 + cIdx * 0.006;
          const charT = prefersReduced ? 1 : easeOutCubic(clamp01((p - charStart) / 0.024));
          const charY = (1 - charT) * 105;
          span.style.transform = `translate3d(0, ${charY.toFixed(1)}%, 0)`;
          span.style.opacity = `${charT.toFixed(3)}`;
        });
      }

      // 5. "查看更多" CTA at bottom-right
      if (actionWrapRef.current) {
        const actT = prefersReduced ? 1 : easeOutCubic(clamp01((p - 0.468) / 0.048));
        const visAlpha = actT * (1 - departT);
        actionWrapRef.current.style.visibility = visAlpha <= 0.01 ? 'hidden' : 'visible';
        actionWrapRef.current.style.opacity = `${visAlpha.toFixed(3)}`;
        actionWrapRef.current.style.transform = `translate3d(0, ${(
          (1 - actT) * 18 -
          departT * 52
        ).toFixed(1)}px, 0)`;
      }
    };

    updateStageRef.current = updateStage;
    updateStage(scrollProgress.get());
    const unsub = scrollProgress.on('change', updateStage);
    return () => {
      unsub();
      updateStageRef.current = null;
    };
  }, [scrollProgress, works.length, prefersReduced, titleChars]);

  // Immediately re-sync zIndex & reflection opacity whenever hoveredIdx changes
  useEffect(() => {
    updateStageRef.current?.(scrollProgress.get());
  }, [hoveredIdx, scrollProgress]);

  const aimArrowTowardPoint = (clientX: number, clientY: number) => {
    const arrowEl = titleArrowRef.current;
    if (!arrowEl) return;
    const rect = arrowEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const ax = rect.left + rect.width * 0.5;
    const ay = rect.top + rect.height * 0.5;
    arrowTargetDegRef.current = (Math.atan2(clientY - ay, clientX - ax) * 180) / Math.PI;
    wakeMotionRef.current?.();
  };

  const handleStageMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isInteractive) return;
    const vw = window.innerWidth || 1440;
    const vh = window.innerHeight || 900;
    mouseTargetRef.current = {
      nx: clamp((e.clientX / vw) * 2 - 1, -1, 1),
      ny: clamp((e.clientY / vh) * 2 - 1, -1, 1),
    };
    aimArrowTowardPoint(e.clientX, e.clientY);
  };

  const handleStageMouseLeave = () => {
    mouseTargetRef.current = { nx: 0, ny: 0 };
    arrowTargetDegRef.current = -28;
    setHoveredIdx(null);
    wakeMotionRef.current?.();
  };

  const cardHeightPx = Math.round(cardWidthPx * 0.75);

  return (
    <div
      ref={stageRootRef}
      data-cursor-theme="light"
      onMouseMove={handleStageMouseMove}
      onMouseLeave={handleStageMouseLeave}
      className={`absolute inset-0 z-[26] overflow-hidden ${
        isInteractive ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
    >
      {/* Lightweight per-card SVG chromatic dispersion filters (only active on flanking cards; zero WebGL overhead) */}
      <svg aria-hidden="true" className="pointer-events-none fixed w-0 h-0 overflow-hidden">
        <defs>
          {works.map((cs, idx) => (
            <filter
              key={cs.id}
              id={`${filterPrefix}-${idx}`}
              x="-3%"
              y="0%"
              width="106%"
              height="100%"
              colorInterpolationFilters="sRGB"
            >
              <feColorMatrix
                in="SourceGraphic"
                type="matrix"
                values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"
                result="r"
              />
              <feOffset
                ref={(el) => {
                  rOffsetRefs.current[idx] = el;
                }}
                in="r"
                dx="0"
                dy="0"
                result="rShift"
              />
              <feColorMatrix
                in="SourceGraphic"
                type="matrix"
                values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"
                result="g"
              />
              <feColorMatrix
                in="SourceGraphic"
                type="matrix"
                values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"
                result="b"
              />
              <feOffset
                ref={(el) => {
                  bOffsetRefs.current[idx] = el;
                }}
                in="b"
                dx="0"
                dy="0"
                result="bShift"
              />
              <feBlend in="rShift" in2="g" mode="screen" result="rg" />
              <feBlend in="rg" in2="bShift" mode="screen" />
            </filter>
          ))}
        </defs>
      </svg>

      {/* Seamless Pure White Studio Backdrop (zero artificial floor plane) */}
      <div
        ref={wipeRibbonRef}
        aria-hidden="true"
        style={{ visibility: 'hidden' }}
        className="pointer-events-none absolute left-[42%] top-1/2 w-[260vmax] h-[260vmax] bg-[#FAFAFA] origin-center will-change-transform"
      />

      {/* Main 3D Perspective Stage (tighter 980px perspective + centered horizon for stronger VR wrap) */}
      <div
        ref={deckStageRef}
        style={{
          visibility: 'hidden',
          opacity: 0,
          perspective: '980px',
          perspectiveOrigin: '50% 47.5%',
        }}
        className="relative h-full w-full pointer-events-none"
      >
        {/* Whisper-soft peripheral feather edges — strictly hidden until VR arc opens (no bleed onto About!) */}
        <div
          ref={edgeFeatherLeftRef}
          aria-hidden="true"
          style={{
            visibility: 'hidden',
            opacity: 0,
            background: 'linear-gradient(to right, rgba(250,250,250,0.48) 0%, transparent 100%)',
          }}
          className="pointer-events-none absolute inset-y-0 left-0 z-20 w-[8vw] will-change-[opacity]"
        />
        <div
          ref={edgeFeatherRightRef}
          aria-hidden="true"
          style={{
            visibility: 'hidden',
            opacity: 0,
            background: 'linear-gradient(to left, rgba(250,250,250,0.48) 0%, transparent 100%)',
          }}
          className="pointer-events-none absolute inset-y-0 right-0 z-20 w-[8vw] will-change-[opacity]"
        />

        {/* Camera Orbit Rig */}
        <div
          ref={sceneRigRef}
          style={{ transformStyle: 'preserve-3d' }}
          className="relative h-full w-full will-change-transform pointer-events-none"
        >
          {works.map((cs, idx) => {
            const isHovered = hoveredIdx === idx && isInteractive;
            const keyword = resolveShowcaseKeyword(cs, keywords);
            const coverSrc = resolveAssetSrc(cs.coverSquare || cs.coverBanner, pendingAssets);

            return (
              <div
                key={cs.id}
                ref={(el) => {
                  cardSlotRefs.current[idx] = el;
                }}
                style={{
                  visibility: 'hidden',
                  width: `${cardWidthPx}px`,
                  transformStyle: 'preserve-3d',
                }}
                className="pointer-events-none absolute left-1/2 top-[47.5%] will-change-transform"
              >
                {/* Giant Dark Editorial Keyword tucked snugly behind card left edge */}
                <div
                  ref={(el) => {
                    keywordParallaxRefs.current[idx] = el;
                  }}
                  aria-hidden="true"
                  style={{
                    visibility: 'hidden',
                    opacity: 0,
                    transform: 'translate3d(0, 0, -42px)',
                    right: 'calc(100% - 44px)',
                  }}
                  className="pointer-events-none absolute bottom-0 text-right select-none will-change-[transform,opacity]"
                >
                  <div className="relative w-max">
                    <div
                      ref={(el) => {
                        keywordTextRefs.current[idx] = el;
                      }}
                      className="whitespace-pre font-bold tracking-[-0.04em] leading-[0.88] text-[clamp(4.2rem,8.4vw,8.6rem)] text-[#111111]"
                    >
                      {keyword}
                    </div>
                    {/* Downward Mirrored Keyword Reflection: outer non-flipped mask + inner center-flipped text */}
                    <div
                      style={{
                        top: 'calc(100% + 2px)',
                        right: 0,
                        maskImage:
                          'linear-gradient(to bottom, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.28) 42%, transparent 86%)',
                        WebkitMaskImage:
                          'linear-gradient(to bottom, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.28) 42%, transparent 86%)',
                      }}
                      className="pointer-events-none absolute overflow-hidden"
                    >
                      <div
                        style={{
                          transform: 'scaleY(-1)',
                          transformOrigin: 'center center',
                        }}
                        className="whitespace-pre font-bold tracking-[-0.04em] leading-[0.88] text-[clamp(4.2rem,8.4vw,8.6rem)] text-[#111111]/[0.20] blur-[1px]"
                      >
                        {keyword}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Tiny Quiet Work Name & Index — strictly hidden until deck fans open */}
                <div
                  ref={(el) => {
                    metaLabelRefs.current[idx] = el;
                  }}
                  style={{ visibility: 'hidden', opacity: 0 }}
                  className="pointer-events-none absolute inset-x-0 bottom-[calc(100%+12px)] flex items-baseline justify-between gap-3 will-change-[transform,opacity]"
                >
                  <span
                    className={`font-mono text-[11px] xl:text-xs tracking-[0.06em] truncate transition-colors duration-300 ${
                      isHovered ? 'text-[#111111]' : 'text-[#111111]/48'
                    }`}
                  >
                    {cs.title}
                  </span>
                  <span
                    className={`font-mono text-[10px] shrink-0 tabular-nums transition-colors duration-300 ${
                      isHovered ? 'text-[#111111]/80' : 'text-[#111111]/34'
                    }`}
                  >
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                </div>

                {/* Stationary Outer Hitbox (borderless floating card inside) */}
                <div
                  role="button"
                  tabIndex={isInteractive ? 0 : -1}
                  data-cursor="view"
                  data-cursor-theme="light"
                  onClick={() => isInteractive && onSelectCase(cs.code)}
                  onMouseEnter={(e) => {
                    if (!isInteractive) return;
                    setHoveredIdx(idx);
                    const r = e.currentTarget.getBoundingClientRect();
                    aimArrowTowardPoint(r.left + r.width * 0.5, r.top + r.height * 0.5);
                  }}
                  onMouseMove={() => {
                    if (isInteractive && hoveredIdxRef.current !== idx) setHoveredIdx(idx);
                  }}
                  onMouseLeave={() => {
                    setHoveredIdx((prev) => (prev === idx ? null : prev));
                  }}
                  onFocus={(e) => {
                    if (!isInteractive) return;
                    setHoveredIdx(idx);
                    const r = e.currentTarget.getBoundingClientRect();
                    aimArrowTowardPoint(r.left + r.width * 0.5, r.top + r.height * 0.5);
                  }}
                  onBlur={() => setHoveredIdx((prev) => (prev === idx ? null : prev))}
                  onKeyDown={(e) => {
                    if (isInteractive && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      onSelectCase(cs.code);
                    }
                  }}
                  className={`group relative z-20 w-full aspect-[4/3] rounded-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111] focus-visible:ring-offset-4 focus-visible:ring-offset-[#FAFAFA] ${
                    isInteractive ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'
                  }`}
                >
                  {/* Visual Lifting Frame — NO border stroke, crisp floating ambient shadow */}
                  <div
                    ref={(el) => {
                      cardFrameRefs.current[idx] = el;
                    }}
                    className="pointer-events-none w-full h-full will-change-[opacity]"
                  >
                    <motion.div
                      initial={false}
                      animate={{
                        y: isHovered ? -12 : 0,
                        scale: isHovered ? 1.022 : 1,
                      }}
                      transition={{
                        duration: 0.42,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      className={`pointer-events-none relative w-full h-full rounded-[6px] overflow-hidden bg-white transition-shadow duration-300 ${
                        isHovered
                          ? 'shadow-[0_30px_68px_-18px_rgba(0,0,0,0.22)]'
                          : 'shadow-[0_20px_50px_-20px_rgba(0,0,0,0.14)]'
                      }`}
                    >
                      <div
                        ref={(el) => {
                          cardChromaRefs.current[idx] = el;
                        }}
                        className="pointer-events-none w-full h-full scale-[1.015] transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.048]"
                      >
                        <ProjectVisualMockup
                          slug={cs.visualSlug || cs.code}
                          mode="hero"
                          coverImage={cs.coverSquare || cs.coverBanner}
                          coverAlt={cs.coverAlt}
                        />
                      </div>
                    </motion.div>
                  </div>
                </div>

                {/* Downward Mirrored Cover Reflection: outer non-flipped mask + inner bottom-aligned flipped img */}
                {coverSrc && (
                  <div
                    ref={(el) => {
                      reflectionLayerRefs.current[idx] = el;
                    }}
                    aria-hidden="true"
                    style={{
                      visibility: 'hidden',
                      opacity: 0,
                      top: 'calc(100% + 2px)',
                      height: `${Math.round(cardHeightPx * 0.44)}px`,
                      maskImage:
                        'linear-gradient(to bottom, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.28) 42%, transparent 90%)',
                      WebkitMaskImage:
                        'linear-gradient(to bottom, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.28) 42%, transparent 90%)',
                    }}
                    className="pointer-events-none absolute inset-x-0 overflow-hidden rounded-[6px] will-change-[opacity,transform]"
                  >
                    <img
                      src={coverSrc}
                      alt=""
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      style={{
                        height: `${cardHeightPx}px`,
                        transform: 'scaleY(-1)',
                        transformOrigin: 'center center',
                      }}
                      className="w-full object-cover blur-[1px] saturate-[0.82]"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* "我的代表作品 →" starts large & centered, shrinks neatly into bottom-left corner once deck fans open */}
        <div
          ref={titleContainerRef}
          className="pointer-events-none absolute inset-x-0 bottom-8 xl:bottom-11 z-30 w-full max-w-[2560px] mx-auto px-5 sm:px-10 lg:px-16 xl:px-[88px]"
        >
          <div
            ref={titleWrapRef}
            style={{ visibility: 'hidden', transformOrigin: 'left bottom' }}
            className="inline-flex items-center text-[clamp(2.4rem,4.9vw,4.9rem)] leading-[1.02] gap-[0.26em] will-change-transform"
          >
            <h2 className="inline-flex items-baseline font-bold tracking-[-0.03em] text-[#111111] whitespace-nowrap select-none">
              {titleChars.map((ch, idx) => (
                <span
                  key={`${ch}-${idx}`}
                  className="inline-block overflow-hidden align-bottom pb-[0.04em]"
                >
                  <span
                    ref={(el) => {
                      titleCharRefs.current[idx] = el;
                    }}
                    className="inline-block will-change-[transform,opacity]"
                  >
                    {ch}
                  </span>
                </span>
              ))}
            </h2>

            {/* Optical Full-Bleed Directional Arrow Matching Title Cap-Height */}
            <span
              ref={titleArrowRef}
              aria-hidden="true"
              style={{ transform: 'rotate(-28deg)', width: '0.92em', height: '0.92em' }}
              className="inline-flex shrink-0 items-center justify-center text-[#111111] will-change-transform"
            >
              <svg viewBox="0 0 24 24" fill="none" className="w-full h-full">
                <path
                  d="M2 12H21M12.5 3L21.5 12L12.5 21"
                  stroke="currentColor"
                  strokeWidth="2.35"
                  strokeLinecap="square"
                  strokeLinejoin="miter"
                />
              </svg>
            </span>
          </div>
        </div>

        {/* Bottom-Right "查看更多" CTA */}
        <div className="pointer-events-none absolute inset-x-0 bottom-8 xl:bottom-11 z-30 w-full max-w-[2560px] mx-auto px-5 sm:px-10 lg:px-16 xl:px-[88px] flex justify-end">
          <div
            ref={actionWrapRef}
            style={{ visibility: 'hidden', opacity: 0 }}
            className="pointer-events-auto flex items-center shrink-0 mb-1 will-change-[transform,opacity]"
          >
            <button
              type="button"
              data-cursor="view"
              onClick={onOpenArchive}
              className="group inline-flex items-center justify-center gap-2.5 h-11 px-6 rounded-full bg-[#111111] hover:bg-[#2E2E2E] text-white text-xs sm:text-sm font-medium tracking-wide transition-all duration-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FlipHoverText text={ctaLabel} />
              <ArrowUpRight className="w-4 h-4 shrink-0 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
