import { type PoolConfig } from 'pg';

const truthy = (v: string | undefined): boolean => ['true', '1', 'yes'].includes((v ?? '').toLowerCase());

/**
 * TLS options for `pg`. Managed PostgreSQL (Render, Neon, RDS…) needs `DATABASE_SSL=true`; certificates
 * are verified unless `DATABASE_SSL_REJECT_UNAUTHORIZED=false`. An `sslmode=` in DATABASE_URL still
 * takes precedence (pg parses the connection string last).
 */
export function pgSsl(opts: { ssl?: boolean; rejectUnauthorized?: boolean }): PoolConfig['ssl'] {
  return opts.ssl ? { rejectUnauthorized: opts.rejectUnauthorized ?? true } : undefined;
}

/** Same as {@link pgSsl}, read from raw `process.env` (CLI scripts run before config validation). */
export function pgSslFromEnv(env: NodeJS.ProcessEnv = process.env): PoolConfig['ssl'] {
  return pgSsl({
    ssl: truthy(env.DATABASE_SSL),
    rejectUnauthorized:
      env.DATABASE_SSL_REJECT_UNAUTHORIZED === undefined || truthy(env.DATABASE_SSL_REJECT_UNAUTHORIZED),
  });
}
