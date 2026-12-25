import { PARTNER_CATEGORIES, PARTNER_CATEGORY_META, type PartnerCategory } from '@echargex/shared';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Icon, PressableScale, Text } from '@/components/ui';
import { haptics } from '@/services/haptics';
import { useTheme } from '@/theme';

export interface CategoryGridProps {
  value: PartnerCategory[];
  onChange: (next: PartnerCategory[]) => void;
  error?: string;
  testID?: string;
}

/** Toggles a category in a selection, keeping the canonical PARTNER_CATEGORIES order. */
export function toggleCategory(value: readonly PartnerCategory[], c: PartnerCategory): PartnerCategory[] {
  const next = value.includes(c) ? value.filter((v) => v !== c) : [...value, c];
  return PARTNER_CATEGORIES.filter((k) => next.includes(k));
}

/** Multi-select grid of partner categories (icon, label, one-line description). */
export function CategoryGrid({ value, onChange, error, testID }: CategoryGridProps) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  return (
    <View style={{ gap: t.spacing.sm }} testID={testID}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>
        {PARTNER_CATEGORIES.map((c) => {
          const meta = PARTNER_CATEGORY_META[c];
          const selected = value.includes(c);
          const label = tr(`categories.${c}.label`, { defaultValue: meta.label });
          const description = tr(`categories.${c}.description`, { defaultValue: meta.description });
          const accent = t.colors.category[c];
          return (
            <PressableScale
              key={c}
              testID={`category-${c}`}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={`${label}. ${description}`}
              onPress={() => {
                haptics.selection();
                onChange(toggleCategory(value, c));
              }}
              containerStyle={{ flexBasis: '46%', flexGrow: 1 }}
              style={{
                flexGrow: 1,
                minHeight: t.layout.minTouchTarget * 2,
                padding: t.spacing.md,
                gap: t.spacing.xs,
                borderRadius: t.radii.lg,
                borderWidth: selected ? 2 : 1,
                borderColor: selected ? accent.accent : error ? t.colors.danger : t.colors.border,
                backgroundColor: selected ? accent.soft : t.colors.surface,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: t.radii.md,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: selected ? t.colors.surface : accent.soft,
                  }}
                >
                  <Icon name={meta.icon} size={20} color={accent.accent} />
                </View>
                <Icon name={selected ? 'check-circle' : 'checkbox-blank-circle-outline'} size={20} color={selected ? accent.accent : 'textSubtle'} />
              </View>
              <Text variant="bodyStrong" color={selected ? accent.onSoft : 'text'}>
                {label}
              </Text>
              <Text variant="caption" color="textMuted">
                {description}
              </Text>
            </PressableScale>
          );
        })}
      </View>
      {error ? (
        <Text variant="caption" color="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
