import { router } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useCommissionPlans } from '@/api/hooks';
import { useMyVendor } from '@/api/hooks/vendor';
import { Avatar, Badge, Card, ListItem, ListSection, Screen, Skeleton, Text } from '@/components/ui';
import { env, isDemoMode } from '@/config/env';
import { useSessionStore } from '@/stores/session';
import { useTheme } from '@/theme';

import { formatPct, planById } from '../commerce/money';
import { VendorStatusBadge } from '../components/VendorStatusBadge';
import { countryOption } from '../constants';
import { PayoutAccountListRow } from '../payouts/PayoutEntryPoints';
import { contactSupport } from '../pending/VerificationStatusScreen';
import { useVendorSignOut } from './useVendorSignOut';

export function VendorAccountScreen() {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const user = useSessionStore((s) => s.user);
  const vendor = useMyVendor();
  const signOut = useVendorSignOut();
  const v = vendor.data;
  const plans = useCommissionPlans();
  const plan = planById(v?.commissionPlan, plans.data);
  const negotiated = typeof v?.commissionRateOverridePct === 'number';
  const planSub = negotiated
    ? tr('account.planNegotiatedSub', { plan: plan.name, rate: formatPct(v?.commissionRateOverridePct ?? plan.ratePct) })
    : tr('account.planSub', { plan: plan.name, rate: formatPct(plan.ratePct) });

  return (
    <Screen refreshing={vendor.isRefetching} onRefresh={() => vendor.refetch()} testID="vendor-account">
      <View style={{ gap: t.spacing.xl, maxWidth: t.layout.maxContentWidth, width: '100%', alignSelf: 'center' }}>
        <Text variant="h1" accessibilityRole="header">
          {tr('account.title')}
        </Text>
        <Card onPress={() => router.push('/vendor/business-profile')} accessibilityLabel={tr('account.editProfileA11y', { name: v?.name ?? '' })}>
          {v ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
              <Avatar name={v.name} uri={v.logoUrl} color={v.brandColor} size={56} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="h3" numberOfLines={1}>
                  {v.name}
                </Text>
                <Text variant="caption" color="textMuted" numberOfLines={1}>
                  {v.legalName}
                </Text>
                <Text variant="caption" color="textMuted" numberOfLines={1}>
                  {countryOption(v.address.country).taxLabel}: {v.taxId}
                </Text>
                <VendorStatusBadge status={v.status} size="sm" />
              </View>
            </View>
          ) : (
            <Skeleton height={64} />
          )}
        </Card>

        <ListSection title={tr('account.business')}>
          <ListItem icon="store-edit-outline" title={tr('account.businessProfile')} subtitle={tr('account.businessProfileSub')} onPress={() => router.push('/vendor/business-profile')} />
          <ListItem icon="handshake-outline" title={tr('account.plan')} subtitle={v ? planSub : undefined} onPress={() => router.push('/vendor/plan')} testID="account-plan-row" />
          <PayoutAccountListRow />
          <ListItem icon="key-variant" title={tr('account.apiKeys')} subtitle={tr('account.apiKeysSub')} onPress={() => router.push('/vendor/api-keys')} />
          <ListItem icon="ev-station" title={tr('account.stations')} subtitle={tr('account.stationsSub', { count: v?.stationCount ?? 0 })} onPress={() => router.push('/vendor/stations')} />
          <ListItem
            icon="account-group-outline"
            title={tr('account.team')}
            subtitle={tr('account.teamSub')}
            disabled
            right={<Badge label={tr('account.comingSoon')} tone="info" size="sm" />}
          />
        </ListSection>

        <ListSection title={tr('account.signedInAs')} footer={user?.email}>
          <ListItem icon="account-circle-outline" title={user?.name ?? '—'} subtitle={tr('account.roleVendorAdmin')} />
        </ListSection>

        <ListSection title={tr('account.app')}>
          <ListItem icon="cog-outline" title={tr('account.settings')} subtitle={tr('account.settingsSub')} onPress={() => router.push('/account/settings')} />
          <ListItem icon="car-electric-outline" title={tr('account.switchToDriver')} subtitle={tr('account.switchToDriverSub')} onPress={() => router.push('/home')} />
          <ListItem icon="lifebuoy" title={tr('account.support')} subtitle={env.supportEmail} onPress={() => contactSupport(tr('account.supportSubject', { name: v?.name ?? '' }))} />
        </ListSection>

        <ListSection footer={isDemoMode ? tr('account.demoFooter', { version: env.appVersion }) : tr('account.versionFooter', { version: env.appVersion })}>
          <ListItem icon="logout" title={tr('account.signOut')} destructive onPress={signOut} testID="vendor-sign-out" />
        </ListSection>
      </View>
    </Screen>
  );
}
