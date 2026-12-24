import { router, Stack } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { IconButton } from '@/components/ui';
import { useTheme } from '@/theme';

/**
 * Auth stack (sign-in, sign-up, forgot-password). Headers are minimal and blend with the screen.
 * The first auth screen pushed on top of the app shows a close (✕) button; deeper screens show a back arrow.
 */
export default function AuthLayout() {
  const t = useTheme();
  const { t: tr } = useTranslation('common');
  return (
    <Stack
      screenOptions={{
        headerShown: true,
        title: '',
        headerStyle: { backgroundColor: t.colors.background },
        headerTintColor: t.colors.text,
        headerShadowVisible: false,
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: t.colors.background },
        headerLeft: ({ canGoBack }) =>
          canGoBack || router.canGoBack() ? (
            <IconButton
              icon={canGoBack ? 'arrow-left' : 'close'}
              accessibilityLabel={canGoBack ? tr('actions.back') : tr('actions.close')}
              onPress={() => router.back()}
              style={{ marginLeft: -t.spacing.sm }}
            />
          ) : null,
      }}
    />
  );
}
