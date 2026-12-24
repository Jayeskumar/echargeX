import type { StationSearchResult } from '@echargex/shared';
import { Image } from 'expo-image';
import React, { memo, useCallback, useMemo } from 'react';
import { Pressable, StyleSheet, View, type AccessibilityActionEvent, type StyleProp, type ViewStyle } from 'react-native';
import { useTranslation } from 'react-i18next';

import { resolvePhoto } from '@/assets/images';
import { Icon, IconButton, Text } from '@/components/ui';
import { useTheme, useThemedStyles, type Theme } from '@/theme';
import { formatDistance, formatPower, formatPricePerKwh, formatRating, type DistanceUnit } from '@/utils/format';

import { AvailabilityPill } from './AvailabilityPill';

export interface StationCardProps {
  station: StationSearchResult;
  onPress: (station: StationSearchResult) => void;
  /** Vendor brand colour (hex) for the operator dot. */
  brandColor?: string;
  distanceUnit?: DistanceUnit;
  /** Optional trailing favourite toggle (e.g. on the Saved tab). */
  favorite?: { isFavorite: boolean; onToggle: (station: StationSearchResult) => void };
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export const STATION_CARD_THUMB = 76;

/**
 * Compact station summary row used by the list view, search results and favourites.
 * Memoised: re-renders only when the station object, colour, unit or favourite state change.
 */
export const StationCard = memo(function StationCard({
  station,
  onPress,
  brandColor,
  distanceUnit = 'km',
  favorite,
  style,
  testID,
}: StationCardProps) {
  const t = useTheme();
  const styles = useThemedStyles(makeStyles);
  const { t: tr } = useTranslation('driver');

  const distance = station.distanceKm > 0 ? formatDistance(station.distanceKm, distanceUnit) : null;
  const power = formatPower(station.maxPowerKw);
  const price = formatPricePerKwh(station.minPricePerKwh, station.currency ?? undefined);
  const openLabel = station.openingHours.twentyFourSeven ? tr('card.open247') : station.isOpenNow ? tr('card.open') : tr('card.closed');
  const photo = station.photos[0];

  const a11yLabel = useMemo(
    () =>
      tr('card.a11y', {
        name: station.name,
        vendor: station.vendorName,
        distance: distance ?? '–',
        availability:
          station.availability.total > 0
            ? tr('card.available', { available: station.availability.available, total: station.availability.total })
            : tr('card.noConnectors'),
        power,
        price,
        rating:
          station.rating.count > 0
            ? tr('card.a11yRating', { rating: formatRating(station.rating.average), count: station.rating.count })
            : tr('card.a11yNoRating'),
        open: openLabel,
      }),
    [tr, station, distance, power, price, openLabel],
  );

  const handlePress = useCallback(() => onPress(station), [onPress, station]);
  const toggleFavorite = favorite?.onToggle;
  const handleToggle = useCallback(() => toggleFavorite?.(station), [toggleFavorite, station]);
  const favLabel = favorite?.isFavorite ? tr('card.unfavorite') : tr('card.favorite');

  const onAccessibilityAction = useCallback(
    (e: AccessibilityActionEvent) => {
      if (e.nativeEvent.actionName === 'activate') handlePress();
      else if (e.nativeEvent.actionName === 'toggleFavorite') handleToggle();
    },
    [handlePress, handleToggle],
  );

  return (
    <Pressable
      testID={testID}
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      accessibilityHint={tr('card.a11yHint')}
      accessibilityActions={favorite ? [{ name: 'activate' }, { name: 'toggleFavorite', label: favLabel }] : undefined}
      onAccessibilityAction={favorite ? onAccessibilityAction : undefined}
      style={({ pressed }) => [styles.card, pressed ? styles.pressed : null, style]}
    >
      {photo ? (
        <Image
          source={resolvePhoto(photo)}
          style={styles.thumb}
          contentFit="cover"
          cachePolicy="memory-disk"
          recyclingKey={station.id}
          transition={150}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <View style={[styles.thumb, styles.thumbPlaceholder]}>
          <Icon name="ev-station" size={30} color="primary" />
        </View>
      )}

      <View style={styles.body}>
        <View style={styles.titleRow}>
          <Text variant="bodyStrong" numberOfLines={1} style={styles.flex}>
            {station.name}
          </Text>
          {distance ? (
            <Text variant="captionStrong" color="textMuted" tabular>
              {distance}
            </Text>
          ) : null}
        </View>

        <View style={styles.vendorRow}>
          <View style={[styles.brandDot, { backgroundColor: brandColor ?? t.colors.neutral }]} />
          <Text variant="caption" color="textMuted" numberOfLines={1} style={styles.flexShrink}>
            {station.vendorName}
          </Text>
          {station.isVerified ? <Icon name="check-decagram" size={14} color="info" /> : null}
        </View>

        <View style={styles.metaRow}>
          <AvailabilityPill availability={station.availability} />
          <Meta icon="lightning-bolt" label={power} />
          <Meta icon="cash" label={price} />
        </View>

        <View style={styles.metaRow}>
          <View style={styles.inline}>
            <Icon name={station.rating.count > 0 ? 'star' : 'star-outline'} size={14} color={t.colors.status.busy} />
            <Text variant="caption" color="textMuted" tabular>
              {station.rating.count > 0 ? `${formatRating(station.rating.average)} (${station.rating.count})` : tr('card.noRating')}
            </Text>
          </View>
          <Text variant="caption" color="textSubtle">
            ·
          </Text>
          <Text variant="captionStrong" color={station.isOpenNow ? 'success' : 'danger'}>
            {openLabel}
          </Text>
        </View>
      </View>

      {favorite ? (
        <IconButton
          icon={favorite.isFavorite ? 'heart' : 'heart-outline'}
          color={favorite.isFavorite ? t.colors.danger : t.colors.textMuted}
          accessibilityLabel={favLabel}
          onPress={handleToggle}
          size={22}
          style={styles.favorite}
        />
      ) : null}
    </Pressable>
  );
});

function Meta({ icon, label }: { icon: string; label: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
      <Icon name={icon} size={14} color="textMuted" />
      <Text variant="caption" color="textMuted" tabular numberOfLines={1}>
        {label}
      </Text>
      <View style={{ width: t.spacing.xxs }} />
    </View>
  );
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      gap: t.spacing.md,
      padding: t.spacing.md,
      backgroundColor: t.colors.surface,
      borderRadius: t.radii.lg,
      borderWidth: 1,
      borderColor: t.colors.border,
      ...t.elevation(t.isDark ? 0 : 1),
    },
    pressed: { opacity: 0.92, transform: [{ scale: 0.995 }] },
    thumb: { width: STATION_CARD_THUMB, height: STATION_CARD_THUMB, borderRadius: t.radii.md, backgroundColor: t.colors.surfaceAlt },
    thumbPlaceholder: { alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.primarySoft },
    body: { flex: 1, gap: t.spacing.xs },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm },
    vendorRow: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs + 2 },
    brandDot: { width: 8, height: 8, borderRadius: 4 },
    metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: t.spacing.sm },
    inline: { flexDirection: 'row', alignItems: 'center', gap: 3 },
    flex: { flex: 1 },
    flexShrink: { flexShrink: 1 },
    favorite: { alignSelf: 'center', marginRight: -t.spacing.sm },
  });
