import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { type NextFunction, type Request, type Response } from 'express';

export interface RequestContext {
  requestId: string;
  ip?: string;
  userAgent?: string;
}

const storage = new AsyncLocalStorage<RequestContext>();

export const getRequestContext = (): RequestContext | undefined => storage.getStore();

const SAFE_REQUEST_ID = /^[A-Za-z0-9._:-]{8,128}$/;

/**
 * First middleware in the chain: assigns a request id (honouring a well-formed inbound
 * `X-Request-Id`), echoes it on the response and opens an AsyncLocalStorage scope so services
 * (audit log, logger) can read it without threading it through every call.
 */
export function requestContextMiddleware(req: Request, res: Response, next: NextFunction): void {
  const inbound = req.headers['x-request-id'];
  const requestId = typeof inbound === 'string' && SAFE_REQUEST_ID.test(inbound) ? inbound : randomUUID();
  (req as unknown as { id: string }).id = requestId;
  res.setHeader('X-Request-Id', requestId);
  const ua = req.headers['user-agent'];
  storage.run({ requestId, ip: req.ip, userAgent: typeof ua === 'string' ? ua.slice(0, 256) : undefined }, next);
}
