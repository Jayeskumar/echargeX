import { type ApiKey, type ApiKeyScope, type CreatedApiKey, type VendorStatus } from '@echargex/shared';
import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, isNull, lt, or } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import { Errors } from '../../common/errors/app.exception';
import { sha256Hex } from '../../common/security/password';
import { DRIZZLE, type Database } from '../../database/database.types';
import { apiKeys, vendors, type ApiKeyRow } from '../../database/schema';
import { AuditService, type AuditActor } from '../audit/audit.service';

export const API_KEY_PREFIX = 'ecx_live_';
const API_KEY_FORMAT = /^ecx_live_[A-Za-z0-9]{40}$/;
const DISPLAY_PREFIX_LENGTH = API_KEY_PREFIX.length + 4;
const MAX_ACTIVE_KEYS = 20;
const LAST_USED_RESOLUTION_MS = 60_000;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

/** 40 chars of base62 (~238 bits) with rejection sampling (no modulo bias). */
export function generateApiKeySecret(): string {
  let out = '';
  while (out.length < 40) {
    for (const b of randomBytes(64)) {
      if (b < 248 && out.length < 40) out += ALPHABET[b % 62];
    }
  }
  return `${API_KEY_PREFIX}${out}`;
}

export function toApiKey(row: ApiKeyRow): ApiKey {
  return {
    id: row.id,
    vendorId: row.vendorId,
    label: row.label,
    prefix: row.prefix,
    scopes: row.scopes,
    createdAt: row.createdAt.toISOString(),
    lastUsedAt: row.lastUsedAt?.toISOString(),
    revokedAt: row.revokedAt?.toISOString(),
  };
}

export interface AuthenticatedKey {
  id: string;
  vendorId: string;
  vendorStatus: VendorStatus;
  prefix: string;
  scopes: ApiKeyScope[];
}

/** Vendor machine credentials. Only SHA-256(secret) + a display prefix are persisted. */
@Injectable()
export class ApiKeysService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly audit: AuditService,
  ) {}

  async list(vendorId: string): Promise<ApiKey[]> {
    const rows = await this.db
      .select()
      .from(apiKeys)
      .where(eq(apiKeys.vendorId, vendorId))
      .orderBy(desc(apiKeys.createdAt));
    return rows.map(toApiKey);
  }

  async create(vendorId: string, label: string, scopes: ApiKeyScope[], actor: AuditActor): Promise<CreatedApiKey> {
    const active = await this.db
      .select({ id: apiKeys.id })
      .from(apiKeys)
      .where(and(eq(apiKeys.vendorId, vendorId), isNull(apiKeys.revokedAt)));
    if (active.length >= MAX_ACTIVE_KEYS)
      throw Errors.conflict(`A vendor may hold at most ${MAX_ACTIVE_KEYS} active API keys`);
    const secret = generateApiKeySecret();
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(apiKeys)
        .values({
          vendorId,
          label,
          scopes: [...new Set(scopes)],
          prefix: secret.slice(0, DISPLAY_PREFIX_LENGTH),
          keyHash: sha256Hex(secret),
          createdById: actor.type === 'USER' ? (actor.id ?? null) : null,
        })
        .returning();
      await this.audit.record(
        {
          actor,
          action: 'api_key.created',
          entityType: 'api_key',
          entityId: row!.id,
          metadata: { vendorId, label, scopes, prefix: row!.prefix },
        },
        tx,
      );
      return { ...toApiKey(row!), secret };
    });
  }

  async revoke(vendorId: string, id: string, actor: AuditActor): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(apiKeys)
        .where(and(eq(apiKeys.id, id), eq(apiKeys.vendorId, vendorId)));
      if (!row) throw Errors.notFound('API key', id);
      if (row.revokedAt) return;
      await tx.update(apiKeys).set({ revokedAt: new Date() }).where(eq(apiKeys.id, id));
      await this.audit.record(
        {
          actor,
          action: 'api_key.revoked',
          entityType: 'api_key',
          entityId: id,
          metadata: { vendorId, prefix: row.prefix },
        },
        tx,
      );
    });
  }

  /** Resolves an `X-API-Key` value; undefined for malformed, unknown or revoked keys. */
  async authenticate(secret: string): Promise<AuthenticatedKey | undefined> {
    if (!API_KEY_FORMAT.test(secret)) return undefined;
    const [row] = await this.db
      .select({ key: apiKeys, vendorStatus: vendors.status })
      .from(apiKeys)
      .innerJoin(vendors, eq(vendors.id, apiKeys.vendorId))
      .where(and(eq(apiKeys.keyHash, sha256Hex(secret)), isNull(apiKeys.revokedAt)));
    if (!row) return undefined;
    const now = new Date();
    // Coarse-grained "last used" tracking to avoid a write per request.
    await this.db
      .update(apiKeys)
      .set({ lastUsedAt: now })
      .where(
        and(
          eq(apiKeys.id, row.key.id),
          or(isNull(apiKeys.lastUsedAt), lt(apiKeys.lastUsedAt, new Date(now.getTime() - LAST_USED_RESOLUTION_MS))),
        ),
      );
    return {
      id: row.key.id,
      vendorId: row.key.vendorId,
      vendorStatus: row.vendorStatus,
      prefix: row.key.prefix,
      scopes: row.key.scopes,
    };
  }
}
