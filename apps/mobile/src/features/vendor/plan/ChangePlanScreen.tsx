import {
  canChangePlanSelfServe,
  COMMISSION_PLAN_IDS,
  COMMISSION_TAX_PCT,
  PLAN_CHANGE_COOLDOWN_DAYS,
  type CommissionPlanId,
  type Vendor,
} from '@echargex/shared';
import { useLocalSearchParams } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { getErrorMessage, isApiError } from '@/api/errors';
import { useChangeCommissionPlan, useCommissionPlans, useMyVendor, useVendorEarnings } from '@/api/hooks';
import { Banner, Button, Divider, ErrorState, Icon, LoadingState, Screen, Sheet, Skeleton, Text } from '@/components/ui';
import { analytics } from '@/services/analytics';
import { haptics } from '@/services/haptics';
import { logger } from '@/services/logger';
import { toast } from '@/stores/toast';
import { useTheme } from '@/theme';

import { formatDate, formatMinor, formatPct } from '../commerce/money';
import { goBackOr } from '../navigation';
import { contactSupport } from '../pending/VerificationStatusScreen';
import { PlanOptionCard } from './PlanOptionCard';
import { comparePlans, cooldownEnd, parsePlanConflict, planChangeLock, resolvePlans, type PlanChangeLock, type PlanOutcome } from './planMath';

const isPlanId = (v: unknown): v is CommissionPlanId => typeof v === 'string' && (COMMISSION_PLAN_IDS as readonly string[]).includes(v);

/** /vendor/plan — compare plans on the partner's own sales and switch self-serve. `?plan=GROWTH` preselects. */
export function ChangePlanScreen() {
  const { t: tr } = useTranslation('vendor');
  const vendor = useMyVendor();
  if (vendor.isPending) return <LoadingState message={tr('loading')} />;
  if (vendor.isError) {
    return (
      <Screen edges={[]}>
        <ErrorState error={vendor.error} onRetry={() => vendor.refetch()} />
      </Screen>
    );
  }
  return <ChangePlanBody vendor={vendor.data} refetchVendor={() => void vendor.refetch()} />;
}

function ChangePlanBody({ vendor, refetchVendor }: { vendor: Vendor; refetchVendor: () => void }) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const params = useLocalSearchParams<{ plan?: string }>();
  const plansQuery = useCommissionPlans();
  const earnings = useVendorEarnings(30);
  const change = useChangeCommissionPlan();

  const plans = useMemo(() => resolvePlans(plansQuery.data), [plansQuery.data]);
  const currentId: CommissionPlanId = vendor.commissionPlan ?? 'STARTER';
  const e = earnings.data;
  const comparison = useMemo(
    () =>
      comparePlans({
        plans,
        currentPlanId: currentId,
        overridePct: vendor.commissionRateOverridePct,
        grossMinor: e?.grossMinor ?? 0,
        periodDays: e?.periodDays ?? 30,
        transactions: e?.transactions ?? 0,
      }),
    [plans, currentId, vendor.commissionRateOverridePct, e?.grossMinor, e?.periodDays, e?.transactions],
  );

  // A 409 from the server can arrive before our cached vendor knows why (e.g. changed on another device).
  const [serverLock, setServerLock] = useState<PlanChangeLock | null>(null);
  const [problem, setProblem] = useState<string>();
  const lock = planChangeLock(vendor) ?? serverLock;
  const [picked, setPicked] = useState<CommissionPlanId>(isPlanId(params.plan) ? params.plan : currentId);
  const selectedId = lock ? currentId : picked;
  const target = comparison.outcomes.find((o) => o.plan.id === selectedId) ?? comparison.current;
  const isChange = selectedId !== currentId;
  const [confirming, setConfirming] = useState(false);

  const onSelect = useCallback((id: CommissionPlanId) => {
    setProblem(undefined);
    setPicked(id);
  }, []);

  const openConfirm = () => {
    // Same rules the server applies; checked first so a blocked change never leaves the device.
    const check = canChangePlanSelfServe(vendor, selectedId);
    if (!check.ok) {
      haptics.warning();
      if (check.reason === 'COOLDOWN' && check.availableAt) setServerLock({ reason: 'COOLDOWN', availableAt: check.availableAt });
      setProblem(check.reason === 'SAME_PLAN' ? tr('changePlan.ctaCurrent') : tr('changePlan.conflictGeneric'));
      return;
    }
    haptics.light();
    setConfirming(true);
  };

  const onConfirm = () => {
    const plan = target.plan;
    change.mutate(
      { plan: plan.id },
      {
        onSuccess: (saved) => {
          haptics.success();
          analytics.track('vendor_plan_changed', { from: currentId, to: saved.commissionPlan ?? plan.id, basis: comparison.basis });
          toast.success(tr('changePlan.success', { plan: plan.name, rate: formatPct(plan.ratePct) }));
          setConfirming(false);
          goBackOr('/vendor/earnings');
        },
        onError: (err) => {
          haptics.error();
          setConfirming(false);
          const conflict = parsePlanConflict(err);
          if (conflict) {
            logger.warn('vendor', 'Plan change refused by server', { reason: conflict.reason ?? 'UNKNOWN' });
            if (conflict.reason === 'COOLDOWN' && conflict.availableAt) {
              setServerLock({ reason: 'COOLDOWN', availableAt: conflict.availableAt });
              setProblem(undefined);
            } else if (conflict.reason === 'COOLDOWN') {
              // No date from the server: say so plainly; the vendor refetch below brings the exact date.
              setProblem(conflict.message || tr('changePlan.conflictGeneric'));
            } else if (conflict.reason === 'NEGOTIATED_RATE') {
              setProblem(tr('changePlan.conflictNegotiated'));
            } else {
              setProblem(tr('changePlan.conflictGeneric'));
            }
            refetchVendor();
            return;
          }
          if (isApiError(err) && err.code === 'FORBIDDEN') refetchVendor();
          setProblem(getErrorMessage(err));
        },
      },
    );
  };

  const cur = target.plan.currency;
  const footer = lock ? (
    <Button title={tr('changePlan.ctaLocked')} disabled testID="plan-submit" />
  ) : (
    <Button
      testID="plan-submit"
      title={isChange ? tr('changePlan.cta', { plan: target.plan.name }) : tr('changePlan.ctaCurrent')}
      disabled={!isChange || change.isPending}
      loading={change.isPending}
      onPress={openConfirm}
    />
  );

  return (
    <Screen edges={[]} testID="change-plan" footer={footer}>
      <View style={{ gap: t.spacing.lg, maxWidth: t.layout.maxContentWidth, width: '100%', alignSelf: 'center' }}>
        <View style={{ gap: t.spacing.xs }}>
          <Text variant="h1" accessibilityRole="header">
            {tr('changePlan.title')}
          </Text>
          <Text variant="callout" color="textMuted">
            {tr('changePlan.subtitle')}
          </Text>
        </View>

        {/* A lock explains itself; the generic problem banner is only for anything else. */}
        {lock ? <LockBanner lock={lock} vendorName={vendor.name} /> : problem ? <Banner tone="danger" icon="alert-circle-outline" message={problem} /> : null}

        {earnings.isPending ? (
          <View style={{ gap: t.spacing.md }} accessible accessibilityLabel={tr('loading')}>
            <Skeleton height={18} width="70%" />
            {plans.map((p) => (
              <Skeleton key={p.id} height={196} radius={t.radii.xl} />
            ))}
          </View>
        ) : (
          <>
            <View style={{ flexDirection: 'row', gap: t.spacing.sm, alignItems: 'flex-start' }} testID="plan-basis">
              <Icon name={comparison.basis === 'ACTUAL' ? 'chart-line' : 'calculator-variant-outline'} size={18} color="textMuted" />
              <Text variant="callout" color="textMuted" style={{ flex: 1 }}>
                {comparison.basis === 'ACTUAL'
                  ? tr('changePlan.basisActual', { gross: formatMinor(comparison.monthlyGrossMinor, cur), count: e?.transactions ?? 0 })
                  : earnings.isError
                    ? tr('changePlan.basisUnavailable', { gross: formatMinor(comparison.monthlyGrossMinor, cur) })
                    : tr('changePlan.basisExample', { gross: formatMinor(comparison.monthlyGrossMinor, cur) })}
              </Text>
            </View>
            <View accessibilityRole="radiogroup" accessibilityLabel={tr('changePlan.groupA11y')} style={{ gap: t.spacing.md }}>
              {comparison.outcomes.map((o) => (
                <PlanOptionCard
                  key={o.plan.id}
                  outcome={o}
                  basis={comparison.basis}
                  monthlyGrossMinor={comparison.monthlyGrossMinor}
                  selected={o.plan.id === selectedId}
                  disabled={!!lock}
                  onSelect={onSelect}
                />
              ))}
            </View>
            <Text variant="caption" color="textSubtle">
              {tr('changePlan.method', { gst: COMMISSION_TAX_PCT })}
            </Text>
          </>
        )}
      </View>

      <ConfirmPlanSheet
        visible={confirming && isChange && !lock}
        outcome={target}
        basis={comparison.basis}
        monthlyGrossMinor={comparison.monthlyGrossMinor}
        pending={change.isPending}
        onClose={() => {
          if (!change.isPending) setConfirming(false);
        }}
        onConfirm={onConfirm}
      />
    </Screen>
  );
}

function LockBanner({ lock, vendorName }: { lock: PlanChangeLock; vendorName: string }) {
  const { t: tr } = useTranslation('vendor');
  switch (lock.reason) {
    case 'NEGOTIATED_RATE':
      return (
        <Banner
          tone="info"
          icon="handshake-outline"
          title={tr('changePlan.negotiatedTitle', { rate: formatPct(lock.ratePct) })}
          message={tr('changePlan.negotiatedBody')}
          actionLabel={tr('changePlan.negotiatedCta')}
          onAction={() => contactSupport(tr('changePlan.negotiatedSubject', { name: vendorName }))}
        />
      );
    case 'COOLDOWN':
      return (
        <Banner
          tone="warning"
          icon="calendar-lock"
          title={tr('changePlan.cooldownTitle', { date: formatDate(lock.availableAt) })}
          message={tr('changePlan.cooldownBody', { count: PLAN_CHANGE_COOLDOWN_DAYS })}
        />
      );
    case 'INACTIVE':
      return (
        <Banner
          tone="danger"
          icon="lock-outline"
          title={tr('changePlan.inactiveTitle')}
          message={tr(lock.status === 'SUSPENDED' ? 'changePlan.inactiveSuspended' : 'changePlan.inactiveRejected')}
          actionLabel={tr('changePlan.negotiatedCta')}
          onAction={() => contactSupport(tr('changePlan.negotiatedSubject', { name: vendorName }))}
        />
      );
  }
}

function TermRow({ icon, label, value, note }: { icon: string; label: string; value: string; note?: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: t.spacing.md, paddingVertical: t.spacing.sm }} accessible accessibilityLabel={[label, value, note].filter(Boolean).join(': ')}>
      <Icon name={icon} size={20} color="primary" />
      <View style={{ flex: 1, gap: t.spacing.xxs }}>
        <Text variant="caption" color="textMuted">
          {label}
        </Text>
        <Text variant="bodyStrong">{value}</Text>
        {note ? (
          <Text variant="caption" color="textMuted">
            {note}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function ConfirmPlanSheet({
  visible,
  outcome,
  basis,
  monthlyGrossMinor,
  pending,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  outcome: PlanOutcome;
  basis: 'ACTUAL' | 'EXAMPLE';
  monthlyGrossMinor: number;
  pending: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const { t: tr } = useTranslation('vendor');
  const { plan } = outcome;
  const cur = plan.currency;
  const nextChange = formatDate(cooldownEnd(new Date()).toISOString());
  const kept = formatMinor(outcome.keptMinor, cur);
  const delta =
    outcome.deltaVsCurrentMinor >= 0
      ? tr('changePlan.deltaMore', { amount: formatMinor(outcome.deltaVsCurrentMinor, cur) })
      : tr('changePlan.deltaLess', { amount: formatMinor(-outcome.deltaVsCurrentMinor, cur) });
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      dismissible={!pending}
      title={tr('changePlan.confirmTitle', { plan: plan.name })}
      subtitle={tr('changePlan.confirmSubtitle')}
      testID="plan-confirm"
      footer={
        <>
          <Button testID="plan-confirm-submit" title={tr('changePlan.confirm', { plan: plan.name })} loading={pending} onPress={onConfirm} />
          <Button title={tr('changePlan.cancel')} variant="ghost" disabled={pending} onPress={onClose} />
        </>
      }
    >
      <View>
        <TermRow icon="percent-outline" label={tr('changePlan.confirmRate')} value={tr('changePlan.confirmRateValue', { rate: formatPct(plan.ratePct), gst: COMMISSION_TAX_PCT })} />
        <Divider />
        <TermRow
          icon="calendar-month-outline"
          label={tr('changePlan.confirmFee')}
          value={plan.monthlyFeeMinor > 0 ? tr('plans.perMonth', { amount: formatMinor(plan.monthlyFeeMinor, cur) }) : tr('plans.noMonthlyFee')}
        />
        <Divider />
        <TermRow icon="lightning-bolt-outline" label={tr('changePlan.confirmEffective')} value={tr('changePlan.confirmEffectiveValue')} note={tr('changePlan.confirmEffectiveNote')} />
        <Divider />
        <TermRow icon="calendar-lock" label={tr('changePlan.confirmNextChange')} value={tr('changePlan.confirmNextChangeValue', { count: PLAN_CHANGE_COOLDOWN_DAYS, date: nextChange })} />
      </View>
      <Banner
        tone="success"
        icon="wallet-outline"
        message={
          basis === 'ACTUAL'
            ? tr('changePlan.confirmEstimate', { kept, delta })
            : tr('changePlan.confirmEstimateExample', { kept, gross: formatMinor(monthlyGrossMinor, cur) })
        }
      />
    </Sheet>
  );
}
