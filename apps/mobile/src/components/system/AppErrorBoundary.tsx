import type { ErrorBoundaryProps } from 'expo-router';
import React, { useEffect } from 'react';
import { View } from 'react-native';

import { Button, Text } from '@/components/ui';
import { logger } from '@/services/logger';
import { useTheme } from '@/theme';

/** Route-level error boundary (exported as `ErrorBoundary` from layouts). */
export function AppErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const t = useTheme();
  useEffect(() => {
    logger.error('crash', error.message, { stack: error.stack });
  }, [error]);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: t.spacing.xxl, gap: t.spacing.md, backgroundColor: t.colors.background }}>
      <Text variant="h2" align="center">
        Something went wrong
      </Text>
      <Text variant="callout" color="textMuted" align="center">
        An unexpected error occurred. Our team has been notified. You can try again.
      </Text>
      {__DEV__ ? (
        <Text variant="mono" color="danger" align="center">
          {error.message}
        </Text>
      ) : null}
      <Button title="Try again" onPress={retry} />
    </View>
  );
}
