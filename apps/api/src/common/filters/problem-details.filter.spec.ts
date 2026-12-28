import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { Errors } from '../errors/app.exception';
import { buildProblem, findPgCode } from './problem-details.filter';

const BASE = 'https://api.echargex.app/problems/';

describe('buildProblem', () => {
  it('renders AppExceptions with code, detail and field errors', () => {
    const { body, internal } = buildProblem(
      Errors.validation('Bad', [{ field: 'connectors.0.type', message: 'invalid' }]),
      BASE,
      'trace-1',
    );
    expect(internal).toBe(false);
    expect(body).toEqual({
      type: `${BASE}validation-failed`,
      title: 'Validation failed',
      status: 400,
      code: 'VALIDATION_FAILED',
      detail: 'Bad',
      traceId: 'trace-1',
      errors: [{ field: 'connectors.0.type', message: 'invalid' }],
    });
    expect(buildProblem(Errors.vendorNotApproved('PENDING'), BASE).body).toMatchObject({
      status: 403,
      code: 'VENDOR_NOT_APPROVED',
    });
  });

  it('adds extension members without letting them override the standard ones', () => {
    const { body } = buildProblem(
      Errors.conflict('Cooling down', { reason: 'COOLDOWN', availableAt: '2027-01-27T00:00:00.000Z', status: 200 }),
      BASE,
    );
    expect(body).toEqual({
      type: `${BASE}conflict`,
      title: 'Conflict',
      status: 409,
      code: 'CONFLICT',
      detail: 'Cooling down',
      reason: 'COOLDOWN',
      availableAt: '2027-01-27T00:00:00.000Z',
    });
    expect(buildProblem(Errors.conflict('Plain'), BASE).body).not.toHaveProperty('reason');
  });

  it('maps framework HTTP exceptions by status', () => {
    expect(buildProblem(new NotFoundException('Cannot GET /x'), BASE).body).toMatchObject({
      code: 'NOT_FOUND',
      detail: 'The requested route does not exist',
    });
    expect(buildProblem(new BadRequestException('Validation failed (uuid is expected)'), BASE).body).toMatchObject({
      code: 'VALIDATION_FAILED',
    });
    expect(buildProblem(new ThrottlerException(), BASE).body).toMatchObject({ status: 429, code: 'RATE_LIMITED' });
  });

  it('maps Postgres constraint violations (also when wrapped by drizzle)', () => {
    const pgErr = Object.assign(new Error('duplicate key value'), { code: '23505' });
    const wrapped = Object.assign(new Error('Failed query'), { cause: pgErr });
    expect(findPgCode(wrapped)).toBe('23505');
    expect(buildProblem(wrapped, BASE).body).toMatchObject({ status: 409, code: 'CONFLICT' });
  });

  it('maps body-parser errors', () => {
    expect(buildProblem({ status: 413, type: 'entity.too.large' }, BASE).body).toMatchObject({
      status: 413,
      detail: 'Request body is too large',
    });
    expect(buildProblem({ status: 400, type: 'entity.parse.failed' }, BASE).body).toMatchObject({
      status: 400,
      detail: 'Request body is not valid JSON',
    });
  });

  it('never leaks internals for unexpected errors', () => {
    const { body, internal } = buildProblem(new Error('connection to 10.0.0.5 refused; password=hunter2'), BASE);
    expect(internal).toBe(true);
    expect(body).toEqual({
      type: `${BASE}internal`,
      title: 'Internal server error',
      status: 500,
      code: 'INTERNAL',
      detail: 'An unexpected error occurred',
    });
  });
});
