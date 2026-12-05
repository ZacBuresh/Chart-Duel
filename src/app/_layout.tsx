import '../global.css';

import { useEffect } from 'react';
import { Platform, View, type ViewStyle } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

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

export default function RootLayout() {
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.title = 'Chart Duel — The Daily Spotify Popularity Battle';
    }
  }, []);

  return (
    <View className="flex-1 w-full bg-[#090D16]" style={webViewportStyle}>
      <View
        className="flex-1 w-full max-w-[480px] mx-auto border border-[#1E293B] bg-[#090D16]"
        style={webShellStyle}>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: '#090D16' },
          }}
        />
      </View>
    </View>
  );
}
