import type { UserRole } from '@echargex/shared';
import { router } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useLogout, useMe } from '@/api/hooks/auth';
import { Avatar, Badge, Button, Card, Icon, ListItem, ListSection, Screen, Text } from '@/components/ui';
import { env } from '@/config/env';
import { BrandLogo } from '@/features/auth/components/BrandLogo';
import { selectIsSignedIn, useSessionStore } from '@/stores/session';
import { toast } from '@/stores/toast';
import { useTheme } from '@/theme';
import type { Tone } from '@/theme/tokens';

import { ConnectorBadges } from '../components/ConnectorBadges';
import { VersionFooter } from '../components/VersionFooter';
import { confirm } from '../confirm';
import { openSupportEmail } from '../links';
import { getPrimaryVehicle, vehicleDisplayName } from '../vehicleForm';

const ROLE_TONE: Record<UserRole, Tone> = { DRIVER: 'brand', VENDOR_ADMIN: 'info', PLATFORM_ADMIN: 'warning' };
const ROLE_ICON: Record<UserRole, string> = { DRIVER: 'steering', VENDOR_ADMIN: 'ev-station', PLATFORM_ADMIN: 'shield-crown-outline' };
const GUEST_BENEFITS = [
  { key: 'favourites', icon: 'heart-outline' },
  { key: 'vehicle', icon: 'car-electric' },
  { key: 'reviews', icon: 'star-outline' },
] as const;

export default function ProfileScreen() {
  const t = useTheme();
  const { t: tr } = useTranslation('account');
  const signedIn = useSessionStore(selectIsSignedIn);
  const user = useSessionStore((s) => s.user);
  const me = useMe();
  const logout = useLogout();

  const onSignOut = async () => {
    const ok = await confirm({
      title: tr('profile.signOutTitle'),
      message: tr('profile.signOutMessage'),
      confirmLabel: tr('profile.signOut'),
      cancelLabel: tr('common:actions.cancel'),
      destructive: true,
    });
    if (!ok) return;
    await logout.mutateAsync().catch(() => undefined);
    toast.info(tr('profile.signedOut'));
  };

  const helpAndAbout = (
    <ListSection title={tr('profile.sections.app')}>
      <ListItem icon="cog-outline" title={tr('profile.items.settings')} onPress={() => router.push('/account/settings')} testID="profile-settings" />
      <ListItem
        icon="lifebuoy"
        title={tr('profile.items.help')}
        subtitle={env.supportEmail}
        onPress={() =>
          openSupportEmail(
            env.supportEmail,
            tr('profile.helpSubject'),
            tr('profile.helpBody', { version: env.appVersion, variant: env.variant, userId: user?.id ?? 'guest' }),
          )
        }
      />
      <ListItem icon="information-outline" title={tr('profile.items.about')} onPress={() => router.push('/account/about')} />
      <ListItem icon="scale-balance" title={tr('profile.items.legal')} onPress={() => router.push('/account/legal')} />
    </ListSection>
  );

  const vendorCta = (
    <Card
      onPress={() => router.push('/vendor/register')}
      accessibilityLabel={`${tr('profile.vendorCta.title')}. ${tr('profile.vendorCta.body')}`}
      accessibilityHint={tr('profile.vendorCta.hint')}
      style={{ backgroundColor: t.colors.secondarySoft, borderColor: t.colors.secondarySoft }}
      testID="profile-vendor-cta"
    >
      <View style={{ flexDirection: 'row', gap: t.spacing.md, alignItems: 'center' }}>
        <View style={{ width: 48, height: 48, borderRadius: t.radii.lg, backgroundColor: t.colors.surface, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="ev-station" size={26} color="secondary" />
        </View>
        <View style={{ flex: 1, gap: t.spacing.xxs }}>
          <Text variant="title" color={t.colors.toneFg.info}>
            {tr('profile.vendorCta.title')}
          </Text>
          <Text variant="caption" color={t.colors.toneFg.info}>
            {tr('profile.vendorCta.body')}
          </Text>
        </View>
        <Icon name="arrow-right" size={22} color={t.colors.toneFg.info} />
      </View>
    </Card>
  );

  if (!signedIn || !user) {
    return (
      <Screen testID="profile-guest">
        <View style={{ width: '100%', maxWidth: t.layout.maxContentWidth, alignSelf: 'center', gap: t.spacing.xl }}>
          <Text variant="h1" accessibilityRole="header">
            {tr('profile.title')}
          </Text>
          <Card padding="xl" style={{ gap: t.spacing.lg }}>
            <BrandLogo size={32} />
            <View style={{ gap: t.spacing.xs }}>
              <Text variant="h2">{tr('profile.guest.title')}</Text>
              <Text variant="body" color="textMuted">
                {tr('profile.guest.subtitle')}
              </Text>
            </View>
            <View style={{ gap: t.spacing.md }}>
              {GUEST_BENEFITS.map(({ key: k, icon }) => (
                <View key={k} style={{ flexDirection: 'row', gap: t.spacing.md, alignItems: 'center' }}>
                  <View style={{ width: 36, height: 36, borderRadius: t.radii.md, backgroundColor: t.colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name={icon} size={20} color="primary" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text variant="bodyStrong">{tr(`profile.guest.benefits.${k}.title`)}</Text>
                    <Text variant="caption" color="textMuted">
                      {tr(`profile.guest.benefits.${k}.body`)}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
            <View style={{ gap: t.spacing.sm }}>
              <Button title={tr('profile.guest.signIn')} size="lg" fullWidth onPress={() => router.push('/sign-in')} testID="profile-sign-in" />
              <Button title={tr('profile.guest.signUp')} variant="outline" size="lg" fullWidth onPress={() => router.push('/sign-up')} testID="profile-sign-up" />
            </View>
          </Card>
          {vendorCta}
          {helpAndAbout}
          <VersionFooter />
        </View>
      </Screen>
    );
  }

  const primary = getPrimaryVehicle(user);
  const vehicleCount = user.vehicles.length;

  return (
    <Screen refreshing={me.isRefetching} onRefresh={() => me.refetch()} testID="profile-signed-in">
      <View style={{ width: '100%', maxWidth: t.layout.maxContentWidth, alignSelf: 'center', gap: t.spacing.xl }}>
        <Text variant="h1" accessibilityRole="header">
          {tr('profile.title')}
        </Text>

        <Card
          onPress={() => router.push('/account/edit-profile')}
          accessibilityLabel={tr('profile.headerA11y', { name: user.name, email: user.email, role: tr(`roles.${user.role}`) })}
          accessibilityHint={tr('profile.editHint')}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.lg }}>
            <Avatar name={user.name} uri={user.avatarUrl} size={64} />
            <View style={{ flex: 1, gap: t.spacing.xxs }}>
              <Text variant="h3" numberOfLines={2}>
                {user.name}
              </Text>
              <Text variant="callout" color="textMuted" numberOfLines={1}>
                {user.email}
              </Text>
              <Badge label={tr(`roles.${user.role}`)} tone={ROLE_TONE[user.role]} icon={ROLE_ICON[user.role]} size="sm" style={{ marginTop: t.spacing.xs }} />
            </View>
            <Icon name="pencil-outline" size={20} color="textSubtle" />
          </View>
        </Card>

        {user.role === 'VENDOR_ADMIN' ? (
          <Button title={tr('profile.vendorDashboard')} leftIcon="view-dashboard-outline" variant="secondary" size="lg" fullWidth onPress={() => router.push('/vendor')} testID="profile-vendor-dashboard" />
        ) : null}
        {user.role === 'PLATFORM_ADMIN' ? (
          <Button title={tr('profile.adminConsole')} leftIcon="shield-crown-outline" variant="secondary" size="lg" fullWidth onPress={() => router.push('/admin')} testID="profile-admin-console" />
        ) : null}

        <ListSection title={tr('profile.sections.account')}>
          <ListItem
            icon="car-electric"
            title={tr('profile.items.vehicles')}
            subtitle={
              primary
                ? tr('profile.primaryVehicle', { name: vehicleDisplayName(primary) })
                : vehicleCount > 0
                  ? tr('profile.vehicleCount', { n: vehicleCount })
                  : tr('profile.noVehicle')
            }
            value={vehicleCount > 0 ? String(vehicleCount) : undefined}
            onPress={() => router.push('/account/vehicles')}
            testID="profile-vehicles"
          />
          {primary && primary.connectorTypes.length > 0 ? (
            <View style={{ paddingHorizontal: t.spacing.lg, paddingBottom: t.spacing.md, paddingLeft: t.spacing.lg + 36 + t.spacing.md }}>
              <ConnectorBadges types={primary.connectorTypes} />
            </View>
          ) : null}
          <ListItem icon="wallet-outline" title={tr('profile.items.wallet')} onPress={() => router.push('/wallet')} testID="profile-wallet" />
          <ListItem icon="heart-outline" title={tr('profile.items.saved')} onPress={() => router.push('/favorites')} testID="profile-saved" />
          <ListItem icon="account-edit-outline" title={tr('profile.items.editProfile')} onPress={() => router.push('/account/edit-profile')} />
        </ListSection>

        {user.role === 'DRIVER' ? vendorCta : null}

        {helpAndAbout}

        <Button
          title={tr('profile.signOut')}
          leftIcon="logout"
          variant="outline"
          fullWidth
          loading={logout.isPending}
          onPress={onSignOut}
          testID="profile-sign-out"
        />
        <VersionFooter />
      </View>
    </Screen>
  );
}
