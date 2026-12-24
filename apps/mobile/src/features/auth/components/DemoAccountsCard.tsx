import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Badge, Card, Icon, Text } from '@/components/ui';
import { haptics } from '@/services/haptics';
import { useTheme } from '@/theme';

import { DEMO_ACCOUNTS, DEMO_PASSWORD, type DemoAccount } from '../demoAccounts';

/** Demo-mode helper: one-tap fill of the seeded driver / vendor / admin credentials. */
export function DemoAccountsCard({ onSelect, disabled }: { onSelect: (account: DemoAccount) => void; disabled?: boolean }) {
  const t = useTheme();
  const { t: tr } = useTranslation('auth');
  return (
    <Card padding="lg" elevation={0} style={{ gap: t.spacing.md, borderStyle: 'dashed', borderColor: t.colors.borderStrong }} testID="demo-accounts">
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.spacing.sm }}>
        <Text variant="title" accessibilityRole="header" style={{ flexShrink: 1 }}>
          {tr('demo.title')}
        </Text>
        <Badge label={tr('demo.badge')} tone="info" icon="flask-outline" size="sm" />
      </View>
      <Text variant="caption" color="textMuted">
        {tr('demo.subtitle', { password: DEMO_PASSWORD })}
      </Text>
      <View style={{ gap: t.spacing.sm }}>
        {DEMO_ACCOUNTS.map((account) => {
          const role = tr(account.labelKey);
          return (
            <Pressable
              key={account.email}
              testID={`demo-fill-${account.role}`}
              accessibilityRole="button"
              accessibilityLabel={tr('demo.fillA11y', { role })}
              accessibilityHint={tr('demo.fillHint')}
              accessibilityState={{ disabled: !!disabled }}
              disabled={disabled}
              onPress={() => {
                haptics.selection();
                onSelect(account);
              }}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: t.spacing.md,
                minHeight: t.layout.minTouchTarget + t.spacing.sm,
                paddingHorizontal: t.spacing.md,
                paddingVertical: t.spacing.sm,
                borderRadius: t.radii.md,
                backgroundColor: pressed ? t.colors.primarySoft : t.colors.surfaceAlt,
                opacity: disabled ? 0.5 : 1,
              })}
            >
              <Icon name={account.icon} size={22} color="primary" />
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong">{role}</Text>
                <Text variant="caption" color="textMuted" numberOfLines={1}>
                  {account.email}
                </Text>
              </View>
              <Text variant="label" color="primary">
                {tr('demo.use')}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}
