import { validateEnv } from './env';

const base = { DATABASE_URL: 'postgres://u:p@localhost:5432/db', JWT_ACCESS_SECRET: 'a'.repeat(40) };

describe('validateEnv', () => {
  it('applies secure defaults', () => {
    const env = validateEnv(base);
    expect(env).toMatchObject({
      PORT: 3000,
      JWT_ACCESS_TTL_SECONDS: 900,
      REFRESH_TOKEN_TTL_DAYS: 30,
      AUTH_RATE_LIMIT_MAX: 10,
      CORS_ORIGINS: [],
      SWAGGER_ENABLED: true,
    });
  });

  it('parses lists and booleans', () => {
    expect(
      validateEnv({ ...base, CORS_ORIGINS: 'https://a.example, https://b.example', LOG_PRETTY: 'true' }),
    ).toMatchObject({
      CORS_ORIGINS: ['https://a.example', 'https://b.example'],
      LOG_PRETTY: true,
    });
  });

  it('fails fast with a readable message', () => {
    expect(() => validateEnv({ JWT_ACCESS_SECRET: 'short' })).toThrow(/DATABASE_URL[\s\S]*JWT_ACCESS_SECRET/);
    expect(() => validateEnv({ ...base, DEFAULT_STATION_TIMEZONE: 'Mars/Olympus' })).toThrow(/time zone/);
  });

  it('rejects placeholder secrets in production', () => {
    expect(() =>
      validateEnv({ ...base, NODE_ENV: 'production', JWT_ACCESS_SECRET: 'dev-only-change-me-0123456789abcdef0123' }),
    ).toThrow(/placeholder/);
  });
});
