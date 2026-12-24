import { type INestApplication } from '@nestjs/common';
import { bootstrap, type Http } from './utils';

// Must be set before the app (and its validated config) is created.
process.env.AUTH_RATE_LIMIT_MAX = '3';

describe('Rate limiting (e2e)', () => {
  let app: INestApplication;
  let http: Http;

  beforeAll(async () => {
    ({ app, http } = await bootstrap());
  });
  afterAll(async () => app.close());

  it('throttles auth endpoints per client and answers with RATE_LIMITED', async () => {
    for (let i = 0; i < 3; i++)
      await http.post('/v1/auth/login').send({ email: 'nobody@example.com', password: 'Wrong1234' }).expect(401);
    const res = await http
      .post('/v1/auth/login')
      .send({ email: 'nobody@example.com', password: 'Wrong1234' })
      .expect(429);
    expect(res.body).toMatchObject({ code: 'RATE_LIMITED', status: 429, title: 'Too many requests' });
    expect(res.headers['retry-after-auth'] ?? res.headers['retry-after']).toBeDefined();
  });

  it('does not apply the auth bucket to other routes', async () => {
    await http.get('/v1/vendors').expect(200);
  });
});
