import { Image } from 'expo-image';
import React from 'react';
import { View } from 'react-native';

import { useTheme } from '@/theme';
import { initials } from '@/utils/format';

import { Text } from './Text';

export function Avatar({ name, uri, size = 48, color }: { name: string; uri?: string; size?: number; color?: string }) {
  const t = useTheme();
  if (uri) {
    return <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2 }} accessibilityLabel={name} />;
  }
  return (
    <View
      accessible
      accessibilityLabel={name}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color ?? t.colors.secondarySoft,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text variant={size >= 56 ? 'h3' : 'bodyStrong'} color={color ? '#FFFFFF' : t.colors.toneFg.info}>
        {initials(name) || '?'}
      </Text>
    </View>
  );
}
