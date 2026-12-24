import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Icon, Text } from '@/components/ui';
import { useTheme } from '@/theme';

import { PASSWORD_RULES, PASSWORD_STRENGTH_LABELS, passwordStrength } from '../schemas';

/** 4-segment strength bar + live checklist of the password policy rules. */
export function PasswordStrengthMeter({ password }: { password: string }) {
  const t = useTheme();
  const { t: tr } = useTranslation('auth');
  const strength = passwordStrength(password);
  const colors = [t.colors.border, t.colors.danger, t.colors.status.busy, t.colors.info, t.colors.status.available];
  const fill = colors[strength];
  const label = tr(`password.strength.${PASSWORD_STRENGTH_LABELS[strength]}`);

  return (
    <View style={{ gap: t.spacing.sm }} testID="password-strength">
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={tr('password.strengthLabel')}
        accessibilityValue={{ min: 0, max: 4, now: strength, text: label }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }}
      >
        <View style={{ flex: 1, flexDirection: 'row', gap: t.spacing.xs }}>
          {[1, 2, 3, 4].map((i) => (
            <View
              key={i}
              style={{ flex: 1, height: t.spacing.xs, borderRadius: t.radii.pill, backgroundColor: i <= strength ? fill : t.colors.border }}
            />
          ))}
        </View>
        {strength > 0 ? (
          <Text variant="captionStrong" color={fill} style={{ minWidth: 56, textAlign: 'right' }}>
            {label}
          </Text>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: t.spacing.md, rowGap: t.spacing.xxs }}>
        {PASSWORD_RULES.map((rule) => {
          const met = rule.test(password);
          return (
            <View
              key={rule.id}
              accessible
              accessibilityLabel={`${tr(`password.rules.${rule.id}`)}, ${met ? tr('password.ruleMet') : tr('password.ruleUnmet')}`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.xxs }}
            >
              <Icon name={met ? 'check-circle' : 'circle-outline'} size={14} color={met ? 'success' : 'textSubtle'} />
              <Text variant="caption" color={met ? 'success' : 'textMuted'}>
                {tr(`password.rules.${rule.id}`)}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}
