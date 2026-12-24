import '@/i18n';

import { DarkTheme, DefaultTheme, Stack, ThemeProvider as NavigationThemeProvider, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AppErrorBoundary } from '@/components/system/AppErrorBoundary';
import { OfflineNotice } from '@/components/system/OfflineNotice';
import { ToastHost } from '@/components/ui';
import { AppProviders } from '@/providers/AppProviders';
import { useLocationStore } from '@/stores/location';
import { usePreferencesStore } from '@/stores/preferences';
import { useSessionStore } from '@/stores/session';
import { useTheme } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

export function ErrorBoundary(props: ErrorBoundaryProps) {
  return <AppErrorBoundary {...props} />;
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AppProviders>
        <RootNavigator />
      </AppProviders>
    </GestureHandlerRootView>
  );
}

function RootNavigator() {
  const t = useTheme();
  const prefsHydrated = usePreferencesStore((s) => s.hydrated);
  const sessionHydrated = useSessionStore((s) => s.hydrated);
  const ready = prefsHydrated && sessionHydrated;

  useEffect(() => {
    if (ready) {
      SplashScreen.hideAsync().catch(() => undefined);
      // Warm up location silently if permission was granted previously (never prompts here).
      useLocationStore.getState().refresh().catch(() => undefined);
    }
  }, [ready]);

  const navTheme = useMemo(() => {
    const base = t.isDark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: t.colors.primary,
        background: t.colors.background,
        card: t.colors.surface,
        text: t.colors.text,
        border: t.colors.border,
        notification: t.colors.danger,
      },
    };
  }, [t]);

  if (!ready) return <View style={{ flex: 1, backgroundColor: '#0A1628' }} />;

  return (
    <NavigationThemeProvider value={navTheme}>
      <StatusBar style={t.isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: t.colors.surface },
          headerTintColor: t.colors.text,
          headerTitleStyle: { fontWeight: '700' },
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: t.colors.background },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(driver)" options={{ headerShown: false }} />
        <Stack.Screen name="vendor" options={{ headerShown: false }} />
        <Stack.Screen name="admin" options={{ headerShown: false }} />
        <Stack.Screen name="filters" options={{ presentation: 'modal' }} />
        <Stack.Screen name="station/[id]/review" options={{ presentation: 'modal' }} />
        <Stack.Screen name="station/[id]/report" options={{ presentation: 'modal' }} />
      </Stack>
      <OfflineNotice />
      <ToastHost />
    </NavigationThemeProvider>
  );
}
