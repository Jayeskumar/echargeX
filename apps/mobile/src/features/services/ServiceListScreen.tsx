import { PARTNER_CATEGORIES, PARTNER_CATEGORY_META, type PartnerCategory, type PartnerService } from '@echargex/shared';
import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { FlatList, RefreshControl, ScrollView, View, type ListRenderItem } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useServiceSearch } from '@/api/hooks';
import { Chip, EmptyState, ErrorState, SkeletonListItem, Text, TextField } from '@/components/ui';
import { useDebouncedValue } from '@/features/driver/useDebouncedValue';
import { haptics } from '@/services/haptics';
import { useLocationStore } from '@/stores/location';
import { useTheme } from '@/theme';

import { openService } from './navigation';
import { ServiceCard } from './ServiceCard';

const keyExtractor = (s: PartnerService) => s.id;
const isCategory = (v: string | undefined): v is PartnerCategory => !!v && (PARTNER_CATEGORIES as readonly string[]).includes(v);

/** Marketplace list for one category (or all): text search + "near me". */
export default function ServiceListScreen() {
  const params = useLocalSearchParams<{ category?: string }>();
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const insets = useSafeAreaInsets();
  const [category, setCategory] = useState<PartnerCategory | undefined>(isCategory(params.category) ? params.category : undefined);
  const [q, setQ] = useState('');
  const [nearMe, setNearMe] = useState(true);
  const debounced = useDebouncedValue(q.trim(), 300);
  const center = useLocationStore((s) => s.effectiveCenter);
  const search = useServiceSearch({
    category,
    q: debounced || undefined,
    ...(nearMe ? { lat: center.lat, lng: center.lng, radiusKm: 30 } : {}),
    pageSize: 50,
  });
  const items = search.data?.items ?? [];
  const title = category ? tr(`services.category.${category}`, { defaultValue: PARTNER_CATEGORY_META[category].label }) : tr('services.all');

  const renderItem: ListRenderItem<PartnerService> = useCallback(({ item }) => <ServiceCard service={item} onPress={openService} testID={`service-${item.id}`} />, []);

  const header = (
    <View style={{ gap: t.spacing.md, paddingBottom: t.spacing.md }}>
      <TextField
        testID="services-search"
        placeholder={tr('services.searchPlaceholder')}
        leftIcon="magnify"
        value={q}
        onChangeText={setQ}
        returnKeyType="search"
        accessibilityLabel={tr('services.searchPlaceholder')}
        clearButtonMode="while-editing"
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: t.spacing.sm }}>
        <Chip
          testID="services-near-me"
          icon="crosshairs-gps"
          label={tr('services.nearMe')}
          selected={nearMe}
          onPress={() => {
            haptics.selection();
            setNearMe((v) => !v);
          }}
        />
        <Chip label={tr('services.all')} selected={!category} onPress={() => setCategory(undefined)} />
        {PARTNER_CATEGORIES.filter((c) => c !== 'CHARGING_NETWORK').map((c) => (
          <Chip
            key={c}
            icon={PARTNER_CATEGORY_META[c].icon}
            label={tr(`services.category.${c}`, { defaultValue: PARTNER_CATEGORY_META[c].label })}
            selected={category === c}
            onPress={() => {
              haptics.selection();
              setCategory(c);
            }}
          />
        ))}
      </ScrollView>
      {search.data ? (
        <Text variant="caption" color="textMuted" accessibilityLiveRegion="polite">
          {tr('services.results', { count: search.data.total })}
        </Text>
      ) : null}
    </View>
  );

  let empty: React.ReactElement;
  if (search.isPending) {
    empty = (
      <View accessible accessibilityLabel={tr('kit.loading')}>
        {Array.from({ length: 5 }, (_, i) => (
          <SkeletonListItem key={i} />
        ))}
      </View>
    );
  } else if (search.isError) {
    empty = <ErrorState error={search.error} onRetry={() => search.refetch()} />;
  } else {
    empty = (
      <EmptyState
        icon="store-search-outline"
        title={tr('services.noResultsTitle')}
        message={nearMe ? tr('services.noResultsNearMe') : tr('services.noResultsMessage')}
        actionLabel={nearMe ? tr('services.searchEverywhere') : undefined}
        onAction={nearMe ? () => setNearMe(false) : undefined}
      />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.background }}>
      <Stack.Screen options={{ title }} />
      <FlatList
        testID="services-list"
        data={search.isError ? [] : items}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ItemSeparatorComponent={Gap}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: t.layout.screenPadding, paddingBottom: insets.bottom + t.spacing.xxxl, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={search.isRefetching} onRefresh={() => void search.refetch()} tintColor={t.colors.primary} colors={[t.colors.primary]} />}
        initialNumToRender={8}
        windowSize={9}
      />
    </View>
  );
}

function Gap() {
  const t = useTheme();
  return <View style={{ height: t.spacing.md }} />;
}
