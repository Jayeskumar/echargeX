import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type StepStatus = 'complete' | 'current' | 'upcoming' | 'error';

export interface StepItem {
  key: string;
  title: string;
  description?: string;
  /** Right-aligned meta (time, amount). */
  meta?: string;
  status: StepStatus;
  /** Override the status glyph. */
  icon?: IconName | string;
}

function useStepColors() {
  const t = useTheme();
  return (status: StepStatus) => {
    switch (status) {
      case 'complete':
        return { fill: t.colors.primary, fg: t.colors.onPrimary, line: t.colors.primary, icon: 'check' as const };
      case 'current':
        return { fill: t.colors.primarySoft, fg: t.colors.toneFg.brand, line: t.colors.border, icon: 'circle-medium' as const };
      case 'error':
        return { fill: t.colors.toneBg.danger, fg: t.colors.toneFg.danger, line: t.colors.border, icon: 'alert' as const };
      default:
        return { fill: t.colors.surfaceAlt, fg: t.colors.textSubtle, line: t.colors.border, icon: 'circle-small' as const };
    }
  };
}

/** Vertical timeline (booking / session / payout status history). */
export function Timeline({ steps, style, accessibilityLabel }: { steps: StepItem[]; style?: StyleProp<ViewStyle>; accessibilityLabel?: string }) {
  const t = useTheme();
  const colorsFor = useStepColors();
  return (
    <View style={style} accessibilityLabel={accessibilityLabel} accessibilityRole="list">
      {steps.map((s, i) => {
        const c = colorsFor(s.status);
        const last = i === steps.length - 1;
        return (
          <View
            key={s.key}
            style={{ flexDirection: 'row', gap: t.spacing.md }}
            accessible
            accessibilityLabel={[s.title, s.description, s.meta].filter(Boolean).join(', ')}
            accessibilityState={{ selected: s.status === 'current', disabled: s.status === 'upcoming' }}
          >
            <View style={{ alignItems: 'center', width: 28 }}>
              <View
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 14,
                  backgroundColor: c.fill,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: s.status === 'current' ? 2 : 0,
                  borderColor: t.colors.primary,
                }}
              >
                <Icon name={s.icon ?? c.icon} size={s.status === 'upcoming' ? 20 : 16} color={c.fg} />
              </View>
              {!last ? <View style={{ flex: 1, width: 2, minHeight: t.spacing.lg, backgroundColor: c.line, marginVertical: t.spacing.xxs }} /> : null}
            </View>
            <View style={{ flex: 1, paddingBottom: last ? 0 : t.spacing.lg, paddingTop: t.spacing.xxs, gap: t.spacing.xxs }}>
              <View style={{ flexDirection: 'row', gap: t.spacing.sm }}>
                <Text variant="bodyStrong" color={s.status === 'upcoming' ? 'textMuted' : s.status === 'error' ? 'danger' : 'text'} style={{ flex: 1 }}>
                  {s.title}
                </Text>
                {s.meta ? (
                  <Text variant="caption" color="textMuted" tabular>
                    {s.meta}
                  </Text>
                ) : null}
              </View>
              {s.description ? (
                <Text variant="caption" color="textMuted">
                  {s.description}
                </Text>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** Horizontal step indicator for multi-step flows (registration, checkout). */
export function Stepper({ steps, style, accessibilityLabel }: { steps: Pick<StepItem, 'key' | 'title' | 'status'>[]; style?: StyleProp<ViewStyle>; accessibilityLabel?: string }) {
  const t = useTheme();
  const colorsFor = useStepColors();
  const currentIndex = Math.max(0, steps.findIndex((s) => s.status === 'current'));
  return (
    <View
      style={[{ flexDirection: 'row', alignItems: 'flex-start' }, style]}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel ?? steps[currentIndex]?.title}
      accessibilityValue={{ min: 1, max: steps.length, now: currentIndex + 1 }}
    >
      {steps.map((s, i) => {
        const c = colorsFor(s.status);
        return (
          <View key={s.key} style={{ flex: 1, alignItems: 'center', gap: t.spacing.xs }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' }}>
              <View style={{ flex: 1, height: 2, backgroundColor: i === 0 ? 'transparent' : colorsFor(steps[i - 1]?.status ?? 'upcoming').line }} />
              <View
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 13,
                  backgroundColor: c.fill,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: s.status === 'current' ? 2 : 0,
                  borderColor: t.colors.primary,
                }}
              >
                {s.status === 'complete' || s.status === 'error' ? (
                  <Icon name={c.icon} size={15} color={c.fg} />
                ) : (
                  <Text variant="captionStrong" color={c.fg} tabular>
                    {i + 1}
                  </Text>
                )}
              </View>
              <View style={{ flex: 1, height: 2, backgroundColor: i === steps.length - 1 ? 'transparent' : c.line }} />
            </View>
            <Text variant="caption" color={s.status === 'upcoming' ? 'textMuted' : 'text'} align="center" numberOfLines={2} style={{ paddingHorizontal: t.spacing.xxs }}>
              {s.title}
            </Text>
          </View>
        );
      })}
    </View>
  );
}
