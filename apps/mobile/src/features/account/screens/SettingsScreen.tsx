import { router, Stack } from 'expo-router';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Linking, View } from 'react-native';

import { getErrorMessage } from '@/api/errors';
import { getApi } from '@/api/client';
import { useDeleteAccount } from '@/api/hooks/me';
import { Badge, ListItem, ListSection, Screen, SegmentedControl, Text } from '@/components/ui';
import { env, isDemoMode } from '@/config/env';
import i18n, { LANGUAGE_AUTONYMS, resolveLanguage, type LanguagePreference } from '@/i18n';
import { queryClient } from '@/providers/queryClient';
import { analytics } from '@/services/analytics';
import { haptics } from '@/services/haptics';
import { logger } from '@/services/logger';
import { useLocationStore } from '@/stores/location';
import { usePreferencesStore, type ThemeMode } from '@/stores/preferences';
import { selectIsSignedIn, useSessionStore } from '@/stores/session';
import { toast } from '@/stores/toast';
import { useTheme } from '@/theme';
import type { DistanceUnit } from '@/utils/format';

import { LanguageSheet } from '../components/LanguageSheet';
import { VersionFooter } from '../components/VersionFooter';
import { confirm } from '../confirm';
import { openSupportEmail } from '../links';
import { useLocationPermission } from '../useLocationPermission';

export default function SettingsScreen() {
  const t = useTheme();
  const { t: tr } = useTranslation('account');
  const themeMode = usePreferencesStore((s) => s.themeMode);
  const setThemeMode = usePreferencesStore((s) => s.setThemeMode);
  const language = usePreferencesStore((s) => s.language);
  const setLanguage = usePreferencesStore((s) => s.setLanguage);
  const distanceUnit = usePreferencesStore((s) => s.distanceUnit);
  const setDistanceUnit = usePreferencesStore((s) => s.setDistanceUnit);
  const recentSearches = usePreferencesStore((s) => s.recentSearches);
  const clearRecentSearches = usePreferencesStore((s) => s.clearRecentSearches);
  const signedIn = useSessionStore(selectIsSignedIn);
  const role = useSessionStore((s) => s.user?.role);
  const location = useLocationPermission();
  const deleteAccount = useDeleteAccount();
  const [resetting, setResetting] = useState(false);
  const [languageSheetOpen, setLanguageSheetOpen] = useState(false);

  const changeSetting = (setting: string, value: string) => analytics.track('settings_changed', { setting, value });

  const onLocationPress = async () => {
    if (location.status === 'undetermined' && location.canAskAgain) {
      await useLocationStore.getState().requestAndLocate();
      location.refresh();
      return;
    }
    Linking.openSettings().catch((e: unknown) => {
      logger.warn('settings', 'openSettings failed', e);
      toast.error(tr('settings.location.openFailed'));
    });
  };

  const onSelectLanguage = (next: LanguagePreference) => {
    setLanguageSheetOpen(false);
    if (next === language) return;
    haptics.selection();
    // The store applies it to i18next synchronously (see @/i18n), so the whole UI re-renders in place.
    setLanguage(next);
    changeSetting('language', next);
    AccessibilityInfo.announceForAccessibility(i18n.t('account:settings.language.changed', { language: LANGUAGE_AUTONYMS[resolveLanguage(next)] }));
  };

  const onClearSearches = async () => {
    const ok = await confirm({
      title: tr('settings.search.confirmTitle'),
      message: tr('settings.search.confirmMessage'),
      confirmLabel: tr('settings.search.clear'),
      cancelLabel: tr('common:actions.cancel'),
      destructive: true,
    });
    if (!ok) return;
    clearRecentSearches();
    changeSetting('recent_searches', 'cleared');
    toast.success(tr('settings.search.cleared'));
  };

  const onResetDemo = async () => {
    const ok = await confirm({
      title: tr('settings.demo.confirmTitle'),
      message: tr('settings.demo.confirmMessage'),
      confirmLabel: tr('settings.demo.reset'),
      cancelLabel: tr('common:actions.cancel'),
      destructive: true,
    });
    if (!ok) return;
    setResetting(true);
    try {
      await getApi().demo.reset();
      queryClient.clear();
      haptics.success();
      analytics.track('demo_data_reset');
      toast.success(tr('settings.demo.done'));
    } catch (e) {
      logger.error('settings', 'Demo reset failed', e);
      toast.error(getErrorMessage(e));
    } finally {
      setResetting(false);
    }
  };

  const onDeleteAccount = async () => {
    if (role === 'VENDOR_ADMIN' || role === 'PLATFORM_ADMIN') {
      const contact = await confirm({
        title: tr('settings.delete.blockedTitle'),
        message: tr(role === 'VENDOR_ADMIN' ? 'settings.delete.blockedVendor' : 'settings.delete.blockedAdmin'),
        confirmLabel: tr('settings.delete.contactSupport'),
        cancelLabel: tr('common:actions.close'),
      });
      if (contact) await openSupportEmail(env.supportEmail, tr('settings.delete.supportSubject'));
      return;
    }
    const first = await confirm({
      title: tr('settings.delete.confirmTitle'),
      message: tr('settings.delete.confirmMessage'),
      confirmLabel: tr('settings.delete.continue'),
      cancelLabel: tr('common:actions.cancel'),
      destructive: true,
    });
    if (!first) return;
    const second = await confirm({
      title: tr('settings.delete.finalTitle'),
      message: tr('settings.delete.finalMessage'),
      confirmLabel: tr('settings.delete.confirm'),
      cancelLabel: tr('settings.delete.keep'),
      destructive: true,
    });
    if (!second) return;
    try {
      await deleteAccount.mutateAsync();
      haptics.success();
      toast.success(tr('settings.delete.done'));
      router.replace('/');
    } catch (e) {
      haptics.error();
      toast.error(getErrorMessage(e));
    }
  };

  const locationValue = tr(`settings.location.status.${location.status}`);
  const locationSubtitle =
    location.status === 'granted'
      ? tr('settings.location.grantedHint')
      : location.status === 'undetermined' && location.canAskAgain
        ? tr('settings.location.askHint')
        : tr('settings.location.deniedHint');

  return (
    <Screen edges={['bottom']} testID="settings-screen">
      <Stack.Screen options={{ title: tr('settings.title') }} />
      <View style={{ width: '100%', maxWidth: t.layout.maxContentWidth, alignSelf: 'center', gap: t.spacing.xl }}>
        {isDemoMode ? <Badge label={tr('demoBadge')} tone="info" icon="flask-outline" /> : null}

        <View style={{ gap: t.spacing.sm }}>
          <Text variant="overline" color="textMuted" style={{ paddingHorizontal: t.spacing.xs }}>
            {tr('settings.appearance.title')}
          </Text>
          <SegmentedControl<ThemeMode>
            value={themeMode}
            onChange={(v) => {
              setThemeMode(v);
              changeSetting('theme_mode', v);
            }}
            options={[
              { value: 'system', label: tr('settings.appearance.system'), icon: 'theme-light-dark' },
              { value: 'light', label: tr('settings.appearance.light'), icon: 'white-balance-sunny' },
              { value: 'dark', label: tr('settings.appearance.dark'), icon: 'weather-night' },
            ]}
          />
        </View>

        <View style={{ gap: t.spacing.sm }}>
          <Text variant="overline" color="textMuted" style={{ paddingHorizontal: t.spacing.xs }}>
            {tr('settings.units.title')}
          </Text>
          <SegmentedControl<DistanceUnit>
            value={distanceUnit}
            onChange={(v) => {
              setDistanceUnit(v);
              changeSetting('distance_unit', v);
            }}
            options={[
              { value: 'km', label: tr('settings.units.km') },
              { value: 'mi', label: tr('settings.units.mi') },
            ]}
          />
        </View>

        <ListSection title={tr('settings.privacy.title')} footer={tr('settings.privacy.footer')}>
          <ListItem
            icon="crosshairs-gps"
            title={tr('settings.location.title')}
            subtitle={locationSubtitle}
            value={locationValue}
            onPress={onLocationPress}
            testID="settings-location"
          />
          <ListItem
            icon="history"
            title={tr('settings.search.title')}
            subtitle={recentSearches.length ? tr('settings.search.count', { n: recentSearches.length }) : tr('settings.search.empty')}
            onPress={onClearSearches}
            disabled={recentSearches.length === 0}
            chevron={false}
            testID="settings-clear-searches"
          />
          <ListItem icon="shield-lock-outline" title={tr('settings.privacy.legal')} onPress={() => router.push('/account/legal')} />
        </ListSection>

        <ListSection title={tr('settings.general.title')}>
          <ListItem icon="bell-outline" title={tr('settings.notifications.title')} subtitle={tr('settings.notifications.subtitle')} value={tr('comingSoon')} disabled />
          <ListItem
            icon="translate"
            title={tr('settings.language.title')}
            // The current choice goes in the subtitle (not `value`) so screen readers announce it with the title.
            subtitle={language === 'system' ? tr('settings.language.systemValue', { language: LANGUAGE_AUTONYMS[resolveLanguage('system')] }) : LANGUAGE_AUTONYMS[language]}
            onPress={() => setLanguageSheetOpen(true)}
            testID="settings-language"
          />
        </ListSection>

        {isDemoMode ? (
          <ListSection title={tr('settings.demo.title')} footer={tr('settings.demo.footer')}>
            <ListItem
              icon="database-refresh-outline"
              title={resetting ? tr('settings.demo.resetting') : tr('settings.demo.reset')}
              onPress={onResetDemo}
              disabled={resetting}
              chevron={false}
              testID="settings-reset-demo"
            />
          </ListSection>
        ) : null}

        <ListSection title={tr('settings.support.title')}>
          <ListItem icon="information-outline" title={tr('profile.items.about')} onPress={() => router.push('/account/about')} />
          <ListItem icon="bug-outline" title={tr('settings.support.diagnostics')} subtitle={tr('settings.support.diagnosticsHint')} onPress={() => router.push('/account/diagnostics')} />
        </ListSection>

        {signedIn ? (
          <ListSection title={tr('settings.delete.section')} footer={tr('settings.delete.footer')}>
            <ListItem
              icon="delete-forever-outline"
              title={deleteAccount.isPending ? tr('settings.delete.deleting') : tr('settings.delete.title')}
              destructive
              onPress={onDeleteAccount}
              disabled={deleteAccount.isPending}
              chevron={false}
              testID="settings-delete-account"
            />
          </ListSection>
        ) : null}

        <VersionFooter />
      </View>
      <LanguageSheet visible={languageSheetOpen} value={language} onSelect={onSelectLanguage} onClose={() => setLanguageSheetOpen(false)} />
    </Screen>
  );
}
