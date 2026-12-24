import { type AuthTokens, type UserRole } from '@echargex/shared';
import { Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'node:crypto';
import { type AccessTokenClaims } from '../../common/auth/principal';
import { Errors } from '../../common/errors/app.exception';
import { getRequestContext } from '../../common/http/request-context';
import { randomToken, safeEqualHex, sha256Hex } from '../../common/security/password';
import { AppConfigService } from '../../config/app-config.service';
import { type Executor } from '../../database/database.types';
import { AuditService } from '../audit/audit.service';
import { RefreshTokensRepository } from './refresh-tokens.repository';

export interface TokenSubject {
  id: string;
  role: UserRole;
  vendorId?: string | null;
}

const REFRESH_FORMAT = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.([A-Za-z0-9_-]{32,128})$/;

export function parseRefreshToken(token: string): { id: string; secret: string } | undefined {
  const m = REFRESH_FORMAT.exec(token);
  return m ? { id: m[1]!, secret: m[2]! } : undefined;
}

/**
 * Issues short-lived JWT access tokens and opaque rotating refresh tokens.
 *
 * Refresh tokens are `<id>.<secret>`; only SHA-256(secret) is stored. Every refresh rotates the
 * token within its "family" (one family per login). Presenting an already-rotated token is treated
 * as theft (OAuth 2.0 Security BCP, refresh token rotation): the whole family is revoked.
 */
@Injectable()
export class TokenService {
  private readonly logger = new Logger(TokenService.name);

  constructor(
    private readonly repo: RefreshTokensRepository,
    private readonly jwt: JwtService,
    private readonly config: AppConfigService,
    private readonly audit: AuditService,
  ) {}

  async issue(
    subject: TokenSubject,
    executor?: Executor,
    familyId: string = randomUUID(),
  ): Promise<AuthTokens & { tokenId: string }> {
    const ttl = this.config.get('JWT_ACCESS_TTL_SECONDS');
    const claims: AccessTokenClaims = {
      sub: subject.id,
      role: subject.role,
      typ: 'access',
      ...(subject.vendorId ? { vid: subject.vendorId } : {}),
    };
    const accessToken = await this.jwt.signAsync(claims, {
      secret: this.config.get('JWT_ACCESS_SECRET'),
      expiresIn: ttl,
      issuer: this.config.get('JWT_ISSUER'),
      audience: this.config.get('JWT_AUDIENCE'),
      algorithm: 'HS256',
      jwtid: randomUUID(),
    });
    const secret = randomToken(32);
    const ctx = getRequestContext();
    const tokenId = await this.repo.insert(
      {
        userId: subject.id,
        familyId,
        tokenHash: sha256Hex(secret),
        expiresAt: new Date(Date.now() + this.config.get('REFRESH_TOKEN_TTL_DAYS') * 86_400_000),
        userAgent: ctx?.userAgent ?? null,
        ip: ctx?.ip ?? null,
      },
      executor,
    );
    return { accessToken, refreshToken: `${tokenId}.${secret}`, expiresIn: ttl, tokenId };
  }

  /** Validates + rotates a refresh token. `loadSubject` re-reads the user (role/deletion may have changed). */
  async rotate(
    refreshToken: string,
    loadSubject: (userId: string) => Promise<TokenSubject | undefined>,
  ): Promise<AuthTokens> {
    const parsed = parseRefreshToken(refreshToken);
    if (!parsed) throw Errors.unauthenticated('Refresh token is invalid');
    const row = await this.repo.findById(parsed.id);
    if (!row || !safeEqualHex(row.tokenHash, sha256Hex(parsed.secret)))
      throw Errors.unauthenticated('Refresh token is invalid');

    if (row.revokedAt) {
      if (row.replacedById) await this.handleReuse(row.familyId, row.userId);
      throw Errors.unauthenticated('Refresh token has been revoked');
    }
    if (row.expiresAt.getTime() <= Date.now()) throw Errors.unauthenticated('Refresh token has expired');

    const subject = await loadSubject(row.userId);
    if (!subject) {
      await this.repo.revokeFamily(row.familyId, 'user_inactive');
      throw Errors.unauthenticated('Account is no longer active');
    }

    const next = await this.repo.withTransaction(async (tx) => {
      // Atomically claim the token; a concurrent refresh with the same token loses the race.
      if (!(await this.repo.claim(row.id, tx))) return undefined;
      const issued = await this.issue(subject, tx, row.familyId);
      await this.repo.setReplacedBy(row.id, issued.tokenId, tx);
      return issued;
    });
    if (!next) {
      await this.handleReuse(row.familyId, row.userId);
      throw Errors.unauthenticated('Refresh token has been revoked');
    }
    const { tokenId: _id, ...tokens } = next;
    return tokens;
  }

  /** Revokes the session family of the given refresh token (logout). Silently ignores bad tokens. */
  async revoke(refreshToken: string): Promise<void> {
    const parsed = parseRefreshToken(refreshToken);
    if (!parsed) return;
    const row = await this.repo.findById(parsed.id);
    if (!row || !safeEqualHex(row.tokenHash, sha256Hex(parsed.secret))) return;
    await this.repo.revokeFamily(row.familyId, 'logout');
  }

  revokeAllForUser(userId: string, reason: string, executor?: Executor): Promise<void> {
    return this.repo.revokeAllForUser(userId, reason, executor);
  }

  private async handleReuse(familyId: string, userId: string): Promise<void> {
    this.logger.warn({ familyId, userId }, 'Refresh token reuse detected — revoking session family');
    await this.repo.revokeFamily(familyId, 'reuse_detected');
    await this.audit.record({
      actor: { type: 'USER', id: userId },
      action: 'auth.refresh_token_reuse',
      entityType: 'user',
      entityId: userId,
      metadata: { familyId },
    });
  }
}
