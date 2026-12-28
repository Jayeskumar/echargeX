import {
  AMENITIES,
  AMENITY_META,
  categoriesOf,
  CONNECTOR_META,
  CONNECTOR_TYPES,
  POWER_BANDS,
  STATION_SORTS,
  type Amenity,
  type ConnectorType,
  type UUID,
} from '@echargex/shared';
import { router, Stack } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useStationSearch, useVendors } from '@/api/hooks';
import { Button, Chip, Divider, IconButton, ListItem, Screen, Skeleton, Text } from '@/components/ui';
import { useEnumLabels } from '@/i18n/enums';
import { analytics } from '@/services/analytics';
import { haptics } from '@/services/haptics';
import { countActiveFilters, DEFAULT_FILTERS, useFiltersStore, type StationFilters } from '@/stores/filters';
import { useLocationStore } from '@/stores/location';
import { useSessionStore } from '@/stores/session';
import { useTheme } from '@/theme';

import { useExploreStore } from '../exploreStore';
import { activeFilterNames, filtersToQuery } from '../filtersToQuery';
import { RADIUS_OPTIONS, RATING_OPTIONS } from '../quickFilters';

const toggle = <T,>(list: T[], value: T): T[] => (list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);
const sameSet = <T,>(a: T[], b: T[]) => a.length === b.length && a.every((x) => b.includes(x));

/** Full filter sheet. Edits a draft; "Show N stations" applies it to the persisted filter store. */
export default function FiltersScreen() {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const enums = useEnumLabels();
  const applied = useFiltersStore((s) => s.filters);
  const setFilters = useFiltersStore((s) => s.setFilters);
  const [draft, setDraft] = useState<StationFilters>(applied);
  const patch = useCallback((p: Partial<StationFilters>) => setDraft((d) => ({ ...d, ...p })), []);

  // Live result count for the draft (pageSize 1 → only `total` matters).
  const fallbackCenter = useLocationStore((s) => s.effectiveCenter);
  const center = useExploreStore((s) => s.activeCenter) ?? fallbackCenter;
  const countQuery = useMemo(() => filtersToQuery(draft, center, { pageSize: 1 }), [draft, center]);
  const count = useStationSearch(countQuery);

  const vendors = useVendors();
  // Charging operators only: non-charging partner brands (swap, service, rental…) belong in the services marketplace.
  const operatorList = useMemo(
    () =>
      (vendors.data ?? [])
        .filter((v) => v.status === 'APPROVED' && categoriesOf(v).includes('CHARGING_NETWORK'))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [vendors.data],
  );

  const user = useSessionStore((s) => s.user);
  const vehicle = useMemo(() => user?.vehicles.find((v) => v.isPrimary) ?? user?.vehicles[0], [user]);
  const fitsVehicle = !!vehicle && vehicle.connectorTypes.length > 0 && sameSet(draft.connectorTypes, vehicle.connectorTypes);

  const onApply = () => {
    setFilters(draft);
    analytics.track('filter_applied', {
      filters: activeFilterNames(draft).join(','),
      filter_count: countActiveFilters(draft),
      fits_my_vehicle: fitsVehicle,
    });
    haptics.success();
    router.back();
  };

  const onReset = () => {
    analytics.track('filters_reset', { previous_filter_count: countActiveFilters(draft) });
    setDraft({ ...DEFAULT_FILTERS, sort: draft.sort });
  };

  const total = count.data?.total;
  const showLabel = total === undefined ? tr('filters.showLoading') : tr('filters.show', { count: total });

  return (
    <Screen
      edges={[]}
      testID="filters-screen"
      footer={
        <View style={{ flexDirection: 'row', gap: t.spacing.md }}>
          <Button title={tr('filters.reset')} accessibilityLabel={tr('filters.resetA11y')} variant="outline" onPress={onReset} style={{ flex: 1 }} />
          <Button
            testID="filters-apply"
            title={showLabel}
            onPress={onApply}
            loading={count.isFetching && total === undefined}
            disabled={total === 0}
            style={{ flex: 2 }}
          />
        </View>
      }
    >
      <Stack.Screen
        options={{
          presentation: 'modal',
          headerShown: true,
          title: tr('filters.title'),
          headerLeft: () => <IconButton icon="close" accessibilityLabel={tr('filters.close')} onPress={() => router.back()} />,
          headerRight: () => (
            <Pressable accessibilityRole="button" accessibilityLabel={tr('filters.resetA11y')} onPress={onReset} hitSlop={12} style={{ minHeight: 44, justifyContent: 'center' }}>
              <Text variant="label" color="primary">
                {tr('filters.reset')}
              </Text>
            </Pressable>
          ),
        }}
      />

      <View style={{ gap: t.spacing.xxl }}>
        <Section title={tr('filters.connectors')} subtitle={tr('filters.connectorsHint')}>
          {vehicle && vehicle.connectorTypes.length ? (
            <Chip
              testID="filters-my-vehicle"
              icon="car-electric"
              label={tr('filters.useMyVehicle')}
              selected={fitsVehicle}
              onPress={() => {
                analytics.track('fits_my_vehicle_toggled', { enabled: !fitsVehicle });
                patch({ connectorTypes: fitsVehicle ? [] : [...vehicle.connectorTypes] });
              }}
              style={{ alignSelf: 'flex-start' }}
            />
          ) : null}
          <ChipWrap>
            {CONNECTOR_TYPES.map((c: ConnectorType) => (
              <Chip
                key={c}
                testID={`filter-connector-${c}`}
                label={CONNECTOR_META[c].short ?? CONNECTOR_META[c].label}
                icon={CONNECTOR_META[c].icon}
                selected={draft.connectorTypes.includes(c)}
                onPress={() => patch({ connectorTypes: toggle(draft.connectorTypes, c) })}
              />
            ))}
          </ChipWrap>
        </Section>

        <Section title={tr('filters.minPower')}>
          <ChipWrap>
            {POWER_BANDS.map((b) => (
              <Chip key={b.id} label={b.label} icon={b.minKw >= 50 ? 'lightning-bolt' : undefined} selected={draft.minPowerKw === b.minKw} onPress={() => patch({ minPowerKw: b.minKw })} />
            ))}
          </ChipWrap>
        </Section>

        <Section title={tr('filters.availability')}>
          <View style={{ backgroundColor: t.colors.surface, borderRadius: t.radii.lg, borderWidth: 1, borderColor: t.colors.border, overflow: 'hidden' }}>
            <ListItem icon="check-circle-outline" title={tr('filters.availableNow')} subtitle={tr('filters.availableNowHint')} switchValue={draft.availableOnly} onSwitchChange={(v) => patch({ availableOnly: v })} />
            <Divider inset={t.spacing.lg} />
            <ListItem icon="clock-check-outline" title={tr('filters.openNow')} switchValue={draft.openNow} onSwitchChange={(v) => patch({ openNow: v })} />
            <Divider inset={t.spacing.lg} />
            <ListItem icon="hours-24" title={tr('filters.open247')} switchValue={draft.twentyFourSevenOnly} onSwitchChange={(v) => patch({ twentyFourSevenOnly: v })} />
            <Divider inset={t.spacing.lg} />
            <ListItem icon="parking" title={tr('filters.freeParking')} switchValue={draft.freeParkingOnly} onSwitchChange={(v) => patch({ freeParkingOnly: v })} />
          </View>
        </Section>

        <Section title={tr('filters.minRating')}>
          <ChipWrap>
            {RATING_OPTIONS.map((r) => (
              <Chip
                key={r}
                label={r === 0 ? tr('filters.ratingAny') : tr('filters.ratingPlus', { value: r })}
                icon={r === 0 ? undefined : 'star'}
                selected={draft.minRating === r}
                onPress={() => patch({ minRating: r })}
              />
            ))}
          </ChipWrap>
        </Section>

        <Section title={tr('filters.amenities')}>
          <ChipWrap>
            {AMENITIES.map((a: Amenity) => (
              <Chip
                key={a}
                label={enums.amenity(a)}
                icon={AMENITY_META[a].icon}
                selected={draft.amenities.includes(a)}
                onPress={() => patch({ amenities: toggle(draft.amenities, a) })}
              />
            ))}
          </ChipWrap>
        </Section>

        <Section title={tr('filters.operators')} subtitle={tr('filters.operatorsHint')}>
          {vendors.isPending ? (
            <ChipWrap>
              {[96, 120, 80, 110].map((w) => (
                <Skeleton key={w} width={w} height={36} radius={t.radii.pill} />
              ))}
            </ChipWrap>
          ) : vendors.isError ? (
            <Text variant="callout" color="danger">
              {tr('filters.operatorsError')}
            </Text>
          ) : (
            <ChipWrap>
              {operatorList.map((v) => (
                <OperatorChip
                  key={v.id}
                  label={v.name}
                  color={v.brandColor}
                  selected={draft.vendorIds.includes(v.id)}
                  onPress={() => patch({ vendorIds: toggle<UUID>(draft.vendorIds, v.id) })}
                />
              ))}
            </ChipWrap>
          )}
        </Section>

        <Section title={tr('filters.radius')}>
          <ChipWrap>
            {RADIUS_OPTIONS.map((r) => (
              <Chip key={r} label={tr('filters.radiusValue', { value: r })} selected={draft.radiusKm === r} onPress={() => patch({ radiusKm: r })} />
            ))}
          </ChipWrap>
        </Section>

        <Section title={tr('filters.sort')}>
          <ChipWrap>
            {STATION_SORTS.map((s) => (
              <Chip key={s} label={tr(`sort.${s}`)} selected={draft.sort === s} onPress={() => patch({ sort: s })} />
            ))}
          </ChipWrap>
        </Section>
      </View>
    </Screen>
  );
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ gap: t.spacing.md }}>
      <View style={{ gap: 2 }}>
        <Text variant="title" accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" color="textMuted">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function ChipWrap({ children }: { children: React.ReactNode }) {
  const t = useTheme();
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>{children}</View>;
}

/** Operator chip with the vendor's brand colour swatch. */
function OperatorChip({ label, color, selected, onPress }: { label: string; color: string; selected: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      hitSlop={{ top: 6, bottom: 6 }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: t.spacing.xs + 2,
        minHeight: 36,
        paddingHorizontal: t.spacing.md,
        borderRadius: t.radii.pill,
        borderWidth: 1,
        borderColor: selected ? t.colors.primary : t.colors.border,
        backgroundColor: selected ? t.colors.primarySoft : t.colors.surface,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
      <Text variant="label" color={selected ? t.colors.toneFg.brand : 'text'} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}
