import '../global.css';

import { useEffect, useLayoutEffect } from 'react';
import { Platform, View, type ViewStyle } from 'react-native';
import { Slot, Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Sentry from '@sentry/react-native';

import { CrashFallback } from '@/components/chart-duel/crash-fallback';
import {
  StaleChunkErrorBoundary,
  tryRecoverStaleChunk,
} from '@/components/chart-duel/stale-chunk-boundary';
import { LanguageProvider } from '@/i18n';
import { initPwaInstallCapture } from '../../hooks/usePwaInstallPrompt';
import { useViewport } from '../../hooks/useViewport';
import { initMonitoring } from '../../services/monitoring';

initMonitoring();

const webDesktopViewportStyle: ViewStyle | undefined =
  Platform.OS === 'web'
    ? ({
        height: 'var(--app-height, 100dvh)',
        maxHeight: 'var(--app-height, 100dvh)',
        overflow: 'hidden',
      } as unknown as ViewStyle)
    : undefined;

const webMobileViewportStyle: ViewStyle | undefined =
  Platform.OS === 'web'
    ? ({
        minHeight: 'var(--app-height, 100dvh)',
      } as unknown as ViewStyle)
    : undefined;

const webMobileShellStyle: ViewStyle | undefined =
  Platform.OS === 'web'
    ? ({
        maxWidth: 480,
        width: '100%',
        minHeight: 'var(--app-height, 100dvh)',
        paddingTop: 'env(safe-area-inset-top, 0px)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        marginTop: 0,
        marginBottom: 0,
        marginLeft: 'auto',
        marginRight: 'auto',
      } as unknown as ViewStyle)
    : undefined;

const webDesktopShellStyle: ViewStyle | undefined =
  Platform.OS === 'web'
    ? ({
        width: '100%',
        height: '100%',
        maxHeight: 'var(--app-height, 100dvh)',
        overflow: 'hidden',
        backgroundImage:
          'radial-gradient(ellipse 70% 50% at 15% 12%, rgba(16, 185, 129, 0.08), transparent 60%), radial-gradient(ellipse 65% 50% at 85% 88%, rgba(139, 92, 246, 0.09), transparent 60%)',
      } as unknown as ViewStyle)
    : undefined;

const useIsomorphicLayoutEffect =
  Platform.OS === 'web' && typeof window === 'undefined' ? useEffect : useLayoutEffect;

function RootLayout() {
  const { isDesktop, isReady, height: viewportHeight } = useViewport();
  const pathname = usePathname();
  const ssrMobileClass = Platform.OS === 'web' && !isReady ? 'cd-ssr-mobile' : '';

  // Reset document scroll position when navigating between routes on mobile web.
  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.scrollTo(0, 0);
    }
  }, [pathname]);

  // Sync --app-height to the true visible viewport (above bottom address/search bars
  // on Edge Android, Chrome, and Safari) using the shared viewport store.
  useIsomorphicLayoutEffect(() => {
    if (
      Platform.OS !== 'web' ||
      typeof document === 'undefined' ||
      !isReady ||
      viewportHeight <= 0
    ) {
      return;
    }
    document.documentElement.style.setProperty('--app-height', `${Math.round(viewportHeight)}px`);
  }, [isReady, viewportHeight]);

  // Capture early PWA `beforeinstallprompt` events on web so the post-duel install banner can trigger them
  useEffect(() => {
    initPwaInstallCapture();
  }, []);

  // Recover seamlessly if an overnight tab triggers a stale-chunk rejection outside render
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') {
      return;
    }

    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      if (tryRecoverStaleChunk(event.reason)) {
        event.preventDefault();
      }
    };

    window.addEventListener('unhandledrejection', handleUnhandledRejection);
    return () => {
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    };
  }, []);

  return (
    <LanguageProvider>
      <View
        className={
          ssrMobileClass ? `flex-1 w-full bg-[#090D16] ${ssrMobileClass}` : 'flex-1 w-full bg-[#090D16]'
        }
        style={isDesktop ? webDesktopViewportStyle : webMobileViewportStyle}>
        <View
          className={
            isDesktop
              ? 'flex-1 w-full bg-[#090D16]'
              : 'flex-1 w-full max-w-[480px] mx-auto border border-[#1E293B] bg-[#090D16]'
          }
          style={isDesktop ? webDesktopShellStyle : webMobileShellStyle}>
          <StatusBar style="light" />
          <Sentry.ErrorBoundary
            fallback={({ eventId, resetError }) => (
              <CrashFallback eventId={eventId} resetError={resetError} />
            )}>
            <StaleChunkErrorBoundary>
              {Platform.OS === 'web' ? (
                <Slot />
              ) : (
                <Stack
                  screenOptions={{
                    headerShown: false,
                    contentStyle: { backgroundColor: '#090D16' },
                  }}
                />
              )}
            </StaleChunkErrorBoundary>
          </Sentry.ErrorBoundary>
        </View>
      </View>
    </LanguageProvider>
  );
}

export default Sentry.wrap(RootLayout);
