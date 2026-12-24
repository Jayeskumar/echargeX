import { type ApiKeyScope } from '@echargex/shared';
import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { type Request } from 'express';
import { API_KEY_SCOPES_KEY } from '../../common/decorators/auth.decorators';
import { Errors } from '../../common/errors/app.exception';
import { ApiKeysService } from './api-keys.service';

/** Authenticates vendor systems via `X-API-Key` and enforces `@RequireScopes(...)`. */
@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly keys: ApiKeysService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const header = req.headers['x-api-key'];
    if (typeof header !== 'string' || !header) throw Errors.unauthenticated('A valid X-API-Key header is required');
    const key = await this.keys.authenticate(header.trim());
    if (!key) throw Errors.unauthenticated('API key is invalid or has been revoked');
    if (key.vendorStatus !== 'APPROVED') throw Errors.vendorNotApproved(key.vendorStatus);
    const required =
      this.reflector.getAllAndOverride<ApiKeyScope[] | undefined>(API_KEY_SCOPES_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? [];
    const missing = required.filter((s) => !key.scopes.includes(s));
    if (missing.length) throw Errors.forbidden(`API key is missing required scope(s): ${missing.join(', ')}`);
    req.apiKey = { id: key.id, vendorId: key.vendorId, prefix: key.prefix, scopes: key.scopes };
    req.vendorStatus = key.vendorStatus;
    return true;
  }
}
