import React from 'react';
import { Animated, View } from 'react-native';

import { useTheme } from '@/theme';

export interface PaginationDotsProps {
  count: number;
  /** Current page (used when `scrollX` is not provided or motion is reduced). */
  index: number;
  /** Horizontal scroll offset of the pager, for smooth interpolation while swiping. */
  scrollX?: Animated.Value;
  pageWidth: number;
  reduceMotion?: boolean;
  label: string;
}

const DOT = 8;
const ACTIVE = 24;

/** Pager indicator: the active dot stretches into a pill and interpolates while swiping. */
export function PaginationDots({ count, index, scrollX, pageWidth, reduceMotion, label }: PaginationDotsProps) {
  const t = useTheme();
  const animated = !!scrollX && !reduceMotion && pageWidth > 0;
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 1, max: count, now: index + 1 }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs + t.spacing.xxs }}
      testID="onboarding-dots"
    >
      {Array.from({ length: count }, (_, i) => {
        if (!animated) {
          const active = i === index;
          return (
            <View
              key={i}
              style={{
                width: active ? ACTIVE : DOT,
                height: DOT,
                borderRadius: DOT / 2,
                backgroundColor: active ? t.colors.primary : t.colors.borderStrong,
              }}
            />
          );
        }
        const inputRange = [(i - 1) * pageWidth, i * pageWidth, (i + 1) * pageWidth];
        const width = scrollX.interpolate({ inputRange, outputRange: [DOT, ACTIVE, DOT], extrapolate: 'clamp' });
        const opacity = scrollX.interpolate({ inputRange, outputRange: [0.35, 1, 0.35], extrapolate: 'clamp' });
        return (
          <Animated.View
            key={i}
            style={{ width, height: DOT, borderRadius: DOT / 2, backgroundColor: t.colors.primary, opacity }}
          />
        );
      })}
    </View>
  );
}
