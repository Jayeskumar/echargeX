import { summarizeAvailability, type Connector, type ConnectorStatus, type Station } from '@echargex/shared';
import { Image } from 'expo-image';
import { router, Stack } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, View } from 'react-native';

import { getErrorMessage } from '@/api/errors';
import { useDeleteStation, useSetConnectorStatus, useUpdateStation, useVendorStation } from '@/api/hooks/vendor';
import { resolvePhoto } from '@/assets/images';
import { Badge, Banner, Button, Card, ErrorState, LoadingState, RatingStars, Screen, SectionHeader, Text } from '@/components/ui';
import { useEnumLabels } from '@/i18n/enums';
import { haptics } from '@/services/haptics';
import { toast } from '@/stores/toast';
import { useTheme } from '@/theme';
import { formatRating, formatRelativeTime } from '@/utils/format';

import { StatusBreakdownBar } from '../components/StatusBreakdownBar';
import { goBackOr } from '../navigation';
import { useVendorAccess } from '../useVendorAccess';
import { stationToInput } from '../station-form/schema';
import { ConnectorStatusCard } from './ConnectorStatusCard';

export function ManageStationScreen({ id }: { id: string | undefined }) {
  const { t: tr } = useTranslation('vendor');
  const q = useVendorStation(id);
  if (q.isPending) return <LoadingState message={tr('loading')} />;
  if (q.isError) {
    return (
      <Screen edges={[]}>
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      </Screen>
    );
  }
  return <ManageStation station={q.data} refreshing={q.isRefetching} onRefresh={() => q.refetch()} />;
}

function ManageStation({ station, refreshing, onRefresh }: { station: Station; refreshing: boolean; onRefresh: () => void }) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const enums = useEnumLabels();
  const setStatus = useSetConnectorStatus();
  const update = useUpdateStation();
  const del = useDeleteStation();
  const access = useVendorAccess();
  const [busyConnector, setBusyConnector] = useState<string | null>(null);
  const avail = summarizeAvailability(station.connectors);
  const photo = station.photos[0];

  const onChangeStatus = useCallback(
    (connector: Connector, status: ConnectorStatus) => {
      haptics.medium();
      setBusyConnector(connector.id);
      setStatus.mutate(
        { stationId: station.id, connectorId: connector.id, status },
        {
          onSuccess: () => haptics.success(),
          onError: (e) => {
            haptics.error();
            toast.error(tr('manage.statusFailed', { status: enums.connectorStatus(status), reason: getErrorMessage(e) }));
          },
          onSettled: () => setBusyConnector(null),
        },
      );
    },
    [enums, setStatus, station.id, tr],
  );

  const togglePublish = () => {
    const next = !station.isPublished;
    const run = () =>
      update.mutate(
        { id: station.id, input: stationToInput(station, { isPublished: next }) },
        {
          onSuccess: () => {
            haptics.success();
            toast.success(next ? tr('manage.publishedToast') : tr('manage.unpublishedToast'));
          },
          onError: (e) => toast.error(getErrorMessage(e)),
        },
      );
    if (next) run();
    else
      Alert.alert(tr('manage.unpublishTitle'), tr('manage.unpublishBody'), [
        { text: tr('manage.cancel'), style: 'cancel' },
        { text: tr('manage.unpublish'), style: 'destructive', onPress: run },
      ]);
  };

  const confirmDelete = () => {
    Alert.alert(tr('manage.deleteTitle', { name: station.name }), tr('manage.deleteBody'), [
      { text: tr('manage.cancel'), style: 'cancel' },
      {
        text: tr('manage.delete'),
        style: 'destructive',
        onPress: () =>
          del.mutate(station.id, {
            onSuccess: () => {
              haptics.warning();
              toast.success(tr('manage.deleted', { name: station.name }));
              goBackOr('/vendor/stations');
            },
            onError: (e) => toast.error(getErrorMessage(e)),
          }),
      },
    ]);
  };

  return (
    <>
      <Stack.Screen options={{ title: station.name }} />
      <Screen edges={[]} padded={false} refreshing={refreshing} onRefresh={onRefresh} testID="manage-station">
        <View style={{ height: 180, backgroundColor: t.colors.surfaceAlt }}>
          {photo ? (
            <Image source={resolvePhoto(photo)} style={{ width: '100%', height: 180 }} contentFit="cover" accessibilityLabel={tr('manage.photoA11y', { name: station.name })} />
          ) : null}
        </View>
        <View style={{ padding: t.layout.screenPadding, gap: t.spacing.xl, maxWidth: t.layout.maxContentWidth, width: '100%', alignSelf: 'center' }}>
          <View style={{ gap: t.spacing.sm }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.xs }}>
              <Badge
                label={station.isPublished ? tr('stations.published') : tr('stations.draft')}
                tone={station.isPublished ? 'success' : 'neutral'}
                icon={station.isPublished ? 'earth' : 'pencil-outline'}
              />
              {station.isVerified ? <Badge label={tr('manage.verifiedListing')} tone="info" icon="check-decagram" /> : null}
            </View>
            <Text variant="h2" accessibilityRole="header">
              {station.name}
            </Text>
            <Text variant="callout" color="textMuted">
              {[station.address.line1, station.address.city, station.address.state].filter(Boolean).join(', ')}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }}>
              <RatingStars value={station.rating.average} />
              <Text variant="caption" color="textMuted">
                {station.rating.count > 0 ? tr('manage.ratingSummary', { rating: formatRating(station.rating.average), count: station.rating.count }) : tr('stations.noRatings')}
              </Text>
            </View>
            <Text variant="caption" color="textSubtle">
              {tr('manage.lastEdited', { when: formatRelativeTime(station.updatedAt) })}
            </Text>
          </View>

          {!station.isPublished ? (
            <Banner
              tone="warning"
              icon="eye-off-outline"
              title={tr('manage.draftTitle')}
              message={access.canPublish ? tr('manage.draftBody') : tr('manage.draftPendingBody')}
              actionLabel={access.canPublish ? tr('manage.publish') : undefined}
              onAction={access.canPublish ? togglePublish : undefined}
            />
          ) : null}

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>
            <Button title={tr('manage.edit')} leftIcon="pencil-outline" onPress={() => router.push(`/vendor/station/${station.id}/edit`)} style={{ flexGrow: 1 }} testID="manage-edit" />
            <Button
              title={tr('manage.viewAsDriver')}
              leftIcon="eye-outline"
              variant="outline"
              onPress={() => router.push(`/station/${station.id}`)}
              style={{ flexGrow: 1 }}
              accessibilityHint={station.isPublished ? undefined : tr('manage.viewAsDriverDraftHint')}
            />
          </View>

          <View style={{ gap: t.spacing.md }}>
            <SectionHeader title={tr('manage.boardTitle')} subtitle={tr('manage.boardSubtitle')} />
            <Card>
              <StatusBreakdownBar
                value={{
                  available: avail.available,
                  occupied: avail.occupied,
                  outOfService: avail.outOfService,
                  unknown: Math.max(0, avail.total - avail.available - avail.occupied - avail.outOfService),
                }}
              />
            </Card>
            {station.connectors.map((c, i) => (
              <ConnectorStatusCard key={c.id} connector={c} index={i} busy={busyConnector === c.id} onChange={onChangeStatus} />
            ))}
            <Text variant="caption" color="textMuted">
              {tr('manage.integrationHint')}
            </Text>
            <Button size="sm" variant="ghost" leftIcon="api" title={tr('manage.automate')} onPress={() => router.push('/vendor/api-keys')} style={{ alignSelf: 'flex-start' }} />
          </View>

          <View style={{ gap: t.spacing.sm }}>
            <SectionHeader title={tr('manage.dangerZone')} />
            <Button
              title={station.isPublished ? tr('manage.unpublish') : tr('manage.publish')}
              leftIcon={station.isPublished ? 'eye-off-outline' : 'earth'}
              variant="outline"
              loading={update.isPending}
              disabled={!station.isPublished && !access.canPublish}
              onPress={togglePublish}
              testID="manage-toggle-publish"
            />
            <Button title={tr('manage.delete')} leftIcon="trash-can-outline" variant="danger" loading={del.isPending} onPress={confirmDelete} testID="manage-delete" />
          </View>
        </View>
      </Screen>
    </>
  );
}
