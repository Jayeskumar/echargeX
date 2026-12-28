import { PARTNER_CATEGORIES, PARTNER_CATEGORY_META, type PartnerService } from '@echargex/shared';
import { router, Stack } from 'expo-router';
import React from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import { useServiceSearch } from '@/api/hooks';
import { ActionGrid, ActionTile, Card, EmptyState, ErrorState, Icon, Screen, SectionHeader, Skeleton, Text } from '@/components/ui';
import { useEnumLabels } from '@/i18n/enums';
import { useLocationStore } from '@/stores/location';
import { useTheme } from '@/theme';

import { openCategory, openService } from './navigation';
import { ServiceCard } from './ServiceCard';

/** Services marketplace hub: every partner category + featured services near the driver. */
export default function ServicesHubScreen() {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const enums = useEnumLabels();
  const center = useLocationStore((s) => s.effectiveCenter);
  const featured = useServiceSearch({ lat: center.lat, lng: center.lng, radiusKm: 50, pageSize: 10 });
  const items: PartnerService[] = featured.data?.items ?? [];

  return (
    <Screen edges={['bottom']} refreshing={featured.isRefetching} onRefresh={() => featured.refetch()} testID="services-hub">
      <Stack.Screen options={{ title: tr('services.title') }} />
      <View style={{ gap: t.spacing.xxl }}>
        <Animated.View entering={FadeInDown.duration(t.motion.slow)} style={{ gap: t.spacing.xs }}>
          <Text variant="h1" accessibilityRole="header">
            {tr('services.headline')}
          </Text>
          <Text variant="callout" color="textMuted">
            {tr('services.subhead')}
          </Text>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(60).duration(t.motion.slow)}>
          <ActionGrid columns={4}>
            {PARTNER_CATEGORIES.map((c) => (
              <ActionTile
                key={c}
                testID={`category-${c}`}
                icon={PARTNER_CATEGORY_META[c].icon}
                label={tr(`services.category.${c}`, { defaultValue: PARTNER_CATEGORY_META[c].label })}
                accessibilityHint={enums.partnerCategoryDescription(c)}
                category={c}
                onPress={() => openCategory(c)}
              />
            ))}
          </ActionGrid>
        </Animated.View>

        <View style={{ gap: t.spacing.md }}>
          <SectionHeader title={tr('services.featured')} actionLabel={tr('services.seeAll')} onAction={() => openCategory('ALL')} />
          {featured.isPending ? (
            <View style={{ gap: t.spacing.md }}>
              {Array.from({ length: 3 }, (_, i) => (
                <Skeleton key={i} height={96} radius={t.radii.lg} />
              ))}
            </View>
          ) : featured.isError ? (
            <ErrorState error={featured.error} onRetry={() => featured.refetch()} />
          ) : items.length === 0 ? (
            <EmptyState icon="store-search-outline" title={tr('services.emptyTitle')} message={tr('services.emptyMessage')} />
          ) : (
            <View style={{ gap: t.spacing.md }}>
              {items.map((s, i) => (
                <Animated.View key={s.id} entering={FadeInDown.delay(80 + i * 40).duration(t.motion.normal)}>
                  <ServiceCard service={s} onPress={openService} testID={`service-${s.id}`} />
                </Animated.View>
              ))}
            </View>
          )}
        </View>

        <Card onPress={() => router.navigate({ pathname: '/activity', params: { tab: 'bookings' } })} accessibilityLabel={tr('services.myBookings')}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
            <Icon name="calendar-check-outline" size={24} color="primary" />
            <View style={{ flex: 1 }}>
              <Text variant="title">{tr('services.myBookings')}</Text>
              <Text variant="caption" color="textMuted">
                {tr('services.myBookingsHint')}
              </Text>
            </View>
            <Icon name="chevron-right" size={22} color="textMuted" />
          </View>
        </Card>
      </View>
    </Screen>
  );
}

/** Horizontal featured strip for the Home hub. */
export function FeaturedServicesStrip({ services }: { services: PartnerService[] }) {
  const t = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: t.spacing.md, paddingHorizontal: t.layout.screenPadding }}>
      {services.map((s) => (
        <ServiceCard key={s.id} service={s} onPress={openService} compact testID={`featured-service-${s.id}`} />
      ))}
    </ScrollView>
  );
}
