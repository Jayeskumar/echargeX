import { zodResolver } from '@hookform/resolvers/zod';
import { CONNECTOR_META, ISSUE_CATEGORIES, ISSUE_CATEGORY_META, type Connector } from '@echargex/shared';
import React from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Chip, Icon, Text, TextField } from '@/components/ui';
import { useEnumLabels } from '@/i18n/enums';
import { haptics } from '@/services/haptics';
import { useTheme } from '@/theme';
import { formatPower } from '@/utils/format';

import { ISSUE_DESCRIPTION_MAX, issueSchema, type IssueFormInput, type IssueFormValues } from './schemas';

export interface ReportIssueFormProps {
  connectors: Connector[];
  onSubmit: (values: IssueFormValues) => Promise<void> | void;
  submitting?: boolean;
}

/** Issue report: category (radio list), optional connector, description. */
export function ReportIssueForm({ connectors, onSubmit, submitting }: ReportIssueFormProps) {
  const t = useTheme();
  const { t: tr } = useTranslation('station');
  const enums = useEnumLabels();
  const { control, handleSubmit, formState } = useForm<IssueFormInput, unknown, IssueFormValues>({
    resolver: zodResolver(issueSchema),
    defaultValues: { category: undefined, connectorId: undefined, description: '' },
  });
  const msg = (key?: string) => (key ? tr(key, { max: ISSUE_DESCRIPTION_MAX }) : undefined);

  return (
    <View style={{ gap: t.spacing.xxl }}>
      <View style={{ gap: t.spacing.sm }}>
        <Text variant="title" accessibilityRole="header">
          {tr('report.categoryLabel')}
        </Text>
        <Controller
          control={control}
          name="category"
          render={({ field: { value, onChange } }) => (
            <View
              accessibilityRole="radiogroup"
              style={{ borderRadius: t.radii.lg, borderWidth: 1, borderColor: formState.errors.category ? t.colors.danger : t.colors.border, backgroundColor: t.colors.surface, overflow: 'hidden' }}
            >
              {ISSUE_CATEGORIES.map((c, i) => {
                const meta = ISSUE_CATEGORY_META[c];
                const label = enums.issueCategory(c);
                const selected = value === c;
                return (
                  <Pressable
                    key={c}
                    testID={`issue-${c}`}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    accessibilityLabel={label}
                    onPress={() => {
                      haptics.selection();
                      onChange(c);
                    }}
                    style={({ pressed }) => ({
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: t.spacing.md,
                      minHeight: 52,
                      paddingHorizontal: t.spacing.lg,
                      paddingVertical: t.spacing.sm,
                      borderTopWidth: i === 0 ? 0 : 1,
                      borderTopColor: t.colors.border,
                      backgroundColor: selected ? t.colors.primarySoft : pressed ? t.colors.surfaceAlt : 'transparent',
                    })}
                  >
                    <Icon name={meta.icon} size={22} color={selected ? t.colors.toneFg.brand : t.colors.textMuted} />
                    <Text variant="body" style={{ flex: 1 }}>
                      {label}
                    </Text>
                    <Icon name={selected ? 'radiobox-marked' : 'radiobox-blank'} size={22} color={selected ? t.colors.primary : t.colors.borderStrong} />
                  </Pressable>
                );
              })}
            </View>
          )}
        />
        {formState.errors.category ? (
          <Text variant="caption" color="danger" accessibilityLiveRegion="polite" testID="issue-category-error">
            {msg(formState.errors.category.message)}
          </Text>
        ) : null}
      </View>

      {connectors.length ? (
        <View style={{ gap: t.spacing.sm }}>
          <Text variant="label" color="textMuted">
            {tr('report.connectorLabel')}
          </Text>
          <Controller
            control={control}
            name="connectorId"
            render={({ field: { value, onChange } }) => (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>
                <Chip label={tr('report.connectorAny')} selected={!value} onPress={() => onChange(undefined)} />
                {connectors.map((c, i) => (
                  <Chip
                    key={c.id}
                    icon={CONNECTOR_META[c.type].icon}
                    label={`#${i + 1} ${CONNECTOR_META[c.type].short ?? c.type} · ${formatPower(c.maxPowerKw)}`}
                    selected={value === c.id}
                    onPress={() => onChange(c.id)}
                  />
                ))}
              </View>
            )}
          />
        </View>
      ) : null}

      <Controller
        control={control}
        name="description"
        render={({ field: { value, onChange, onBlur }, fieldState }) => (
          <TextField
            testID="issue-description"
            label={tr('report.descriptionLabel')}
            placeholder={tr('report.descriptionPlaceholder')}
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            multiline
            error={msg(fieldState.error?.message)}
          />
        )}
      />

      <View style={{ gap: t.spacing.sm }}>
        <Button testID="issue-submit" title={tr('report.submit')} onPress={() => void handleSubmit(onSubmit)()} loading={submitting} size="lg" />
        <Text variant="caption" color="textMuted" align="center">
          {tr('report.privacy')}
        </Text>
      </View>
    </View>
  );
}
