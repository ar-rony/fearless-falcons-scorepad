import { DarkTheme, DefaultTheme, ThemeProvider, Stack } from 'expo-router';
import { useEffect } from 'react';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import * as SplashScreen from 'expo-splash-screen';
import { Colors } from '@/constants/theme';
import {
  ThemeModeProvider,
  useEffectiveScheme,
} from '@/hooks/use-theme-mode';
import { startSyncLoop } from '@/services/sync';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <ThemeModeProvider>
      <RootNavigator />
    </ThemeModeProvider>
  );
}

function RootNavigator() {
  const scheme = useEffectiveScheme();
  const colors = Colors[scheme];

  useEffect(() => {
    startSyncLoop();
    void SplashScreen.hideAsync().catch(() => undefined);
  }, []);

  return (
    <ThemeProvider
      value={scheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AnimatedSplashOverlay />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: 'slide_from_right',
        }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="match/new" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="match/[id]" options={{ animation: 'fade' }} />
      </Stack>
    </ThemeProvider>
  );
}
