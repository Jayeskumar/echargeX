import { Global, Inject, Logger, Module, type OnApplicationShutdown } from '@nestjs/common';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { AppConfigService } from '../config/app-config.service';
import { DRIZZLE, PG_POOL } from './database.types';
import * as schema from './schema';
import { pgSsl } from './ssl';

export function createPool(config: AppConfigService): Pool {
  return new Pool({
    connectionString: config.get('DATABASE_URL'),
    max: config.get('DATABASE_POOL_MAX'),
    ssl: pgSsl({ ssl: config.get('DATABASE_SSL'), rejectUnauthorized: config.get('DATABASE_SSL_REJECT_UNAUTHORIZED') }),
    application_name: 'echargex-api',
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    statement_timeout: config.get('DATABASE_STATEMENT_TIMEOUT_MS'),
  });
}

@Global()
@Module({
  providers: [
    {
      provide: PG_POOL,
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => {
        const pool = createPool(config);
        const logger = new Logger('PgPool');
        // An idle client erroring (e.g. DB restart) must not crash the process.
        pool.on('error', (err) => logger.error({ err }, 'Idle PostgreSQL client error'));
        return pool;
      },
    },
    {
      provide: DRIZZLE,
      inject: [PG_POOL],
      useFactory: (pool: Pool) => drizzle(pool, { schema }),
    },
  ],
  exports: [PG_POOL, DRIZZLE],
})
export class DatabaseModule implements OnApplicationShutdown {
  private readonly logger = new Logger(DatabaseModule.name);

  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
    this.logger.log('PostgreSQL pool closed');
  }
}
