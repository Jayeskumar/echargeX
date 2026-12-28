import React, { memo } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Icon, PressableScale } from '@/components/ui';
import { haptics } from '@/services/haptics';
import { useTheme } from '@/theme';

import { STAR_VALUES, type StarValue } from './reviewLogic';

export interface StarRatingInputProps {
  /** 0 = nothing picked yet. */
  value: number;
  onChange: (value: StarValue) => void;
  /** Glyph size (the touch target is never smaller than 44 × 44). */
  size?: number;
  testID?: string;
}

/**
 * Five large tappable stars (a radio group for screen readers: "4 stars, selected").
 * Press feedback is a small scale-down that is skipped when the OS asks to reduce motion.
 */
export const StarRatingInput = memo(function StarRatingInput({
  value,
  onChange,
  size = 40,
  testID,
}: StarRatingInputProps) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const target = Math.max(t.layout.minTouchTarget, size + t.spacing.sm);
  return (
    <View
      testID={testID}
      accessibilityRole="radiogroup"
      accessibilityLabel={tr('rateService.ratingLabel')}
      style={{ flexDirection: 'row', justifyContent: 'center', gap: t.spacing.xs }}
    >
      {STAR_VALUES.map((i) => {
        const on = value >= i;
        return (
          <PressableScale
            key={i}
            testID={testID ? `${testID}-${i}` : undefined}
            accessibilityRole="radio"
            accessibilityLabel={tr('rateService.stars', { count: i })}
            accessibilityState={{ checked: value === i }}
            scaleTo={0.86}
            onPress={() => {
              haptics.selection();
              onChange(i);
            }}
            containerStyle={{ minWidth: target, minHeight: target }}
            style={{ minWidth: target, minHeight: target, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon
              name={on ? 'star' : 'star-outline'}
              size={size}
              color={on ? t.colors.status.busy : t.colors.textSubtle}
            />
          </PressableScale>
        );
      })}
    </View>
  );
});
