import type { Vendor, VendorStatus } from '@echargex/shared';
import { Stack } from 'expo-router';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Linking, View } from 'react-native';

import { getErrorMessage } from '@/api/errors';
import { useAdminVendors, useSetVendorStatus } from '@/api/hooks/admin';
import { Avatar, Banner, Button, Card, ErrorState, LoadingState, Screen, SectionHeader, Text } from '@/components/ui';
import { SummaryRow } from '@/features/vendor/components/FormBits';
import { VendorStatusBadge } from '@/features/vendor/components/VendorStatusBadge';
import { countryOption } from '@/features/vendor/constants';
import { formatRating } from '@/utils/format';
import { analytics } from '@/services/analytics';
import { haptics } from '@/services/haptics';
import { toast } from '@/stores/toast';
import { useTheme } from '@/theme';
import { GSTIN_REGEX } from '@/features/vendor/validation';

import { formatDay } from './components/AdminVendorRow';
import { CategoryBadges, CommissionCard } from './components/CommissionCard';
import { ReasonSheet } from './components/ReasonSheet';

export type AdminAction = 'approve' | 'reject' | 'suspend' | 'reinstate';

/** Which moderation actions apply to a vendor in a given status. */
export function availableActions(status: VendorStatus): AdminAction[] {
  switch (status) {
    case 'PENDING':
      return ['approve', 'reject'];
    case 'APPROVED':
      return ['suspend'];
    case 'REJECTED':
      return ['approve'];
    case 'SUSPENDED':
      return ['reinstate'];
    default:
      return [];
  }
}

const TARGET: Record<AdminAction, VendorStatus> = { approve: 'APPROVED', reject: 'REJECTED', suspend: 'SUSPENDED', reinstate: 'APPROVED' };

export function AdminVendorDetailScreen({ id }: { id: string | undefined }) {
  const { t: tr } = useTranslation('admin');
  const vendors = useAdminVendors();
  if (vendors.isPending) return <LoadingState message={tr('detail.loading')} />;
  if (vendors.isError) {
    return (
      <Screen edges={[]}>
        <ErrorState error={vendors.error} onRetry={() => vendors.refetch()} />
      </Screen>
    );
  }
  const vendor = vendors.data.find((v) => v.id === id);
  if (!vendor) {
    return (
      <Screen edges={[]}>
        <ErrorState error={new Error(tr('detail.notFound'))} title={tr('detail.notFoundTitle')} onRetry={() => vendors.refetch()} />
      </Screen>
    );
  }
  return <VendorDetail vendor={vendor} refreshing={vendors.isRefetching} onRefresh={() => vendors.refetch()} />;
}

function VendorDetail({ vendor, refreshing, onRefresh }: { vendor: Vendor; refreshing: boolean; onRefresh: () => void }) {
  const t = useTheme();
  const { t: tr } = useTranslation('admin');
  const setStatus = useSetVendorStatus();
  const [sheet, setSheet] = useState<'reject' | 'suspend' | null>(null);
  const [running, setRunning] = useState<AdminAction | null>(null);
  const c = countryOption(vendor.address.country);
  const gstinOk = vendor.address.country !== 'IN' || GSTIN_REGEX.test(vendor.taxId);

  const run = (action: AdminAction, reason?: string) => {
    setRunning(action);
    setStatus.mutate(
      { id: vendor.id, status: TARGET[action], reason },
      {
        onSuccess: (v) => {
          haptics.success();
          analytics.track('admin_vendor_status_changed', { vendor_id: v.id, status: v.status });
          toast.success(tr(`detail.toast.${action}`, { name: v.name }));
          setSheet(null);
        },
        onError: (e) => {
          haptics.error();
          toast.error(getErrorMessage(e));
        },
        onSettled: () => setRunning(null),
      },
    );
  };

  const onAction = (action: AdminAction) => {
    if (action === 'reject' || action === 'suspend') {
      setSheet(action);
      return;
    }
    Alert.alert(tr(`detail.confirm.${action}Title`, { name: vendor.name }), tr(`detail.confirm.${action}Body`), [
      { text: tr('reason.cancel'), style: 'cancel' },
      { text: tr(`detail.actions.${action}`), onPress: () => run(action) },
    ]);
  };

  const actions = availableActions(vendor.status);
  const address = [vendor.address.line1, vendor.address.line2, `${vendor.address.city}, ${vendor.address.state} ${vendor.address.postalCode}`, c.name]
    .filter(Boolean)
    .join('\n');

  return (
    <>
      <Stack.Screen options={{ title: vendor.name }} />
      <Screen edges={['bottom']} refreshing={refreshing} onRefresh={onRefresh} testID="admin-vendor-detail">
        <View style={{ gap: t.spacing.xl, maxWidth: t.layout.maxContentWidth, width: '100%', alignSelf: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
            <Avatar name={vendor.name} uri={vendor.logoUrl} color={vendor.brandColor} size={64} />
            <View style={{ flex: 1, gap: t.spacing.xs }}>
              <Text variant="h2" accessibilityRole="header">
                {vendor.name}
              </Text>
              <VendorStatusBadge status={vendor.status} />
            </View>
          </View>
          <CategoryBadges vendor={vendor} />
          {vendor.statusReason ? <Banner tone={vendor.status === 'APPROVED' ? 'info' : 'danger'} icon="information-outline" title={tr('detail.reason')} message={vendor.statusReason} /> : null}
          {!gstinOk ? <Banner tone="warning" icon="alert-outline" message={tr('detail.gstinInvalid')} /> : null}

          <Card>
            <SectionHeader title={tr('detail.business')} style={{ marginBottom: t.spacing.sm }} />
            <SummaryRow label={tr('detail.legalName')} value={vendor.legalName} />
            <SummaryRow label={c.taxLabel} value={vendor.taxId} mono />
            <SummaryRow label={tr('detail.website')} value={vendor.website} />
            <SummaryRow label={tr('detail.brandColor')} value={vendor.brandColor} mono />
            <SummaryRow label={tr('detail.ocpiPartyId')} value={vendor.ocpiPartyId} mono />
            <SummaryRow label={tr('detail.registered')} value={formatDay(vendor.createdAt)} />
            <SummaryRow label={tr('detail.updated')} value={formatDay(vendor.updatedAt)} />
          </Card>
          <Card>
            <SectionHeader title={tr('detail.contact')} style={{ marginBottom: t.spacing.sm }} />
            <SummaryRow label={tr('detail.supportEmail')} value={vendor.supportEmail} />
            <SummaryRow label={tr('detail.supportPhone')} value={vendor.supportPhone} />
            <SummaryRow label={tr('detail.address')} value={address} />
            <View style={{ flexDirection: 'row', gap: t.spacing.sm, marginTop: t.spacing.sm }}>
              <Button size="sm" variant="outline" leftIcon="email-outline" title={tr('detail.email')} onPress={() => Linking.openURL(`mailto:${vendor.supportEmail}`).catch(() => undefined)} />
              <Button size="sm" variant="outline" leftIcon="phone-outline" title={tr('detail.call')} onPress={() => Linking.openURL(`tel:${vendor.supportPhone.replace(/\s/g, '')}`).catch(() => undefined)} />
            </View>
          </Card>
          <Card>
            <SectionHeader title={tr('detail.network')} style={{ marginBottom: t.spacing.sm }} />
            <SummaryRow label={tr('detail.stations')} value={String(vendor.stationCount)} />
            <SummaryRow label={tr('detail.services')} value={String(vendor.serviceCount ?? 0)} />
            <SummaryRow label={tr('detail.rating')} value={vendor.rating.count > 0 ? `${formatRating(vendor.rating.average)} (${vendor.rating.count})` : '—'} />
          </Card>

          <CommissionCard vendor={vendor} />

          <View style={{ gap: t.spacing.sm }}>
            <SectionHeader title={tr('detail.moderation')} subtitle={tr(`detail.hint.${vendor.status}`)} />
            {actions.map((a) => (
              <Button
                key={a}
                testID={`admin-action-${a}`}
                title={tr(`detail.actions.${a}`)}
                leftIcon={a === 'approve' || a === 'reinstate' ? 'check-decagram' : a === 'reject' ? 'close-circle-outline' : 'pause-circle-outline'}
                variant={a === 'approve' || a === 'reinstate' ? 'primary' : 'danger'}
                loading={running === a}
                disabled={running !== null && running !== a}
                onPress={() => onAction(a)}
              />
            ))}
          </View>
        </View>
      </Screen>
      <ReasonSheet
        visible={sheet !== null}
        title={sheet === 'suspend' ? tr('detail.suspendTitle', { name: vendor.name }) : tr('detail.rejectTitle', { name: vendor.name })}
        message={sheet === 'suspend' ? tr('detail.suspendBody') : tr('detail.rejectBody')}
        confirmLabel={sheet === 'suspend' ? tr('detail.actions.suspend') : tr('detail.actions.reject')}
        suggestions={sheet === 'suspend' ? [tr('reason.suggest.kycExpired'), tr('reason.suggest.complaints')] : [tr('reason.suggest.gstinMismatch'), tr('reason.suggest.incomplete')]}
        loading={running === 'reject' || running === 'suspend'}
        onCancel={() => setSheet(null)}
        onConfirm={(reason) => sheet && run(sheet, reason)}
      />
    </>
  );
}
