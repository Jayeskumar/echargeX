import type { PartnerCategory } from '@echargex/shared';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { FadeInUp, Icon, Text } from '@/components/ui';
import { useTheme } from '@/theme';

import { BrandLogo } from './BrandLogo';

const SERVICES: { category: PartnerCategory; icon: string }[] = [
  { category: 'CHARGING_NETWORK', icon: 'ev-station' },
  { category: 'BATTERY_SWAP', icon: 'battery-sync' },
  { category: 'EV_SERVICE', icon: 'car-wrench' },
  { category: 'ROADSIDE_ASSISTANCE', icon: 'tow-truck' },
];

export interface AuthHeaderProps {
  title: string;
  subtitle?: string;
  /** Show the super-app services strip under the logo (sign-in / sign-up). */
  showServices?: boolean;
}

export function AuthHeader({ title, subtitle, showServices = false }: AuthHeaderProps) {
  const t = useTheme();
  const { t: tr } = useTranslation('auth');
  return (
    <View style={{ gap: t.spacing.lg, marginBottom: t.spacing.sm }}>
      <BrandLogo />
      {showServices ? (
        <FadeInUp>
          <LinearGradient
            colors={[t.colors.toneBg.brand, t.colors.surface]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: t.spacing.md,
              padding: t.spacing.md,
              borderRadius: t.radii.xl,
              borderWidth: 1,
              borderColor: t.colors.border,
            }}
          >
            <View style={{ flexDirection: 'row' }} accessible accessibilityLabel={tr('header.servicesA11y')}>
              {SERVICES.map((s, i) => {
                const c = t.colors.category[s.category];
                return (
                  <View
                    key={s.category}
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 18,
                      marginLeft: i === 0 ? 0 : -t.spacing.sm,
                      backgroundColor: c.soft,
                      borderWidth: 2,
                      borderColor: t.colors.surface,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Icon name={s.icon} size={18} color={c.onSoft} />
                  </View>
                );
              })}
            </View>
            <Text variant="captionStrong" color="textMuted" style={{ flex: 1 }}>
              {tr('header.tagline')}
            </Text>
          </LinearGradient>
        </FadeInUp>
      ) : null}
      <View style={{ gap: t.spacing.xs }}>
        <Text variant="h1" accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? (
          <Text variant="body" color="textMuted">
            {subtitle}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
