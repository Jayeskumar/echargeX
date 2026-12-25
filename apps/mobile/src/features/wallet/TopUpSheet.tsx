import { MAX_TOP_UP_MINOR, MIN_TOP_UP_MINOR, PAYMENT_METHODS, type PaymentMethod } from '@echargex/shared';
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { getErrorMessage } from '@/api/errors';
import { useTopUp, useWallet } from '@/api/hooks';
import { Badge, Banner, Button, Chip, Sheet, Text, TextField } from '@/components/ui';
import { isDemoMode } from '@/config/env';
import { SelectTile } from '@/features/driver/kit/SelectTile';
import { analytics } from '@/services/analytics';
import { haptics } from '@/services/haptics';
import { logger } from '@/services/logger';
import { toast } from '@/stores/toast';
import { useTheme } from '@/theme';

import { formatMoneyMinor, parseMajorToMinor, TOP_UP_PRESETS_MINOR, validateTopUpMinor } from './money';

const METHOD_ICON: Record<PaymentMethod, string> = { UPI: 'qrcode-scan', CARD: 'credit-card-outline', NETBANKING: 'bank-outline' };

export interface TopUpSheetProps {
  visible: boolean;
  onClose: () => void;
  /** Pre-selected amount (minor), e.g. the shortfall when a session needs more balance. */
  suggestedMinor?: number;
  /** Explains why the sheet opened (e.g. insufficient balance). */
  reason?: string;
  onSuccess?: () => void;
}

/** Initial amount selection: the smallest preset covering the suggestion, else a custom amount. */
export function initialTopUpSelection(suggestedMinor?: number): { preset: number | null; custom: string } {
  if (!suggestedMinor || suggestedMinor <= 0) return { preset: 500_00, custom: '' };
  const rounded = Math.min(MAX_TOP_UP_MINOR, Math.max(MIN_TOP_UP_MINOR, Math.ceil(suggestedMinor / 100_00) * 100_00));
  const match = TOP_UP_PRESETS_MINOR.find((p) => p >= rounded);
  return match ? { preset: match, custom: '' } : { preset: null, custom: String(rounded / 100) };
}

/** Wallet top-up: presets or a custom amount within limits, UPI/Card/Netbanking (simulated in demo mode). */
export function TopUpSheet(props: TopUpSheetProps) {
  // Re-key on a new suggestion so the amount re-initialises without effects.
  return <TopUpSheetImpl key={props.suggestedMinor ?? 'none'} {...props} />;
}

function TopUpSheetImpl({ visible, onClose, suggestedMinor, reason, onSuccess }: TopUpSheetProps) {
  const t = useTheme();
  const { t: tr } = useTranslation('driver');
  const wallet = useWallet();
  const topUp = useTopUp();
  const [preset, setPreset] = useState<number | null>(() => initialTopUpSelection(suggestedMinor).preset);
  const [custom, setCustom] = useState(() => initialTopUpSelection(suggestedMinor).custom);
  const [method, setMethod] = useState<PaymentMethod>('UPI');
  const [touched, setTouched] = useState(false);

  const amountMinor = preset ?? parseMajorToMinor(custom);
  const error = validateTopUpMinor(amountMinor);
  const errorText = useMemo(() => {
    if (!error || (preset == null && !touched)) return undefined;
    if (error === 'tooLow') return tr('wallet.topUp.tooLow', { amount: formatMoneyMinor(MIN_TOP_UP_MINOR) });
    if (error === 'tooHigh') return tr('wallet.topUp.tooHigh', { amount: formatMoneyMinor(MAX_TOP_UP_MINOR) });
    return tr('wallet.topUp.invalid');
  }, [error, preset, touched, tr]);

  const submit = () => {
    setTouched(true);
    if (error || amountMinor == null) {
      haptics.warning();
      return;
    }
    analytics.track('wallet_top_up_started', { amount_minor: amountMinor, method });
    topUp.mutate(
      { amountMinor, method },
      {
        onSuccess: (res) => {
          haptics.success();
          toast.success(tr('wallet.topUp.success', { amount: formatMoneyMinor(res.transaction.amountMinor, res.transaction.currency) }));
          analytics.track('wallet_top_up_completed', { amount_minor: amountMinor, method });
          onSuccess?.();
          onClose();
        },
        onError: (e) => {
          haptics.error();
          logger.warn('wallet', 'Top-up failed', e);
          toast.error(getErrorMessage(e));
        },
      },
    );
  };

  const balance = wallet.data ? formatMoneyMinor(wallet.data.balanceMinor, wallet.data.currency) : null;

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      testID="top-up-sheet"
      title={tr('wallet.topUp.title')}
      subtitle={balance ? tr('wallet.topUp.currentBalance', { amount: balance }) : undefined}
      footer={
        <Button
          testID="top-up-pay"
          title={amountMinor && !error ? tr('wallet.topUp.pay', { amount: formatMoneyMinor(amountMinor) }) : tr('wallet.topUp.payNoAmount')}
          size="lg"
          leftIcon="lock-outline"
          loading={topUp.isPending}
          onPress={submit}
        />
      }
    >
      {reason ? <Banner tone="warning" icon="wallet-outline" message={reason} /> : null}
      <View style={{ gap: t.spacing.sm }}>
        <Text variant="overline" color="textMuted">
          {tr('wallet.topUp.amount')}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>
          {TOP_UP_PRESETS_MINOR.map((p) => (
            <Chip
              key={p}
              testID={`top-up-preset-${p}`}
              label={formatMoneyMinor(p)}
              selected={preset === p}
              onPress={() => {
                haptics.selection();
                setPreset(p);
                setCustom('');
              }}
            />
          ))}
        </View>
        <TextField
          testID="top-up-custom"
          label={tr('wallet.topUp.custom')}
          placeholder={tr('wallet.topUp.customPlaceholder')}
          keyboardType="decimal-pad"
          leftIcon="currency-inr"
          value={custom}
          onChangeText={(v) => {
            setCustom(v);
            setPreset(null);
          }}
          onBlur={() => setTouched(true)}
          error={errorText}
          helper={tr('wallet.topUp.limits', { min: formatMoneyMinor(MIN_TOP_UP_MINOR), max: formatMoneyMinor(MAX_TOP_UP_MINOR) })}
        />
      </View>
      <View style={{ gap: t.spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text variant="overline" color="textMuted">
            {tr('wallet.topUp.method')}
          </Text>
          {isDemoMode ? <Badge tone="warning" size="sm" icon="flask-outline" label={tr('wallet.topUp.demoPayment')} /> : null}
        </View>
        <View accessibilityRole="radiogroup" style={{ gap: t.spacing.sm }}>
          {PAYMENT_METHODS.map((m) => (
            <SelectTile
              key={m}
              testID={`top-up-method-${m}`}
              icon={METHOD_ICON[m]}
              title={tr(`wallet.method.${m}`)}
              subtitle={tr(`wallet.methodHint.${m}`)}
              selected={method === m}
              onPress={() => {
                haptics.selection();
                setMethod(m);
              }}
            />
          ))}
        </View>
        {isDemoMode ? (
          <Text variant="caption" color="textMuted">
            {tr('wallet.topUp.demoNote')}
          </Text>
        ) : null}
      </View>
    </Sheet>
  );
}
