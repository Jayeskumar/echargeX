import { CONNECTOR_TYPES, type ConnectorType, type User, type Vehicle, type VehicleInput } from '@echargex/shared';
import { z } from 'zod';

import type { Translate } from '@/features/auth/schemas';

import type { CatalogVehicle } from './vehicleCatalog';

export const BATTERY_MAX_KWH = 300;

const identity: Translate = (key) => key;

/** Parse a user-entered battery size ("45", "50,3", " 60.5 ") → number, or null if blank/invalid. */
export function parseBatteryKwh(text: string): number | null {
  const trimmed = text.trim().replace(',', '.');
  if (!trimmed) return null;
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return Number.NaN;
  return Number(trimmed);
}

export function createVehicleSchema(t: Translate = identity) {
  return z.object({
    make: z.string().trim().min(1, t('vehicleForm.validation.makeRequired')).max(40, t('vehicleForm.validation.tooLong')),
    model: z.string().trim().min(1, t('vehicleForm.validation.modelRequired')).max(60, t('vehicleForm.validation.tooLong')),
    nickname: z.string().trim().max(30, t('vehicleForm.validation.nicknameMax')),
    batteryKwh: z.string().refine((v) => {
      const n = parseBatteryKwh(v);
      return n === null || (Number.isFinite(n) && n > 0 && n <= BATTERY_MAX_KWH);
    }, t('vehicleForm.validation.battery', { max: BATTERY_MAX_KWH })),
    connectorTypes: z.array(z.enum(CONNECTOR_TYPES)).min(1, t('vehicleForm.validation.connectorsRequired')),
    isPrimary: z.boolean(),
  });
}
export type VehicleFormValues = z.infer<ReturnType<typeof createVehicleSchema>>;

/** Form defaults: existing vehicle values, or an empty form (first vehicle is always primary). */
export function vehicleToFormValues(vehicle: Vehicle | undefined, opts: { hasOtherVehicles: boolean }): VehicleFormValues {
  if (!vehicle) {
    return { make: '', model: '', nickname: '', batteryKwh: '', connectorTypes: [], isPrimary: !opts.hasOtherVehicles };
  }
  return {
    make: vehicle.make,
    model: vehicle.model,
    nickname: vehicle.nickname ?? '',
    batteryKwh: vehicle.batteryKwh != null ? String(vehicle.batteryKwh) : '',
    connectorTypes: [...vehicle.connectorTypes],
    isPrimary: vehicle.isPrimary || !opts.hasOtherVehicles,
  };
}

/** Validated form values → API payload. Connector order follows CONNECTOR_TYPES for stable diffs. */
export function formValuesToVehicleInput(values: VehicleFormValues): VehicleInput {
  const battery = parseBatteryKwh(values.batteryKwh);
  const nickname = values.nickname.trim();
  const unique = new Set(values.connectorTypes);
  return {
    make: values.make.trim(),
    model: values.model.trim(),
    ...(nickname ? { nickname } : {}),
    ...(battery !== null && Number.isFinite(battery) ? { batteryKwh: Math.round(battery * 10) / 10 } : {}),
    connectorTypes: CONNECTOR_TYPES.filter((c) => unique.has(c)),
    isPrimary: values.isPrimary,
  };
}

/**
 * Payload for updating an existing vehicle: like `formValuesToVehicleInput`, but an emptied nickname is
 * sent as '' so the backend clears it (omitted fields mean "unchanged" in PATCH semantics).
 */
export function formValuesToVehicleUpdate(values: VehicleFormValues): Partial<VehicleInput> {
  const input = formValuesToVehicleInput(values);
  return { ...input, nickname: input.nickname ?? '' };
}

/** Field names the API may report validation errors for (dot paths, e.g. "connectorTypes"). */
export const VEHICLE_FORM_FIELDS = ['make', 'model', 'nickname', 'batteryKwh', 'connectorTypes'] as const;

/** Fields to overwrite when the user picks a catalogue model (nickname and primary flag are kept). */
export function catalogToFormPatch(entry: CatalogVehicle): Pick<VehicleFormValues, 'make' | 'model' | 'batteryKwh' | 'connectorTypes'> {
  return {
    make: entry.make,
    model: entry.model,
    batteryKwh: String(entry.batteryKwh),
    connectorTypes: [...entry.connectorTypes],
  };
}

export function toggleConnector(list: readonly ConnectorType[], c: ConnectorType): ConnectorType[] {
  return list.includes(c) ? list.filter((x) => x !== c) : [...list, c];
}

export function getPrimaryVehicle(user: Pick<User, 'vehicles'> | null | undefined): Vehicle | undefined {
  const vehicles = user?.vehicles ?? [];
  return vehicles.find((v) => v.isPrimary) ?? (vehicles.length === 1 ? vehicles[0] : undefined);
}

export function vehicleDisplayName(v: Pick<Vehicle, 'make' | 'model' | 'nickname'>): string {
  return v.nickname?.trim() || `${v.make} ${v.model}`.trim();
}
