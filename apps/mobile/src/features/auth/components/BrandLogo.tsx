import { Image } from 'expo-image';
import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { images } from '@/assets/images';
import { Text } from '@/components/ui';
import { useTheme } from '@/theme';

/** Logo mark + "eChargeX" wordmark rendered as text (crisp at any size, follows the theme). */
export function BrandLogo({ size = 36, style }: { size?: number; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="eChargeX"
      style={[{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }, style]}
    >
      <Image
        source={images.logoMark}
        style={{ width: size, height: size, borderRadius: t.radii.md }}
        contentFit="contain"
        accessibilityIgnoresInvertColors
      />
      <Text variant={size >= 40 ? 'h2' : 'h3'} weight="800">
        eCharge
        <Text variant={size >= 40 ? 'h2' : 'h3'} weight="800" color="primary">
          X
        </Text>
      </Text>
    </View>
  );
}
