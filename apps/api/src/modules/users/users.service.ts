import { type UpdateProfileRequest, type User } from '@echargex/shared';
import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../common/errors/app.exception';
import { hashPassword, randomToken } from '../../common/security/password';
import { DRIZZLE, type Database } from '../../database/database.types';
import { AuditService } from '../audit/audit.service';
import { RefreshTokensRepository } from '../auth/refresh-tokens.repository';
import { toUser } from './users.mapper';
import { DELETED_USER_NAME, UsersRepository } from './users.repository';

@Injectable()
export class UsersService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly users: UsersRepository,
    private readonly audit: AuditService,
    private readonly refreshTokens: RefreshTokensRepository,
  ) {}

  async getUser(id: string): Promise<User> {
    const row = await this.users.findActiveById(id);
    if (!row) throw Errors.unauthenticated('Account no longer exists');
    return toUser(row, await this.users.listVehicles(id));
  }

  async updateProfile(id: string, patch: UpdateProfileRequest): Promise<User> {
    const values = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
    if (Object.keys(values).length) await this.users.update(id, values);
    return this.getUser(id);
  }

  /**
   * Account deletion = irreversible anonymisation (GDPR / DPDP "right to erasure"): PII is removed,
   * sessions revoked, favourites & vehicles deleted; station and service reviews remain attributed to
   * "Deleted user" so ratings stay consistent. Platform admins cannot self-delete.
   */
  async deleteAccount(id: string): Promise<void> {
    const row = await this.users.findActiveById(id);
    if (!row) return;
    if (row.role === 'PLATFORM_ADMIN') throw Errors.conflict('Platform administrators cannot delete their own account');
    const passwordHash = await hashPassword(randomToken(24));
    await this.db.transaction(async (tx) => {
      await this.users.update(
        id,
        {
          email: `deleted+${id}@users.echargex.invalid`,
          name: DELETED_USER_NAME,
          phone: null,
          avatarUrl: null,
          passwordHash,
          deletedAt: new Date(),
        },
        tx,
      );
      await this.users.deleteAllVehicles(id, tx);
      await this.users.deleteAllFavorites(id, tx);
      await this.users.anonymiseServiceReviews(id, tx);
      await this.refreshTokens.revokeAllForUser(id, 'account_deleted', tx);
      await this.audit.record(
        { actor: { type: 'USER', id }, action: 'user.deleted', entityType: 'user', entityId: id },
        tx,
      );
    });
  }
}
