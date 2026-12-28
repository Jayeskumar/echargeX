import { PARTNER_CATEGORY_META, type PartnerCategory, type StationSearchResult } from '@echargex/shared';
import { router } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useActiveSession, useFavoriteStations, useServiceSearch, useStationSearch, useWallet } from '@/api/hooks';
import { ActionGrid, ActionTile, Avatar, Badge, Button, Card, Icon, SectionHeader, Skeleton, Text } from '@/components/ui';
import { isDemoMode } from '@/config/env';
import { ActiveSessionBanner } from '@/features/charging/ActiveSessionBanner';
import { openCategory } from '@/features/services/navigation';
import { FeaturedServicesStrip } from '@/features/services/ServicesHubScreen';
import { StationCard } from '@/features/station/StationCard';
import { useVendorMap } from '@/features/station/useVendorColors';
import { formatMoneyMinor, rewardPointsValueMinor } from '@/features/wallet/money';
import { TopUpSheet } from '@/features/wallet/TopUpSheet';
import { WalletBalanceCard } from '@/features/wallet/WalletBalanceCard';
import { useEnumLabels } from '@/i18n/enums';
import { useLocationStore } from '@/stores/location';
import { usePreferencesStore } from '@/stores/preferences';
import { selectIsSignedIn, useSessionStore } from '@/stores/session';
import { useTheme } from '@/theme';

import { greetingKey } from './greeting';
import { NearbyChargerCard } from './NearbyChargerCard';
import { RateServicePrompt } from './RateServicePrompt';

/** Quick actions, in order, mapped onto partner categories (labels are short, metadata drives icons). */
export const QUICK_ACTIONS: readonly { category: PartnerCategory; labelKey: string }[] = [
  { category: 'CHARGING_NETWORK', labelKey: 'home.quick.findCharger' },
  { category: 'BATTERY_SWAP', labelKey: 'home.quick.batterySwap' },
  { category: 'EV_SERVICE', labelKey: 'home.quick.service' },
  { category: 'ROADSIDE_ASSISTANCE', labelKey: 'home.quick.roadside' },
  { category: 'HOME_CHARGER_INSTALL', labelKey: 'home.quick.homeCharger' },
  { category: 'EV_RENTAL', labelKey: 'home.quick.rental' },
];

const openStation = (s: StationSearchResult) => router.push({ pathname: '/station/[id]', params: { id: s.id, source: 'home' } });

/** Super-app hub: greeting, wallet, live session, quick actions, nearby fast chargers, partner services, saved stations. */
export default function HomeScreen() {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const enums = useEnumLabels();
  const insets = useSafeAreaInsets();
  const signedIn = useSessionStore(selectIsSignedIn);
  const user = useSessionStore((s) => s.user);
  const center = useLocationStore((s) => s.effectiveCenter);
  const distanceUnit = usePreferencesStore((s) => s.distanceUnit);
  const wallet = useWallet();
  const active = useActiveSession();
  const nearby = useStationSearch({ center, radiusKm: 25, minPowerKw: 50, sort: 'DISTANCE', pageSize: 10 });
  const services = useServiceSearch({ lat: center.lat, lng: center.lng, radiusKm: 50, pageSize: 8 });
  const saved = useFavoriteStations(center);
  const vendorMap = useVendorMap();
  const [topUp, setTopUp] = useState(false);

  const refreshing = nearby.isRefetching || services.isRefetching || wallet.isRefetching;
  const onRefresh = useCallback(() => {
    nearby.refetch();
    services.refetch();
    if (signedIn) {
      wallet.refetch();
      active.refetch();
      saved.refetch();
    }
  }, [nearby, services, wallet, active, saved, signedIn]);

  const firstName = user?.name.split(/\s+/)[0];
  const savedItems = (saved.data ?? []).slice(0, 3);
  const enter = (i: number) => FadeInDown.delay(i * 60).duration(t.motion.slow);
  const section = { paddingHorizontal: t.layout.screenPadding };

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.background }}>
      <ScrollView
        testID="home-screen"
        contentContainerStyle={{ paddingTop: insets.top + t.spacing.lg, paddingBottom: t.spacing.huge, gap: t.spacing.xxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={t.colors.primary} colors={[t.colors.primary]} />}
        showsVerticalScrollIndicator={false}
      >
        {/* ---- Greeting ---- */}
        <Animated.View entering={enter(0)} style={[section, { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }]}>
          <View style={{ flex: 1, gap: t.spacing.xxs }}>
            <Text variant="callout" color="textMuted">
              {tr(greetingKey(new Date().getHours()))}
            </Text>
            <Text variant="h1" accessibilityRole="header" numberOfLines={2}>
              {firstName ? tr('home.hello', { name: firstName }) : tr('home.welcome')}
            </Text>
          </View>
          {isDemoMode ? <Badge tone="warning" size="sm" icon="flask-outline" label={tr('explore.demoData')} /> : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr('home.openProfile')}
            onPress={() => router.navigate('/profile')}
            hitSlop={6}
            style={{ minWidth: t.layout.minTouchTarget, minHeight: t.layout.minTouchTarget, alignItems: 'center', justifyContent: 'center' }}
          >
            {user ? <Avatar name={user.name} uri={user.avatarUrl} size={44} /> : <Icon name="account-circle-outline" size={40} color="textMuted" />}
          </Pressable>
        </Animated.View>

        {/* ---- Live session ---- */}
        {active.data ? (
          <View style={section}>
            <ActiveSessionBanner session={active.data} />
          </View>
        ) : null}

        {/* ---- Wallet / guest ---- */}
        <Animated.View entering={enter(1)} style={section}>
          {signedIn ? (
            <WalletBalanceCard wallet={wallet.data} loading={wallet.isPending} onTopUp={() => setTopUp(true)} onOpen={() => router.push('/wallet')} />
          ) : (
            <Card padding="xl" testID="home-guest-card">
              <View style={{ gap: t.spacing.md }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
                  <View style={{ width: 48, height: 48, borderRadius: t.radii.pill, backgroundColor: t.colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name="lightning-bolt" size={26} color={t.colors.toneFg.brand} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text variant="title">{tr('home.guestTitle')}</Text>
                    <Text variant="caption" color="textMuted">
                      {tr('home.guestMessage')}
                    </Text>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: t.spacing.sm }}>
                  <Button title={tr('kit.signIn')} style={{ flex: 1 }} onPress={() => router.push({ pathname: '/sign-in', params: { redirect: '/home' } })} testID="home-sign-in" />
                  <Button title={tr('kit.signUp')} variant="outline" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/sign-up', params: { redirect: '/home' } })} />
                </View>
              </View>
            </Card>
          )}
        </Animated.View>

        {/* ---- Rate a completed service (subtle, once) ---- */}
        {signedIn ? <RateServicePrompt style={section} /> : null}

        {/* ---- Quick actions ---- */}
        <Animated.View entering={enter(2)} style={[section, { gap: t.spacing.md }]}>
          <SectionHeader title={tr('home.quickTitle')} actionLabel={tr('home.allServices')} onAction={() => router.push('/services')} />
          <ActionGrid columns={3}>
            {QUICK_ACTIONS.map((a) => (
              <ActionTile
                key={a.category}
                testID={`quick-${a.category}`}
                icon={PARTNER_CATEGORY_META[a.category].icon}
                label={tr(a.labelKey)}
                accessibilityHint={enums.partnerCategoryDescription(a.category)}
                category={a.category}
                size="lg"
                onPress={() => openCategory(a.category)}
              />
            ))}
          </ActionGrid>
        </Animated.View>

        {/* ---- Nearby fast chargers ---- */}
        <Animated.View entering={enter(3)} style={{ gap: t.spacing.md }}>
          <SectionHeader style={section} title={tr('home.nearbyTitle')} subtitle={tr('home.nearbySubtitle')} actionLabel={tr('home.openMap')} onAction={() => router.navigate('/explore')} />
          {nearby.isPending ? (
            <ScrollView horizontal scrollEnabled={false} contentContainerStyle={{ gap: t.spacing.md, paddingHorizontal: t.layout.screenPadding }}>
              {Array.from({ length: 3 }, (_, i) => (
                <Skeleton key={i} width={232} height={190} radius={t.radii.lg} />
              ))}
            </ScrollView>
          ) : (nearby.data?.items.length ?? 0) === 0 ? (
            <Text variant="callout" color="textMuted" style={section}>
              {nearby.isError ? tr('home.nearbyError') : tr('home.nearbyEmpty')}
            </Text>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} decelerationRate="fast" snapToInterval={232 + t.spacing.md} contentContainerStyle={{ gap: t.spacing.md, paddingHorizontal: t.layout.screenPadding }}>
              {nearby.data!.items.map((s) => (
                <NearbyChargerCard key={s.id} station={s} onPress={openStation} distanceUnit={distanceUnit} />
              ))}
            </ScrollView>
          )}
        </Animated.View>

        {/* ---- Partner services ---- */}
        {(services.data?.items.length ?? 0) > 0 || services.isPending ? (
          <Animated.View entering={enter(4)} style={{ gap: t.spacing.md }}>
            <SectionHeader style={section} title={tr('home.servicesTitle')} subtitle={tr('home.servicesSubtitle')} actionLabel={tr('services.seeAll')} onAction={() => router.push('/services')} />
            {services.isPending ? (
              <View style={[section, { flexDirection: 'row', gap: t.spacing.md }]}>
                <Skeleton width={220} height={140} radius={t.radii.lg} />
                <Skeleton width={120} height={140} radius={t.radii.lg} />
              </View>
            ) : (
              <FeaturedServicesStrip services={services.data!.items} />
            )}
          </Animated.View>
        ) : null}

        {/* ---- Saved stations ---- */}
        {signedIn ? (
          <Animated.View entering={enter(5)} style={[section, { gap: t.spacing.md }]}>
            <SectionHeader title={tr('home.savedTitle')} actionLabel={savedItems.length ? tr('home.seeAllSaved') : undefined} onAction={() => router.push('/favorites')} />
            {saved.isPending ? (
              <Skeleton height={88} radius={t.radii.lg} />
            ) : savedItems.length ? (
              savedItems.map((s) => (
                <StationCard key={s.id} station={s} onPress={openStation} brandColor={vendorMap.get(s.vendorId)?.brandColor} distanceUnit={distanceUnit} />
              ))
            ) : (
              <Card onPress={() => router.navigate('/explore')} accessibilityLabel={tr('home.savedEmpty')}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
                  <Icon name="heart-outline" size={24} color="danger" />
                  <Text variant="callout" color="textMuted" style={{ flex: 1 }}>
                    {tr('home.savedEmpty')}
                  </Text>
                  <Icon name="chevron-right" size={22} color="textMuted" />
                </View>
              </Card>
            )}
          </Animated.View>
        ) : null}

        {/* ---- Rewards ---- */}
        {signedIn && wallet.data ? (
          <Animated.View entering={enter(6)} style={section}>
            <Card onPress={() => router.push('/wallet')} accessibilityLabel={tr('home.rewardsA11y', { count: wallet.data.rewardPoints })} testID="home-rewards">
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
                <View style={{ width: 48, height: 48, borderRadius: t.radii.pill, backgroundColor: t.colors.toneBg.warning, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="star-four-points" size={24} color={t.colors.toneFg.warning} />
                </View>
                <View style={{ flex: 1, gap: t.spacing.xxs }}>
                  <Text variant="title">{tr('wallet.rewardsTitle', { count: wallet.data.rewardPoints })}</Text>
                  <Text variant="caption" color="textMuted">
                    {tr('home.rewardsMessage', { value: formatMoneyMinor(rewardPointsValueMinor(wallet.data.rewardPoints), wallet.data.currency) })}
                  </Text>
                </View>
                <Icon name="chevron-right" size={22} color="textMuted" />
              </View>
            </Card>
          </Animated.View>
        ) : null}
      </ScrollView>
      {signedIn ? <TopUpSheet visible={topUp} onClose={() => setTopUp(false)} /> : null}
    </View>
  );
}
