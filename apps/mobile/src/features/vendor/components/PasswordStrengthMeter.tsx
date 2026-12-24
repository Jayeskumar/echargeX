import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Text } from '@/components/ui';
import { useTheme } from '@/theme';

import { passwordStrength } from '../validation';

export function PasswordStrengthMeter({ password }: { password: string }) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const { score, labelKey } = passwordStrength(password);
  if (!password) return null;
  const color = score <= 1 ? t.colors.danger : score === 2 ? t.colors.warning : t.colors.success;
  const label = tr(`passwordStrength.${labelKey}`);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={tr('passwordStrength.a11y', { label })}
      accessibilityValue={{ min: 0, max: 4, now: score }}
      style={{ gap: t.spacing.xs }}
    >
      <View style={{ flexDirection: 'row', gap: t.spacing.xs }}>
        {[1, 2, 3, 4].map((i) => (
          <View
            key={i}
            style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= score ? color : t.colors.border }}
          />
        ))}
      </View>
      <Text variant="caption" color="textMuted">
        {tr('passwordStrength.label', { label })}
      </Text>
    </View>
  );
}
