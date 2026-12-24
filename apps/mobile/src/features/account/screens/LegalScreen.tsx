import { Stack } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Card, Icon, ListItem, ListSection, Screen, Text } from '@/components/ui';
import { env } from '@/config/env';
import { useSessionStore } from '@/stores/session';
import { useTheme } from '@/theme';

import { openInAppBrowser, openSupportEmail } from '../links';

const DATA_ITEMS = [
  { key: 'account', icon: 'account-outline' },
  { key: 'vehicles', icon: 'car-electric-outline' },
  { key: 'activity', icon: 'star-outline' },
  { key: 'location', icon: 'crosshairs-gps' },
  { key: 'diagnostics', icon: 'chart-box-outline' },
] as const;

const RIGHTS = ['access', 'correction', 'erasure', 'withdraw', 'grievance'] as const;

export default function LegalScreen() {
  const t = useTheme();
  const { t: tr } = useTranslation('account');
  const userId = useSessionStore((s) => s.user?.id);

  return (
    <Screen edges={['bottom']} testID="legal-screen">
      <Stack.Screen options={{ title: tr('legal.title') }} />
      <View style={{ width: '100%', maxWidth: t.layout.maxContentWidth, alignSelf: 'center', gap: t.spacing.xl }}>
        <ListSection title={tr('legal.documents')}>
          <ListItem icon="file-document-outline" title={tr('legal.terms')} subtitle={tr('legal.opensInBrowser')} onPress={() => openInAppBrowser(env.termsUrl, t.colors.surface)} />
          <ListItem icon="shield-lock-outline" title={tr('legal.privacy')} subtitle={tr('legal.opensInBrowser')} onPress={() => openInAppBrowser(env.privacyUrl, t.colors.surface)} />
        </ListSection>

        <Card style={{ gap: t.spacing.lg }}>
          <View style={{ gap: t.spacing.xs }}>
            <Text variant="overline" color="primary">
              {tr('legal.dpdp.eyebrow')}
            </Text>
            <Text variant="h3" accessibilityRole="header">
              {tr('legal.dpdp.title')}
            </Text>
            <Text variant="callout" color="textMuted">
              {tr('legal.dpdp.intro')}
            </Text>
          </View>

          <View style={{ gap: t.spacing.md }}>
            <Text variant="title">{tr('legal.dpdp.collectTitle')}</Text>
            {DATA_ITEMS.map((d) => (
              <View key={d.key} style={{ flexDirection: 'row', gap: t.spacing.md }}>
                <Icon name={d.icon} size={20} color="primary" style={{ marginTop: t.spacing.xxs }} />
                <View style={{ flex: 1 }}>
                  <Text variant="bodyStrong">{tr(`legal.dpdp.data.${d.key}.title`)}</Text>
                  <Text variant="caption" color="textMuted">
                    {tr(`legal.dpdp.data.${d.key}.body`)}
                  </Text>
                </View>
              </View>
            ))}
          </View>

          <View style={{ gap: t.spacing.sm }}>
            <Text variant="title">{tr('legal.dpdp.rightsTitle')}</Text>
            {RIGHTS.map((r) => (
              <View key={r} style={{ flexDirection: 'row', gap: t.spacing.sm }}>
                <Icon name="check-circle-outline" size={18} color="success" style={{ marginTop: t.spacing.xxs }} />
                <Text variant="callout" style={{ flex: 1 }}>
                  {tr(`legal.dpdp.rights.${r}`)}
                </Text>
              </View>
            ))}
          </View>

          <Text variant="caption" color="textMuted">
            {tr('legal.dpdp.noSale')}
          </Text>
        </Card>

        <ListSection title={tr('legal.yourData')} footer={tr('legal.yourDataFooter', { email: env.supportEmail })}>
          <ListItem
            icon="download-outline"
            title={tr('legal.requestData')}
            onPress={() => openSupportEmail(env.supportEmail, tr('legal.requestDataSubject'), tr('legal.requestDataBody', { userId: userId ?? '-' }))}
          />
          <ListItem
            icon="account-voice"
            title={tr('legal.grievance')}
            onPress={() => openSupportEmail(env.supportEmail, tr('legal.grievanceSubject'))}
          />
        </ListSection>

        <Text variant="caption" color="textSubtle" align="center">
          {tr('legal.lastUpdated')}
        </Text>
      </View>
    </Screen>
  );
}
