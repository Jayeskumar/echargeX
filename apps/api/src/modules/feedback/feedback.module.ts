import { Module } from '@nestjs/common';
import { StationsModule } from '../stations/stations.module';
import { VendorsModule } from '../vendors/vendors.module';
import { FeedbackController } from './feedback.controller';
import { FeedbackRepository } from './feedback.repository';
import { FeedbackService } from './feedback.service';

@Module({
  imports: [StationsModule, VendorsModule],
  controllers: [FeedbackController],
  providers: [FeedbackRepository, FeedbackService],
  exports: [FeedbackService],
})
export class FeedbackModule {}
