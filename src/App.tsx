import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import Lenis from 'lenis';
import { Preloader } from './components/Preloader';
import { CustomCursor } from './components/CustomCursor';
import { KineticShutterTransition } from './components/KineticShutterTransition';
import { Navbar } from './components/Navbar';
import { ChapterNavDots, ParallaxStackProvider } from './components/ParallaxChapter';
import { ScrollProgressRail } from './components/ScrollProgressRail';
import { HeroSection } from './components/HeroSection';
import { AboutSection } from './components/AboutSection';
import { SelectedWorkSection } from './components/SelectedWorkSection';
import { DiagonalInterlude } from './components/DiagonalInterlude';
import { HonorsNotesSection } from './components/HonorsNotesSection';
import { ContactSection } from './components/ContactSection';
import { ADMIN_CONFIG } from './config/adminConfig';
import { ArchiveCategory } from './types/cms';

const loadCaseStudyPage = () => import('./components/CaseStudyPage');
const loadArchivePage = () => import('./components/ArchivePage');
const loadAiWithMePage = () => import('./components/AiWithMePage');
const loadAboutDrawerModal = () => import('./components/AboutDrawerModal');
const loadAdminPage = () => import('./components/admin/AdminPage');

const CaseStudyPage = lazy(() =>
  loadCaseStudyPage().then((m) => ({ default: m.CaseStudyPage }))
);
const ArchivePage = lazy(() =>
  loadArchivePage().then((m) => ({ default: m.ArchivePage }))
);
const AiWithMePage = lazy(() =>
  loadAiWithMePage().then((m) => ({ default: m.AiWithMePage }))
);
const AboutDrawerModal = lazy(() =>
  loadAboutDrawerModal().then((m) => ({ default: m.AboutDrawerModal }))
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
  const [aboutDrawerOpen, setAboutDrawerOpen] = useState(false);
  const [archiveFilter, setArchiveFilter] = useState<ArchiveCategory>('all');
  const [heroReady, setHeroReady] = useState(() => parseRouteFromPath().type === 'admin');

  const savedScrollY = useRef<number | null>(null);
  const archiveScrollY = useRef<number>(0);
  const aiStoryScrollY = useRef<number>(0);
  const pendingRestoreScrollRef = useRef<number | null>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const isTransitioningRef = useRef(false);
  const prefersReduced = useReducedMotion();
  const isAdminRoute = route.type === 'admin';

  useEffect(() => {
    setBackgroundPreloadPaused(route.type !== 'home');
  }, [route.type]);

  useEffect(() => {
    if (!heroReady || isAdminRoute) return;
    return startPortfolioBackgroundPreload(content);
  }, [heroReady, isAdminRoute, content]);

  // Silently warm visitor subpage JS chunks (excluding 310KB AdminPage) right after Hero is visible
  // so clicking into any Case Study renders titles and copy instantaneously without waiting for JS.
  useEffect(() => {
    if (!heroReady || isAdminRoute) return;
    const prefetchSubpages = () => {
      void loadCaseStudyPage();
      void loadAboutDrawerModal();
      void loadArchivePage();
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
    if (route.type === 'admin') {
      window.scrollTo({ top: 0, behavior: 'auto' });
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
        if (lenisRef.current) {
          lenisRef.current.resize();
          lenisRef.current.scrollTo(targetY, { immediate: true, force: true });
        } else {
          window.scrollTo({ top: targetY, behavior: 'auto' });
        }
        window.dispatchEvent(new Event('scroll'));
      };
      syncNonHomeScroll();
      const raf = requestAnimationFrame(syncNonHomeScroll);
      return () => cancelAnimationFrame(raf);
    }

    if (pendingRestoreScrollRef.current === null) {
      lenisRef.current?.resize();
      return;
    }
    const saved = pendingRestoreScrollRef.current;
    pendingRestoreScrollRef.current = null;

    const applyScroll = () => {
      const targetY = Math.max(0, saved);
      if (lenisRef.current) {
        lenisRef.current.resize();
        lenisRef.current.scrollTo(targetY, { immediate: true, force: true });
      } else {
        window.scrollTo({ top: targetY, behavior: 'auto' });
      }
      window.dispatchEvent(new Event('resize'));
      window.dispatchEvent(new Event('scroll'));
    };

    applyScroll();
    const raf1 = requestAnimationFrame(applyScroll);
    const timer = window.setTimeout(applyScroll, 40);

    return () => {
      cancelAnimationFrame(raf1);
      window.clearTimeout(timer);
    };
  }, [route.type, route.type === 'case' ? route.slug : '']);

  useEffect(() => {
    if (prefersReduced || isAdminRoute) return;

    const lenis = new Lenis({
      duration: 1.08,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });
    lenisRef.current = lenis;

    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);

    const onScrollTo = (e: Event) => {
      const customEvent = e as CustomEvent<{ top: number }>;
      const top = customEvent.detail?.top ?? 0;
      if (lenisRef.current) {
        lenisRef.current.scrollTo(top, { duration: 0.95 });
      } else {
        window.scrollTo({ top, behavior: 'smooth' });
      }
    };
    window.addEventListener('portfolio:scrollto', onScrollTo);

    return () => {
      window.removeEventListener('portfolio:scrollto', onScrollTo);
      cancelAnimationFrame(rafId);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [prefersReduced, isAdminRoute]);

  useEffect(() => {
    if (!lenisRef.current) return;
    if (aboutDrawerOpen) {
      lenisRef.current.stop();
    } else {
      lenisRef.current.start();
    }
  }, [aboutDrawerOpen]);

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
        savedScrollY.current = Math.max(0, Math.round(lenisRef.current?.scroll ?? window.scrollY));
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
        cs ? `#${cs.code} · ${cs.title}` : undefined,
        false,
        { source }
      );
    },
    [content, navigateWithShutter, route]
  );

  const handleOpenArchive = useCallback(() => {
    void loadArchivePage();
    archiveScrollY.current = 0;
    navigateWithShutter({ type: 'archive' }, '/archive', 'MY WORKS');
  }, [navigateWithShutter]);

  const handleOpenAiStory = useCallback(() => {
    void loadAiWithMePage();
    aiStoryScrollY.current = 0;
    navigateWithShutter({ type: 'ai-story' }, '/ai-with-me', 'AI & ME · PHILOSOPHY');
  }, [navigateWithShutter]);

  const handleBackHome = useCallback(() => {
    setHeroReady(true);
    navigateWithShutter({ type: 'home' }, '/', 'ELLAY · HOME', true);
  }, [navigateWithShutter]);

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
          <div className="min-h-screen bg-[#FAFAFA] text-[#595959] flex items-center justify-center font-mono text-xs">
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

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#111111]">
      <Preloader onRevealStart={() => setHeroReady(true)} />
      <CustomCursor />
      <KineticShutterTransition active={shutterActive} label={shutterLabel} />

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
            <div className="min-h-screen bg-[#FAFAFA] flex items-center justify-center font-mono text-xs text-[#737373]">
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
            />
          )}

          {route.type === 'ai-story' && (
            <AiWithMePage
              key="ai-story-view"
              onBack={handleBackHome}
              onSelectCase={(code) => handleSelectCase(code, 'ai-story')}
              initialScrollY={aiStoryScrollY.current}
              onSaveScrollY={(y) => {
                aiStoryScrollY.current = y;
              }}
            />
          )}
        </Suspense>

        <motion.div
          key="home-view"
          initial={prefersReduced || heroReady ? false : { opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: prefersReduced ? 0.15 : 0.32,
            ease: [0.16, 1, 0.3, 1],
          }}
          className={route.type === 'home' ? 'flex flex-col min-h-screen' : 'hidden'}
        >
          <ScrollProgressRail />
          <Navbar onOpenArchive={handleOpenArchive} />
          <ChapterNavDots />

          <ParallaxStackProvider>
            <main className="flex-1 relative">
              <HeroSection
                readyToEnter={heroReady || Boolean(prefersReduced)}
                onSelectCase={(code) => handleSelectCase(code, 'home')}
              />
              <AboutSection
                onOpenExperienceDrawer={() => {
                  void loadAboutDrawerModal();
                  setAboutDrawerOpen(true);
                }}
              />
              <SelectedWorkSection
                onSelectCase={(code) => handleSelectCase(code, 'home')}
                onOpenArchive={handleOpenArchive}
              />
              <DiagonalInterlude onOpenAiPage={handleOpenAiStory} />
              <HonorsNotesSection />
              <ContactSection />
            </main>
          </ParallaxStackProvider>
        </motion.div>
      </motion.div>

      {aboutDrawerOpen && (
        <Suspense fallback={null}>
          <AboutDrawerModal
            open={aboutDrawerOpen}
            onClose={() => setAboutDrawerOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
