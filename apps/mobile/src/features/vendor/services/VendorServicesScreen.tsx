import type { PartnerService } from '@echargex/shared';
import { router } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useVendorServices } from '@/api/hooks';
import { useMyVendor } from '@/api/hooks/vendor';
import { Banner, Button, EmptyState, ErrorState, SegmentedTabs, SkeletonListItem, Text } from '@/components/ui';
import { useTheme } from '@/theme';

import { partnerCapabilities } from '../commerce/money';
import { useVendorAccess } from '../useVendorAccess';
import { ServiceRow } from './ServiceRow';

type Filter = 'published' | 'draft';

export function splitServices(services: readonly PartnerService[]): Record<Filter, PartnerService[]> {
  const sorted = [...services].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return { published: sorted.filter((s) => s.isPublished), draft: sorted.filter((s) => !s.isPublished) };
}

export function VendorServicesScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { t: tr } = useTranslation('vendor');
  const vendor = useMyVendor();
  const access = useVendorAccess();
  const caps = partnerCapabilities(vendor.data);
  const services = useVendorServices({ enabled: caps.hasServices });
  const groups = useMemo(() => splitServices(services.data ?? []), [services.data]);
  const [filter, setFilter] = useState<Filter>('published');
  const [refreshing, setRefreshing] = useState(false);
  const open = useCallback((id: string) => router.push(`/vendor/service/${id}`), []);
  const data = groups[filter];
  const canCreate = access.canEdit && caps.hasServices;

  const onRefresh = async () => {
    setRefreshing(true);
    await services.refetch();
    setRefreshing(false);
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.background, paddingTop: insets.top + t.spacing.lg }} testID="vendor-services">
      <View style={{ paddingHorizontal: t.layout.screenPadding, gap: t.spacing.md, paddingBottom: t.spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
          <View style={{ flex: 1 }}>
            <Text variant="h1" accessibilityRole="header">
              {tr('services.title')}
            </Text>
            <Text variant="callout" color="textMuted">
              {tr('services.subtitle')}
            </Text>
          </View>
          {canCreate ? <Button testID="service-new" size="sm" leftIcon="plus" title={tr('services.new')} onPress={() => router.push('/vendor/service/new')} /> : null}
        </View>
        {access.isPending ? <Banner tone="warning" icon="clock-outline" message={tr('services.pendingNote')} /> : null}
        <SegmentedTabs<Filter>
          testID="services-tabs"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'published', label: tr('services.published'), icon: 'eye-outline', count: groups.published.length },
            { value: 'draft', label: tr('services.drafts'), icon: 'pencil-outline', count: groups.draft.length },
          ]}
        />
      </View>
      <FlatList
        data={data}
        keyExtractor={(s) => s.id}
        renderItem={({ item }) => <ServiceRow service={item} onPress={open} />}
        ItemSeparatorComponent={() => <View style={{ height: t.spacing.md }} />}
        contentContainerStyle={{ paddingHorizontal: t.layout.screenPadding, paddingBottom: t.spacing.huge, flexGrow: 1 }}
        refreshing={refreshing}
        onRefresh={onRefresh}
        ListEmptyComponent={
          services.isPending ? (
            <View>
              <SkeletonListItem />
              <SkeletonListItem />
              <SkeletonListItem />
            </View>
          ) : services.isError ? (
            <ErrorState error={services.error} onRetry={() => services.refetch()} />
          ) : (
            <EmptyState
              icon={filter === 'published' ? 'storefront-outline' : 'file-document-edit-outline'}
              title={filter === 'published' ? tr('services.emptyPublishedTitle') : tr('services.emptyDraftTitle')}
              message={filter === 'published' ? tr('services.emptyPublishedBody') : tr('services.emptyDraftBody')}
              actionLabel={canCreate ? tr('services.new') : undefined}
              onAction={canCreate ? () => router.push('/vendor/service/new') : undefined}
            />
          )
        }
      />
    </View>
  );
}
