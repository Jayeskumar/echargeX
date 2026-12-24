import { type ApiKeyScope, type UserRole, type VendorStatus } from '@echargex/shared';

/** Authenticated end-user, derived from a verified JWT access token. */
export interface AuthUser {
  id: string;
  role: UserRole;
  vendorId?: string;
}

/** Authenticated vendor system, derived from a verified `X-API-Key`. */
export interface ApiKeyPrincipal {
  id: string;
  vendorId: string;
  prefix: string;
  scopes: ApiKeyScope[];
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser;
    apiKey?: ApiKeyPrincipal;
    vendorStatus?: VendorStatus;
    vendorContext?: { id: string; status: VendorStatus; ocpiPartyId?: string | null };
  }
}

/** Claims carried by access tokens. */
export interface AccessTokenClaims {
  sub: string;
  role: UserRole;
  vid?: string;
  typ: 'access';
}
