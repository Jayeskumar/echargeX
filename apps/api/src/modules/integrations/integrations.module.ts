import { Module } from '@nestjs/common';
import { ApiKeysModule } from '../api-keys/api-keys.module';
import { StationsModule } from '../stations/stations.module';
import { VendorsModule } from '../vendors/vendors.module';
import { IntegrationsController } from './integrations.controller';

@Module({ imports: [ApiKeysModule, StationsModule, VendorsModule], controllers: [IntegrationsController] })
export class IntegrationsModule {}
