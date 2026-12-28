import { ACCESS_TYPE_META, ACCESS_TYPES, AMENITIES, AMENITY_META, type AccessType, type Amenity, type Station } from '@echargex/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { router, Stack, usePreventRemove } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Controller, useFieldArray, useForm, useWatch, type FieldErrors, type FieldPath } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Alert, View } from 'react-native';

import { getErrorMessage, isApiError } from '@/api/errors';
import { useCreateStation, useMyVendor, useUpdateStation, useVendorStation } from '@/api/hooks/vendor';
import { Banner, Button, ErrorState, FormTextField, LoadingState, Screen, Text } from '@/components/ui';
import { useEnumLabels } from '@/i18n/enums';
import { haptics } from '@/services/haptics';
import { logger } from '@/services/logger';
import { useLocationStore } from '@/stores/location';
import { toast } from '@/stores/toast';
import { useTheme } from '@/theme';

import { ChoiceChips, FormSection, SwitchRow } from '../components/FormBits';
import { goBackOr } from '../navigation';
import { useVendorAccess, type VendorAccess } from '../useVendorAccess';
import { parseDecimal } from '../validation';
import { ConnectorEditor } from './ConnectorEditor';
import { LocationPickerModal } from './LocationPickerModal';
import { OpeningHoursEditor } from './OpeningHoursEditor';
import { PhotoPicker } from './PhotoPicker';
import {
  emptyStationForm,
  fromStation,
  mapStationFieldErrors,
  MAX_CONNECTORS,
  newConnector,
  stationSchema,
  toStationInput,
  type StationFormValues,
} from './schema';

/** Counts leaf errors (for the "fix N fields" toast). */
export function countErrors(errors: FieldErrors | undefined): number {
  if (!errors) return 0;
  let n = 0;
  const walk = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    const rec = node as Record<string, unknown>;
    if (typeof rec.message === 'string' && typeof rec.type === 'string') {
      n++;
      return;
    }
    for (const v of Object.values(rec)) walk(v);
  };
  walk(errors);
  return n;
}

/** /vendor/station/new (no id) and /vendor/station/[id]/edit. */
export function StationFormScreen({ stationId }: { stationId?: string }) {
  const { t: tr } = useTranslation('vendor');
  const station = useVendorStation(stationId);
  const vendor = useMyVendor();
  const access = useVendorAccess();

  if (stationId) {
    if (station.isPending) return <LoadingState message={tr('loading')} />;
    if (station.isError) {
      return (
        <Screen edges={[]}>
          <Stack.Screen options={{ title: tr('form.editTitle') }} />
          <ErrorState error={station.error} onRetry={() => station.refetch()} />
        </Screen>
      );
    }
    return <StationForm key={station.data.id} station={station.data} initial={fromStation(station.data)} access={access} />;
  }
  if (vendor.isPending) return <LoadingState message={tr('loading')} />;
  const initial = emptyStationForm({ country: vendor.data?.address.country, phone: vendor.data?.supportPhone });
  return <StationForm initial={{ ...initial, isPublished: access.canPublish }} access={access} />;
}

function StationForm({ station, initial, access }: { station?: Station; initial: StationFormValues; access: VendorAccess }) {
  const t = useTheme();
  const { t: tr } = useTranslation('vendor');
  const enums = useEnumLabels();
  const isEdit = !!station;
  const create = useCreateStation();
  const update = useUpdateStation();
  const requestAndLocate = useLocationStore((s) => s.requestAndLocate);
  const isLocating = useLocationStore((s) => s.isLocating);
  const [mapOpen, setMapOpen] = useState(false);
  const [serverError, setServerError] = useState<{ title: string; message: string; tone: 'danger' | 'warning' }>();

  const { control, handleSubmit, setValue, getValues, setError, formState } = useForm<StationFormValues>({
    resolver: zodResolver(stationSchema),
    defaultValues: initial,
    mode: 'onTouched',
  });
  const { fields, append, remove, insert } = useFieldArray<StationFormValues, 'connectors', 'key'>({ control, name: 'connectors', keyName: 'key' });
  const isPublished = useWatch({ control, name: 'isPublished' });
  const lat = useWatch({ control, name: 'lat' });
  const lng = useWatch({ control, name: 'lng' });
  const parkingFee = useWatch({ control, name: 'parkingFee' });
  const saving = create.isPending || update.isPending;
  const connectorsError = formState.errors.connectors?.root?.message ?? formState.errors.connectors?.message;

  const disablePrevention = usePreventRemove(formState.isDirty && !saving, ({ repeat }) => {
    Alert.alert(tr('form.discardTitle'), tr('form.discardBody'), [
      { text: tr('form.keepEditing'), style: 'cancel' },
      { text: tr('form.discard'), style: 'destructive', onPress: repeat },
    ]);
  });

  const currentPoint = useMemo(() => {
    const la = parseDecimal(lat);
    const ln = parseDecimal(lng);
    return Number.isFinite(la) && Number.isFinite(ln) ? { lat: la, lng: ln } : null;
  }, [lat, lng]);

  const setPoint = (p: { lat: number; lng: number }) => {
    const opts = { shouldDirty: true, shouldValidate: true, shouldTouch: true } as const;
    setValue('lat', p.lat.toFixed(6), opts);
    setValue('lng', p.lng.toFixed(6), opts);
  };

  const fillCurrentLocation = async () => {
    const p = await requestAndLocate();
    if (p) {
      setPoint(p);
      haptics.success();
      toast.success(tr('form.location.located'));
    } else {
      toast.warning(tr('form.location.locationUnavailable'));
    }
  };

  const onValid = async (values: StationFormValues) => {
    setServerError(undefined);
    const input = toStationInput(values);
    try {
      const saved = station ? await update.mutateAsync({ id: station.id, input }) : await create.mutateAsync(input);
      haptics.success();
      toast.success(
        station ? tr('form.saved') : input.isPublished ? tr('form.createdPublished', { name: saved.name }) : tr('form.createdDraft', { name: saved.name }),
      );
      disablePrevention();
      if (station) goBackOr(`/vendor/station/${saved.id}`);
      else router.replace(`/vendor/station/${saved.id}`);
    } catch (e) {
      haptics.error();
      logger.warn('vendor', 'Station save failed', e);
      if (isApiError(e) && e.code === 'VENDOR_NOT_APPROVED') {
        setServerError({ title: tr('form.notApprovedTitle'), message: tr('form.notApprovedBody'), tone: 'warning' });
        return;
      }
      if (isApiError(e) && e.fieldErrors.length > 0) {
        const { mapped, unmapped } = mapStationFieldErrors(e.fieldErrors);
        mapped.forEach(({ field, message }, i) =>
          setError(field as FieldPath<StationFormValues>, { type: 'server', message }, { shouldFocus: i === 0 }),
        );
        if (unmapped.length > 0) setServerError({ title: tr('form.errorTitle'), message: unmapped.join('\n'), tone: 'danger' });
        toast.error(tr('form.fixErrors', { count: e.fieldErrors.length }));
        return;
      }
      setServerError({ title: tr('form.errorTitle'), message: getErrorMessage(e), tone: 'danger' });
      toast.error(getErrorMessage(e));
    }
  };

  const onInvalid = (errors: FieldErrors<StationFormValues>) => {
    haptics.error();
    toast.error(tr('form.fixErrors', { count: Math.max(1, countErrors(errors)) }));
  };

  const saveLabel = isEdit ? tr('form.saveChanges') : isPublished ? tr('form.publish') : tr('form.saveDraft');

  return (
    <>
      <Stack.Screen options={{ title: isEdit ? tr('form.editTitle') : tr('form.newTitle') }} />
      <Screen
        keyboardAvoiding
        edges={[]}
        testID="station-form"
        footer={
          <Button
            testID="station-save"
            title={saveLabel}
            leftIcon={isPublished ? 'earth' : 'content-save-outline'}
            loading={saving}
            onPress={() => void handleSubmit(onValid, onInvalid)()}
          />
        }
      >
        <View style={{ gap: t.spacing.lg, maxWidth: t.layout.maxContentWidth, width: '100%', alignSelf: 'center' }}>
          {access.isPending ? (
            <Banner tone="warning" icon="clock-outline" title={tr('form.pendingTitle')} message={tr('form.pendingBody')} />
          ) : null}
          {serverError ? <Banner tone={serverError.tone} icon="alert-circle-outline" title={serverError.title} message={serverError.message} /> : null}

          <FormSection title={tr('form.sections.basics')} icon="information-outline">
            <FormTextField control={control} name="name" label={tr('form.name')} placeholder={tr('form.namePlaceholder')} required testID="field-station-name" />
            <FormTextField
              control={control}
              name="description"
              label={tr('form.description')}
              placeholder={tr('form.descriptionPlaceholder')}
              helper={tr('fields.optional')}
              multiline
              maxLength={500}
            />
          </FormSection>

          <FormSection title={tr('form.sections.location')} subtitle={tr('form.sections.locationSubtitle')} icon="map-marker-outline">
            <FormTextField control={control} name="address.line1" label={tr('fields.line1')} required testID="field-station-line1" />
            <FormTextField control={control} name="address.line2" label={tr('fields.line2')} helper={tr('fields.optional')} />
            <View style={{ flexDirection: 'row', gap: t.spacing.sm }}>
              <FormTextField control={control} name="address.city" label={tr('fields.city')} required containerStyle={{ flex: 1 }} testID="field-station-city" />
              <FormTextField control={control} name="address.state" label={tr('fields.state')} required containerStyle={{ flex: 1 }} testID="field-station-state" />
            </View>
            <FormTextField
              control={control}
              name="address.postalCode"
              label={tr('fields.postalCode')}
              keyboardType={initial.address.country === 'IN' ? 'number-pad' : 'default'}
              maxLength={10}
              required
              testID="field-station-postal"
            />
            <View style={{ flexDirection: 'row', gap: t.spacing.sm }}>
              <FormTextField
                control={control}
                name="lat"
                label={tr('form.location.lat')}
                keyboardType="numbers-and-punctuation"
                required
                containerStyle={{ flex: 1 }}
                testID="field-lat"
              />
              <FormTextField
                control={control}
                name="lng"
                label={tr('form.location.lng')}
                keyboardType="numbers-and-punctuation"
                required
                containerStyle={{ flex: 1 }}
                testID="field-lng"
              />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>
              <Button
                size="sm"
                variant="tonal"
                leftIcon="crosshairs-gps"
                title={tr('form.location.useCurrent')}
                loading={isLocating}
                onPress={fillCurrentLocation}
              />
              <Button size="sm" variant="outline" leftIcon="map-search-outline" title={tr('form.location.pickOnMap')} onPress={() => setMapOpen(true)} />
            </View>
          </FormSection>

          <FormSection title={tr('form.sections.hours')} icon="clock-outline">
            <OpeningHoursEditor control={control} setValue={setValue} getValues={getValues} />
          </FormSection>

          <FormSection title={tr('form.sections.access')} icon="gate">
            <Controller
              control={control}
              name="accessType"
              render={({ field: { value, onChange } }) => (
                <ChoiceChips<AccessType>
                  label={tr('form.accessType')}
                  value={value}
                  onChange={onChange}
                  options={ACCESS_TYPES.map((a) => ({ value: a, label: enums.accessType(a), icon: ACCESS_TYPE_META[a].icon }))}
                />
              )}
            />
            <Controller
              control={control}
              name="parkingFee"
              render={({ field: { value, onChange } }) => (
                <SwitchRow label={tr('form.parkingFee')} description={tr('form.parkingFeeHelp')} value={value} onChange={onChange} />
              )}
            />
            <FormTextField
              control={control}
              name="parkingNotes"
              label={tr('form.parkingNotes')}
              placeholder={parkingFee ? tr('form.parkingNotesPaid') : tr('form.parkingNotesFree')}
              helper={tr('fields.optional')}
              maxLength={200}
            />
            <FormTextField control={control} name="phone" label={tr('form.phone')} helper={tr('form.phoneHelp')} keyboardType="phone-pad" />
          </FormSection>

          <FormSection title={tr('form.sections.amenities')} subtitle={tr('form.sections.amenitiesSubtitle')} icon="coffee-outline">
            <Controller
              control={control}
              name="amenities"
              render={({ field: { value, onChange } }) => (
                <ChoiceChips<Amenity>
                  value={value}
                  onChange={(a) => onChange(value.includes(a) ? value.filter((x) => x !== a) : [...value, a])}
                  options={AMENITIES.map((a) => ({ value: a, label: enums.amenity(a), icon: AMENITY_META[a].icon }))}
                />
              )}
            />
          </FormSection>

          <FormSection title={tr('form.sections.photos')} subtitle={tr('form.sections.photosSubtitle')} icon="image-outline">
            <Controller
              control={control}
              name="photos"
              render={({ field: { value, onChange }, fieldState }) => (
                <PhotoPicker value={value} onChange={(v) => onChange(v)} error={fieldState.error?.message} />
              )}
            />
          </FormSection>

          <FormSection
            title={tr('form.sections.connectors')}
            subtitle={tr('form.sections.connectorsSubtitle', { count: fields.length })}
            icon="ev-plug-ccs2"
          >
            {fields.map((f, i) => (
              <ConnectorEditor
                key={f.key}
                index={i}
                control={control}
                setValue={setValue}
                getValues={getValues}
                onDuplicate={
                  fields.length < MAX_CONNECTORS
                    ? () => {
                        const c = getValues(`connectors.${i}`);
                        insert(i + 1, { ...c, id: undefined, evseId: undefined, status: 'AVAILABLE' });
                      }
                    : undefined
                }
                onRemove={
                  fields.length > 1
                    ? () => {
                        const c = getValues(`connectors.${i}`);
                        if (!c.id) {
                          remove(i);
                          return;
                        }
                        Alert.alert(tr('form.connectors.removeTitle'), tr('form.connectors.removeBody'), [
                          { text: tr('form.keepEditing'), style: 'cancel' },
                          { text: tr('form.connectors.remove'), style: 'destructive', onPress: () => remove(i) },
                        ]);
                      }
                    : undefined
                }
              />
            ))}
            {connectorsError ? (
              <Text variant="caption" color="danger">
                {connectorsError}
              </Text>
            ) : null}
            <Button
              testID="add-connector"
              variant="outline"
              leftIcon="plus"
              title={tr('form.connectors.add')}
              disabled={fields.length >= MAX_CONNECTORS}
              onPress={() => append(newConnector('CCS2', getValues('connectors.0.currency') || undefined))}
            />
          </FormSection>

          <FormSection title={tr('form.sections.visibility')} icon="earth">
            <Controller
              control={control}
              name="isPublished"
              render={({ field: { value, onChange } }) => (
                <SwitchRow
                  testID="switch-publish"
                  label={tr('form.publishToggle')}
                  description={!access.canPublish && !value ? tr('form.publishLocked') : value ? tr('form.publishOn') : tr('form.publishOff')}
                  value={value}
                  disabled={!access.canPublish && !value}
                  onChange={onChange}
                />
              )}
            />
          </FormSection>
        </View>
      </Screen>
      {mapOpen ? (
        <LocationPickerModal
          visible={mapOpen}
          initial={currentPoint}
          onClose={() => setMapOpen(false)}
          onConfirm={(p) => {
            setPoint(p);
            setMapOpen(false);
          }}
        />
      ) : null}
    </>
  );
}
