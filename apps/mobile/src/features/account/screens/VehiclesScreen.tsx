import type { Vehicle } from '@echargex/shared';
import { router, Stack } from 'expo-router';
import React, { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getErrorMessage } from '@/api/errors';
import { useRemoveVehicle, useUpdateVehicle } from '@/api/hooks/me';
import { Badge, Button, Card, EmptyState, Icon, IconButton, Text } from '@/components/ui';
import { analytics } from '@/services/analytics';
import { haptics } from '@/services/haptics';
import { useSessionStore } from '@/stores/session';
import { toast } from '@/stores/toast';
import { useTheme } from '@/theme';

import { ConnectorBadges } from '../components/ConnectorBadges';
import { RequireSignIn } from '../components/RequireSignIn';
import { confirm } from '../confirm';
import { syncPreferredConnectors } from '../syncPreferredConnectors';
import { findCatalogMatch, vehicleKindIcon } from '../vehicleCatalog';
import { vehicleDisplayName } from '../vehicleForm';

export default function VehiclesScreen() {
  const { t: tr } = useTranslation('account');
  return (
    <>
      <Stack.Screen options={{ title: tr('vehicles.title') }} />
      <RequireSignIn message={tr('vehicles.gate')}>
        <VehiclesList />
      </RequireSignIn>
    </>
  );
}

function VehiclesList() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { t: tr } = useTranslation('account');
  const vehicles = useSessionStore((s) => s.user?.vehicles ?? EMPTY);
  const update = useUpdateVehicle();
  const remove = useRemoveVehicle();
  const busyId = (update.isPending ? update.variables?.id : undefined) ?? (remove.isPending ? remove.variables : undefined);

  const sorted = React.useMemo(() => [...vehicles].sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary)), [vehicles]);

  const onSetPrimary = useCallback(
    async (v: Vehicle) => {
      try {
        await update.mutateAsync({ id: v.id, input: { isPrimary: true } });
        syncPreferredConnectors();
        haptics.success();
        analytics.track('vehicle_primary_changed');
        toast.success(tr('vehicles.primarySet', { name: vehicleDisplayName(v) }));
      } catch (e) {
        toast.error(getErrorMessage(e));
      }
    },
    [update, tr],
  );

  const onRemove = useCallback(
    async (v: Vehicle) => {
      const ok = await confirm({
        title: tr('vehicles.removeTitle'),
        message: tr(v.isPrimary ? 'vehicles.removePrimaryMessage' : 'vehicles.removeMessage', { name: vehicleDisplayName(v) }),
        confirmLabel: tr('vehicles.remove'),
        cancelLabel: tr('common:actions.cancel'),
        destructive: true,
      });
      if (!ok) return;
      try {
        await remove.mutateAsync(v.id);
        syncPreferredConnectors();
        analytics.track('vehicle_removed');
        toast.success(tr('vehicles.removed'));
      } catch (e) {
        toast.error(getErrorMessage(e));
      }
    },
    [remove, tr],
  );

  const renderItem = useCallback(
    ({ item }: { item: Vehicle }) => (
      <VehicleRow
        vehicle={item}
        busy={busyId === item.id}
        onEdit={() => router.push({ pathname: '/account/vehicle-form', params: { id: item.id } })}
        onSetPrimary={() => onSetPrimary(item)}
        onRemove={() => onRemove(item)}
      />
    ),
    [busyId, onSetPrimary, onRemove],
  );

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.background }}>
      <FlatList
        data={sorted}
        keyExtractor={(v) => v.id}
        renderItem={renderItem}
        contentContainerStyle={{ padding: t.layout.screenPadding, gap: t.spacing.md, flexGrow: 1, width: '100%', maxWidth: t.layout.maxContentWidth, alignSelf: 'center' }}
        ListHeaderComponent={
          sorted.length ? (
            <Text variant="callout" color="textMuted">
              {tr('vehicles.intro')}
            </Text>
          ) : undefined
        }
        ListEmptyComponent={
          <EmptyState
            icon="car-electric-outline"
            title={tr('vehicles.emptyTitle')}
            message={tr('vehicles.emptyMessage')}
            actionLabel={tr('vehicles.add')}
            onAction={() => router.push('/account/vehicle-form')}
          />
        }
        testID="vehicles-list"
      />
      {sorted.length ? (
        <View
          style={{
            paddingHorizontal: t.layout.screenPadding,
            paddingTop: t.spacing.md,
            paddingBottom: Math.max(insets.bottom, t.spacing.md),
            borderTopWidth: 1,
            borderTopColor: t.colors.border,
            backgroundColor: t.colors.surface,
          }}
        >
          <Button title={tr('vehicles.add')} leftIcon="plus" fullWidth onPress={() => router.push('/account/vehicle-form')} testID="vehicles-add" />
        </View>
      ) : null}
    </View>
  );
}

const EMPTY: Vehicle[] = [];

const VehicleRow = React.memo(function VehicleRow({
  vehicle,
  busy,
  onEdit,
  onSetPrimary,
  onRemove,
}: {
  vehicle: Vehicle;
  busy: boolean;
  onEdit: () => void;
  onSetPrimary: () => void;
  onRemove: () => void;
}) {
  const t = useTheme();
  const { t: tr } = useTranslation('account');
  const name = vehicleDisplayName(vehicle);
  const subtitle = [vehicle.nickname ? `${vehicle.make} ${vehicle.model}` : null, vehicle.batteryKwh ? tr('vehicles.battery', { kwh: vehicle.batteryKwh }) : null]
    .filter(Boolean)
    .join(' · ');
  const kind = findCatalogMatch(vehicle.make, vehicle.model)?.kind;

  return (
    <Card
      onPress={onEdit}
      accessibilityLabel={`${name}${vehicle.isPrimary ? `, ${tr('vehicles.primary')}` : ''}${subtitle ? `. ${subtitle}` : ''}`}
      accessibilityHint={tr('vehicles.editHint')}
      style={{ gap: t.spacing.md, opacity: busy ? 0.6 : 1, borderColor: vehicle.isPrimary ? t.colors.primary : t.colors.border }}
      testID={`vehicle-${vehicle.id}`}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
        <View style={{ width: 48, height: 48, borderRadius: t.radii.lg, backgroundColor: t.colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={vehicleKindIcon(kind)} size={26} color="primary" />
        </View>
        <View style={{ flex: 1, gap: t.spacing.xxs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm, flexWrap: 'wrap' }}>
            <Text variant="title" numberOfLines={1} style={{ flexShrink: 1 }}>
              {name}
            </Text>
            {vehicle.isPrimary ? <Badge label={tr('vehicles.primary')} tone="brand" icon="star" size="sm" /> : null}
          </View>
          {subtitle ? (
            <Text variant="caption" color="textMuted" numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        <IconButton icon="delete-outline" accessibilityLabel={tr('vehicles.removeA11y', { name })} onPress={onRemove} disabled={busy} color={t.colors.danger} />
      </View>
      <ConnectorBadges types={vehicle.connectorTypes} />
      {!vehicle.isPrimary ? (
        <Button title={tr('vehicles.makePrimary')} variant="tonal" size="sm" leftIcon="star-outline" onPress={onSetPrimary} loading={busy} style={{ alignSelf: 'flex-start' }} />
      ) : null}
    </Card>
  );
});
