import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, desc, eq, sql } from 'drizzle-orm';
import { getRequestContext } from '../../common/http/request-context';
import { DRIZZLE, type Database, type Executor } from '../../database/database.types';
import { auditLog } from '../../database/schema';

export type AuditActor = { type: 'USER' | 'API_KEY' | 'SYSTEM'; id?: string };

export type AuditAction =
  | 'vendor.registered'
  | 'vendor.status_changed'
  | 'vendor.profile_updated'
  | 'vendor.commission_changed'
  | 'vendor.plan_changed'
  | 'vendor.payout_account_updated'
  | 'service.created'
  | 'service.updated'
  | 'service.deleted'
  | 'station.created'
  | 'station.updated'
  | 'station.deleted'
  | 'api_key.created'
  | 'api_key.revoked'
  | 'user.deleted'
  | 'auth.refresh_token_reuse'
  | 'auth.password_reset';

export interface AuditEntry {
  actor: AuditActor;
  action: AuditAction;
  entityType: 'vendor' | 'station' | 'api_key' | 'user' | 'partner_service';
  entityId?: string;
  metadata?: Record<string, unknown>;
}

export interface AuditLogEntry {
  id: string;
  actorType: string;
  actorId?: string;
  action: string;
  entityType: string;
  entityId?: string;
  metadata: Record<string, unknown>;
  ip?: string;
  requestId?: string;
  createdAt: string;
}

/**
 * Append-only audit trail for security-relevant actions. Writes join the caller's transaction
 * when one is passed, so the audit row commits atomically with the change it describes.
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async record(entry: AuditEntry, executor: Executor = this.db): Promise<void> {
    const ctx = getRequestContext();
    await executor.insert(auditLog).values({
      actorType: entry.actor.type,
      actorId: entry.actor.id ?? null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      metadata: entry.metadata ?? {},
      ip: ctx?.ip ?? null,
      requestId: ctx?.requestId ?? null,
    });
    this.logger.log({ audit: { ...entry, requestId: ctx?.requestId } }, `audit ${entry.action}`);
  }

  async list(opts: {
    page: number;
    pageSize: number;
    entityType?: string;
    entityId?: string;
  }): Promise<{ items: AuditLogEntry[]; total: number }> {
    const where = and(
      opts.entityType ? eq(auditLog.entityType, opts.entityType) : undefined,
      opts.entityId ? eq(auditLog.entityId, opts.entityId) : undefined,
    );
    const rows = await this.db
      .select({ row: auditLog, total: sql<number>`(count(*) OVER ())::int` })
      .from(auditLog)
      .where(where)
      .orderBy(desc(auditLog.createdAt))
      .limit(opts.pageSize)
      .offset((opts.page - 1) * opts.pageSize);
    return {
      total: rows[0]?.total ?? 0,
      items: rows.map(({ row }) => ({
        id: row.id,
        actorType: row.actorType,
        actorId: row.actorId ?? undefined,
        action: row.action,
        entityType: row.entityType,
        entityId: row.entityId ?? undefined,
        metadata: row.metadata,
        ip: row.ip ?? undefined,
        requestId: row.requestId ?? undefined,
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }
}
