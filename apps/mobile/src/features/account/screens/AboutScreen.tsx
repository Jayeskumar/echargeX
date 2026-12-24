import { Stack } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Badge, Card, ListItem, ListSection, Screen, Text } from '@/components/ui';
import { env, isDemoMode } from '@/config/env';
import { BrandLogo } from '@/features/auth/components/BrandLogo';
import { useTheme } from '@/theme';

import { openInAppBrowser } from '../links';

const OPEN_SOURCE: { key: string; url: string; icon: string }[] = [
  { key: 'maplibre', url: 'https://maplibre.org', icon: 'map-outline' },
  { key: 'openfreemap', url: 'https://openfreemap.org', icon: 'layers-outline' },
  { key: 'osm', url: 'https://www.openstreetmap.org/copyright', icon: 'earth' },
  { key: 'expo', url: 'https://github.com/expo/expo', icon: 'react' },
  { key: 'mdi', url: 'https://pictogrammers.com/library/mdi/', icon: 'emoticon-outline' },
];

export default function AboutScreen() {
  const t = useTheme();
  const { t: tr } = useTranslation('account');
  const pillars = tr('about.pillars', { returnObjects: true }) as unknown;
  const pillarList = Array.isArray(pillars) ? pillars.filter((p): p is string => typeof p === 'string') : [];

  return (
    <Screen edges={['bottom']} testID="about-screen">
      <Stack.Screen options={{ title: tr('about.title') }} />
      <View style={{ width: '100%', maxWidth: t.layout.maxContentWidth, alignSelf: 'center', gap: t.spacing.xl }}>
        <View style={{ alignItems: 'center', gap: t.spacing.md, paddingVertical: t.spacing.lg }}>
          <BrandLogo size={56} />
          <Text variant="callout" color="textMuted" align="center">
            {tr('about.tagline')}
          </Text>
          <View style={{ flexDirection: 'row', gap: t.spacing.sm, flexWrap: 'wrap', justifyContent: 'center' }}>
            <Badge label={tr('about.version', { version: env.appVersion })} tone="neutral" icon="tag-outline" />
            <Badge label={env.variant} tone="info" icon="hammer-wrench" />
            <Badge label={isDemoMode ? tr('about.apiMock') : tr('about.apiHttp')} tone={isDemoMode ? 'warning' : 'success'} icon={isDemoMode ? 'flask-outline' : 'cloud-check-outline'} />
          </View>
        </View>

        <Card style={{ gap: t.spacing.md }}>
          <Text variant="h3" accessibilityRole="header">
            {tr('about.missionTitle')}
          </Text>
          <Text variant="body" color="textMuted">
            {tr('about.mission')}
          </Text>
          <View style={{ gap: t.spacing.sm }}>
            {pillarList.map((p) => (
              <Text key={p} variant="callout">
                {'•  '}
                {p}
              </Text>
            ))}
          </View>
        </Card>

        <ListSection title={tr('about.openSourceTitle')} footer={tr('about.openSourceFooter')}>
          {OPEN_SOURCE.map((o) => (
            <ListItem
              key={o.key}
              icon={o.icon}
              title={tr(`about.openSource.${o.key}.title`)}
              subtitle={tr(`about.openSource.${o.key}.subtitle`)}
              onPress={() => openInAppBrowser(o.url, t.colors.surface)}
              right={null}
            />
          ))}
        </ListSection>

        <Text variant="caption" color="textSubtle" align="center">
          {tr('about.copyright', { year: new Date().getFullYear() })}
        </Text>
      </View>
    </Screen>
  );
}
