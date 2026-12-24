import { JwtService } from '@nestjs/jwt';
import { sha256Hex } from '../../common/security/password';
import { type RefreshTokenRow } from '../../database/schema';
import { type RefreshTokensRepository } from './refresh-tokens.repository';
import { parseRefreshToken, TokenService } from './token.service';

/** In-memory refresh-token store mirroring RefreshTokensRepository semantics. */
class FakeRepo {
  rows = new Map<string, RefreshTokenRow>();
  private seq = 0;
  withTransaction<T>(fn: (tx: never) => Promise<T>) {
    return fn(undefined as never);
  }
  async insert(v: Partial<RefreshTokenRow>) {
    const id = `00000000-0000-4000-8000-${String(++this.seq).padStart(12, '0')}`;
    this.rows.set(id, {
      id,
      revokedAt: null,
      revokedReason: null,
      replacedById: null,
      userAgent: null,
      ip: null,
      createdAt: new Date(),
      ...v,
    } as RefreshTokenRow);
    return id;
  }
  async findById(id: string) {
    return this.rows.get(id);
  }
  async claim(id: string) {
    const r = this.rows.get(id);
    if (!r || r.revokedAt) return false;
    r.revokedAt = new Date();
    r.revokedReason = 'rotated';
    return true;
  }
  async setReplacedBy(id: string, by: string) {
    this.rows.get(id)!.replacedById = by;
  }
  async revokeFamily(familyId: string, reason: string) {
    for (const r of this.rows.values())
      if (r.familyId === familyId && !r.revokedAt) Object.assign(r, { revokedAt: new Date(), revokedReason: reason });
  }
  async revokeAllForUser(userId: string, reason: string) {
    for (const r of this.rows.values())
      if (r.userId === userId && !r.revokedAt) Object.assign(r, { revokedAt: new Date(), revokedReason: reason });
  }
}

describe('TokenService', () => {
  const config = {
    get: (k: string) =>
      ({
        JWT_ACCESS_TTL_SECONDS: 900,
        JWT_ACCESS_SECRET: 'x'.repeat(40),
        JWT_ISSUER: 'iss',
        JWT_AUDIENCE: 'aud',
        REFRESH_TOKEN_TTL_DAYS: 30,
      })[k],
  };
  const audit = { record: jest.fn() };
  const subject = { id: 'u1', role: 'DRIVER' as const };
  let repo: FakeRepo;
  let jwt: JwtService;
  let service: TokenService;

  beforeEach(() => {
    repo = new FakeRepo();
    jwt = new JwtService();
    audit.record.mockReset();
    service = new TokenService(repo as unknown as RefreshTokensRepository, jwt, config as never, audit as never);
  });

  it('issues a signed 15-minute access token and stores only a hash of the refresh secret', async () => {
    const t = await service.issue({ ...subject, vendorId: 'v1' });
    const claims = jwt.verify<{ sub: string; vid: string; typ: string; exp: number; iat: number }>(t.accessToken, {
      secret: 'x'.repeat(40),
      audience: 'aud',
      issuer: 'iss',
    });
    expect(claims).toMatchObject({ sub: 'u1', vid: 'v1', typ: 'access' });
    expect(claims.exp - claims.iat).toBe(900);
    const { id, secret } = parseRefreshToken(t.refreshToken)!;
    expect(repo.rows.get(id)!.tokenHash).toBe(sha256Hex(secret));
    expect(JSON.stringify([...repo.rows.values()])).not.toContain(secret);
  });

  it('rotates refresh tokens within the same family', async () => {
    const t1 = await service.issue(subject);
    const t2 = await service.rotate(t1.refreshToken, async () => subject);
    expect(t2.refreshToken).not.toBe(t1.refreshToken);
    const old = repo.rows.get(parseRefreshToken(t1.refreshToken)!.id)!;
    const next = repo.rows.get(parseRefreshToken(t2.refreshToken)!.id)!;
    expect(old.revokedReason).toBe('rotated');
    expect(old.replacedById).toBe(next.id);
    expect(next.familyId).toBe(old.familyId);
  });

  it('detects reuse of a rotated token and revokes the whole family', async () => {
    const t1 = await service.issue(subject);
    const t2 = await service.rotate(t1.refreshToken, async () => subject);
    await expect(service.rotate(t1.refreshToken, async () => subject)).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
    });
    expect(repo.rows.get(parseRefreshToken(t2.refreshToken)!.id)!.revokedReason).toBe('reuse_detected');
    await expect(service.rotate(t2.refreshToken, async () => subject)).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
    });
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'auth.refresh_token_reuse' }));
  });

  it('rejects malformed, tampered, expired tokens and inactive users', async () => {
    await expect(service.rotate('garbage', async () => subject)).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    const t = await service.issue(subject);
    const { id } = parseRefreshToken(t.refreshToken)!;
    await expect(service.rotate(`${id}.${'A'.repeat(43)}`, async () => subject)).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
    });
    repo.rows.get(id)!.expiresAt = new Date(Date.now() - 1000);
    await expect(service.rotate(t.refreshToken, async () => subject)).rejects.toMatchObject({
      detail: 'Refresh token has expired',
    });
    const t3 = await service.issue(subject);
    await expect(service.rotate(t3.refreshToken, async () => undefined)).rejects.toMatchObject({
      detail: 'Account is no longer active',
    });
  });

  it('logout revokes the family; bad tokens are ignored', async () => {
    const t = await service.issue(subject);
    await service.revoke('nope');
    await service.revoke(t.refreshToken);
    expect(repo.rows.get(parseRefreshToken(t.refreshToken)!.id)!.revokedReason).toBe('logout');
  });
});
