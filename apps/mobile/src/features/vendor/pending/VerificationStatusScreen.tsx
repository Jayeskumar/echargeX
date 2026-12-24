import type { Vendor } from '@echargex/shared';
import { format } from 'date-fns';
import { Image } from 'expo-image';
import { router, Stack } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';

import { getErrorMessage } from '@/api/errors';
import { useDemoApproveMyVendor, useMyVendor } from '@/api/hooks/vendor';
import { images } from '@/assets/images';
import { Banner, Button, Card, EmptyState, ErrorState, Icon, LoadingState, Screen, Text } from '@/components/ui';
import { env, isDemoMode } from '@/config/env';
import { analytics } from '@/services/analytics';
import { haptics } from '@/services/haptics';
import { logger } from '@/services/logger';
import { toast } from '@/stores/toast';
import { useTheme } from '@/theme';

import { useVendorSignOut } from '../account/useVendorSignOut';
import { VendorStatusBadge } from '../components/VendorStatusBadge';
import { VerificationTimeline, type TimelineStep } from '../components/VerificationTimeline';

function safeDate(iso: string): string {
  try {
    return format(new Date(iso), 'd MMM yyyy');
  } catch {
    return '';
  }
}

export function contactSupport(subject: string): void {
  const url = `mailto:${env.supportEmail}?subject=${encodeURIComponent(subject)}`;
  Linking.openURL(url).catch((e) => {
    logger.warn('vendor', 'Unable to open mail client', e);
    toast.info(env.supportEmail);
  });
}

function useTimeline(vendor: Vendor): TimelineStep[] {
  const { t: tr } = useTranslation('vendor');
  const submitted: TimelineStep = { title: tr('pending.timeline.submitted'), caption: safeDate(vendor.createdAt), state: 'done' };
  switch (vendor.status) {
    case 'PENDING':
      return [
        submitted,
        { title: tr('pending.timeline.review'), caption: tr('pending.timeline.reviewCaption'), state: 'current' },
        { title: tr('pending.timeline.verified'), caption: tr('pending.timeline.verifiedCaption'), state: 'upcoming' },
      ];
    case 'REJECTED':
      return [
        submitted,
        { title: tr('pending.timeline.reviewed'), caption: safeDate(vendor.updatedAt), state: 'done' },
        { title: tr('pending.timeline.rejected'), caption: vendor.statusReason, state: 'failed' },
      ];
    case 'SUSPENDED':
      return [
        submitted,
        { title: tr('pending.timeline.verified'), state: 'done' },
        { title: tr('pending.timeline.suspended'), caption: safeDate(vendor.updatedAt), state: 'failed' },
      ];
    default:
      return [submitted, { title: tr('pending.timeline.reviewed'), state: 'done' }, { title: tr('pending.timeline.verified'), state: 'done' }];
  }
}

export function VerificationStatusScreen() {
  const { t: tr } = useTranslation('vendor');
  const vendorQ = useMyVendor();
  const signOut = useVendorSignOut();

  if (vendorQ.isPending) return <LoadingState message={tr('loading')} />;
  if (vendorQ.isError) {
    return (
      <Screen edges={[]}>
        <ErrorState error={vendorQ.error} onRetry={() => vendorQ.refetch()} />
        <Button title={tr('account.signOut')} variant="ghost" onPress={signOut} />
      </Screen>
    );
  }
  return <VerificationStatusContent vendor={vendorQ.data} refreshing={vendorQ.isRefetching} onRefresh={() => vendorQ.refetch()} />;
}

function VerificationStatusContent({ vendor, refreshing, onRefresh }: { vendor: Vendor; refreshing: boolean; onRefresh: () => void }) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const timeline = useTimeline(vendor);
  const demoApprove = useDemoApproveMyVendor();
  const signOut = useVendorSignOut();

  if (vendor.status === 'APPROVED') {
    return (
      <Screen edges={['bottom']}>
        <Stack.Screen options={{ title: tr('pending.headerTitle') }} />
        <EmptyState
          icon="check-decagram"
          title={tr('pending.approvedTitle')}
          message={tr('pending.approvedBody', { name: vendor.name })}
          actionLabel={tr('pending.goToDashboard')}
          onAction={() => router.replace('/vendor')}
        />
      </Screen>
    );
  }

  const onSimulate = () => {
    demoApprove.mutate(undefined, {
      onSuccess: () => {
        haptics.success();
        analytics.track('vendor_demo_approved', { vendor_id: vendor.id });
        toast.success(tr('pending.demoApproved'));
        router.replace('/vendor');
      },
      onError: (e) => {
        haptics.error();
        toast.error(getErrorMessage(e));
      },
    });
  };

  const isPending = vendor.status === 'PENDING';
  const heading = isPending ? tr('pending.title') : vendor.status === 'REJECTED' ? tr('pending.rejectedTitle') : tr('pending.suspendedTitle');
  const body = isPending
    ? tr('pending.body', { name: vendor.name })
    : vendor.status === 'REJECTED'
      ? tr('pending.rejectedBody')
      : tr('pending.suspendedBody');

  return (
    <Screen edges={['bottom']} refreshing={refreshing} onRefresh={onRefresh} testID="vendor-verification-status">
      <Stack.Screen options={{ title: tr('pending.headerTitle'), headerBackVisible: false, gestureEnabled: false }} />
      <View style={{ gap: t.spacing.xl, maxWidth: t.layout.maxContentWidth, width: '100%', alignSelf: 'center' }}>
        <View style={{ alignItems: 'center', gap: t.spacing.md }}>
          {isPending ? (
            <Image
              source={images.empty.vendorPending}
              style={{ width: 240, height: 180 }}
              contentFit="contain"
              accessibilityLabel={tr('pending.illustrationA11y')}
            />
          ) : (
            <View
              style={{
                width: 88,
                height: 88,
                borderRadius: 44,
                backgroundColor: t.colors.toneBg.danger,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name={vendor.status === 'REJECTED' ? 'close-octagon-outline' : 'pause-circle-outline'} size={44} color={t.colors.toneFg.danger} />
            </View>
          )}
          <VendorStatusBadge status={vendor.status} />
          <Text variant="h2" align="center" accessibilityRole="header">
            {heading}
          </Text>
          <Text variant="callout" color="textMuted" align="center">
            {body}
          </Text>
        </View>

        {!isPending && vendor.statusReason ? (
          <Banner tone="danger" icon="information-outline" title={tr('pending.reasonTitle')} message={vendor.statusReason} />
        ) : null}

        <Card>
          <VerificationTimeline steps={timeline} />
        </Card>

        {isPending ? (
          <Card>
            <Text variant="title" accessibilityRole="header" style={{ marginBottom: t.spacing.sm }}>
              {tr('pending.nextTitle')}
            </Text>
            {(['next1', 'next2', 'next3'] as const).map((k, i) => (
              <View key={k} style={{ flexDirection: 'row', gap: t.spacing.md, paddingVertical: t.spacing.xs }}>
                <Text variant="bodyStrong" color="primary" tabular>
                  {i + 1}.
                </Text>
                <Text variant="callout" style={{ flex: 1 }}>
                  {tr(`pending.${k}`, { email: vendor.supportEmail })}
                </Text>
              </View>
            ))}
          </Card>
        ) : null}

        {isPending && isDemoMode ? (
          <Card style={{ borderStyle: 'dashed', borderColor: t.colors.warning }}>
            <View style={{ gap: t.spacing.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }}>
                <Icon name="flask-outline" size={20} color="warning" />
                <Text variant="overline" color="warning">
                  {tr('pending.demoLabel')}
                </Text>
              </View>
              <Text variant="callout" color="textMuted">
                {tr('pending.demoBody')}
              </Text>
              <Button
                testID="simulate-approval"
                title={tr('pending.demoButton')}
                variant="tonal"
                leftIcon="check-decagram"
                loading={demoApprove.isPending}
                onPress={onSimulate}
              />
            </View>
          </Card>
        ) : null}

        <View style={{ gap: t.spacing.sm }}>
          {isPending ? (
            <Button
              testID="start-drafting"
              title={tr('pending.startDrafting')}
              leftIcon="ev-station"
              onPress={() => router.replace('/vendor')}
            />
          ) : null}
          {vendor.status === 'REJECTED' ? (
            <Button
              title={tr('pending.updateDetails')}
              leftIcon="pencil-outline"
              onPress={() => router.push('/vendor/business-profile')}
            />
          ) : null}
          <Button
            title={tr('pending.contactSupport')}
            variant="outline"
            leftIcon="email-outline"
            onPress={() => contactSupport(tr('pending.supportSubject', { name: vendor.name, id: vendor.id }))}
          />
          <Button title={tr('account.switchToDriver')} variant="ghost" leftIcon="car-electric-outline" onPress={() => router.push('/explore')} />
          <Button title={tr('account.signOut')} variant="ghost" leftIcon="logout" onPress={signOut} />
        </View>
      </View>
    </Screen>
  );
}
