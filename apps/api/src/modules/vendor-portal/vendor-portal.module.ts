import { Module } from '@nestjs/common';
import { ApiKeysModule } from '../api-keys/api-keys.module';
import { FeedbackModule } from '../feedback/feedback.module';
import { StationsModule } from '../stations/stations.module';
import { VendorsModule } from '../vendors/vendors.module';
import { VendorAccessGuard } from './vendor-access.guard';
import { VendorPortalController } from './vendor-portal.controller';
import { VendorPortalService } from './vendor-portal.service';

@Module({
  imports: [VendorsModule, StationsModule, FeedbackModule, ApiKeysModule],
  controllers: [VendorPortalController],
  providers: [VendorPortalService, VendorAccessGuard],
})
export class VendorPortalModule {}
