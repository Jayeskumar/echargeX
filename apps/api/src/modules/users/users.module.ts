import { Module } from '@nestjs/common';
import { StationsModule } from '../stations/stations.module';
import { FavoritesService } from './favorites.service';
import { MeController } from './me.controller';
import { UsersRepository } from './users.repository';
import { UsersService } from './users.service';
import { VehiclesService } from './vehicles.service';

@Module({
  imports: [StationsModule],
  controllers: [MeController],
  providers: [UsersRepository, UsersService, FavoritesService, VehiclesService],
  exports: [UsersRepository, UsersService],
})
export class UsersModule {}
