import React from 'react';
import { ActivityIndicator, View } from 'react-native';

import { useTheme } from '@/theme';

import { Text } from './Text';

export function LoadingState({ message }: { message?: string }) {
  const t = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: t.spacing.md, padding: t.spacing.xxl }}>
      <ActivityIndicator size="large" color={t.colors.primary} accessibilityLabel={message ?? 'Loading'} />
      {message ? (
        <Text variant="callout" color="textMuted">
          {message}
        </Text>
      ) : null}
    </View>
  );
}
