import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule, type ThrottlerModuleOptions } from '@nestjs/throttler';
import { type ExecutionContext } from '@nestjs/common';
import { AppThrottlerGuard } from './common/auth/app-throttler.guard';
import { JwtAuthGuard } from './common/auth/jwt-auth.guard';
import { RolesGuard } from './common/auth/roles.guard';
import { RATE_LIMIT_PROFILE_KEY, type RateLimitProfile } from './common/decorators/auth.decorators';
import { AppLoggerModule } from './common/logging/logger.module';
import { AppConfigModule } from './config/config.module';
import { AppConfigService } from './config/app-config.service';
import { DatabaseModule } from './database/database.module';
import { AdminModule } from './modules/admin/admin.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { CommerceModule } from './modules/commerce/commerce.module';
import { FeedbackModule } from './modules/feedback/feedback.module';
import { HealthModule } from './modules/health/health.module';
import { IntegrationsModule } from './modules/integrations/integrations.module';
import { StationsModule } from './modules/stations/stations.module';
import { UsersModule } from './modules/users/users.module';
import { VendorPortalModule } from './modules/vendor-portal/vendor-portal.module';
import { VendorsModule } from './modules/vendors/vendors.module';

const profileOf = (ctx: ExecutionContext): RateLimitProfile | undefined =>
  (Reflect.getMetadata(RATE_LIMIT_PROFILE_KEY, ctx.getHandler()) as RateLimitProfile | undefined) ??
  (Reflect.getMetadata(RATE_LIMIT_PROFILE_KEY, ctx.getClass()) as RateLimitProfile | undefined);

@Module({
  imports: [
    AppConfigModule,
    AppLoggerModule,
    ThrottlerModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService): ThrottlerModuleOptions => {
        const ttl = config.get('RATE_LIMIT_TTL_SECONDS') * 1000;
        return {
          // In-memory buckets; use a Redis ThrottlerStorage when running >1 replica.
          throttlers: [
            {
              name: 'default',
              ttl,
              limit: config.get('RATE_LIMIT_MAX'),
              skipIf: (ctx) => profileOf(ctx) === 'integration',
            },
            { name: 'auth', ttl, limit: config.get('AUTH_RATE_LIMIT_MAX'), skipIf: (ctx) => profileOf(ctx) !== 'auth' },
            {
              name: 'integration',
              ttl,
              limit: config.get('INTEGRATION_RATE_LIMIT_MAX'),
              skipIf: (ctx) => profileOf(ctx) !== 'integration',
            },
          ],
        };
      },
    }),
    DatabaseModule,
    AuditModule,
    AuthModule,
    UsersModule,
    VendorsModule,
    StationsModule,
    FeedbackModule,
    VendorPortalModule,
    IntegrationsModule,
    AdminModule,
    CommerceModule,
    HealthModule,
  ],
  providers: [
    // Order matters: cheap rate limiting → authentication → authorisation.
    { provide: APP_GUARD, useClass: AppThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
