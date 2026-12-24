import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Badge, Text } from '@/components/ui';
import { env, isDemoMode } from '@/config/env';
import { useTheme } from '@/theme';

export function VersionFooter() {
  const t = useTheme();
  const { t: tr } = useTranslation('account');
  return (
    <View style={{ alignItems: 'center', gap: t.spacing.xs, paddingVertical: t.spacing.md }}>
      {isDemoMode ? <Badge label={tr('demoBadge')} tone="info" icon="flask-outline" size="sm" style={{ alignSelf: 'center' }} /> : null}
      <Text variant="caption" color="textSubtle" align="center">
        {tr('versionLine', { version: env.appVersion, variant: env.variant })}
      </Text>
    </View>
  );
}
