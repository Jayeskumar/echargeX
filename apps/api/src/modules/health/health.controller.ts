import { Controller, Get, Inject, VERSION_NEUTRAL } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { HealthCheck, HealthCheckService, HealthIndicatorService, type HealthCheckResult } from '@nestjs/terminus';
import { SkipThrottle } from '@nestjs/throttler';
import { type Pool } from 'pg';
import { Public } from '../../common/decorators/auth.decorators';
import { PG_POOL } from '../../database/database.types';

/** Kubernetes-style probes (unversioned): /health/live and /health/ready. */
@ApiTags('Health')
@Public()
@SkipThrottle()
@Controller({ path: 'health', version: VERSION_NEUTRAL })
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly indicator: HealthIndicatorService,
    @Inject(PG_POOL) private readonly pool: Pool,
  ) {}

  @Get('live')
  @HealthCheck()
  @ApiOperation({ summary: 'Liveness probe — the process is up' })
  live(): Promise<HealthCheckResult> {
    return this.health.check([]);
  }

  @Get('ready')
  @HealthCheck()
  @ApiOperation({ summary: 'Readiness probe — PostgreSQL + PostGIS reachable' })
  ready(): Promise<HealthCheckResult> {
    return this.health.check([() => this.database()]);
  }

  private async database() {
    const session = this.indicator.check('database');
    const started = Date.now();
    try {
      const res = await Promise.race([
        this.pool.query<{ postgis: string }>('SELECT postgis_lib_version() AS postgis'),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 2_000)),
      ]);
      return session.up({ latencyMs: Date.now() - started, postgis: res.rows[0]?.postgis });
    } catch (err: unknown) {
      return session.down({ message: err instanceof Error ? err.message : 'unreachable' });
    }
  }
}
