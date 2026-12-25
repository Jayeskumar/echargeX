import { COMMISSION_PLAN_IDS, DEFAULT_COMMISSION_PLANS, PARTNER_CATEGORY_META, type CommissionPlanId, type Vendor } from '@echargex/shared';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, View } from 'react-native';

import { getErrorMessage } from '@/api/errors';
import { useCommissionPlans, useSetVendorCommission } from '@/api/hooks';
import { Badge, Button, Card, SectionHeader, SegmentedControl, Text, TextField } from '@/components/ui';
import { formatMinor, formatPct, keepOn, partnerCategories, planById, SAMPLE_SALES_MINOR } from '@/features/vendor/commerce/money';
import { analytics } from '@/services/analytics';
import { haptics } from '@/services/haptics';
import { toast } from '@/stores/toast';
import { useTheme } from '@/theme';

import { currentCommission, MAX_OVERRIDE_PCT, overrideToText, validateOverride } from '../commission';

/** Vendor categories as badges (shared by the detail screen). */
export function CategoryBadges({ vendor }: { vendor: Pick<Vendor, 'categories'> }) {
  const t = useTheme();
  const { t: tv } = useTranslation('vendor');
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.xs }}>
      {partnerCategories(vendor).map((c) => (
        <Badge key={c} icon={PARTNER_CATEGORY_META[c].icon} label={tv(`categories.${c}.label`, { defaultValue: PARTNER_CATEGORY_META[c].label })} tone="brand" size="sm" />
      ))}
    </View>
  );
}

/** Admin: change a partner's commission plan / negotiated rate (validated, confirmed). */
export function CommissionCard({ vendor }: { vendor: Vendor }) {
  const t = useTheme();
  const { t: tr } = useTranslation('admin');
  const plansQuery = useCommissionPlans();
  const plans = plansQuery.data ?? COMMISSION_PLAN_IDS.map((id) => DEFAULT_COMMISSION_PLANS[id]);
  const setCommission = useSetVendorCommission();
  const initial = currentCommission(vendor);
  const [plan, setPlan] = useState<CommissionPlanId>(initial.plan);
  const [overrideText, setOverrideText] = useState(overrideToText(initial.override));
  const [touched, setTouched] = useState(false);
  // Re-sync when the vendor changes on the server (after save / refresh).
  const [synced, setSynced] = useState(`${initial.plan}|${initial.override}`);
  if (synced !== `${initial.plan}|${initial.override}`) {
    setSynced(`${initial.plan}|${initial.override}`);
    setPlan(initial.plan);
    setOverrideText(overrideToText(initial.override));
    setTouched(false);
  }

  const parsed = validateOverride(overrideText);
  const selectedPlan = planById(plan, plans);
  const currentPlan = planById(initial.plan, plans);
  const effective = parsed.ok && parsed.value !== null ? parsed.value : selectedPlan.ratePct;
  const preview = keepOn(SAMPLE_SALES_MINOR, selectedPlan, parsed.ok ? parsed.value : null);
  const dirty = parsed.ok && (plan !== initial.plan || parsed.value !== initial.override);
  const error = touched && !parsed.ok ? tr(`commission.errors.${parsed.error}`, { max: MAX_OVERRIDE_PCT }) : undefined;
  const currentEffective = initial.override ?? currentPlan.ratePct;

  const save = () => {
    setTouched(true);
    if (!parsed.ok) {
      haptics.error();
      return;
    }
    const rate = formatPct(effective);
    Alert.alert(
      tr('commission.confirmTitle', { name: vendor.name }),
      tr('commission.confirmBody', { plan: selectedPlan.name, rate, from: formatPct(currentEffective) }),
      [
        { text: tr('reason.cancel'), style: 'cancel' },
        {
          text: tr('commission.confirm'),
          onPress: () =>
            setCommission.mutate(
              { id: vendor.id, plan, rateOverridePct: parsed.value },
              {
                onSuccess: (v) => {
                  haptics.success();
                  analytics.track('admin_vendor_commission_changed', { vendor_id: v.id, plan, override: parsed.value ?? -1 });
                  toast.success(tr('commission.saved', { name: v.name, rate }));
                },
                onError: (e) => {
                  haptics.error();
                  toast.error(getErrorMessage(e));
                },
              },
            ),
        },
      ],
    );
  };

  return (
    <Card testID="admin-commission">
      <View style={{ gap: t.spacing.md }}>
        <SectionHeader title={tr('commission.title')} subtitle={tr('commission.subtitle')} />
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: t.spacing.sm, flexWrap: 'wrap' }}>
          <Text variant="h2" tabular color="primary">
            {formatPct(currentEffective)}
          </Text>
          <Text variant="callout" color="textMuted">
            {initial.override !== null
              ? tr('commission.currentNegotiated', { plan: currentPlan.name, rate: formatPct(currentPlan.ratePct) })
              : tr('commission.currentPlan', { plan: currentPlan.name })}
          </Text>
        </View>
        <View style={{ gap: t.spacing.xs }}>
          <Text variant="label" color="textMuted">
            {tr('commission.plan')}
          </Text>
          <SegmentedControl<CommissionPlanId>
            value={plan}
            onChange={(p) => {
              haptics.selection();
              setPlan(p);
            }}
            options={plans.map((p) => ({ value: p.id, label: `${p.name} · ${formatPct(p.ratePct)}` }))}
          />
        </View>
        <TextField
          testID="admin-commission-override"
          label={tr('commission.override')}
          helper={tr('commission.overrideHelper', { rate: formatPct(selectedPlan.ratePct), max: MAX_OVERRIDE_PCT })}
          placeholder={String(selectedPlan.ratePct)}
          value={overrideText}
          onChangeText={setOverrideText}
          onBlur={() => setTouched(true)}
          keyboardType="decimal-pad"
          suffix="%"
          maxLength={6}
          error={error}
        />
        <View
          accessible
          accessibilityLiveRegion="polite"
          style={{ padding: t.spacing.md, borderRadius: t.radii.md, backgroundColor: t.colors.surfaceAlt, gap: t.spacing.xxs }}
        >
          <Text variant="captionStrong">
            {tr('commission.preview', { sales: formatMinor(SAMPLE_SALES_MINOR), keep: formatMinor(preview.netMinor), rate: formatPct(effective) })}
          </Text>
          <Text variant="caption" color="textMuted">
            {tr('commission.previewPlatform', { commission: formatMinor(preview.commissionMinor), gst: formatMinor(preview.taxOnCommissionMinor) })}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: t.spacing.sm }}>
          {dirty ? (
            <Button
              title={tr('commission.reset')}
              variant="ghost"
              onPress={() => {
                setPlan(initial.plan);
                setOverrideText(overrideToText(initial.override));
                setTouched(false);
              }}
              style={{ flex: 1 }}
            />
          ) : null}
          <Button
            testID="admin-commission-save"
            title={tr('commission.save')}
            leftIcon="percent-outline"
            loading={setCommission.isPending}
            disabled={!dirty && parsed.ok}
            onPress={save}
            style={{ flex: 2 }}
          />
        </View>
      </View>
    </Card>
  );
}
