import { bankNameForIfsc, IFSC_PATTERN, type PayoutAccount, type PayoutMethod } from '@echargex/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { usePreventRemove } from 'expo-router';
import React, { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert, View } from 'react-native';

import { getErrorMessage, isApiError } from '@/api/errors';
import { useMyVendor, usePayoutAccount, useSetPayoutAccount } from '@/api/hooks';
import { Banner, Button, ErrorState, FormTextField, Icon, LoadingState, Screen, SegmentedTabs, Text } from '@/components/ui';
import { isDemoMode } from '@/config/env';
import { analytics } from '@/services/analytics';
import { haptics } from '@/services/haptics';
import { toast } from '@/stores/toast';
import { useTheme } from '@/theme';

import { FormSection } from '../components/FormBits';
import { PayoutAccountCard, usePayoutDestinationText } from './PayoutAccountCard';
import {
  ACCOUNT_NUMBER_MAX,
  HOLDER_NAME_MAX,
  IFSC_LENGTH,
  normalizeIfsc,
  payoutAccountSchema,
  payoutFormDefaults,
  toPayoutAccountInput,
  type PayoutAccountFormValues,
} from './payoutSchema';

const FORM_FIELDS = ['method', 'accountHolderName', 'accountNumber', 'confirmAccountNumber', 'ifsc', 'upiId'] as const;
const isFormField = (f: string): f is (typeof FORM_FIELDS)[number] => (FORM_FIELDS as readonly string[]).includes(f);

/** /vendor/payout-account — where weekly payouts go. Card view when set, form otherwise. */
export function PayoutAccountScreen() {
  const { t: tr } = useTranslation('vendor');
  const account = usePayoutAccount();
  const vendor = useMyVendor();
  const [editing, setEditing] = useState(false);

  if (account.isPending) return <LoadingState message={tr('loading')} />;
  if (account.isError) {
    return (
      <Screen edges={[]}>
        <ErrorState error={account.error} onRetry={() => account.refetch()} />
      </Screen>
    );
  }
  const saved = account.data;
  if (editing || !saved) {
    return (
      <PayoutAccountEditor
        existing={saved}
        legalName={vendor.data?.legalName ?? ''}
        onCancel={saved ? () => setEditing(false) : undefined}
        onSaved={() => setEditing(false)}
      />
    );
  }
  return (
    <Screen edges={[]} testID="payout-account" refreshing={account.isRefetching} onRefresh={() => void account.refetch()}>
      <PayoutAccountView account={saved} onChange={() => setEditing(true)} />
    </Screen>
  );
}

function PayoutAccountView({ account, onChange }: { account: PayoutAccount; onChange: () => void }) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  return (
    <View style={{ gap: t.spacing.lg, maxWidth: t.layout.maxContentWidth, width: '100%', alignSelf: 'center' }}>
      <Header />
      <PayoutAccountCard account={account} onChange={onChange} />
      {account.status === 'PENDING_VERIFICATION' ? <Banner tone="warning" icon="clock-outline" message={tr('payoutAccount.pendingBody')} /> : null}
      <Reassurance />
    </View>
  );
}

function Header() {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  return (
    <View style={{ gap: t.spacing.xs }}>
      <Text variant="h1" accessibilityRole="header">
        {tr('payoutAccount.title')}
      </Text>
      <Text variant="callout" color="textMuted">
        {tr('payoutAccount.subtitle')}
      </Text>
    </View>
  );
}

function Reassurance() {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  return (
    <View style={{ gap: t.spacing.sm }}>
      <View style={{ flexDirection: 'row', gap: t.spacing.sm, alignItems: 'flex-start' }} testID="payout-reassurance">
        <Icon name="shield-lock-outline" size={18} color="success" />
        <Text variant="callout" color="textMuted" style={{ flex: 1 }}>
          {tr('payoutAccount.reassurance')}
        </Text>
      </View>
      {isDemoMode ? (
        <View style={{ flexDirection: 'row', gap: t.spacing.sm, alignItems: 'flex-start' }} testID="payout-demo-note">
          <Icon name="flask-outline" size={18} color="info" />
          <Text variant="caption" color="textMuted" style={{ flex: 1 }}>
            {tr('payoutAccount.demoNote')}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function PayoutAccountEditor({
  existing,
  legalName,
  onCancel,
  onSaved,
}: {
  existing: PayoutAccount | null;
  legalName: string;
  onCancel?: () => void;
  onSaved: () => void;
}) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const save = useSetPayoutAccount();
  const current = usePayoutDestinationText(existing);
  const [banner, setBanner] = useState<string>();
  const { control, handleSubmit, formState, setError, clearErrors } = useForm<PayoutAccountFormValues>({
    resolver: zodResolver(payoutAccountSchema),
    defaultValues: payoutFormDefaults(existing, legalName),
    mode: 'onTouched',
  });
  const method = useWatch({ control, name: 'method' });
  const ifsc = normalizeIfsc(useWatch({ control, name: 'ifsc' }) ?? '');
  const bankName = ifsc.length >= 4 ? bankNameForIfsc(ifsc) : undefined;
  const ifscComplete = IFSC_PATTERN.test(ifsc);

  const disablePrevention = usePreventRemove(formState.isDirty && !save.isPending, ({ repeat }) => {
    Alert.alert(tr('form.discardTitle'), tr('form.discardBody'), [
      { text: tr('form.keepEditing'), style: 'cancel' },
      { text: tr('form.discard'), style: 'destructive', onPress: repeat },
    ]);
  });

  const onSubmit = (values: PayoutAccountFormValues) => {
    setBanner(undefined);
    save.mutate(toPayoutAccountInput(values), {
      onSuccess: (account) => {
        haptics.success();
        analytics.track('vendor_payout_account_saved', { method: account.method, status: account.status });
        toast.success(account.status === 'VERIFIED' ? tr('payoutAccount.savedVerified') : tr('payoutAccount.saved'));
        disablePrevention();
        onSaved();
      },
      onError: (e) => {
        haptics.error();
        if (isApiError(e)) {
          for (const fe of e.fieldErrors) if (isFormField(fe.field)) setError(fe.field, { type: 'server', message: fe.message });
        }
        setBanner(getErrorMessage(e));
      },
    });
  };

  const footer = (
    <View style={{ gap: t.spacing.sm }}>
      <Button testID="payout-save" title={tr('payoutAccount.save')} leftIcon="shield-check-outline" loading={save.isPending} onPress={() => void handleSubmit(onSubmit)()} />
      {onCancel ? <Button testID="payout-cancel" title={tr('payoutAccount.cancel')} variant="ghost" disabled={save.isPending} onPress={onCancel} /> : null}
    </View>
  );

  return (
    <Screen keyboardAvoiding edges={[]} testID="payout-account-form" footer={footer}>
      <View style={{ gap: t.spacing.lg, maxWidth: t.layout.maxContentWidth, width: '100%', alignSelf: 'center' }}>
        <Header />
        {current ? (
          <Text variant="callout" color="textMuted" accessibilityLabel={tr('payoutAccount.replacing', { destination: current.spoken })}>
            {tr('payoutAccount.replacing', { destination: current.masked })}
          </Text>
        ) : null}
        {banner ? <Banner tone="danger" icon="alert-circle-outline" message={banner} /> : null}
        <Controller
          control={control}
          name="method"
          render={({ field: { value, onChange } }) => (
            <SegmentedTabs<PayoutMethod>
              testID="payout-method"
              value={value}
              onChange={(m) => {
                clearErrors();
                setBanner(undefined);
                onChange(m);
              }}
              options={[
                { value: 'BANK_ACCOUNT', label: tr('payoutAccount.methodBank'), icon: 'bank-outline' },
                { value: 'UPI', label: tr('payoutAccount.methodUpi'), icon: 'at' },
              ]}
            />
          )}
        />
        <FormSection title={method === 'UPI' ? tr('payoutAccount.upiSection') : tr('payoutAccount.bankSection')} icon={method === 'UPI' ? 'cellphone-check' : 'bank-outline'}>
          <FormTextField
            control={control}
            name="accountHolderName"
            testID="field-payout-holder"
            label={tr('payoutAccount.fields.holderName')}
            helper={tr('payoutAccount.fields.holderHelper')}
            autoCapitalize="words"
            autoComplete="name"
            maxLength={HOLDER_NAME_MAX}
            required
          />
          {method === 'BANK_ACCOUNT' ? (
            <>
              <FormTextField
                control={control}
                name="accountNumber"
                testID="field-payout-account"
                label={tr('payoutAccount.fields.accountNumber')}
                helper={tr('payoutAccount.fields.accountHelper')}
                keyboardType="number-pad"
                parse={(text) => text.replace(/[^\d ]/g, '')}
                secureTextEntry
                textContentType="none"
                autoComplete="off"
                autoCorrect={false}
                maxLength={ACCOUNT_NUMBER_MAX + 4}
                required
              />
              <FormTextField
                control={control}
                name="confirmAccountNumber"
                testID="field-payout-account-confirm"
                label={tr('payoutAccount.fields.confirmAccountNumber')}
                helper={tr('payoutAccount.fields.confirmHelper')}
                keyboardType="number-pad"
                parse={(text) => text.replace(/[^\d ]/g, '')}
                autoComplete="off"
                autoCorrect={false}
                maxLength={ACCOUNT_NUMBER_MAX + 4}
                required
              />
              <View style={{ gap: t.spacing.xs }}>
                <FormTextField
                  control={control}
                  name="ifsc"
                  testID="field-payout-ifsc"
                  label={tr('payoutAccount.fields.ifsc')}
                  helper={tr('payoutAccount.fields.ifscHelper')}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  autoComplete="off"
                  parse={(text) => text.toUpperCase().replace(/[^A-Z0-9]/g, '')}
                  maxLength={IFSC_LENGTH}
                  required
                />
                {bankName || ifscComplete ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs }} accessibilityLiveRegion="polite" testID="payout-ifsc-bank">
                    <Icon name={bankName ? 'bank-check' : 'information-outline'} size={16} color={bankName ? 'success' : 'textMuted'} />
                    <Text variant={bankName ? 'captionStrong' : 'caption'} color={bankName ? 'success' : 'textMuted'} style={{ flex: 1 }}>
                      {bankName ?? tr('payoutAccount.fields.ifscUnknownBank')}
                    </Text>
                  </View>
                ) : null}
              </View>
            </>
          ) : (
            <FormTextField
              control={control}
              name="upiId"
              testID="field-payout-upi"
              label={tr('payoutAccount.fields.upiId')}
              helper={tr('payoutAccount.fields.upiHelper')}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="off"
              maxLength={320}
              required
            />
          )}
        </FormSection>
        <Reassurance />
      </View>
    </Screen>
  );
}
