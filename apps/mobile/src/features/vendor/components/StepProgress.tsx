import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Icon, Text } from '@/components/ui';
import { useTheme } from '@/theme';

/** Horizontal wizard progress indicator: numbered dots + connecting bars + current step title. */
export function StepProgress({ steps, current }: { steps: string[]; current: number }) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={tr('register.progressA11y', { current: current + 1, total: steps.length, title: steps[current] })}
      accessibilityValue={{ min: 1, max: steps.length, now: current + 1 }}
      style={{ gap: t.spacing.sm }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {steps.map((_, i) => {
          const done = i < current;
          const active = i === current;
          return (
            <React.Fragment key={i}>
              {i > 0 ? (
                <View style={{ flex: 1, height: 2, backgroundColor: i <= current ? t.colors.primary : t.colors.border }} />
              ) : null}
              <View
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 14,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: done || active ? t.colors.primary : t.colors.surfaceAlt,
                  borderWidth: active ? 0 : 1,
                  borderColor: done ? t.colors.primary : t.colors.border,
                }}
              >
                {done ? (
                  <Icon name="check" size={16} color="onPrimary" />
                ) : (
                  <Text variant="label" color={active ? 'onPrimary' : 'textMuted'}>
                    {i + 1}
                  </Text>
                )}
              </View>
            </React.Fragment>
          );
        })}
      </View>
      <Text variant="overline" color="textMuted">
        {tr('register.stepOf', { current: current + 1, total: steps.length })} · {steps[current]}
      </Text>
    </View>
  );
}
