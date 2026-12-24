import { type Vehicle, type VehicleInput } from '@echargex/shared';
import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../common/errors/app.exception';
import { DRIZZLE, type Database } from '../../database/database.types';
import { toVehicle } from './users.mapper';
import { UsersRepository } from './users.repository';

const MAX_VEHICLES = 10;

@Injectable()
export class VehiclesService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly users: UsersRepository,
  ) {}

  /** The first vehicle is always primary; marking one primary demotes the others. */
  async add(userId: string, input: VehicleInput): Promise<Vehicle> {
    return this.db.transaction(async (tx) => {
      const existing = await this.users.listVehicles(userId, tx);
      if (existing.length >= MAX_VEHICLES) throw Errors.conflict(`A maximum of ${MAX_VEHICLES} vehicles is supported`);
      const isPrimary = input.isPrimary || existing.length === 0 || !existing.some((v) => v.isPrimary);
      if (isPrimary) await this.users.clearPrimary(userId, undefined, tx);
      const row = await this.users.insertVehicle(
        {
          userId,
          make: input.make,
          model: input.model,
          nickname: input.nickname ?? null,
          batteryKwh: input.batteryKwh ?? null,
          connectorTypes: input.connectorTypes,
          isPrimary,
        },
        tx,
      );
      return toVehicle(row);
    });
  }

  async update(userId: string, id: string, patch: Partial<VehicleInput>): Promise<Vehicle> {
    return this.db.transaction(async (tx) => {
      const current = await this.users.findVehicle(userId, id, tx);
      if (!current) throw Errors.notFound('Vehicle', id);
      if (patch.isPrimary === true) await this.users.clearPrimary(userId, id, tx);
      const values = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
      const row = Object.keys(values).length ? await this.users.updateVehicle(id, values, tx) : current;
      if (patch.isPrimary === false && current.isPrimary) {
        // Keep exactly one primary vehicle: promote the oldest remaining one.
        const next = (await this.users.listVehicles(userId, tx)).find((v) => v.id !== id);
        if (next) await this.users.updateVehicle(next.id, { isPrimary: true }, tx);
        else return toVehicle(await this.users.updateVehicle(id, { isPrimary: true }, tx));
      }
      return toVehicle(row);
    });
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const current = await this.users.findVehicle(userId, id, tx);
      if (!current) throw Errors.notFound('Vehicle', id);
      await this.users.deleteVehicle(id, tx);
      if (current.isPrimary) {
        const [next] = await this.users.listVehicles(userId, tx);
        if (next) await this.users.updateVehicle(next.id, { isPrimary: true }, tx);
      }
    });
  }
}
