import { PARTNER_CATEGORY_META, type PartnerService } from '@echargex/shared';
import { Image } from 'expo-image';
import type { TFunction } from 'i18next';
import React, { memo } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Icon, Text } from '@/components/ui';
import { formatMoneyMinor } from '@/features/wallet/money';
import { useTheme } from '@/theme';
import { formatDistance, formatRating } from '@/utils/format';

export function formatDuration(minutes: number | undefined, tr: TFunction<'driver'>): string | null {
  if (!minutes || minutes <= 0) return null;
  if (minutes < 60) return tr('services.durationMin', { count: minutes });
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? tr('services.durationHm', { h, m }) : tr('services.durationH', { count: h });
}

/** Partner brand tile (photo or brand-coloured category glyph). */
export function ServiceThumb({ service, size }: { service: Pick<PartnerService, 'photoUrl' | 'vendorBrandColor' | 'category'>; size: number }) {
  const t = useTheme();
  const icon = PARTNER_CATEGORY_META[service.category].icon;
  if (service.photoUrl) {
    return <Image source={{ uri: service.photoUrl }} style={{ width: size, height: size, borderRadius: t.radii.md }} contentFit="cover" cachePolicy="memory-disk" accessibilityIgnoresInvertColors />;
  }
  return (
    <View style={{ width: size, height: size, borderRadius: t.radii.md, backgroundColor: service.vendorBrandColor || t.colors.secondary, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={size * 0.48} color="onGradient" />
    </View>
  );
}

export interface ServiceCardProps {
  service: PartnerService;
  onPress: (service: PartnerService) => void;
  /** Compact vertical card for carousels. */
  compact?: boolean;
  testID?: string;
}

/** Marketplace row/card: partner, title, price, duration, rating, distance or area. */
export const ServiceCard = memo(function ServiceCard({ service, onPress, compact, testID }: ServiceCardProps) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const price = formatMoneyMinor(service.priceMinor, service.currency);
  const duration = formatDuration(service.durationMinutes, tr);
  const where = typeof service.distanceKm === 'number' ? formatDistance(service.distanceKm) : service.serviceArea;
  const rating = service.rating.count > 0 ? `${formatRating(service.rating.average)} (${service.rating.count})` : tr('services.new');
  const a11y = tr('services.cardA11y', { title: service.title, vendor: service.vendorName, price, rating, where });

  if (compact) {
    return (
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={a11y}
        onPress={() => onPress(service)}
        style={({ pressed }) => ({
          width: 220,
          padding: t.spacing.md,
          gap: t.spacing.sm,
          borderRadius: t.radii.lg,
          backgroundColor: t.colors.surface,
          borderWidth: 1,
          borderColor: t.colors.border,
          opacity: pressed ? 0.9 : 1,
        })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }}>
          <ServiceThumb service={service} size={40} />
          <Text variant="captionStrong" color="textMuted" numberOfLines={1} style={{ flex: 1 }}>
            {service.vendorName}
          </Text>
        </View>
        <Text variant="title" numberOfLines={2}>
          {service.title}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.spacing.sm }}>
          <Text variant="bodyStrong" tabular>
            {price}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <Icon name="star" size={14} color="warning" />
            <Text variant="caption" color="textMuted">
              {rating}
            </Text>
          </View>
        </View>
      </Pressable>
    );
  }

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityHint={tr('services.cardHint')}
      onPress={() => onPress(service)}
      style={({ pressed }) => ({
        flexDirection: 'row',
        gap: t.spacing.md,
        padding: t.spacing.md,
        borderRadius: t.radii.lg,
        backgroundColor: pressed ? t.colors.surfaceAlt : t.colors.surface,
        borderWidth: 1,
        borderColor: t.colors.border,
      })}
    >
      <ServiceThumb service={service} size={72} />
      <View style={{ flex: 1, gap: t.spacing.xxs }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: service.vendorBrandColor || t.colors.neutral }} />
          <Text variant="caption" color="textMuted" numberOfLines={1} style={{ flex: 1 }}>
            {service.vendorName}
          </Text>
        </View>
        <Text variant="title" numberOfLines={2}>
          {service.title}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: t.spacing.md, rowGap: 2 }}>
          <Meta icon="star" text={rating} />
          {duration ? <Meta icon="clock-outline" text={duration} /> : null}
          <Meta icon="map-marker-outline" text={where} />
        </View>
      </View>
      <Text variant="bodyStrong" tabular>
        {price}
      </Text>
    </Pressable>
  );
});

function Meta({ icon, text }: { icon: string; text: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.xxs }}>
      <Icon name={icon} size={13} color="textMuted" />
      <Text variant="caption" color="textMuted" numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}
