import { ValidationPipe, type ValidationError } from '@nestjs/common';
import { Errors, type FieldError } from '../errors/app.exception';

/** Flattens nested class-validator errors into dot-path field errors, e.g. `connectors.0.maxPowerKw`. */
export function flattenValidationErrors(errors: ValidationError[], parent = ''): FieldError[] {
  const out: FieldError[] = [];
  for (const e of errors) {
    const field = parent ? `${parent}.${e.property}` : e.property;
    for (const message of Object.values(e.constraints ?? {})) {
      // class-validator prefixes nested messages with the leaf property name only; keep its wording.
      out.push({ field, message });
    }
    if (e.children?.length) out.push(...flattenValidationErrors(e.children, field));
  }
  return out;
}

export const createValidationPipe = (): ValidationPipe =>
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: false },
    validationError: { target: false, value: false },
    exceptionFactory: (errors) => Errors.validation('Request validation failed', flattenValidationErrors(errors)),
  });
