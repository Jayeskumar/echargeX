import { z } from 'zod';

const bool = (def: boolean) =>
  z
    .enum(['true', 'false', '1', '0', 'yes', 'no'])
    .optional()
    .transform((v) => (v === undefined ? def : ['true', '1', 'yes'].includes(v)));

const csv = z
  .string()
  .optional()
  .transform((v) =>
    (v ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );

/**
 * Validated runtime configuration. Every variable is documented in `.env.example`.
 * The process refuses to start when the environment is invalid (fail fast).
 */
export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    HOST: z.string().default('0.0.0.0'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    /** Number of reverse-proxy hops to trust for X-Forwarded-For (0 = none). */
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
    PUBLIC_BASE_URL: z.url().default('http://localhost:3000'),

    DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, 'must be a postgres:// connection string'),
    DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
    DATABASE_SSL: bool(false),
    /** Verify the server certificate when DATABASE_SSL=true (set false only for providers with self-signed certs). */
    DATABASE_SSL_REJECT_UNAUTHORIZED: bool(true),
    DATABASE_STATEMENT_TIMEOUT_MS: z.coerce.number().int().min(100).default(10_000),

    JWT_ACCESS_SECRET: z.string().min(32, 'must be at least 32 characters'),
    JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().min(60).max(86_400).default(900),
    JWT_ISSUER: z.string().default('echargex-api'),
    JWT_AUDIENCE: z.string().default('echargex-clients'),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),
    PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().min(5).max(1440).default(30),

    /** Comma-separated list of browser origins allowed by CORS. Native mobile apps send no Origin. */
    CORS_ORIGINS: csv,
    BODY_LIMIT: z.string().default('256kb'),

    RATE_LIMIT_TTL_SECONDS: z.coerce.number().int().min(1).default(60),
    RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(120),
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(10),
    INTEGRATION_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(600),

    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
    LOG_PRETTY: bool(false),
    SWAGGER_ENABLED: bool(true),
    PROBLEM_TYPE_BASE_URL: z.url().default('https://api.echargex.app/problems/'),
    /** Default IANA time zone for stations that don't specify one. */
    DEFAULT_STATION_TIMEZONE: z.string().default('Asia/Kolkata'),
    SHUTDOWN_GRACE_MS: z.coerce.number().int().min(0).max(60_000).default(5_000),

    /** Payment gateway behind wallet top-ups. Only `simulated` exists today (Razorpay: see payment-provider.ts). */
    PAYMENT_PROVIDER: z.enum(['simulated']).default('simulated'),
    /** Simulated charging clock multiplier for demo sessions (default 12 outside production, 1 in production). */
    DEMO_CHARGING_SPEEDUP: z.coerce.number().min(1).max(3600).optional(),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production' && /change-me|dev-only|insecure/i.test(env.JWT_ACCESS_SECRET)) {
      ctx.addIssue({ code: 'custom', path: ['JWT_ACCESS_SECRET'], message: 'placeholder secret used in production' });
    }
    try {
      new Intl.DateTimeFormat('en', { timeZone: env.DEFAULT_STATION_TIMEZONE });
    } catch {
      ctx.addIssue({ code: 'custom', path: ['DEFAULT_STATION_TIMEZONE'], message: 'unknown IANA time zone' });
    }
  })
  .transform((env) => ({
    ...env,
    DEMO_CHARGING_SPEEDUP: env.DEMO_CHARGING_SPEEDUP ?? (env.NODE_ENV === 'production' ? 1 : 12),
  }));

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment configuration:\n${details}`);
  }
  return parsed.data;
}
