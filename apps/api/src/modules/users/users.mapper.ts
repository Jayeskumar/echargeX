import { type User, type Vehicle } from '@echargex/shared';
import { type UserRow, type VehicleRow } from '../../database/schema';

export function toVehicle(row: VehicleRow): Vehicle {
  return {
    id: row.id,
    make: row.make,
    model: row.model,
    nickname: row.nickname ?? undefined,
    batteryKwh: row.batteryKwh ?? undefined,
    connectorTypes: row.connectorTypes,
    isPrimary: row.isPrimary,
  };
}

export function toUser(row: UserRow, vehicles: VehicleRow[]): User {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    phone: row.phone ?? undefined,
    role: row.role,
    vendorId: row.vendorId ?? undefined,
    avatarUrl: row.avatarUrl ?? undefined,
    vehicles: [...vehicles]
      .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.createdAt.getTime() - b.createdAt.getTime())
      .map(toVehicle),
    createdAt: row.createdAt.toISOString(),
  };
}
