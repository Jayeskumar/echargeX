import { type UserRole } from '@echargex/shared';
import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { type Request } from 'express';
import { ROLES_KEY } from '../decorators/auth.decorators';
import { Errors } from '../errors/app.exception';

/** Role-based access control. Runs after {@link JwtAuthGuard}. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<UserRole[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles?.length) return true;
    const user = context.switchToHttp().getRequest<Request>().user;
    if (!user) throw Errors.unauthenticated();
    if (!roles.includes(user.role)) {
      throw Errors.forbidden(`This endpoint requires one of the roles: ${roles.join(', ')}`);
    }
    return true;
  }
}
