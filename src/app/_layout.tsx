import '../global.css';

import { useEffect } from 'react';
import { Platform, View, type ViewStyle } from 'react-native';
import { Stack, useNavigationContainerRef } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Sentry from '@sentry/react-native';

import { CrashFallback } from '@/components/chart-duel/crash-fallback';
import { LanguageProvider } from '@/i18n';
import { initMonitoring, registerNavigationContainer } from '../../services/monitoring';

initMonitoring();

const webViewportStyle: ViewStyle | undefined =
  Platform.OS === 'web'
    ? ({
        minHeight: '100vh',
      } as unknown as ViewStyle)
    : undefined;

const webShellStyle: ViewStyle | undefined =
  Platform.OS === 'web'
    ? ({
        maxWidth: 480,
        width: '100%',
        minHeight: '100vh',
        marginTop: 0,
        marginBottom: 0,
        marginLeft: 'auto',
        marginRight: 'auto',
      } as unknown as ViewStyle)
    : undefined;

function RootLayout() {
  const navigationRef = useNavigationContainerRef();

  useEffect(() => {
    return registerNavigationContainer(navigationRef);
  }, [navigationRef]);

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
