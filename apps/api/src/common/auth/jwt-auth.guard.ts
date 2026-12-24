import { USER_ROLES } from '@echargex/shared';
import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { type Request } from 'express';
import { AppConfigService } from '../../config/app-config.service';
import { IS_PUBLIC_KEY } from '../decorators/auth.decorators';
import { Errors } from '../errors/app.exception';
import { type AccessTokenClaims, type AuthUser } from './principal';

export function extractBearer(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header) return undefined;
  const [scheme, token] = header.split(' ');
  return scheme?.toLowerCase() === 'bearer' && token ? token : undefined;
}

/**
 * Global authentication guard. Every route requires a valid access token unless decorated with
 * `@Public()`. On public routes a valid token is still decoded so handlers can personalise
 * responses; an invalid/expired token on a public route is ignored (treated as anonymous).
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly config: AppConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const req = context.switchToHttp().getRequest<Request>();
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const token = extractBearer(req);

    if (token) {
      const user = await this.verify(token);
      if (user) req.user = user;
      else if (!isPublic) throw Errors.unauthenticated('Access token is invalid or has expired');
    }
    if (!isPublic && !req.user) throw Errors.unauthenticated();
    return true;
  }

  private async verify(token: string): Promise<AuthUser | undefined> {
    try {
      const claims = await this.jwt.verifyAsync<AccessTokenClaims>(token, {
        secret: this.config.get('JWT_ACCESS_SECRET'),
        issuer: this.config.get('JWT_ISSUER'),
        audience: this.config.get('JWT_AUDIENCE'),
        algorithms: ['HS256'],
      });
      if (claims.typ !== 'access' || typeof claims.sub !== 'string' || !USER_ROLES.includes(claims.role))
        return undefined;
      return { id: claims.sub, role: claims.role, ...(claims.vid ? { vendorId: claims.vid } : {}) };
    } catch {
      return undefined;
    }
  }
}
