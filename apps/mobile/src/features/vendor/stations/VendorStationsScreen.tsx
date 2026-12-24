import type { Station } from '@echargex/shared';
import { router } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useVendorStations } from '@/api/hooks/vendor';
import { images } from '@/assets/images';
import { Banner, Button, EmptyState, ErrorState, IconButton, SkeletonListItem, Text, TextField } from '@/components/ui';
import { useTheme } from '@/theme';

import { ChoiceChips } from '../components/FormBits';
import { StationRow } from '../components/StationRow';
import { useVendorAccess } from '../useVendorAccess';

type Filter = 'ALL' | 'PUBLISHED' | 'DRAFT';

export function filterStations(stations: Station[], query: string, filter: Filter): Station[] {
  const q = query.trim().toLowerCase();
  return stations
    .filter((s) => (filter === 'ALL' ? true : filter === 'PUBLISHED' ? s.isPublished : !s.isPublished))
    .filter((s) =>
      q === ''
        ? true
        : [s.name, s.address.line1, s.address.city, s.address.state, s.address.postalCode].some((v) => v?.toLowerCase().includes(q)),
    )
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function VendorStationsScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { t: tr } = useTranslation('vendor');
  const stations = useVendorStations();
  const access = useVendorAccess();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('ALL');
  const all = stations.data;
  const data = useMemo(() => filterStations(all ?? [], query, filter), [all, query, filter]);
  const counts = useMemo(
    () => ({ ALL: all?.length ?? 0, PUBLISHED: all?.filter((s) => s.isPublished).length ?? 0, DRAFT: all?.filter((s) => !s.isPublished).length ?? 0 }),
    [all],
  );
  const open = useCallback((id: string) => router.push(`/vendor/station/${id}`), []);
  const add = () => router.push('/vendor/station/new');

  const header = (
    <View style={{ gap: t.spacing.md, paddingBottom: t.spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
        <View style={{ flex: 1 }}>
          <Text variant="h1" accessibilityRole="header">
            {tr('stations.title')}
          </Text>
          <Text variant="caption" color="textMuted">
            {tr('stations.subtitle', { count: counts.ALL })}
          </Text>
        </View>
        <IconButton icon="plus" variant="tonal" accessibilityLabel={tr('stations.add')} onPress={add} testID="stations-add-header" />
      </View>
      {access.isPending ? <Banner tone="warning" icon="clock-outline" message={tr('stations.pendingBanner')} /> : null}
      {counts.ALL > 0 ? (
        <>
          <TextField
            leftIcon="magnify"
            placeholder={tr('stations.searchPlaceholder')}
            accessibilityLabel={tr('stations.searchPlaceholder')}
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
            autoCorrect={false}
            clearButtonMode="while-editing"
            testID="stations-search"
          />
          <ChoiceChips<Filter>
            scroll
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'ALL', label: `${tr('stations.filterAll')} · ${counts.ALL}` },
              { value: 'PUBLISHED', label: `${tr('stations.published')} · ${counts.PUBLISHED}` },
              { value: 'DRAFT', label: `${tr('stations.drafts')} · ${counts.DRAFT}` },
            ]}
          />
        </>
      ) : null}
    </View>
  );

  const body = () => {
    if (stations.isPending) {
      return (
        <View style={{ paddingHorizontal: t.layout.screenPadding }}>
          {header}
          {Array.from({ length: 5 }, (_, i) => (
            <SkeletonListItem key={i} />
          ))}
        </View>
      );
    }
    if (stations.isError) {
      return <ErrorState error={stations.error} onRetry={() => stations.refetch()} />;
    }
    return (
      <FlatList
        data={data}
        keyExtractor={(s) => s.id}
        renderItem={({ item }) => <StationRow station={item} onPress={open} />}
        ItemSeparatorComponent={() => <View style={{ height: t.spacing.md }} />}
        ListHeaderComponent={header}
        ListEmptyComponent={
          counts.ALL === 0 ? (
            <EmptyState
              image={images.empty.vendorEmptyStations}
              title={tr('stations.emptyTitle')}
              message={tr('stations.emptyBody')}
              actionLabel={tr('stations.addFirst')}
              onAction={add}
            />
          ) : (
            <EmptyState icon="magnify-close" title={tr('stations.noMatchesTitle')} message={tr('stations.noMatchesBody')} />
          )
        }
        contentContainerStyle={{ paddingHorizontal: t.layout.screenPadding, paddingBottom: 96, flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshing={stations.isRefetching}
        onRefresh={() => stations.refetch()}
        initialNumToRender={8}
        windowSize={7}
        testID="vendor-stations-list"
      />
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.background, paddingTop: insets.top + t.spacing.lg }}>
      {body()}
      {counts.ALL > 0 ? (
        <Button
          testID="stations-add-fab"
          title={tr('stations.add')}
          leftIcon="plus"
          onPress={add}
          style={{ position: 'absolute', right: t.spacing.lg, bottom: t.spacing.lg, borderRadius: t.radii.pill, ...t.elevation(3) }}
        />
      ) : null}
    </View>
  );
}
