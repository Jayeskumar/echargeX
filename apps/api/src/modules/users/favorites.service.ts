import { type GeoPoint, type StationSearchResult } from '@echargex/shared';
import { Injectable } from '@nestjs/common';
import { Errors } from '../../common/errors/app.exception';
import { StationsRepository } from '../stations/stations.repository';
import { StationsService } from '../stations/stations.service';
import { UsersRepository } from './users.repository';

@Injectable()
export class FavoritesService {
  constructor(
    private readonly users: UsersRepository,
    private readonly stations: StationsService,
    private readonly stationsRepo: StationsRepository,
  ) {}

  ids(userId: string): Promise<string[]> {
    return this.users.favoriteIds(userId);
  }

  /** Favourite stations that are still publicly visible, newest favourite first. */
  async stationsFor(userId: string, center?: GeoPoint): Promise<StationSearchResult[]> {
    return this.stations.getManyPublic(await this.users.favoriteIds(userId), center);
  }

  async add(userId: string, stationId: string): Promise<void> {
    if (!(await this.stationsRepo.isPubliclyVisible(stationId))) throw Errors.notFound('Station', stationId);
    await this.users.addFavorite(userId, stationId);
  }

  remove(userId: string, stationId: string): Promise<void> {
    return this.users.removeFavorite(userId, stationId);
  }
}
