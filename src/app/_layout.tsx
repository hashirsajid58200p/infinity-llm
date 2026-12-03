import { useEffect } from 'react';
import { DarkTheme, Slot, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppProvider, useAppContext } from '@/context/AppContext';

SplashScreen.preventAutoHideAsync();

const InfinityNavTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: '#050507',
    card: '#0D0D10',
    text: '#F4F4F5',
    border: 'rgba(255,255,255,0.09)',
  },
};

function RootContent() {
  const { isReady } = useAppContext();

  useEffect(() => {
    if (isReady) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [isReady]);

  return (
    <ThemeProvider value={InfinityNavTheme}>
      <StatusBar style="light" />
      <Slot />
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <RootContent />
      </AppProvider>
    </SafeAreaProvider>
  );
}
