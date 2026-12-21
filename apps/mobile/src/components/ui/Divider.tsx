import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';
import type { SpacingToken } from '@/theme/tokens';

export function Divider({ spacing = 'none', inset = 0, style }: { spacing?: SpacingToken; inset?: number; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return (
    <View
      style={[
        { height: StyleSheet.hairlineWidth, backgroundColor: t.colors.border, marginVertical: t.spacing[spacing], marginLeft: inset },
        style,
      ]}
    />
  );
}
