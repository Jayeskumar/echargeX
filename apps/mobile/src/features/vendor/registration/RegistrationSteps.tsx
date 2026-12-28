import { DEFAULT_COMMISSION_PLANS, PARTNER_CATEGORY_META, TERMS_VERSION } from '@echargex/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import * as WebBrowser from 'expo-web-browser';
import React, { useEffect } from 'react';
import { Controller, useForm, useWatch, type FieldValues, type Path, type UseFormSetError } from 'react-hook-form';
import { Trans, useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useCommissionPlans } from '@/api/hooks';
import { Avatar, Badge, Banner, Button, Card, FadeInUp, FormTextField, Icon, Screen, SectionHeader, Text } from '@/components/ui';
import { env } from '@/config/env';
import { useEnumLabels } from '@/i18n/enums';
import { logger } from '@/services/logger';
import { useTheme } from '@/theme';

import { CategoryGrid } from '../commerce/components/CategoryGrid';
import { CommissionCalculator } from '../commerce/components/CommissionCalculator';
import { PlanCard } from '../commerce/components/PlanCard';
import { planById } from '../commerce/money';
import { BrandColorPicker } from '../components/BrandColorPicker';
import { CheckboxRow, ChoiceChips, FormSection, SummaryRow } from '../components/FormBits';
import { PasswordStrengthMeter } from '../components/PasswordStrengthMeter';
import { StepProgress } from '../components/StepProgress';
import { COUNTRIES, countryOption } from '../constants';
import {
  accountSchema,
  businessSchema,
  contactSchema,
  reviewSchema,
  type AccountValues,
  type BusinessValues,
  planSchema,
  type ContactValues,
  type PlanValues,
  type RegistrationData,
  type ReviewValues,
} from './schemas';

export type ServerFieldErrors = Record<string, string>;

interface StepProps<T> {
  index: number;
  stepTitles: string[];
  initial: T;
  onNext: (values: T) => void;
  onBack?: (values: T) => void;
  /** Lets the wizard read unsaved values (e.g. when the header back button is used). */
  bindGetter: (getter: (() => T) | null) => void;
  serverErrors?: ServerFieldErrors;
  banner?: React.ReactNode;
}

function useApplyServerErrors<T extends FieldValues>(setError: UseFormSetError<T>, errors: ServerFieldErrors | undefined) {
  useEffect(() => {
    if (!errors) return;
    for (const [field, message] of Object.entries(errors)) setError(field as Path<T>, { type: 'server', message });
  }, [errors, setError]);
}

function StepShell({
  index,
  stepTitles,
  title,
  subtitle,
  children,
  onBack,
  onNext,
  nextLabel,
  nextLoading,
  banner,
}: {
  index: number;
  stepTitles: string[];
  title: string;
  subtitle: string;
  children: React.ReactNode;
  onBack?: () => void;
  onNext: () => void;
  nextLabel?: string;
  nextLoading?: boolean;
  banner?: React.ReactNode;
}) {
  const t = useTheme();
  const { t: tc } = useTranslation('common');
  return (
    <Screen
      keyboardAvoiding
      edges={[]}
      testID={`register-step-${index}`}
      footer={
        <View style={{ flexDirection: 'row', gap: t.spacing.md }}>
          {onBack ? <Button title={tc('actions.back')} variant="outline" onPress={onBack} style={{ flex: 1 }} /> : null}
          <Button
            testID="register-next"
            title={nextLabel ?? tc('actions.continue')}
            onPress={onNext}
            loading={nextLoading}
            rightIcon={nextLabel ? undefined : 'arrow-right'}
            style={{ flex: 2 }}
          />
        </View>
      }
    >
      <View style={{ gap: t.spacing.xl, maxWidth: t.layout.maxContentWidth, width: '100%', alignSelf: 'center' }}>
        <StepProgress steps={stepTitles} current={index} />
        {banner}
        <View style={{ gap: t.spacing.xs }}>
          <Text variant="h2" accessibilityRole="header">
            {title}
          </Text>
          <Text variant="callout" color="textMuted">
            {subtitle}
          </Text>
        </View>
        {children}
      </View>
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// Step 1 — Business
// ---------------------------------------------------------------------------
export function BusinessStep({ index, stepTitles, initial, onNext, bindGetter, serverErrors, banner }: StepProps<BusinessValues>) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const { control, handleSubmit, getValues, setFocus, setError, trigger, formState } = useForm<BusinessValues>({
    resolver: zodResolver(businessSchema),
    defaultValues: initial,
    mode: 'onTouched',
  });
  useApplyServerErrors(setError, serverErrors);
  useEffect(() => {
    bindGetter(() => getValues());
    return () => bindGetter(null);
  }, [bindGetter, getValues]);
  const [country, name, brandColor] = useWatch({ control, name: ['country', 'name', 'brandColor'] });
  const isIndia = country === 'IN';
  const taxLabel = countryOption(country).taxLabel;

  return (
    <StepShell
      index={index}
      stepTitles={stepTitles}
      title={tr('register.business.title')}
      subtitle={tr('register.business.subtitle')}
      onNext={handleSubmit(onNext)}
      banner={banner}
    >
      <FormSection title={tr('register.business.offerTitle')} subtitle={tr('register.business.offerSubtitle')} icon="storefront-outline">
        <Controller
          control={control}
          name="categories"
          render={({ field: { value, onChange }, fieldState }) => (
            <CategoryGrid testID="field-categories" value={value} onChange={onChange} error={fieldState.error?.message} />
          )}
        />
      </FormSection>
      <FormTextField
        control={control}
        name="name"
        label={tr('fields.brandName')}
        placeholder={tr('fields.brandNamePlaceholder')}
        helper={tr('fields.brandNameHelper')}
        required
        returnKeyType="next"
        onSubmitEditing={() => setFocus('legalName')}
        testID="field-brandName"
      />
      <FormTextField
        control={control}
        name="legalName"
        label={tr('fields.legalName')}
        placeholder={tr('fields.legalNamePlaceholder')}
        required
        returnKeyType="next"
        onSubmitEditing={() => setFocus('taxId')}
        testID="field-legalName"
      />
      <Controller
        control={control}
        name="country"
        render={({ field: { value, onChange } }) => (
          <ChoiceChips
            label={tr('fields.country')}
            scroll
            options={COUNTRIES.map((c) => ({ value: c.code, label: c.name }))}
            value={value}
            onChange={(v) => {
              onChange(v);
              if (formState.touchedFields.taxId) trigger('taxId').catch(() => undefined);
            }}
          />
        )}
      />
      <FormTextField
        control={control}
        name="taxId"
        label={taxLabel}
        placeholder={isIndia ? '29ABCDE1234F1Z5' : tr('fields.taxIdPlaceholder')}
        helper={isIndia ? tr('fields.gstinHelper') : tr('fields.taxIdHelper')}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={isIndia ? 15 : 30}
        required
        returnKeyType="next"
        onSubmitEditing={() => setFocus('website')}
        testID="field-taxId"
      />
      <FormTextField
        control={control}
        name="website"
        label={tr('fields.website')}
        placeholder="www.example.com"
        helper={tr('fields.optional')}
        keyboardType="url"
        autoCapitalize="none"
        autoCorrect={false}
        testID="field-website"
      />
      <Controller
        control={control}
        name="brandColor"
        render={({ field: { value, onChange }, fieldState }) => (
          <BrandColorPicker
            label={tr('fields.brandColor')}
            helper={tr('fields.brandColorHelper')}
            value={value}
            onChange={onChange}
            error={fieldState.error?.message}
          />
        )}
      />
      <Card padding="md" elevation={0}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }}>
          <Avatar name={name || tr('fields.brandNamePlaceholder')} color={brandColor} size={44} />
          <View style={{ flex: 1 }}>
            <Text variant="overline" color="textMuted">
              {tr('register.business.preview')}
            </Text>
            <Text variant="bodyStrong" numberOfLines={1}>
              {name || tr('fields.brandNamePlaceholder')}
            </Text>
          </View>
        </View>
      </Card>
    </StepShell>
  );
}

// ---------------------------------------------------------------------------
// Step 2 — Contact & address
// ---------------------------------------------------------------------------
export function ContactStep({ index, stepTitles, initial, onNext, onBack, bindGetter, serverErrors }: StepProps<ContactValues>) {
  const { t: tr } = useTranslation('vendor');
  const { control, handleSubmit, getValues, setFocus, setError } = useForm<ContactValues>({
    resolver: zodResolver(contactSchema),
    defaultValues: initial,
    mode: 'onTouched',
  });
  useApplyServerErrors(setError, serverErrors);
  useEffect(() => {
    bindGetter(() => getValues());
    return () => bindGetter(null);
  }, [bindGetter, getValues]);
  const c = countryOption(initial.country);
  const isIndia = initial.country === 'IN';

  return (
    <StepShell
      index={index}
      stepTitles={stepTitles}
      title={tr('register.contact.title')}
      subtitle={tr('register.contact.subtitle')}
      onBack={onBack ? () => onBack(getValues()) : undefined}
      onNext={handleSubmit(onNext)}
    >
      <FormSection title={tr('register.contact.supportTitle')} subtitle={tr('register.contact.supportSubtitle')} icon="headset">
        <FormTextField
          control={control}
          name="supportEmail"
          label={tr('fields.supportEmail')}
          placeholder="support@yourbrand.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          required
          returnKeyType="next"
          onSubmitEditing={() => setFocus('supportPhone')}
          testID="field-supportEmail"
        />
        <FormTextField
          control={control}
          name="supportPhone"
          label={tr('fields.supportPhone')}
          placeholder={`${c.dialCode} 98765 43210`}
          keyboardType="phone-pad"
          autoComplete="tel"
          required
          returnKeyType="next"
          onSubmitEditing={() => setFocus('line1')}
          testID="field-supportPhone"
        />
      </FormSection>
      <FormSection title={tr('register.contact.addressTitle')} subtitle={tr('register.contact.addressSubtitle')} icon="office-building-marker">
        <FormTextField
          control={control}
          name="line1"
          label={tr('fields.line1')}
          autoComplete="street-address"
          required
          returnKeyType="next"
          onSubmitEditing={() => setFocus('line2')}
          testID="field-line1"
        />
        <FormTextField
          control={control}
          name="line2"
          label={tr('fields.line2')}
          helper={tr('fields.optional')}
          returnKeyType="next"
          onSubmitEditing={() => setFocus('city')}
        />
        <FormTextField control={control} name="city" label={tr('fields.city')} required returnKeyType="next" onSubmitEditing={() => setFocus('state')} testID="field-city" />
        <FormTextField control={control} name="state" label={tr('fields.state')} required returnKeyType="next" onSubmitEditing={() => setFocus('postalCode')} testID="field-state" />
        <FormTextField
          control={control}
          name="postalCode"
          label={c.postalLabel}
          keyboardType={isIndia ? 'number-pad' : 'default'}
          autoCapitalize="characters"
          maxLength={isIndia ? 6 : 10}
          required
          testID="field-postalCode"
        />
        <SummaryRow label={tr('fields.country')} value={c.name} />
      </FormSection>
    </StepShell>
  );
}

// ---------------------------------------------------------------------------
// Step 3 — Admin account
// ---------------------------------------------------------------------------
export function AccountStep({ index, stepTitles, initial, onNext, onBack, bindGetter, serverErrors }: StepProps<AccountValues>) {
  const { t: tr } = useTranslation('vendor');
  const { control, handleSubmit, getValues, setFocus, setError } = useForm<AccountValues>({
    resolver: zodResolver(accountSchema),
    defaultValues: initial,
    mode: 'onTouched',
  });
  useApplyServerErrors(setError, serverErrors);
  useEffect(() => {
    bindGetter(() => getValues());
    return () => bindGetter(null);
  }, [bindGetter, getValues]);
  const password = useWatch({ control, name: 'password' });

  return (
    <StepShell
      index={index}
      stepTitles={stepTitles}
      title={tr('register.account.title')}
      subtitle={tr('register.account.subtitle')}
      onBack={onBack ? () => onBack(getValues()) : undefined}
      onNext={handleSubmit(onNext)}
    >
      <FormTextField
        control={control}
        name="name"
        label={tr('fields.fullName')}
        autoComplete="name"
        required
        returnKeyType="next"
        onSubmitEditing={() => setFocus('email')}
        testID="field-adminName"
      />
      <FormTextField
        control={control}
        name="email"
        label={tr('fields.workEmail')}
        helper={tr('fields.workEmailHelper')}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        required
        returnKeyType="next"
        onSubmitEditing={() => setFocus('phone')}
        testID="field-adminEmail"
      />
      <FormTextField
        control={control}
        name="phone"
        label={tr('fields.phone')}
        helper={tr('fields.optional')}
        keyboardType="phone-pad"
        autoComplete="tel"
        returnKeyType="next"
        onSubmitEditing={() => setFocus('password')}
      />
      <View style={{ gap: 8 }}>
        <FormTextField
          control={control}
          name="password"
          label={tr('fields.password')}
          helper={tr('fields.passwordHelper')}
          secureTextEntry
          secureToggle
          autoCapitalize="none"
          autoComplete="new-password"
          textContentType="newPassword"
          required
          returnKeyType="next"
          onSubmitEditing={() => setFocus('confirmPassword')}
          testID="field-password"
        />
        <PasswordStrengthMeter password={password} />
      </View>
      <FormTextField
        control={control}
        name="confirmPassword"
        label={tr('fields.confirmPassword')}
        secureTextEntry
        secureToggle
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
        required
        testID="field-confirmPassword"
      />
    </StepShell>
  );
}

// ---------------------------------------------------------------------------
// Step 4 — Commission plan
// ---------------------------------------------------------------------------
const VALUE_PROPS = [
  { icon: 'account-group-outline', key: 'reach' },
  { icon: 'cash-check', key: 'payOnEarn' },
  { icon: 'bank-transfer-in', key: 'payouts' },
] as const;

export function PlanStep({ index, stepTitles, initial, onNext, onBack, bindGetter }: StepProps<PlanValues>) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const plansQuery = useCommissionPlans();
  // Plans are part of the shared contract: show the defaults instantly, refresh from the API.
  const plans = plansQuery.data ?? Object.values(DEFAULT_COMMISSION_PLANS);
  const { control, handleSubmit, getValues } = useForm<PlanValues>({ resolver: zodResolver(planSchema), defaultValues: initial });
  useEffect(() => {
    bindGetter(() => getValues());
    return () => bindGetter(null);
  }, [bindGetter, getValues]);
  const selectedId = useWatch({ control, name: 'commissionPlan' });
  const selected = planById(selectedId, plans);

  return (
    <StepShell
      index={index}
      stepTitles={stepTitles}
      title={tr('register.plan.title')}
      subtitle={tr('register.plan.subtitle')}
      onBack={onBack ? () => onBack(getValues()) : undefined}
      onNext={handleSubmit(onNext)}
    >
      <View style={{ gap: t.spacing.sm, padding: t.spacing.lg, borderRadius: t.radii.xl, backgroundColor: t.colors.toneBg.brand }}>
        <Text variant="h3" color={t.colors.toneFg.brand}>
          {tr('register.plan.heroTitle')}
        </Text>
        {VALUE_PROPS.map((v) => (
          <View key={v.key} style={{ flexDirection: 'row', gap: t.spacing.sm, alignItems: 'center' }}>
            <Icon name={v.icon} size={20} color={t.colors.toneFg.brand} />
            <Text variant="callout" style={{ flex: 1 }}>
              {tr(`register.plan.props.${v.key}`)}
            </Text>
          </View>
        ))}
      </View>
      <Controller
        control={control}
        name="commissionPlan"
        render={({ field: { value, onChange } }) => (
          <View style={{ gap: t.spacing.md }} accessibilityRole="radiogroup">
            {plans.map((p, i) => (
              <FadeInUp key={p.id} index={i}>
                <PlanCard
                  testID={`plan-${p.id}`}
                  plan={p}
                  selected={value === p.id}
                  onSelect={() => onChange(p.id)}
                  badge={p.id === 'GROWTH' ? tr('plans.popular') : p.monthlyFeeMinor === 0 ? tr('plans.free') : undefined}
                />
              </FadeInUp>
            ))}
          </View>
        )}
      />
      <CommissionCalculator testID="plan-calculator" plan={selected} />
      <Text variant="caption" color="textSubtle">
        {tr('register.plan.footnote')}
      </Text>
    </StepShell>
  );
}

// ---------------------------------------------------------------------------
// Step 5 — Review & terms
// ---------------------------------------------------------------------------
export function ReviewStep({
  index,
  stepTitles,
  data,
  onBack,
  onSubmit,
  onEditStep,
  submitting,
  submitError,
}: {
  index: number;
  stepTitles: string[];
  data: RegistrationData;
  onBack: () => void;
  onSubmit: () => void;
  onEditStep: (step: number) => void;
  submitting: boolean;
  submitError?: string;
}) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const { t: tc } = useTranslation('common');
  const enums = useEnumLabels();
  const { control, handleSubmit } = useForm<ReviewValues>({
    resolver: zodResolver(reviewSchema),
    defaultValues: { acceptTerms: false },
  });
  const { business, contact, account } = data;
  const c = countryOption(business.country);
  const plan = planById(data.plan.commissionPlan);
  const open = (url: string) => {
    WebBrowser.openBrowserAsync(url).catch((e) => logger.warn('vendor', 'Unable to open browser', e));
  };

  return (
    <StepShell
      index={index}
      stepTitles={stepTitles}
      title={tr('register.review.title')}
      subtitle={tr('register.review.subtitle')}
      onBack={onBack}
      onNext={handleSubmit(onSubmit)}
      nextLabel={tr('register.review.submit')}
      nextLoading={submitting}
    >
      {submitError ? <Banner tone="danger" icon="alert-circle" title={tr('register.review.errorTitle')} message={submitError} /> : null}
      <Card>
        <SectionHeader title={tr('register.steps.business')} actionLabel={tc('actions.edit')} onAction={() => onEditStep(0)} style={{ marginBottom: t.spacing.sm }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.md, marginBottom: t.spacing.sm }}>
          <Avatar name={business.name} color={business.brandColor} size={40} />
          <Text variant="bodyStrong" style={{ flex: 1 }}>
            {business.name}
          </Text>
        </View>
        <SummaryRow label={tr('fields.legalName')} value={business.legalName} />
        <SummaryRow label={c.taxLabel} value={business.taxId.toUpperCase()} mono />
        <SummaryRow label={tr('fields.website')} value={business.website} />
        <SummaryRow label={tr('fields.country')} value={c.name} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.xs, marginTop: t.spacing.sm }}>
          {business.categories.map((k) => (
            <Badge key={k} icon={PARTNER_CATEGORY_META[k].icon} label={enums.partnerCategory(k)} tone="brand" size="sm" />
          ))}
        </View>
      </Card>
      <Card>
        <SectionHeader title={tr('register.steps.contact')} actionLabel={tc('actions.edit')} onAction={() => onEditStep(1)} style={{ marginBottom: t.spacing.sm }} />
        <SummaryRow label={tr('fields.supportEmail')} value={contact.supportEmail} />
        <SummaryRow label={tr('fields.supportPhone')} value={contact.supportPhone} />
        <SummaryRow
          label={tr('fields.address')}
          value={[contact.line1, contact.line2, `${contact.city}, ${contact.state} ${contact.postalCode}`, c.name].filter(Boolean).join('\n')}
        />
      </Card>
      <Card>
        <SectionHeader title={tr('register.steps.account')} actionLabel={tc('actions.edit')} onAction={() => onEditStep(2)} style={{ marginBottom: t.spacing.sm }} />
        <SummaryRow label={tr('fields.fullName')} value={account.name} />
        <SummaryRow label={tr('fields.workEmail')} value={account.email} />
        <SummaryRow label={tr('fields.phone')} value={account.phone} />
        <SummaryRow label={tr('fields.password')} value="••••••••" />
      </Card>
      <Card>
        <SectionHeader title={tr('register.steps.plan')} actionLabel={tc('actions.edit')} onAction={() => onEditStep(3)} style={{ marginBottom: t.spacing.sm }} />
        <PlanCard plan={plan} compact />
      </Card>
      <Banner tone="info" icon="shield-check-outline" title={tr('register.review.nextTitle')} message={tr('register.review.nextBody')} />
      <Controller
        control={control}
        name="acceptTerms"
        render={({ field: { value, onChange }, fieldState }) => (
          <CheckboxRow
            testID="accept-terms"
            checked={value}
            onChange={onChange}
            error={fieldState.error?.message}
            accessibilityLabel={tr('register.review.termsA11y')}
          >
            <Text variant="callout">
              {/* One translatable sentence so each language can put the links in its own word order. */}
              <Trans
                t={tr}
                i18nKey="register.review.termsSentence"
                components={{
                  terms: <Text variant="callout" color="primary" accessibilityRole="link" onPress={() => open(env.termsUrl)} />,
                  privacy: <Text variant="callout" color="primary" accessibilityRole="link" onPress={() => open(env.privacyUrl)} />,
                }}
              />
            </Text>
          </CheckboxRow>
        )}
      />
      <Text variant="caption" color="textSubtle">
        {tr('register.review.termsVersion', { version: TERMS_VERSION })}
      </Text>
    </StepShell>
  );
}
