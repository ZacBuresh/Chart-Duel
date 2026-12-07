import '../global.css';

import { useEffect } from 'react';
import { Platform, View, type ViewStyle } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Sentry from '@sentry/react-native';

import { CrashFallback } from '@/components/chart-duel/crash-fallback';
import { LanguageProvider } from '@/i18n';
import { initMonitoring } from '../../services/monitoring';

initMonitoring();

const webViewportStyle: ViewStyle | undefined =
  Platform.OS === 'web'
    ? ({
        height: 'var(--app-height, 100dvh)',
        maxHeight: 'var(--app-height, 100dvh)',
        overflow: 'hidden',
      } as unknown as ViewStyle)
    : undefined;

const webShellStyle: ViewStyle | undefined =
  Platform.OS === 'web'
    ? ({
        maxWidth: 480,
        width: '100%',
        height: '100%',
        maxHeight: 'var(--app-height, 100dvh)',
        overflow: 'hidden',
        paddingTop: 'env(safe-area-inset-top, 0px)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        marginTop: 0,
        marginBottom: 0,
        marginLeft: 'auto',
        marginRight: 'auto',
      } as unknown as ViewStyle)
    : undefined;

function RootLayout() {
  // Sync --app-height to the true visible viewport (above bottom address/search bars
  // on Edge Android, Chrome, and Safari) so controls never hide under browser chrome.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    const updateViewportHeight = () => {
      const vvHeight = window.visualViewport?.height;
      const visibleHeight =
        typeof vvHeight === 'number' && Number.isFinite(vvHeight) && vvHeight > 0
          ? Math.min(window.innerHeight, vvHeight)
          : window.innerHeight;
      if (visibleHeight > 0) {
        document.documentElement.style.setProperty('--app-height', `${Math.round(visibleHeight)}px`);
      }
    };

    updateViewportHeight();
    window.addEventListener('resize', updateViewportHeight);
    window.addEventListener('orientationchange', updateViewportHeight);
    window.visualViewport?.addEventListener('resize', updateViewportHeight);

    return () => {
      window.removeEventListener('resize', updateViewportHeight);
      window.removeEventListener('orientationchange', updateViewportHeight);
      window.visualViewport?.removeEventListener('resize', updateViewportHeight);
    };
  }, []);

  return (
    <LanguageProvider>
      <View className="flex-1 w-full bg-[#090D16]" style={webViewportStyle}>
        <View
          className="flex-1 w-full max-w-[480px] mx-auto border border-[#1E293B] bg-[#090D16]"
          style={webShellStyle}>
          <StatusBar style="light" />
          <Sentry.ErrorBoundary
            fallback={({ eventId, resetError }) => (
              <CrashFallback eventId={eventId} resetError={resetError} />
            )}>
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: '#090D16' },
              }}
            />
          </Sentry.ErrorBoundary>
        </View>
      </View>
    </LanguageProvider>
  );
}

export default Sentry.wrap(RootLayout);
