import { Module } from '@nestjs/common';
import { StationCommandsService } from './station-commands.service';
import { StationsController } from './stations.controller';
import { StationsRepository } from './stations.repository';
import { StationsService } from './stations.service';

@Module({
  controllers: [StationsController],
  providers: [StationsRepository, StationsService, StationCommandsService],
  exports: [StationsRepository, StationsService, StationCommandsService],
})
export class StationsModule {}
