import type { Vendor } from '@echargex/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { usePreventRemove } from 'expo-router';
import React, { useState } from 'react';
import { Controller, useForm, type FieldPath } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert, View } from 'react-native';

import { getErrorMessage, isApiError } from '@/api/errors';
import { useMyVendor, useUpdateMyVendor } from '@/api/hooks/vendor';
import { Banner, Button, ErrorState, FormTextField, LoadingState, Screen } from '@/components/ui';
import { haptics } from '@/services/haptics';
import { toast } from '@/stores/toast';
import { useTheme } from '@/theme';

import { CategoryGrid } from '../commerce/components/CategoryGrid';
import { BrandColorPicker } from '../components/BrandColorPicker';
import { FormSection, SummaryRow } from '../components/FormBits';
import { countryOption } from '../constants';
import { goBackOr } from '../navigation';
import { businessProfileSchema, profileFromVendor, toVendorProfileUpdate, type BusinessProfileValues } from './profileSchema';

export function BusinessProfileScreen() {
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
  return <BusinessProfileForm key={vendor.data.id} vendor={vendor.data} />;
}

function BusinessProfileForm({ vendor }: { vendor: Vendor }) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const update = useUpdateMyVendor();
  const [error, setErrorBanner] = useState<string>();
  const c = countryOption(vendor.address.country);
  const isIndia = vendor.address.country === 'IN';
  const { control, handleSubmit, formState, setError, reset } = useForm<BusinessProfileValues>({
    resolver: zodResolver(businessProfileSchema),
    defaultValues: profileFromVendor(vendor),
    mode: 'onTouched',
  });

  const disablePrevention = usePreventRemove(formState.isDirty && !update.isPending, ({ repeat }) => {
    Alert.alert(tr('form.discardTitle'), tr('form.discardBody'), [
      { text: tr('form.keepEditing'), style: 'cancel' },
      { text: tr('form.discard'), style: 'destructive', onPress: repeat },
    ]);
  });

  const onSubmit = (values: BusinessProfileValues) => {
    setErrorBanner(undefined);
    update.mutate(toVendorProfileUpdate(values), {
      onSuccess: (saved) => {
        haptics.success();
        toast.success(tr('businessProfile.saved'));
        reset(profileFromVendor(saved));
        disablePrevention();
        goBackOr('/vendor/account');
      },
      onError: (e) => {
        haptics.error();
        if (isApiError(e) && e.fieldErrors.length > 0) {
          for (const fe of e.fieldErrors) {
            const field = fe.field.replace(/^address\./, '') as FieldPath<BusinessProfileValues>;
            setError(field, { type: 'server', message: fe.message });
          }
        }
        setErrorBanner(getErrorMessage(e));
      },
    });
  };

  return (
    <Screen
      keyboardAvoiding
      edges={[]}
      testID="business-profile"
      footer={<Button title={tr('businessProfile.save')} loading={update.isPending} disabled={!formState.isDirty} onPress={() => void handleSubmit(onSubmit)()} />}
    >
      <View style={{ gap: t.spacing.lg, maxWidth: t.layout.maxContentWidth, width: '100%', alignSelf: 'center' }}>
        {error ? <Banner tone="danger" icon="alert-circle-outline" message={error} /> : null}
        {vendor.status === 'APPROVED' ? (
          <Banner tone="info" icon="shield-alert-outline" message={tr('businessProfile.reverifyNote')} />
        ) : vendor.status === 'REJECTED' ? (
          <Banner tone="warning" icon="file-restore-outline" title={tr('businessProfile.resubmitTitle')} message={tr('businessProfile.resubmitNote')} />
        ) : vendor.status === 'SUSPENDED' ? (
          <Banner tone="danger" icon="lock-outline" message={tr('businessProfile.suspendedNote')} />
        ) : null}
        <FormSection title={tr('businessProfile.offerTitle')} subtitle={tr('businessProfile.offerSubtitle')} icon="storefront-outline">
          <Controller
            control={control}
            name="categories"
            render={({ field: { value, onChange }, fieldState }) => (
              <CategoryGrid testID="profile-categories" value={value} onChange={onChange} error={fieldState.error?.message} />
            )}
          />
        </FormSection>
        <FormSection title={tr('register.steps.business')} icon="store-outline">
          <FormTextField control={control} name="name" label={tr('fields.brandName')} required />
          <FormTextField control={control} name="legalName" label={tr('fields.legalName')} required />
          <FormTextField
            control={control}
            name="taxId"
            label={c.taxLabel}
            helper={isIndia ? tr('fields.gstinHelper') : tr('fields.taxIdHelper')}
            autoCapitalize="characters"
            maxLength={isIndia ? 15 : 30}
            required
          />
          <FormTextField control={control} name="website" label={tr('fields.website')} helper={tr('fields.optional')} keyboardType="url" autoCapitalize="none" />
          <Controller
            control={control}
            name="brandColor"
            render={({ field: { value, onChange }, fieldState }) => (
              <BrandColorPicker label={tr('fields.brandColor')} helper={tr('fields.brandColorHelper')} value={value} onChange={onChange} error={fieldState.error?.message} />
            )}
          />
        </FormSection>
        <FormSection title={tr('register.contact.supportTitle')} icon="headset">
          <FormTextField control={control} name="supportEmail" label={tr('fields.supportEmail')} keyboardType="email-address" autoCapitalize="none" required />
          <FormTextField control={control} name="supportPhone" label={tr('fields.supportPhone')} keyboardType="phone-pad" required />
        </FormSection>
        <FormSection title={tr('register.contact.addressTitle')} icon="office-building-marker">
          <FormTextField control={control} name="line1" label={tr('fields.line1')} required />
          <FormTextField control={control} name="line2" label={tr('fields.line2')} helper={tr('fields.optional')} />
          <FormTextField control={control} name="city" label={tr('fields.city')} required />
          <FormTextField control={control} name="state" label={tr('fields.state')} required />
          <FormTextField control={control} name="postalCode" label={c.postalLabel} keyboardType={isIndia ? 'number-pad' : 'default'} maxLength={10} required />
          <SummaryRow label={tr('fields.country')} value={c.name} />
        </FormSection>
        {vendor.ocpiPartyId ? (
          <FormSection title={tr('businessProfile.platformIds')} icon="identifier">
            <SummaryRow label={tr('businessProfile.ocpiPartyId')} value={vendor.ocpiPartyId} mono />
            <SummaryRow label={tr('businessProfile.vendorId')} value={vendor.id} mono />
          </FormSection>
        ) : null}
      </View>
    </Screen>
  );
}
