import {
  TERMS_VERSION,
  type AuthSession,
  type AuthTokens,
  type LoginRequest,
  type RegisterDriverRequest,
  type RegisterVendorRequest,
  type Vendor,
} from '@echargex/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { Errors } from '../../common/errors/app.exception';
import {
  dummyPasswordHash,
  hashPassword,
  randomToken,
  sha256Hex,
  verifyPassword,
} from '../../common/security/password';
import { AppConfigService } from '../../config/app-config.service';
import { DRIZZLE, type Database } from '../../database/database.types';
import { passwordResetTokens, type UserRow } from '../../database/schema';
import { AuditService } from '../audit/audit.service';
import { toUser } from '../users/users.mapper';
import { UsersRepository } from '../users/users.repository';
import { partyCodeCandidates, toVendor } from '../vendors/vendors.mapper';
import { VendorsRepository } from '../vendors/vendors.repository';
import { TokenService, type TokenSubject } from './token.service';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly users: UsersRepository,
    private readonly vendors: VendorsRepository,
    private readonly tokens: TokenService,
    private readonly audit: AuditService,
    private readonly config: AppConfigService,
  ) {}

  async registerDriver(req: RegisterDriverRequest): Promise<AuthSession> {
    if (await this.users.emailExists(req.email)) throw Errors.conflict('An account with this e-mail already exists');
    const passwordHash = await hashPassword(req.password);
    return this.db.transaction(async (tx) => {
      const user = await this.users.insert(
        { email: req.email, name: req.name, phone: req.phone ?? null, passwordHash, role: 'DRIVER' },
        tx,
      );
      const { tokenId: _t, ...tokens } = await this.tokens.issue(this.subject(user), tx);
      return { user: toUser(user, []), tokens };
    });
  }

  /** Creates a PENDING vendor and its first VENDOR_ADMIN in one transaction. */
  async registerVendor(req: RegisterVendorRequest): Promise<AuthSession & { vendor: Vendor }> {
    if (req.acceptedTermsVersion !== TERMS_VERSION) {
      throw Errors.validation('Request validation failed', [
        {
          field: 'acceptedTermsVersion',
          message: `acceptedTermsVersion must be the current terms version (${TERMS_VERSION})`,
        },
      ]);
    }
    if (await this.users.emailExists(req.admin.email))
      throw Errors.conflict('An account with this e-mail already exists');
    if (await this.vendors.taxIdExists(req.company.taxId))
      throw Errors.conflict('A vendor with this tax id is already registered');
    const passwordHash = await hashPassword(req.admin.password);

    return this.db.transaction(async (tx) => {
      const country = req.company.address.country.toUpperCase();
      const candidates = partyCodeCandidates(req.company.name).map((c) => `${country}*${c}`);
      const taken = await this.vendors.partyIdsInUse(candidates, tx);
      const ocpiPartyId = candidates.find((c) => !taken.has(c)) ?? null;
      const vendorRow = await this.vendors.insert(tx, {
        name: req.company.name,
        legalName: req.company.legalName,
        taxId: req.company.taxId,
        website: req.company.website ?? null,
        supportEmail: req.company.supportEmail,
        supportPhone: req.company.supportPhone,
        brandColor: req.company.brandColor ?? '#00B37E',
        address: { ...req.company.address, country },
        status: 'PENDING',
        ocpiPartyId,
        acceptedTermsVersion: req.acceptedTermsVersion,
        categories: req.company.categories?.length ? [...new Set(req.company.categories)] : ['CHARGING_NETWORK'],
        commissionPlan: req.commissionPlan ?? 'STARTER',
      });
      const user = await this.users.insert(
        {
          email: req.admin.email,
          name: req.admin.name,
          phone: req.admin.phone ?? null,
          passwordHash,
          role: 'VENDOR_ADMIN',
          vendorId: vendorRow.id,
        },
        tx,
      );
      await this.audit.record(
        {
          actor: { type: 'USER', id: user.id },
          action: 'vendor.registered',
          entityType: 'vendor',
          entityId: vendorRow.id,
          metadata: {
            name: vendorRow.name,
            categories: vendorRow.categories,
            commissionPlan: vendorRow.commissionPlan,
          },
        },
        tx,
      );
      const { tokenId: _t, ...tokens } = await this.tokens.issue(this.subject(user), tx);
      return { user: toUser(user, []), tokens, vendor: toVendor(vendorRow, 0) };
    });
  }

  async login(req: LoginRequest): Promise<AuthSession> {
    const user = await this.users.findActiveByEmail(req.email);
    // Always run a hash verification so response time doesn't reveal whether the account exists.
    const ok = await verifyPassword(user?.passwordHash ?? (await dummyPasswordHash()), req.password);
    if (!user || !ok) throw Errors.unauthenticated('Invalid e-mail or password');
    await this.users.update(user.id, { lastLoginAt: new Date() });
    const { tokenId: _t, ...tokens } = await this.tokens.issue(this.subject(user));
    return { user: toUser(user, await this.users.listVehicles(user.id)), tokens };
  }

  refresh(refreshToken: string): Promise<AuthTokens> {
    return this.tokens.rotate(refreshToken, async (userId) => {
      const user = await this.users.findActiveById(userId);
      return user ? this.subject(user) : undefined;
    });
  }

  async logout(refreshToken?: string): Promise<void> {
    if (refreshToken) await this.tokens.revoke(refreshToken);
  }

  /** Always succeeds (no account enumeration). In non-production the token is logged for testing. */
  async requestPasswordReset(email: string): Promise<void> {
    const user = await this.users.findActiveByEmail(email);
    if (!user) return;
    const token = randomToken(32);
    await this.db.insert(passwordResetTokens).values({
      userId: user.id,
      tokenHash: sha256Hex(token),
      expiresAt: new Date(Date.now() + this.config.get('PASSWORD_RESET_TTL_MINUTES') * 60_000),
    });
    if (!this.config.isProduction) {
      this.logger.warn(
        { userId: user.id, resetToken: token },
        'Password reset token issued (dev only — e-mail delivery not configured)',
      );
    }
    // Production: hand off to the notification service (e-mail) — out of scope for v1.
  }

  async confirmPasswordReset(token: string, newPassword: string): Promise<void> {
    const passwordHash = await hashPassword(newPassword);
    const ok = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(passwordResetTokens)
        .set({ usedAt: new Date() })
        .where(
          and(
            eq(passwordResetTokens.tokenHash, sha256Hex(token)),
            isNull(passwordResetTokens.usedAt),
            gt(passwordResetTokens.expiresAt, new Date()),
          ),
        )
        .returning({ userId: passwordResetTokens.userId });
      if (!row) return false;
      await this.users.update(row.userId, { passwordHash }, tx);
      await this.tokens.revokeAllForUser(row.userId, 'password_reset', tx);
      await this.audit.record(
        {
          actor: { type: 'USER', id: row.userId },
          action: 'auth.password_reset',
          entityType: 'user',
          entityId: row.userId,
        },
        tx,
      );
      return true;
    });
    if (!ok)
      throw Errors.validation('Invalid or expired password reset token', [
        { field: 'token', message: 'token is invalid or has expired' },
      ]);
  }

  private subject(user: UserRow): TokenSubject {
    return { id: user.id, role: user.role, vendorId: user.vendorId };
  }
}
