import { PARTNER_CATEGORY_META, type PartnerService, type Vendor } from '@echargex/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, usePreventRemove } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert, View } from 'react-native';

import { getErrorMessage, isApiError } from '@/api/errors';
import { useCreateService, useDeleteService, useUpdateService, useVendorServices } from '@/api/hooks';
import { useMyVendor } from '@/api/hooks/vendor';
import { Banner, Button, EmptyState, ErrorState, FormTextField, LoadingState, Screen, Text } from '@/components/ui';
import { useEnumLabels } from '@/i18n/enums';
import { analytics } from '@/services/analytics';
import { haptics } from '@/services/haptics';
import { logger } from '@/services/logger';
import { toast } from '@/stores/toast';
import { useTheme } from '@/theme';

import { formatMinor, keepOn, partnerCapabilities, planById } from '../commerce/money';
import { ChoiceChips, FormSection, SwitchRow } from '../components/FormBits';
import { goBackOr } from '../navigation';
import { vendorAccess } from '../useVendorAccess';
import { emptyService, makeServiceSchema, parseAmount, serviceToValues, toServiceInput, type ServiceFormValues } from './serviceSchema';

export function ServiceFormScreen({ id }: { id?: string }) {
  const { t: tr } = useTranslation('vendor');
  const vendor = useMyVendor();
  const services = useVendorServices({ enabled: !!id });
  if (vendor.isPending || (id && services.isPending)) return <LoadingState message={tr('loading')} />;
  if (vendor.isError || (id && services.isError)) {
    const error = vendor.error ?? services.error;
    return (
      <Screen edges={[]}>
        <ErrorState error={error} onRetry={() => (vendor.isError ? vendor.refetch() : services.refetch())} />
      </Screen>
    );
  }
  const existing = id ? services.data?.find((s) => s.id === id) : undefined;
  if (id && !existing) {
    return (
      <Screen edges={[]}>
        <EmptyState icon="file-question-outline" title={tr('services.notFoundTitle')} message={tr('services.notFoundBody')} actionLabel={tr('services.backToList')} onAction={() => goBackOr('/vendor/services')} />
      </Screen>
    );
  }
  return <ServiceForm key={existing?.id ?? 'new'} vendor={vendor.data} existing={existing} />;
}

function ServiceForm({ vendor, existing }: { vendor: Vendor; existing?: PartnerService }) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const { t: tc } = useTranslation('common');
  const enums = useEnumLabels();
  const caps = partnerCapabilities(vendor);
  const access = vendorAccess(vendor.status);
  const create = useCreateService();
  const update = useUpdateService();
  const remove = useDeleteService();
  const [banner, setBanner] = useState<string>();
  const schema = useMemo(() => makeServiceSchema(caps.bookable), [caps.bookable]);
  const { control, handleSubmit, formState, setError, reset } = useForm<ServiceFormValues>({
    resolver: zodResolver(schema),
    defaultValues: existing ? serviceToValues(existing) : emptyService(caps.bookable, vendor.address.city),
    mode: 'onTouched',
  });
  const busy = create.isPending || update.isPending || remove.isPending;
  const disablePrevention = usePreventRemove(formState.isDirty && !busy, ({ repeat }) => {
    Alert.alert(tr('form.discardTitle'), tr('form.discardBody'), [
      { text: tr('form.keepEditing'), style: 'cancel' },
      { text: tr('form.discard'), style: 'destructive', onPress: repeat },
    ]);
  });

  const price = useWatch({ control, name: 'price' });
  const priceMajor = parseAmount(price ?? '');
  const plan = planById(vendor.commissionPlan);
  const payout = Number.isFinite(priceMajor) && priceMajor > 0 ? keepOn(Math.round(priceMajor * 100), plan, vendor.commissionRateOverridePct) : null;

  const done = (msg: string) => {
    haptics.success();
    disablePrevention();
    toast.success(msg);
    goBackOr('/vendor/services');
  };
  const fail = (e: unknown) => {
    haptics.error();
    logger.warn('vendor', 'Service save failed', e);
    if (isApiError(e) && e.fieldErrors.length > 0) {
      for (const f of e.fieldErrors) {
        const field = f.field === 'priceMinor' ? 'price' : f.field === 'durationMinutes' ? 'duration' : f.field;
        if (field in emptyService(caps.bookable)) setError(field as keyof ServiceFormValues, { type: 'server', message: f.message });
      }
    }
    setBanner(getErrorMessage(e));
  };

  const onSubmit = (values: ServiceFormValues) => {
    setBanner(undefined);
    const input = toServiceInput(values, { canPublish: access.canPublish, keep: existing });
    if (existing) {
      update.mutate(
        { id: existing.id, input },
        {
          onSuccess: (s) => {
            reset(serviceToValues(s));
            analytics.track('vendor_service_updated', { service_id: s.id, published: s.isPublished });
            done(tr('services.saved'));
          },
          onError: fail,
        },
      );
    } else {
      create.mutate(input, {
        onSuccess: (s) => {
          analytics.track('vendor_service_created', { service_id: s.id, category: s.category, published: s.isPublished });
          done(tr('services.created'));
        },
        onError: fail,
      });
    }
  };

  const onDelete = () => {
    if (!existing) return;
    haptics.warning();
    Alert.alert(tr('services.deleteTitle', { title: existing.title }), tr('services.deleteBody'), [
      { text: tc('actions.cancel'), style: 'cancel' },
      {
        text: tr('services.delete'),
        style: 'destructive',
        onPress: () =>
          remove.mutate(existing.id, {
            onSuccess: () => {
              analytics.track('vendor_service_deleted', { service_id: existing.id });
              done(tr('services.deleted'));
            },
            onError: fail,
          }),
      },
    ]);
  };

  return (
    <>
      <Stack.Screen options={{ title: existing ? tr('services.editTitle') : tr('services.newTitle') }} />
      <Screen
        keyboardAvoiding
        edges={[]}
        testID="service-form"
        footer={
          <Button
            testID="service-save"
            title={existing ? tr('services.save') : tr('services.create')}
            loading={create.isPending || update.isPending}
            disabled={!access.canEdit || (!!existing && !formState.isDirty)}
            onPress={() => void handleSubmit(onSubmit)()}
          />
        }
      >
        <View style={{ gap: t.spacing.lg, maxWidth: t.layout.maxContentWidth, width: '100%', alignSelf: 'center' }}>
          {banner ? <Banner tone="danger" icon="alert-circle-outline" message={banner} /> : null}
          {!access.canEdit ? <Banner tone="danger" icon="lock-outline" message={tr('services.readOnly')} /> : null}
          <FormSection title={tr('services.basics')} icon="toolbox-outline">
            <Controller
              control={control}
              name="category"
              render={({ field: { value, onChange }, fieldState }) => (
                <ChoiceChips
                  label={tr('services.category')}
                  value={value}
                  onChange={onChange}
                  error={fieldState.error?.message}
                  helper={tr('services.categoryHelper')}
                  options={caps.bookable.map((c) => ({
                    value: c,
                    label: enums.partnerCategory(c),
                    icon: PARTNER_CATEGORY_META[c].icon,
                  }))}
                />
              )}
            />
            <FormTextField control={control} name="title" label={tr('services.titleField')} placeholder={tr('services.titlePlaceholder')} required maxLength={80} testID="field-service-title" />
            <FormTextField
              control={control}
              name="description"
              label={tr('services.description')}
              placeholder={tr('services.descriptionPlaceholder')}
              multiline
              maxLength={600}
              required
              testID="field-service-description"
            />
          </FormSection>
          <FormSection title={tr('services.pricing')} subtitle={tr('services.pricingSubtitle')} icon="cash-multiple">
            <FormTextField
              control={control}
              name="price"
              label={tr('services.price')}
              helper={tr('services.priceHelper')}
              leftIcon="currency-inr"
              keyboardType="decimal-pad"
              required
              testID="field-service-price"
            />
            {payout ? (
              <View
                accessible
                accessibilityLiveRegion="polite"
                accessibilityLabel={tr('services.payoutA11y', { net: formatMinor(payout.netMinor), rate: payout.ratePct })}
                style={{ padding: t.spacing.md, borderRadius: t.radii.md, backgroundColor: t.colors.toneBg.success, gap: t.spacing.xxs }}
              >
                <Text variant="captionStrong" color={t.colors.toneFg.success}>
                  {tr('services.payout', { net: formatMinor(payout.netMinor) })}
                </Text>
                <Text variant="caption" color="textMuted">
                  {tr('services.payoutBreakdown', {
                    commission: formatMinor(payout.commissionMinor),
                    rate: payout.ratePct,
                    gst: formatMinor(payout.taxOnCommissionMinor),
                    plan: plan.name,
                  })}
                </Text>
              </View>
            ) : null}
            <FormTextField control={control} name="duration" label={tr('services.duration')} helper={tr('services.durationHelper')} keyboardType="number-pad" maxLength={4} testID="field-service-duration" />
            <FormTextField control={control} name="serviceArea" label={tr('services.serviceArea')} placeholder={tr('services.serviceAreaPlaceholder')} required testID="field-service-area" />
          </FormSection>
          <FormSection title={tr('services.visibility')} icon="eye-outline">
            <Controller
              control={control}
              name="isPublished"
              render={({ field: { value, onChange } }) => (
                <SwitchRow
                  testID="field-service-publish"
                  label={tr('services.publish')}
                  description={access.canPublish ? tr('services.publishHelper') : tr('services.publishLocked')}
                  value={access.canPublish && value}
                  disabled={!access.canPublish}
                  onChange={onChange}
                />
              )}
            />
          </FormSection>
          {existing && access.canEdit ? (
            <Button testID="service-delete" title={tr('services.delete')} leftIcon="trash-can-outline" variant="ghost" loading={remove.isPending} onPress={onDelete} />
          ) : null}
        </View>
      </Screen>
    </>
  );
}
