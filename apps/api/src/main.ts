import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { createApp } from './app.factory';
import { AppConfigService } from './config/app-config.service';

async function bootstrap(): Promise<void> {
  const app = await createApp();
  const config = app.get(AppConfigService);
  const logger = new Logger('Bootstrap');

  const server = await app.listen(config.get('PORT'), config.get('HOST'));
  // Keep-alive must outlive typical load-balancer idle timeouts (60s) to avoid 502s.
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
  server.requestTimeout = 30_000;

  // Graceful shutdown: Nest closes the HTTP server (draining in-flight requests) and the DB pool on
  // SIGTERM/SIGINT; this watchdog forces exit if draining takes longer than the grace period.
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.once(signal, () => {
      logger.log(`${signal} received — shutting down gracefully`);
      setTimeout(() => process.exit(1), config.get('SHUTDOWN_GRACE_MS')).unref();
    });
  }
  logger.log(`eChargeX API listening on http://${config.get('HOST')}:${config.get('PORT')} (docs at /docs)`);
}

bootstrap().catch((err: unknown) => {
  console.error('Fatal: failed to start eChargeX API', err);
  process.exit(1);
});
