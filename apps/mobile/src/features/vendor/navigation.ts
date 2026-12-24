import { router, type Href } from 'expo-router';
import { useMemo } from 'react';

import { useTheme } from '@/theme';

/** Shared native-stack options for the vendor portal & admin console (matches the root stack). */
export function usePortalStackOptions() {
  const t = useTheme();
  return useMemo(
    () => ({
      headerStyle: { backgroundColor: t.colors.surface },
      headerTintColor: t.colors.text,
      headerTitleStyle: { fontWeight: '700' as const },
      headerShadowVisible: false,
      headerBackButtonDisplayMode: 'minimal' as const,
      contentStyle: { backgroundColor: t.colors.background },
    }),
    [t],
  );
}

/** Go back when possible, otherwise replace with a sensible fallback (deep links have no history). */
export function goBackOr(fallback: Href): void {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
