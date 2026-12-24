import { zodResolver } from '@hookform/resolvers/zod';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useMemo } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Keyboard, Pressable, ScrollView, View } from 'react-native';

import { getErrorMessage } from '@/api/errors';
import { useAddVehicle, useRemoveVehicle, useUpdateVehicle } from '@/api/hooks/me';
import { Banner, Button, Chip, EmptyState, FormTextField, Icon, ListItem, ListSection, Screen, Text } from '@/components/ui';
import { analytics } from '@/services/analytics';
import { haptics } from '@/services/haptics';
import { useSessionStore } from '@/stores/session';
import { toast } from '@/stores/toast';
import { useTheme } from '@/theme';

import { applyServerFieldErrors } from '@/features/auth/formErrors';

import { ConnectorMultiSelect } from '../components/ConnectorMultiSelect';
import { RequireSignIn } from '../components/RequireSignIn';
import { confirm } from '../confirm';
import { syncPreferredConnectors } from '../syncPreferredConnectors';
import { findCatalogMatch, searchCatalog, VEHICLE_CATALOG, vehicleKindIcon, type CatalogVehicle } from '../vehicleCatalog';
import {
  catalogToFormPatch,
  createVehicleSchema,
  formValuesToVehicleInput,
  formValuesToVehicleUpdate,
  VEHICLE_FORM_FIELDS,
  vehicleDisplayName,
  vehicleToFormValues,
  type VehicleFormValues,
} from '../vehicleForm';

export default function VehicleFormScreen() {
  const { t: tr } = useTranslation('account');
  const { id } = useLocalSearchParams<{ id?: string }>();
  return (
    <>
      <Stack.Screen options={{ title: id ? tr('vehicleForm.editTitle') : tr('vehicleForm.addTitle') }} />
      <RequireSignIn message={tr('vehicles.gate')}>
        <VehicleForm id={typeof id === 'string' && id ? id : undefined} />
      </RequireSignIn>
    </>
  );
}

function VehicleForm({ id }: { id?: string }) {
  const t = useTheme();
  const { t: tr } = useTranslation('account');
  const vehicles = useSessionStore((s) => s.user?.vehicles);
  const existing = id ? vehicles?.find((v) => v.id === id) : undefined;
  const hasOtherVehicles = (vehicles ?? []).some((v) => v.id !== id);
  const add = useAddVehicle();
  const update = useUpdateVehicle();
  const remove = useRemoveVehicle();
  const schema = useMemo(() => createVehicleSchema((key, options) => (options ? tr(key, options) : tr(key))), [tr]);

  const { control, handleSubmit, setValue, setFocus, setError, formState } = useForm<VehicleFormValues>({
    resolver: zodResolver(schema),
    defaultValues: vehicleToFormValues(existing, { hasOtherVehicles }),
    mode: 'onTouched',
  });
  const [make, model] = useWatch({ control, name: ['make', 'model'] });
  const selected = findCatalogMatch(make ?? '', model ?? '');
  const suggestions = useMemo(() => {
    const q = `${make ?? ''} ${model ?? ''}`.trim();
    return selected ? [] : searchCatalog(q, 4);
  }, [make, model, selected]);

  // The first vehicle is always primary; the current primary can't be un-set (pick another instead).
  const primaryLocked = !hasOtherVehicles || !!existing?.isPrimary;

  if (id && !existing) {
    return (
      <Screen edges={['bottom']}>
        <EmptyState icon="car-off" title={tr('vehicleForm.notFoundTitle')} message={tr('vehicleForm.notFoundMessage')} actionLabel={tr('common:actions.back')} onAction={() => router.back()} />
      </Screen>
    );
  }

  const pick = (entry: CatalogVehicle) => {
    const patch = catalogToFormPatch(entry);
    (Object.keys(patch) as (keyof typeof patch)[]).forEach((k) => setValue(k, patch[k], { shouldDirty: true, shouldValidate: formState.isSubmitted }));
    haptics.selection();
    analytics.track('vehicle_catalog_picked', { model_id: entry.id });
    Keyboard.dismiss();
  };

  const saving = add.isPending || update.isPending;
  const mutationError = add.error ?? update.error;

  const onSubmit = handleSubmit(async (values) => {
    Keyboard.dismiss();
    const input = formValuesToVehicleInput(values);
    try {
      if (existing) {
        await update.mutateAsync({ id: existing.id, input: formValuesToVehicleUpdate(values) });
        analytics.track('vehicle_updated', { connectors: input.connectorTypes.join(',') });
      } else {
        await add.mutateAsync(input);
        analytics.track('vehicle_added', { connectors: input.connectorTypes.join(','), from_catalog: !!selected });
      }
      if (input.isPrimary) syncPreferredConnectors();
      haptics.success();
      toast.success(existing ? tr('vehicleForm.updated') : tr('vehicleForm.added', { name: vehicleDisplayName(input) }));
      router.back();
    } catch (e) {
      applyServerFieldErrors(e, setError, VEHICLE_FORM_FIELDS);
      haptics.error();
    }
  });

  const onDelete = async () => {
    if (!existing) return;
    const ok = await confirm({
      title: tr('vehicles.removeTitle'),
      message: tr(existing.isPrimary ? 'vehicles.removePrimaryMessage' : 'vehicles.removeMessage', { name: vehicleDisplayName(existing) }),
      confirmLabel: tr('vehicles.remove'),
      cancelLabel: tr('common:actions.cancel'),
      destructive: true,
    });
    if (!ok) return;
    try {
      await remove.mutateAsync(existing.id);
      syncPreferredConnectors();
      analytics.track('vehicle_removed');
      toast.success(tr('vehicles.removed'));
      router.back();
    } catch (e) {
      toast.error(getErrorMessage(e));
    }
  };

  return (
    <Screen
      keyboardAvoiding
      edges={[]}
      testID="vehicle-form"
      footer={<Button title={existing ? tr('common:actions.saveChanges') : tr('vehicleForm.save')} size="lg" fullWidth loading={saving} onPress={() => onSubmit()} testID="vehicle-save" />}
    >
      <View style={{ width: '100%', maxWidth: t.layout.maxContentWidth, alignSelf: 'center', gap: t.spacing.xl }}>
        {mutationError ? <Banner tone="danger" icon="alert-circle-outline" message={getErrorMessage(mutationError)} /> : null}

        <View style={{ gap: t.spacing.sm }}>
          <Text variant="overline" color="textMuted">
            {tr('vehicleForm.quickPick')}
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: t.spacing.sm, paddingHorizontal: t.layout.screenPadding }}
            style={{ marginHorizontal: -t.layout.screenPadding }}
          >
            {VEHICLE_CATALOG.map((entry) => (
              <Chip
                key={entry.id}
                testID={`catalog-${entry.id}`}
                label={`${entry.make} ${entry.model}`}
                icon={vehicleKindIcon(entry.kind)}
                selected={selected?.id === entry.id}
                onPress={() => pick(entry)}
              />
            ))}
          </ScrollView>
          <Text variant="caption" color="textMuted">
            {tr('vehicleForm.quickPickHint')}
          </Text>
        </View>

        <View style={{ gap: t.spacing.md }}>
          <FormTextField
            control={control}
            name="make"
            label={tr('vehicleForm.make')}
            placeholder={tr('vehicleForm.makePlaceholder')}
            autoCapitalize="words"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => setFocus('model')}
            required
            testID="vehicle-make"
          />
          <View style={{ gap: t.spacing.xs }}>
            <FormTextField
              control={control}
              name="model"
              label={tr('vehicleForm.model')}
              placeholder={tr('vehicleForm.modelPlaceholder')}
              autoCapitalize="words"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => setFocus('nickname')}
              required
              testID="vehicle-model"
            />
            {suggestions.length > 0 ? (
              <View
                accessibilityLabel={tr('vehicleForm.suggestions')}
                style={{ borderRadius: t.radii.md, borderWidth: 1, borderColor: t.colors.border, backgroundColor: t.colors.surface, overflow: 'hidden' }}
              >
                {suggestions.map((s) => (
                  <Pressable
                    key={s.id}
                    accessibilityRole="button"
                    accessibilityLabel={tr('vehicleForm.useSuggestion', { name: `${s.make} ${s.model}` })}
                    onPress={() => pick(s)}
                    style={({ pressed }) => ({
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: t.spacing.md,
                      minHeight: t.layout.minTouchTarget,
                      paddingHorizontal: t.spacing.md,
                      backgroundColor: pressed ? t.colors.surfaceAlt : 'transparent',
                    })}
                  >
                    <Icon name={vehicleKindIcon(s.kind)} size={18} color="textMuted" />
                    <Text variant="callout" style={{ flex: 1 }}>
                      {s.make} {s.model}
                    </Text>
                    <Text variant="caption" color="textMuted">
                      {tr('vehicles.battery', { kwh: s.batteryKwh })}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>
          <FormTextField
            control={control}
            name="nickname"
            label={tr('vehicleForm.nickname')}
            placeholder={tr('vehicleForm.nicknamePlaceholder')}
            helper={tr('vehicleForm.nicknameHelper')}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => setFocus('batteryKwh')}
            testID="vehicle-nickname"
          />
          <FormTextField
            control={control}
            name="batteryKwh"
            label={tr('vehicleForm.battery')}
            placeholder={tr('vehicleForm.batteryPlaceholder')}
            keyboardType="decimal-pad"
            suffix="kWh"
            returnKeyType="done"
            onSubmitEditing={() => Keyboard.dismiss()}
            testID="vehicle-battery"
          />
        </View>

        <View style={{ gap: t.spacing.sm }}>
          <Text variant="label" color="textMuted">
            {tr('vehicleForm.connectors')}
            <Text variant="label" color="danger">
              {' *'}
            </Text>
          </Text>
          <Text variant="caption" color="textMuted">
            {tr('vehicleForm.connectorsHelper')}
          </Text>
          <Controller
            control={control}
            name="connectorTypes"
            render={({ field: { value, onChange }, fieldState: { error } }) => (
              <ConnectorMultiSelect value={value} onChange={onChange} error={error?.message} disabled={saving} />
            )}
          />
        </View>

        <Controller
          control={control}
          name="isPrimary"
          render={({ field: { value, onChange } }) => (
            <ListSection footer={primaryLocked ? tr(hasOtherVehicles ? 'vehicleForm.primaryLockedCurrent' : 'vehicleForm.primaryLockedFirst') : tr('vehicleForm.primaryHelper')}>
              <ListItem
                icon="star-outline"
                title={tr('vehicleForm.primary')}
                switchValue={value}
                onSwitchChange={onChange}
                disabled={primaryLocked || saving}
                testID="vehicle-primary"
              />
            </ListSection>
          )}
        />

        {existing ? (
          <ListSection>
            <ListItem
              icon="delete-outline"
              title={remove.isPending ? tr('vehicles.removing') : tr('vehicles.remove')}
              destructive
              chevron={false}
              disabled={remove.isPending || saving}
              onPress={onDelete}
              testID="vehicle-delete"
            />
          </ListSection>
        ) : null}
      </View>
    </Screen>
  );
}
