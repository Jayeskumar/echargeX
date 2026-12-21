import React from 'react';
import { Pressable, View } from 'react-native';

import { haptics } from '@/services/haptics';
import { useTheme } from '@/theme';

import { Icon } from './Icon';

export interface RatingStarsProps {
  value: number;
  size?: number;
  /** When provided the stars become an input. */
  onChange?: (value: 1 | 2 | 3 | 4 | 5) => void;
}

export function RatingStars({ value, size = 16, onChange }: RatingStarsProps) {
  const t = useTheme();
  const star = (i: number) => {
    const name = value >= i ? 'star' : value >= i - 0.5 ? 'star-half-full' : 'star-outline';
    const icon = <Icon name={name} size={size} color={value >= i - 0.5 ? t.colors.status.busy : t.colors.textSubtle} />;
    if (!onChange) return <View key={i}>{icon}</View>;
    return (
      <Pressable
        key={i}
        accessibilityRole="button"
        accessibilityLabel={`${i} star${i > 1 ? 's' : ''}`}
        accessibilityState={{ selected: value === i }}
        hitSlop={6}
        onPress={() => {
          haptics.selection();
          onChange(i as 1 | 2 | 3 | 4 | 5);
        }}
        style={{ padding: 4 }}
      >
        {icon}
      </Pressable>
    );
  };
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'center', gap: onChange ? 0 : 1 }}
      accessible={!onChange}
      accessibilityLabel={!onChange ? `Rated ${value.toFixed(1)} out of 5` : undefined}
    >
      {[1, 2, 3, 4, 5].map(star)}
    </View>
  );
}
