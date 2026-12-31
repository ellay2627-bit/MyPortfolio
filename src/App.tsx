import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Preloader } from './components/Preloader';
import { CustomCursor } from './components/CustomCursor';
import { KineticShutterTransition } from './components/KineticShutterTransition';
import { AiPortalOrigin, AiPulseTransition } from './components/editorial/AiPulseTransition';
import { Navbar } from './components/Navbar';
import { ParallaxStackProvider } from './components/ParallaxChapter';
import { ScrollProgressRail } from './components/ScrollProgressRail';
import { EditorialStoryStage } from './components/EditorialStoryStage';
import { DiagonalInterlude } from './components/DiagonalInterlude';
import { HonorsNotesSection } from './components/HonorsNotesSection';
import { ContactSection } from './components/ContactSection';
import { ADMIN_CONFIG } from './config/adminConfig';
import { ArchiveCategory } from './types/cms';

type AiWithMeModule = typeof import('./components/AiWithMePage');
type AboutDrawerModalModule = typeof import('./components/AboutDrawerModal');
let cachedAiWithMePageComp: AiWithMeModule['AiWithMePage'] | null = null;
let aiWithMeModulePromise: Promise<AiWithMeModule> | null = null;
let cachedAboutDrawerModalComp: AboutDrawerModalModule['AboutDrawerModal'] | null = null;
let aboutDrawerModalPromise: Promise<AboutDrawerModalModule> | null = null;

const loadCaseStudyPage = () => import('./components/CaseStudyPage');
const loadArchivePage = () => import('./components/ArchivePage');
const loadAboutDrawerModal = () => {
  if (!aboutDrawerModalPromise) {
    aboutDrawerModalPromise = import('./components/AboutDrawerModal').then((m) => {
      cachedAboutDrawerModalComp = m.AboutDrawerModal;
      return m;
    });
  }
  return aboutDrawerModalPromise;
};
const loadAiWithMePage = () => {
  if (!aiWithMeModulePromise) {
    aiWithMeModulePromise = import('./components/AiWithMePage').then((m) => {
      cachedAiWithMePageComp = m.AiWithMePage;
      return m;
    });
  }
  return aiWithMeModulePromise;
};
const loadAdminPage = () => import('./components/admin/AdminPage');

const CaseStudyPage = lazy(() =>
  loadCaseStudyPage().then((m) => ({ default: m.CaseStudyPage }))
);
const ArchivePage = lazy(() =>
  loadArchivePage().then((m) => ({ default: m.ArchivePage }))
);
const LazyAboutDrawerModal = lazy(() =>
  loadAboutDrawerModal().then((m) => ({ default: m.AboutDrawerModal }))
);
const LazyAiWithMePage = lazy(() =>
  loadAiWithMePage().then((m) => ({ default: m.AiWithMePage }))
);
const AdminPage = lazy(() =>
  loadAdminPage().then((m) => ({ default: m.AdminPage }))
);
import {
  findWorkByParam,
  getActiveSiteContent,
  getPublishedWorks,
  getSelectedWorks,
  useSiteContent,
} from './data/siteStore';
import {
  setBackgroundPreloadPaused,
  startPortfolioBackgroundPreload,
} from './utils/imagePreloader';

type CaseSource = 'home' | 'archive' | 'ai-story';

type AppRoute =
  | { type: 'home' }
  | { type: 'archive' }
  | { type: 'ai-story' }
  | { type: 'admin' }
  | { type: 'case'; slug: string; source: CaseSource };

function parseRouteFromPath(): AppRoute {
  const path = window.location.pathname;
  const adminBase = ADMIN_CONFIG.routePath.replace(/\/+$/, '');
  if (path === adminBase || path === `${adminBase}/`) {
    return { type: 'admin' };
  }
  if (path === '/archive' || path === '/archive/') {
    return { type: 'archive' };
  }
  if (path === '/ai-with-me' || path === '/ai-with-me/') {
    return { type: 'ai-story' };
  }
  const match = path.match(/^\/work\/([^/]+)\/?$/);
  if (match) {
    const found = findWorkByParam(getActiveSiteContent(), match[1]);
    if (found) return { type: 'case', slug: found.code, source: 'home' };
  }
  return { type: 'home' };
}

export default function App() {
  const { content } = useSiteContent();
  const [route, setRoute] = useState<AppRoute>(() => parseRouteFromPath());
  const [shutterActive, setShutterActive] = useState(false);
  const [shutterLabel, setShutterLabel] = useState<string | undefined>(undefined);
  const [aiPortalActive, setAiPortalActive] = useState(false);
  const [aiPortalDirection, setAiPortalDirection] = useState<'open' | 'close'>('open');
  const [aiPortalOrigin, setAiPortalOrigin] = useState<AiPortalOrigin>({ x: 0, y: 0 });
  const [aiPortalScrollY, setAiPortalScrollY] = useState(0);
  const lastAiOriginRef = useRef<AiPortalOrigin | null>(null);
  const [archiveFilter, setArchiveFilter] = useState<ArchiveCategory>('all');
  const [aboutModalOpen, setAboutModalOpen] = useState(false);
  const [heroReady, setHeroReady] = useState(() => parseRouteFromPath().type === 'admin');
  const [eyeSettled, setEyeSettled] = useState(() => parseRouteFromPath().type === 'admin');
  const handlePrefetchResume = useCallback(() => {
    void loadAboutDrawerModal();
  }, []);
  const handleOpenResume = useCallback(() => {
    void loadAboutDrawerModal();
    setAboutModalOpen(true);
  }, []);
  const handleCloseResume = useCallback(() => setAboutModalOpen(false), []);

  const savedScrollY = useRef<number | null>(null);
  const archiveScrollY = useRef<number>(0);
  const aiStoryScrollY = useRef<number>(0);
  const visitedArchiveRef = useRef<boolean>(false);
  const [skipArchiveEnter, setSkipArchiveEnter] = useState(false);
  const [skipAiEnter, setSkipAiEnter] = useState(false);
  const pendingRestoreScrollRef = useRef<number | null>(null);
  const aboutModalOpenRef = useRef(aboutModalOpen);
  aboutModalOpenRef.current = aboutModalOpen;
  const isTransitioningRef = useRef(false);
  const prefersReduced = useReducedMotion();
  const isAdminRoute = route.type === 'admin';

  useEffect(() => {
    setBackgroundPreloadPaused(route.type !== 'home');
  }, [route.type]);

  const contentRef = useRef(content);
  contentRef.current = content;
  const preloadSignature = `${content.works.length}|${content.about.portraitImage || ''}|${content.works
    .map((w) => `${w.coverSquare || ''}:${w.coverBanner || ''}`)
    .join(',')}`;

  useEffect(() => {
    if (!heroReady || isAdminRoute) return;
    return startPortfolioBackgroundPreload(contentRef.current);
  }, [heroReady, isAdminRoute, preloadSignature]);

  // Silently warm visitor subpage JS chunks (excluding 310KB AdminPage) right after Hero is visible
  // so clicking into any Case Study or AI with Me opens cleanly without waiting for JS.
  useEffect(() => {
    if (!heroReady || isAdminRoute) return;
    const warmAiChunk = () => {
      void loadAiWithMePage();
    };
    if (!import.meta.env.PROD) {
      const devTimer = window.setTimeout(() => {
        warmAiChunk();
        void loadAboutDrawerModal();
      }, 900);
      return () => window.clearTimeout(devTimer);
    }
    const prefetchSubpages = () => {
      void loadCaseStudyPage();
      void loadArchivePage();
      void loadAboutDrawerModal();
      void loadAiWithMePage();
    };
    const w = window as Window & {
      requestIdleCallback?: (fn: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    let idleId = 0;
    const timer = window.setTimeout(() => {
      if (typeof w.requestIdleCallback === 'function') {
        idleId = w.requestIdleCallback(prefetchSubpages, { timeout: 1500 });
      } else {
        prefetchSubpages();
      }
    }, 600);
    return () => {
      window.clearTimeout(timer);
      if (idleId && typeof w.cancelIdleCallback === 'function') {
        w.cancelIdleCallback(idleId);
      }
    };
  }, [heroReady, isAdminRoute]);

  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
  }, []);

  useLayoutEffect(() => {
    // Always clear any orphaned scroll lock left by unmounted modal/overlay subpages
    if (!aboutModalOpenRef.current && !document.querySelector('[data-fullscreen-overlay="true"]')) {
      if (document.body.style.overflow === 'hidden') document.body.style.overflow = '';
      if (document.documentElement.style.overflow === 'hidden') {
        document.documentElement.style.overflow = '';
      }
    }

    const instantScrollTo = (y: number) => {
      try {
        window.scrollTo({ top: y, behavior: 'instant' as ScrollBehavior });
      } catch {
        window.scrollTo(0, y);
      }
    };

    if (route.type === 'admin') {
      instantScrollTo(0);
      return;
    }

    if (route.type !== 'home') {
      const targetY =
        route.type === 'archive'
          ? Math.max(0, archiveScrollY.current)
          : route.type === 'ai-story'
          ? Math.max(0, aiStoryScrollY.current)
          : 0;
      const syncNonHomeScroll = () => {
        instantScrollTo(targetY);
        window.dispatchEvent(new CustomEvent('portfolio:scroll-sync', { detail: { immediate: true } }));
      };
      syncNonHomeScroll();
      const raf = requestAnimationFrame(syncNonHomeScroll);
      return () => cancelAnimationFrame(raf);
    }

    const saved = pendingRestoreScrollRef.current;
    pendingRestoreScrollRef.current = null;
    if (saved === null) {
      const syncHomeFresh = () => {
        window.dispatchEvent(new CustomEvent('portfolio:scroll-sync', { detail: { immediate: true } }));
      };
      syncHomeFresh();
      const rafFresh = requestAnimationFrame(syncHomeFresh);
      return () => cancelAnimationFrame(rafFresh);
    }

    const applyScroll = () => {
      const targetY = Math.max(0, saved);
      instantScrollTo(targetY);
      window.dispatchEvent(new CustomEvent('portfolio:scroll-sync', { detail: { immediate: true } }));
    };

    applyScroll();
    const raf1 = requestAnimationFrame(applyScroll);
    const timer = window.setTimeout(applyScroll, 45);
    const timer2 = window.setTimeout(applyScroll, 120);

    return () => {
      cancelAnimationFrame(raf1);
      window.clearTimeout(timer);
      window.clearTimeout(timer2);
    };
  }, [route.type, route.type === 'case' ? route.slug : '']);

  useEffect(() => {
    if (isAdminRoute) return;

    // Ensure no stale scroll-lock ever blocks native scrolling
    const clearStaleLocks = () => {
      const root = document.documentElement;
      if (!aboutModalOpenRef.current && !document.querySelector('[data-fullscreen-overlay="true"]')) {
        if (document.body.style.overflow === 'hidden') {
          document.body.style.overflow = '';
        }
        if (root.style.overflow === 'hidden') {
          root.style.overflow = '';
        }
      }
    };

    let syncRaf = 0;
    const scheduleSync = () => {
      if (syncRaf) cancelAnimationFrame(syncRaf);
      syncRaf = requestAnimationFrame(() => {
        syncRaf = 0;
        clearStaleLocks();
        window.dispatchEvent(new CustomEvent('portfolio:scroll-sync', { detail: { immediate: false } }));
      });
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        scheduleSync();
      }
    };

    const onScrollTo = (e: Event) => {
      const customEvent = e as CustomEvent<{ top: number }>;
      const top = Math.max(0, customEvent.detail?.top ?? 0);
      clearStaleLocks();
      window.scrollTo({
        top,
        behavior: prefersReduced ? 'auto' : 'smooth',
      });
      window.dispatchEvent(new CustomEvent('portfolio:scroll-sync', { detail: { immediate: false } }));
    };

    clearStaleLocks();
    window.addEventListener('resize', scheduleSync, { passive: true });
    window.addEventListener('focus', scheduleSync, { passive: true });
    window.addEventListener('wheel', clearStaleLocks, { passive: true });
    window.addEventListener('touchstart', clearStaleLocks, { passive: true });
    window.addEventListener('ellay:content-updated', scheduleSync);
    window.addEventListener('storage', scheduleSync);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('portfolio:scrollto', onScrollTo);

    return () => {
      if (syncRaf) cancelAnimationFrame(syncRaf);
      window.removeEventListener('resize', scheduleSync);
      window.removeEventListener('focus', scheduleSync);
      window.removeEventListener('wheel', clearStaleLocks);
      window.removeEventListener('touchstart', clearStaleLocks);
      window.removeEventListener('ellay:content-updated', scheduleSync);
      window.removeEventListener('storage', scheduleSync);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('portfolio:scrollto', onScrollTo);
    };
  }, [prefersReduced, isAdminRoute]);

  useEffect(() => {
    const onPopState = (e: PopStateEvent) => {
      const next = parseRouteFromPath();
      if (next.type === 'home') {
        pendingRestoreScrollRef.current = savedScrollY.current;
        setHeroReady(true);
      } else if (
        next.type === 'case' &&
        (e.state?.source === 'archive' || e.state?.source === 'ai-story')
      ) {
        setRoute({ ...next, source: e.state.source });
        return;
      }
      setRoute(next);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateWithShutter = useCallback(
    (
      nextRoute: AppRoute,
      path: string,
      label?: string,
      restoreHomeScroll = false,
      historyState: Record<string, unknown> = {}
    ) => {
      if (isTransitioningRef.current) return;

      if (route.type === 'home' && nextRoute.type !== 'home') {
        savedScrollY.current = Math.max(0, Math.round(window.scrollY));
      } else if (route.type === 'archive' && nextRoute.type !== 'archive') {
        archiveScrollY.current = Math.max(0, Math.round(window.scrollY));
      } else if (route.type === 'ai-story' && nextRoute.type !== 'ai-story') {
        aiStoryScrollY.current = Math.max(0, Math.round(window.scrollY));
      }

      if (restoreHomeScroll) {
        pendingRestoreScrollRef.current = savedScrollY.current ?? 0;
      }

      if (prefersReduced) {
        setRoute(nextRoute);
        try {
          window.history.pushState(historyState, '', path);
        } catch {
          // ignore
        }
        return;
      }

      isTransitioningRef.current = true;
      setShutterLabel(label);
      setShutterActive(true);

      window.setTimeout(() => {
        setRoute(nextRoute);
        try {
          window.history.pushState(historyState, '', path);
        } catch {
          // ignore
        }
        window.setTimeout(() => {
          setShutterActive(false);
          isTransitioningRef.current = false;
        }, 90);
      }, 340);
    },
    [route.type, prefersReduced]
  );

  const handleSelectCase = useCallback(
    (codeOrSlug: string, explicitSource?: CaseSource) => {
      void loadCaseStudyPage();
      const source: CaseSource =
        explicitSource ??
        (route.type === 'archive'
          ? 'archive'
          : route.type === 'ai-story'
          ? 'ai-story'
          : route.type === 'case'
          ? route.source
          : 'home');
      const cs = findWorkByParam(content, codeOrSlug);
      const targetCode = cs?.code || codeOrSlug;
      navigateWithShutter(
        { type: 'case', slug: targetCode, source },
        `/work/${targetCode}`,
        cs?.title,
        false,
        { source }
      );
    },
    [content, navigateWithShutter, route]
  );

  const handleOpenArchive = useCallback(() => {
    void loadArchivePage();
    setSkipArchiveEnter(visitedArchiveRef.current);
    visitedArchiveRef.current = true;
    navigateWithShutter({ type: 'archive' }, '/archive', 'MY WORKS');
  }, [navigateWithShutter]);

  const handleAiPortalCovered = useCallback(() => {
    setSkipAiEnter(true);
    setRoute({ type: 'ai-story' });
    try {
      window.history.pushState({}, '', '/ai-with-me');
    } catch {
      // ignore
    }
  }, []);

  const handleAiPortalComplete = useCallback(() => {
    setAiPortalActive(false);
    isTransitioningRef.current = false;
  }, []);

  const handleOpenAiStory = useCallback(
    async (origin?: AiPortalOrigin) => {
      if (isTransitioningRef.current) return;

      if (route.type === 'home') {
        savedScrollY.current = Math.max(0, Math.round(window.scrollY));
      }

      isTransitioningRef.current = true;
      try {
        await loadAiWithMePage();
      } catch {
        // fallback cleanly even if chunk retry needed
      }

      aiStoryScrollY.current = 0;

      if (prefersReduced) {
        setSkipAiEnter(true);
        setRoute({ type: 'ai-story' });
        try {
          window.history.pushState({}, '', '/ai-with-me');
        } catch {
          // ignore
        }
        isTransitioningRef.current = false;
        return;
      }

      const nextOrigin = origin ?? {
        x: window.innerWidth * 0.84,
        y: window.innerHeight * 0.88,
      };
      lastAiOriginRef.current = nextOrigin;
      setAiPortalScrollY(0);
      setAiPortalDirection('open');
      setAiPortalOrigin(nextOrigin);
      setAiPortalActive(true);
    },
    [route.type, prefersReduced]
  );

  const handleBackHome = useCallback(() => {
    setHeroReady(true);
    setEyeSettled(true);
    if (route.type === 'ai-story' && !prefersReduced) {
      if (isTransitioningRef.current) return;
      const frozenArticleY = Math.max(0, Math.round(window.scrollY));
      aiStoryScrollY.current = frozenArticleY;
      isTransitioningRef.current = true;

      // Mount portal at exact current scroll position covering 100% of screen while switching Home live underneath
      setAiPortalScrollY(frozenArticleY);
      setAiPortalDirection('close');
      setAiPortalOrigin(
        lastAiOriginRef.current ?? {
          x: window.innerWidth * 0.84,
          y: window.innerHeight * 0.88,
        }
      );
      setAiPortalActive(true);

      pendingRestoreScrollRef.current = savedScrollY.current ?? 0;
      setRoute({ type: 'home' });
      try {
        window.history.pushState({}, '', '/');
      } catch {
        // ignore
      }
      return;
    }
    navigateWithShutter({ type: 'home' }, '/', 'ELLAY · HOME', true);
  }, [navigateWithShutter, route.type, prefersReduced]);

  const handleExitAdminToSite = useCallback(() => {
    setHeroReady(true);
    savedScrollY.current = 0;
    pendingRestoreScrollRef.current = 0;
    setRoute({ type: 'home' });
    try {
      window.history.pushState({}, '', '/');
    } catch {
      // ignore
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleBackFromCase = useCallback(() => {
    if (route.type === 'case' && route.source === 'archive') {
      setSkipArchiveEnter(true);
      visitedArchiveRef.current = true;
      navigateWithShutter({ type: 'archive' }, '/archive', 'MY WORKS');
      return;
    }
    if (route.type === 'case' && route.source === 'ai-story') {
      navigateWithShutter({ type: 'ai-story' }, '/ai-with-me', 'AI & ME · PHILOSOPHY');
      return;
    }
    setHeroReady(true);
    navigateWithShutter({ type: 'home' }, '/', 'ELLAY · HOME', true);
  }, [navigateWithShutter, route]);

  if (route.type === 'admin') {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#FCFCFC] text-[#595959] flex items-center justify-center font-mono text-xs">
            正在载入内容管理台…
          </div>
        }
      >
        <AdminPage onExitToSite={handleExitAdminToSite} />
      </Suspense>
    );
  }

  const publishedWorks = getPublishedWorks(content);
  const selectedWorks = getSelectedWorks(content);
  const aiFeaturedCodes = content.aiPhilosophy.detailPage.featuredCases?.workCodes ?? [];
  const aiFeaturedWorks = aiFeaturedCodes
    .map((code) => publishedWorks.find((w) => w.code === code))
    .filter((w): w is NonNullable<typeof w> => Boolean(w));
  const activeCase = route.type === 'case' ? findWorkByParam(content, route.slug) ?? null : null;

  const ResolvedAiWithMePage = cachedAiWithMePageComp ?? LazyAiWithMePage;
  const ResolvedAboutDrawerModal = cachedAboutDrawerModalComp ?? LazyAboutDrawerModal;

  return (
    <div className="min-h-screen bg-[#FCFCFC] text-[#111111]">
      <Preloader
        onRevealStart={() => setHeroReady(true)}
        onSettled={() => setEyeSettled(true)}
      />
      <CustomCursor />
      <KineticShutterTransition active={shutterActive} label={shutterLabel} />
      <AiPulseTransition
        active={aiPortalActive}
        direction={aiPortalDirection}
        origin={aiPortalOrigin}
        frozenScrollY={aiPortalScrollY}
        onCovered={handleAiPortalCovered}
        onComplete={handleAiPortalComplete}
      >
        <Suspense fallback={null}>
          <ResolvedAiWithMePage
            portalMode
            skipEnterAnimation
            onBack={handleBackHome}
            onSelectCase={(code) => handleSelectCase(code, 'ai-story')}
          />
        </Suspense>
      </AiPulseTransition>

      <motion.div
        animate={
          shutterActive && !prefersReduced
            ? { opacity: 0.15, y: -16, scale: 0.99 }
            : { opacity: 1, y: 0, scale: 1 }
        }
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      >
        <Suspense
          fallback={
            <div className="min-h-screen bg-[#FCFCFC] flex items-center justify-center font-mono text-xs text-[#737373]">
              正在打开页面…
            </div>
          }
        >
          {route.type === 'case' && activeCase && (
            <CaseStudyPage
              key={`case-${activeCase.id}`}
              work={activeCase}
              workList={
                route.source === 'archive'
                  ? publishedWorks
                  : route.source === 'ai-story'
                  ? aiFeaturedWorks.length > 0
                    ? aiFeaturedWorks
                    : publishedWorks
                  : selectedWorks
              }
              backLabel={
                route.source === 'archive'
                  ? '返回我的作品'
                  : route.source === 'ai-story'
                  ? '返回 AI 与我'
                  : '返回首页'
              }
              onBack={handleBackFromCase}
              onSelectCase={(code) => handleSelectCase(code, route.source)}
            />
          )}

          {route.type === 'archive' && (
            <ArchivePage
              key="archive-view"
              onBack={handleBackHome}
              onSelectCase={(code) => handleSelectCase(code, 'archive')}
              initialScrollY={archiveScrollY.current}
              onSaveScrollY={(y) => {
                archiveScrollY.current = y;
              }}
              filter={archiveFilter}
              onFilterChange={setArchiveFilter}
              skipEnterAnimation={skipArchiveEnter}
            />
          )}

          {route.type === 'ai-story' && (
            <ResolvedAiWithMePage
              key="ai-story-view"
              onBack={handleBackHome}
              onSelectCase={(code) => handleSelectCase(code, 'ai-story')}
              initialScrollY={aiStoryScrollY.current}
              onSaveScrollY={(y) => {
                aiStoryScrollY.current = y;
              }}
              skipEnterAnimation={skipAiEnter}
            />
          )}
        </Suspense>

        {route.type === 'home' && (
          <motion.div
            key="home-view"
            initial={prefersReduced || heroReady ? false : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: prefersReduced ? 0.15 : 0.32,
              ease: [0.16, 1, 0.3, 1],
            }}
            className="flex flex-col min-h-screen"
          >
            <ScrollProgressRail />
            <Navbar onOpenArchive={handleOpenArchive} />

            <ParallaxStackProvider>
              <main className="flex-1 relative">
                <EditorialStoryStage
                  readyToEnter={heroReady || Boolean(prefersReduced)}
                  eyeSettled={eyeSettled || Boolean(prefersReduced)}
                  onSelectCase={(code) => handleSelectCase(code, 'home')}
                  onOpenArchive={handleOpenArchive}
                  onOpenResume={handleOpenResume}
                  onPrefetchResume={handlePrefetchResume}
                  onOpenAiPage={handleOpenAiStory}
                />
                <DiagonalInterlude onOpenAiPage={handleOpenAiStory} />
                <HonorsNotesSection />
                <ContactSection />
              </main>
            </ParallaxStackProvider>

            {aboutModalOpen && (
              <Suspense fallback={null}>
                <ResolvedAboutDrawerModal
                  open={aboutModalOpen}
                  onClose={handleCloseResume}
                />
              </Suspense>
            )}
          </motion.div>
        )}
      </motion.div>
    </div>
  );
}
