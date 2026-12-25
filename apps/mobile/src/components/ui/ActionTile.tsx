import type { PartnerCategory } from '@echargex/shared';
import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { haptics } from '@/services/haptics';
import { useTheme } from '@/theme';
import type { CategoryColor } from '@/theme/tokens';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { PressableScale } from './usePressScale';

export interface ActionTileProps {
  icon: IconName | string;
  label: string;
  onPress: () => void;
  /** Accent from a partner category (`colors.category[cat]`) … */
  category?: PartnerCategory;
  /** … or an explicit accent set. Default: brand. */
  accent?: CategoryColor;
  /** Small corner badge ("New", "2"). */
  badge?: string;
  /** `md` = 56dp icon well (4-up grids), `lg` = 64dp (3-up). */
  size?: 'md' | 'lg';
  disabled?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Icon + label tile for service grids (charging, swap, service, roadside …). Touch target ≥ 56dp. */
export const ActionTile = React.memo(function ActionTile({
  icon,
  label,
  onPress,
  category,
  accent,
  badge,
  size = 'md',
  disabled,
  accessibilityHint,
  style,
  testID,
}: ActionTileProps) {
  const t = useTheme();
  const colors = accent ?? (category ? t.colors.category[category] : { accent: t.colors.primary, soft: t.colors.primarySoft, onSoft: t.colors.toneFg.brand });
  const well = size === 'lg' ? 64 : 56;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${badge}` : label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      testID={testID}
      containerStyle={[{ flex: 1, minWidth: t.layout.minTouchTarget }, style]}
      style={{ alignItems: 'center', gap: t.spacing.sm, paddingVertical: t.spacing.xs }}
    >
      <View
        style={{
          width: well,
          height: well,
          borderRadius: t.radii.xl,
          backgroundColor: colors.soft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name={icon} size={size === 'lg' ? 30 : 26} color={colors.onSoft} />
        {badge ? (
          <View
            style={{
              position: 'absolute',
              top: -4,
              right: -6,
              minWidth: 20,
              paddingHorizontal: 5,
              paddingVertical: 1,
              borderRadius: t.radii.pill,
              backgroundColor: t.colors.danger,
              borderWidth: 2,
              borderColor: t.colors.background,
              alignItems: 'center',
            }}
          >
            <Text variant="overline" color="onGradient" style={{ textTransform: 'none', letterSpacing: 0 }} numberOfLines={1}>
              {badge}
            </Text>
          </View>
        ) : null}
      </View>
      <Text variant="captionStrong" align="center" numberOfLines={2}>
        {label}
      </Text>
    </PressableScale>
  );
});

/** Lays out children (ActionTile / StatTile) in fixed columns with theme gaps. */
export function ActionGrid({ children, columns = 4, style }: { children: React.ReactNode; columns?: number; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const items = React.Children.toArray(children);
  const rows: React.ReactNode[][] = [];
  for (let i = 0; i < items.length; i += columns) rows.push(items.slice(i, i + columns));
  return (
    <View style={[{ gap: t.layout.gridGap }, style]}>
      {rows.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row', gap: t.layout.gridGap, alignItems: 'flex-start' }}>
          {row}
          {Array.from({ length: columns - row.length }).map((_, i) => (
            <View key={`pad-${i}`} style={{ flex: 1 }} />
          ))}
        </View>
      ))}
    </View>
  );
}
