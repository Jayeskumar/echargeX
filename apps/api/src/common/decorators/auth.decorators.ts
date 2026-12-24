import { type ApiKeyScope, type UserRole } from '@echargex/shared';
import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import { type Request } from 'express';
import { Errors } from '../errors/app.exception';
import { type ApiKeyPrincipal, type AuthUser } from '../auth/principal';

export const IS_PUBLIC_KEY = 'ecx:isPublic';
export const ROLES_KEY = 'ecx:roles';
export const API_KEY_SCOPES_KEY = 'ecx:apiKeyScopes';
export const RATE_LIMIT_PROFILE_KEY = 'ecx:rateLimitProfile';

/** Route is reachable without a JWT. A valid bearer token, if sent, is still parsed (optional auth). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** Restrict a route/controller to the given roles. */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

/** Scopes an `X-API-Key` must carry to call an integration route. */
export const RequireScopes = (...scopes: ApiKeyScope[]) => SetMetadata(API_KEY_SCOPES_KEY, scopes);

/**
 * Vendor-portal permission level (default `approved`):
 *  - read     — any vendor status (incl. REJECTED / SUSPENDED, which are read-only)
 *  - profile  — PENDING, APPROVED, REJECTED (editing a REJECTED profile re-submits it)
 *  - draft    — PENDING, APPROVED (PENDING vendors may only keep unpublished drafts)
 *  - approved — APPROVED only (publishing, API keys, replies, issue handling)
 */
export type VendorAccessLevel = 'read' | 'profile' | 'draft' | 'approved';
export const VENDOR_ACCESS_KEY = 'ecx:vendorAccess';
export const VendorAccess = (level: VendorAccessLevel) => SetMetadata(VENDOR_ACCESS_KEY, level);

export type RateLimitProfile = 'auth' | 'integration';
/** Selects a stricter (auth) or machine-to-machine (integration) rate-limit bucket. */
export const RateLimitProfile = (profile: RateLimitProfile) => SetMetadata(RATE_LIMIT_PROFILE_KEY, profile);

/** Injects the authenticated user; throws 401 if the route was reached anonymously. */
export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthUser => {
  const req = ctx.switchToHttp().getRequest<Request>();
  if (!req.user) throw Errors.unauthenticated();
  return req.user;
});

/** Injects the authenticated user if present (public routes with optional auth). */
export const OptionalUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthUser | undefined => {
  return ctx.switchToHttp().getRequest<Request>().user;
});

/** Injects the authenticated vendor API key principal. */
export const CurrentApiKey = createParamDecorator((_data: unknown, ctx: ExecutionContext): ApiKeyPrincipal => {
  const req = ctx.switchToHttp().getRequest<Request>();
  if (!req.apiKey) throw Errors.unauthenticated('A valid X-API-Key header is required');
  return req.apiKey;
});

/** Vendor loaded by VendorAccessGuard (id, status, OCPI party id). */
export const CurrentVendor = createParamDecorator((_data: unknown, ctx: ExecutionContext) => {
  const req = ctx.switchToHttp().getRequest<Request>();
  if (!req.vendorContext) throw Errors.forbidden('This account is not linked to a vendor');
  return req.vendorContext;
});

/** Vendor id of the authenticated VENDOR_ADMIN. */
export const CurrentVendorId = createParamDecorator((_data: unknown, ctx: ExecutionContext): string => {
  const req = ctx.switchToHttp().getRequest<Request>();
  if (!req.user?.vendorId) throw Errors.forbidden('This account is not linked to a vendor');
  return req.user.vendorId;
});
