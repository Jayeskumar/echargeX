import React from 'react';
import { View } from 'react-native';

import { Card, Icon, Text } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Tone } from '@/theme/tokens';

export interface KpiTileProps {
  label: string;
  value: string;
  icon: string;
  tone?: Tone;
  caption?: string;
  onPress?: () => void;
  testID?: string;
}

/** Stat tile: one headline number with a label (text inks only; the icon carries the tone). */
export const KpiTile = React.memo(function KpiTile({ label, value, icon, tone = 'neutral', caption, onPress, testID }: KpiTileProps) {
  const t = useTheme();
  return (
    <Card
      padding="md"
      onPress={onPress}
      testID={testID}
      accessibilityLabel={`${label}: ${value}${caption ? `. ${caption}` : ''}`}
      style={{ flexBasis: '46%', flexGrow: 1, gap: t.spacing.sm }}
    >
      <View
        accessible={!onPress}
        accessibilityLabel={`${label}: ${value}${caption ? `. ${caption}` : ''}`}
        style={{ gap: t.spacing.sm }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View
            style={{
              width: 32,
              height: 32,
              borderRadius: t.radii.sm,
              backgroundColor: t.colors.toneBg[tone],
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name={icon} size={18} color={t.colors.toneFg[tone]} />
          </View>
          {onPress ? <Icon name="chevron-right" size={18} color="textSubtle" /> : null}
        </View>
        <Text variant="h2" tabular numberOfLines={1} adjustsFontSizeToFit>
          {value}
        </Text>
        <View>
          <Text variant="captionStrong" color="textMuted" numberOfLines={2}>
            {label}
          </Text>
          {caption ? (
            <Text variant="caption" color="textSubtle" numberOfLines={1}>
              {caption}
            </Text>
          ) : null}
        </View>
      </View>
    </Card>
  );
});
