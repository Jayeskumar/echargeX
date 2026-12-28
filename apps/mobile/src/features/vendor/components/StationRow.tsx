import { summarizeAvailability, type Station } from '@echargex/shared';
import { Image } from 'expo-image';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { resolvePhoto } from '@/assets/images';
import { Badge, Card, Icon, StatusDot, Text } from '@/components/ui';
import { useEnumLabels } from '@/i18n/enums';
import { useTheme } from '@/theme';
import { formatRating } from '@/utils/format';

export const StationRow = React.memo(function StationRow({ station, onPress }: { station: Station; onPress: (id: string) => void }) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const enums = useEnumLabels();
  const avail = summarizeAvailability(station.connectors);
  const availLabel = enums.stationAvailability(avail.status);
  const photo = station.photos[0];
  const published = station.isPublished;
  const a11y = [
    station.name,
    published ? tr('stations.published') : tr('stations.draft'),
    tr('stations.availableOf', { available: avail.available, total: avail.total }),
    station.rating.count > 0 ? tr('stations.ratingA11y', { rating: formatRating(station.rating.average), count: station.rating.count }) : '',
  ]
    .filter(Boolean)
    .join('. ');

  return (
    <Card padding="md" onPress={() => onPress(station.id)} accessibilityLabel={a11y} accessibilityHint={tr('stations.rowHint')} testID={`station-row-${station.id}`}>
      <View style={{ flexDirection: 'row', gap: t.spacing.md }}>
        <View style={{ width: 72, height: 72, borderRadius: t.radii.md, overflow: 'hidden', backgroundColor: t.colors.surfaceAlt }}>
          {photo ? (
            <Image source={resolvePhoto(photo)} style={{ width: 72, height: 72 }} contentFit="cover" cachePolicy="memory-disk" transition={150} />
          ) : (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="ev-station" size={28} color="textSubtle" />
            </View>
          )}
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: t.spacing.sm }}>
            <Text variant="bodyStrong" numberOfLines={2} style={{ flex: 1 }}>
              {station.name}
            </Text>
            <Badge
              size="sm"
              label={published ? tr('stations.published') : tr('stations.draft')}
              tone={published ? 'success' : 'neutral'}
              icon={published ? 'earth' : 'pencil-outline'}
            />
          </View>
          <Text variant="caption" color="textMuted" numberOfLines={1}>
            {[station.address.city, station.address.state].filter(Boolean).join(', ')}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: t.spacing.md, rowGap: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <StatusDot status={avail.status} />
              <Text variant="captionStrong">
                {avail.total > 0 ? tr('stations.availableShort', { available: avail.available, total: avail.total }) : availLabel}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Icon name="power-plug-outline" size={14} color="textMuted" />
              <Text variant="caption" color="textMuted">
                {tr('stations.connectors', { count: station.connectors.length })}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Icon name="star" size={14} color={t.colors.status.busy} />
              <Text variant="caption" color="textMuted">
                {station.rating.count > 0 ? `${formatRating(station.rating.average)} (${station.rating.count})` : tr('stations.noRatings')}
              </Text>
            </View>
          </View>
        </View>
      </View>
    </Card>
  );
});
