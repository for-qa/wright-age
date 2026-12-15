import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { HashRouter, Routes, Route, useLocation } from 'react-router-dom';
import { SidebarProvider } from './presentation/store/sidebarContext';
import { CloudSessionProvider } from './presentation/store/cloudContext';
import { useProgressStore } from './presentation/store/progressStore';
import { useMasteryStore } from './presentation/store/masteryStore';
import { useThemeStore } from './presentation/store/themeStore';
import {
  CLOUD_PROGRESS_APPLIED_EVENT,
  CLOUD_TOAST_EVENT,
  type CloudToastDetail,
} from './data/cloud/cloudEvents';
import { startCloudSyncRuntime } from './data/cloud/cloudSync';
import { SyncChoiceDialog } from './presentation/components/cloud/SyncChoiceDialog';
import { SkipLink } from './presentation/components/layout/SkipLink';

const HomePage = lazy(() => import('./presentation/pages/HomePage').then(m => ({ default: m.HomePage })));
const MockInterviewPage = lazy(() => import('./presentation/pages/MockInterviewPage').then(m => ({ default: m.MockInterviewPage })));
const DrillGymPage = lazy(() => import('./presentation/pages/DrillGymPage').then(m => ({ default: m.DrillGymPage })));
const SandboxPage = lazy(() => import('./presentation/pages/SandboxPage').then(m => ({ default: m.SandboxPage })));
const PageLayout = lazy(() => import('./presentation/components/layout/PageLayout').then(m => ({ default: m.PageLayout })));
const TopicPage = lazy(() => import('./presentation/pages/TopicPage').then(m => ({ default: m.TopicPage })));

function LoadingFallback() {
  return (
    <div className="page-loader-container">
      <div className="page-loader-spinner">
        <div className="spinner-ring"></div>
        <div className="spinner-ring-inner"></div>
        <div className="spinner-dot"></div>
      </div>
      <div className="page-loader-text">Loading...</div>
    </div>
  );
}

/**
 * Smart scroll manager:
 * - Home page ("/") → remembers & restores its scroll position
 * - Topic pages → always scroll to top
 */
function ScrollManager() {
  const { pathname } = useLocation();
  const homeScrollY = useRef(0);
  const prevPath = useRef(pathname);

  useEffect(() => {
    if (prevPath.current === '/' && pathname !== '/') {
      homeScrollY.current = window.scrollY;
    }

    if (pathname === '/') {
      window.scrollTo(0, homeScrollY.current);
    } else {
      window.scrollTo(0, 0);
    }

    prevPath.current = pathname;
  }, [pathname]);

  return null;
}

function CloudRuntimeBridge() {
  const [toast, setToast] = useState<CloudToastDetail | null>(null);

  useEffect(() => {
    const stopSync = startCloudSyncRuntime();

    const onApplied = () => {
      useProgressStore.getState().hydrateFromStorage();
      useMasteryStore.getState().hydrateFromStorage();
      useThemeStore.getState().hydrateFromStorage();
    };

    let hideTimer: ReturnType<typeof setTimeout> | null = null;
    const onToast = (e: Event) => {
      const detail = (e as CustomEvent<CloudToastDetail>).detail;
      if (!detail?.message) return;
      setToast(detail);
      if (hideTimer !== null) clearTimeout(hideTimer);
      hideTimer = setTimeout(() => setToast(null), 4200);
    };

    window.addEventListener(CLOUD_PROGRESS_APPLIED_EVENT, onApplied);
    window.addEventListener(CLOUD_TOAST_EVENT, onToast);
    return () => {
      stopSync();
      window.removeEventListener(CLOUD_PROGRESS_APPLIED_EVENT, onApplied);
      window.removeEventListener(CLOUD_TOAST_EVENT, onToast);
      if (hideTimer !== null) clearTimeout(hideTimer);
    };
  }, []);

  return (
    <>
      <SyncChoiceDialog />
      {toast && (
        <div className={`cloud-toast is-${toast.tone}`} role="status" aria-live="polite">
          <span>{toast.message}</span>
          <button
            type="button"
            className="cloud-toast-close"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
          >
            ✕
          </button>
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <CloudSessionProvider>
      <HashRouter>
        <CloudRuntimeBridge />
        <SkipLink />
        <ScrollManager />
        <SidebarProvider>
          <Suspense fallback={<LoadingFallback />}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/interview" element={<MockInterviewPage />} />
              <Route path="/drill" element={<DrillGymPage />} />
              <Route path="/sandbox" element={<SandboxPage />} />
              <Route element={<PageLayout />}>
                <Route path="/pages/:topicFile" element={<TopicPage />} />
              </Route>
            </Routes>
          </Suspense>
        </SidebarProvider>
      </HashRouter>
    </CloudSessionProvider>
  );
}
