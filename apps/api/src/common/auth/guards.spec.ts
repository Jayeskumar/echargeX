import { type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { type Request } from 'express';
import { ApiKeyGuard } from '../../modules/api-keys/api-key.guard';
import { type ApiKeysService } from '../../modules/api-keys/api-keys.service';
import { VENDOR_ACCESS_MATRIX, VendorAccessGuard } from '../../modules/vendor-portal/vendor-access.guard';
import { type VendorsRepository } from '../../modules/vendors/vendors.repository';
import { API_KEY_SCOPES_KEY, IS_PUBLIC_KEY, ROLES_KEY, VENDOR_ACCESS_KEY } from '../decorators/auth.decorators';
import { JwtAuthGuard } from './jwt-auth.guard';
import { RolesGuard } from './roles.guard';

const ctx = (req: Partial<Request>, meta: Record<string, unknown> = {}): ExecutionContext => {
  const handler = () => undefined;
  for (const [k, v] of Object.entries(meta)) Reflect.defineMetadata(k, v, handler);
  return {
    getType: () => 'http',
    getHandler: () => handler,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => req, getResponse: () => ({}) }),
  } as unknown as ExecutionContext;
};

describe('RBAC guards', () => {
  const reflector = new Reflector();

  describe('RolesGuard', () => {
    const guard = new RolesGuard(reflector);
    it('allows routes without role metadata', () => expect(guard.canActivate(ctx({}))).toBe(true));
    it('allows matching roles', () =>
      expect(
        guard.canActivate(ctx({ user: { id: 'u', role: 'PLATFORM_ADMIN' } }, { [ROLES_KEY]: ['PLATFORM_ADMIN'] })),
      ).toBe(true));
    it('forbids other roles', () =>
      expect(() =>
        guard.canActivate(ctx({ user: { id: 'u', role: 'DRIVER' } }, { [ROLES_KEY]: ['VENDOR_ADMIN'] })),
      ).toThrow(expect.objectContaining({ code: 'FORBIDDEN' })));
    it('requires authentication', () =>
      expect(() => guard.canActivate(ctx({}, { [ROLES_KEY]: ['DRIVER'] }))).toThrow(
        expect.objectContaining({ code: 'UNAUTHENTICATED' }),
      ));
  });

  describe('JwtAuthGuard', () => {
    const jwt = new JwtService();
    const secret = 's'.repeat(40);
    const config = { get: (k: string) => ({ JWT_ACCESS_SECRET: secret, JWT_ISSUER: 'iss', JWT_AUDIENCE: 'aud' })[k] };
    const guard = new JwtAuthGuard(reflector, jwt, config as never);
    const token = (claims: object, opts: object = {}) =>
      jwt.sign(claims, { secret, issuer: 'iss', audience: 'aud', expiresIn: 60, ...opts });

    it('populates req.user from a valid access token', async () => {
      const req: Partial<Request> = {
        headers: { authorization: `Bearer ${token({ sub: 'u1', role: 'VENDOR_ADMIN', vid: 'v1', typ: 'access' })}` },
      };
      await expect(guard.canActivate(ctx(req))).resolves.toBe(true);
      expect(req.user).toEqual({ id: 'u1', role: 'VENDOR_ADMIN', vendorId: 'v1' });
    });

    it('rejects missing, foreign-audience and non-access tokens on protected routes', async () => {
      await expect(guard.canActivate(ctx({ headers: {} }))).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
      const foreign = token({ sub: 'u1', role: 'DRIVER', typ: 'access' }, { audience: 'other' });
      await expect(guard.canActivate(ctx({ headers: { authorization: `Bearer ${foreign}` } }))).rejects.toMatchObject({
        code: 'UNAUTHENTICATED',
      });
      const refreshTyped = token({ sub: 'u1', role: 'DRIVER', typ: 'refresh' });
      await expect(
        guard.canActivate(ctx({ headers: { authorization: `Bearer ${refreshTyped}` } })),
      ).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    });

    it('treats public routes as optional-auth (invalid tokens are ignored)', async () => {
      const req: Partial<Request> = { headers: { authorization: 'Bearer junk' } };
      await expect(guard.canActivate(ctx(req, { [IS_PUBLIC_KEY]: true }))).resolves.toBe(true);
      expect(req.user).toBeUndefined();
    });
  });

  describe('VendorAccessGuard', () => {
    const vendors = { findById: jest.fn() };
    const guard = new VendorAccessGuard(reflector, vendors as unknown as VendorsRepository);
    const vendorReq = (): Partial<Request> => ({ user: { id: 'u', role: 'VENDOR_ADMIN', vendorId: 'v1' } });

    it.each(
      Object.entries(VENDOR_ACCESS_MATRIX).flatMap(([level, allowed]) =>
        (['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED'] as const).map(
          (s) => [level, s, allowed.includes(s)] as const,
        ),
      ),
    )('level %s with vendor %s → allowed=%s', async (level, status, allowed) => {
      vendors.findById.mockResolvedValue({ id: 'v1', status, ocpiPartyId: 'IN*VLT' });
      const req = vendorReq();
      const p = guard.canActivate(ctx(req, { [VENDOR_ACCESS_KEY]: level }));
      if (allowed) {
        await expect(p).resolves.toBe(true);
        expect(req.vendorContext).toEqual({ id: 'v1', status, ocpiPartyId: 'IN*VLT' });
      } else await expect(p).rejects.toMatchObject({ code: 'VENDOR_NOT_APPROVED' });
    });

    it('defaults to APPROVED-only and requires a vendor link', async () => {
      vendors.findById.mockResolvedValue({ id: 'v1', status: 'PENDING' });
      await expect(guard.canActivate(ctx(vendorReq()))).rejects.toMatchObject({ code: 'VENDOR_NOT_APPROVED' });
      await expect(guard.canActivate(ctx({ user: { id: 'u', role: 'VENDOR_ADMIN' } }))).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
    });
  });

  describe('ApiKeyGuard', () => {
    const keys = { authenticate: jest.fn() };
    const guard = new ApiKeyGuard(reflector, keys as unknown as ApiKeysService);
    const key = { id: 'k', vendorId: 'v', prefix: 'ecx_live_abcd', scopes: ['status:write'], vendorStatus: 'APPROVED' };

    it('authenticates and enforces scopes', async () => {
      keys.authenticate.mockResolvedValue(key);
      const req: Partial<Request> = { headers: { 'x-api-key': 'ecx_live_x' } };
      await expect(guard.canActivate(ctx(req, { [API_KEY_SCOPES_KEY]: ['status:write'] }))).resolves.toBe(true);
      expect(req.apiKey).toMatchObject({ id: 'k', vendorId: 'v' });
      await expect(
        guard.canActivate(ctx({ headers: { 'x-api-key': 'k' } }, { [API_KEY_SCOPES_KEY]: ['stations:write'] })),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    });

    it('rejects missing/unknown keys and keys of non-approved vendors', async () => {
      await expect(guard.canActivate(ctx({ headers: {} }))).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
      keys.authenticate.mockResolvedValue(undefined);
      await expect(guard.canActivate(ctx({ headers: { 'x-api-key': 'x' } }))).rejects.toMatchObject({
        code: 'UNAUTHENTICATED',
      });
      keys.authenticate.mockResolvedValue({ ...key, vendorStatus: 'SUSPENDED' });
      await expect(guard.canActivate(ctx({ headers: { 'x-api-key': 'x' } }))).rejects.toMatchObject({
        code: 'VENDOR_NOT_APPROVED',
      });
    });
  });
});
