/**
 * Input validation for the demo backend. Mirrors the API's DTO rules so the UI sees the same
 * VALIDATION_FAILED responses (field paths use dot notation, e.g. "connectors.0.maxPowerKw").
 */
import {
  ACCESS_TYPES,
  AMENITIES,
  API_KEY_SCOPES,
  CONNECTOR_META,
  CONNECTOR_STATUSES,
  CONNECTOR_TYPES,
  GSTIN_PATTERN,
  isValidGeoPoint,
  POWER_TYPES,
  COMMISSION_PLAN_IDS,
  MAX_RESERVE_MINUTES,
  MAX_TOP_UP_MINOR,
  MIN_TOP_UP_MINOR,
  PARTNER_CATEGORIES,
  PARTNER_CATEGORY_META,
  PAYMENT_METHODS,
  SERVICE_REVIEW_COMMENT_MAX,
  validatePayoutAccountInput,
  type ChangeCommissionPlanRequest,
  type PayoutAccountField,
  type PayoutAccountInput,
  type ServiceReviewInput,
  type CreateBookingRequest,
  type ServiceInput,
  type ServiceSearchQuery,
  type StartSessionRequest,
  type TopUpRequest,
  type UpdateVendorCommissionRequest,
  type CreateApiKeyRequest,
  type CreateIssueRequest,
  type CreateReviewRequest,
  type PostalAddress,
  type RegisterDriverRequest,
  type RegisterVendorRequest,
  type StationInput,
  type UpdateProfileRequest,
  type VehicleInput,
} from '@echargex/shared';

import { ApiError } from '../errors';
import type { VendorProfileUpdate } from '../types';

export interface FieldError {
  field: string;
  message: string;
}

export class Validator {
  readonly errors: FieldError[] = [];

  add(field: string, message: string): void {
    this.errors.push({ field, message });
  }

  /** Required trimmed string with length bounds. */
  text(field: string, value: unknown, opts: { min?: number; max: number; required?: boolean; label?: string }): void {
    const label = opts.label ?? 'This field';
    if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) {
      if (opts.required !== false) this.add(field, `${label} is required`);
      return;
    }
    if (typeof value !== 'string') return this.add(field, `${label} must be text`);
    const len = value.trim().length;
    if (opts.min !== undefined && len < opts.min) this.add(field, `${label} must be at least ${opts.min} characters`);
    if (len > opts.max) this.add(field, `${label} must be at most ${opts.max} characters`);
  }

  email(field: string, value: unknown, required = true): void {
    if (value === undefined || value === null || value === '') {
      if (required) this.add(field, 'Email is required');
      return;
    }
    if (typeof value !== 'string' || !EMAIL_RE.test(value.trim()) || value.length > 254) this.add(field, 'Enter a valid email address');
  }

  phone(field: string, value: unknown, required = false): void {
    if (value === undefined || value === null || value === '') {
      if (required) this.add(field, 'Phone number is required');
      return;
    }
    if (typeof value !== 'string' || !PHONE_RE.test(value.trim())) this.add(field, 'Enter a valid phone number');
  }

  number(field: string, value: unknown, opts: { min?: number; max?: number; exclusiveMin?: number; required?: boolean; label?: string }): void {
    const label = opts.label ?? 'Value';
    if (value === undefined || value === null) {
      if (opts.required !== false) this.add(field, `${label} is required`);
      return;
    }
    if (typeof value !== 'number' || !Number.isFinite(value)) return this.add(field, `${label} must be a number`);
    if (opts.exclusiveMin !== undefined && value <= opts.exclusiveMin) this.add(field, `${label} must be greater than ${opts.exclusiveMin}`);
    if (opts.min !== undefined && value < opts.min) this.add(field, `${label} must be at least ${opts.min}`);
    if (opts.max !== undefined && value > opts.max) this.add(field, `${label} must be at most ${opts.max}`);
  }

  oneOf<T extends string>(field: string, value: unknown, allowed: readonly T[], label = 'Value'): void {
    if (typeof value !== 'string' || !(allowed as readonly string[]).includes(value)) this.add(field, `${label} is not supported`);
  }

  boolean(field: string, value: unknown): void {
    if (typeof value !== 'boolean') this.add(field, 'Must be true or false');
  }

  throwIfInvalid(message = 'Some fields need your attention.'): void {
    if (this.errors.length) throw new ApiError('VALIDATION_FAILED', message, { status: 400, fieldErrors: this.errors });
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^\+?[0-9][0-9 ()-]{6,19}$/;
const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
const HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$|^24:00$/;
const URL_RE = /^https?:\/\/[^\s/$.?#].[^\s]*$/i;

export const normalizeEmail = (email: string): string => email.trim().toLowerCase();

function password(v: Validator, field: string, value: unknown): void {
  if (typeof value !== 'string' || value.length === 0) return v.add(field, 'Password is required');
  if (value.length < 8) return v.add(field, 'Password must be at least 8 characters');
  if (value.length > 128) return v.add(field, 'Password must be at most 128 characters');
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) v.add(field, 'Password must contain letters and numbers');
}

export function validateLogin(email: unknown, pass: unknown): void {
  const v = new Validator();
  v.email('email', email);
  if (typeof pass !== 'string' || pass.length === 0) v.add('password', 'Password is required');
  v.throwIfInvalid();
}

function driverFields(v: Validator, req: Partial<RegisterDriverRequest> | undefined, prefix = ''): void {
  v.text(`${prefix}name`, req?.name, { min: 2, max: 80, label: 'Name' });
  v.email(`${prefix}email`, req?.email);
  password(v, `${prefix}password`, req?.password);
  v.phone(`${prefix}phone`, req?.phone);
}

export function validateRegisterDriver(req: RegisterDriverRequest): void {
  const v = new Validator();
  driverFields(v, req);
  v.throwIfInvalid();
}

function address(v: Validator, prefix: string, a: Partial<PostalAddress> | undefined): void {
  v.text(`${prefix}.line1`, a?.line1, { min: 3, max: 200, label: 'Address' });
  v.text(`${prefix}.line2`, a?.line2, { max: 200, required: false, label: 'Address line 2' });
  v.text(`${prefix}.city`, a?.city, { min: 2, max: 80, label: 'City' });
  v.text(`${prefix}.state`, a?.state, { min: 2, max: 80, label: 'State' });
  const country = a?.country;
  if (typeof country !== 'string' || !/^[A-Z]{2}$/.test(country)) v.add(`${prefix}.country`, 'Country must be a 2-letter ISO code');
  const pin = a?.postalCode;
  if (typeof pin !== 'string' || pin.trim() === '') v.add(`${prefix}.postalCode`, 'Postal code is required');
  else if (country === 'IN' && !/^[1-9]\d{5}$/.test(pin.trim())) v.add(`${prefix}.postalCode`, 'Enter a valid 6-digit PIN code');
  else if (!/^[A-Za-z0-9 -]{3,10}$/.test(pin.trim())) v.add(`${prefix}.postalCode`, 'Enter a valid postal code');
}

function taxId(v: Validator, field: string, value: unknown, country: unknown): void {
  if (typeof value !== 'string' || value.trim() === '') return v.add(field, 'Tax registration number is required');
  const t = value.trim().toUpperCase();
  if (country === 'IN' && !GSTIN_PATTERN.test(t)) v.add(field, 'Enter a valid 15-character GSTIN');
  else if (!/^[A-Z0-9-]{4,20}$/.test(t)) v.add(field, 'Enter a valid tax registration number');
}

export function validateRegisterVendor(req: RegisterVendorRequest): void {
  const v = new Validator();
  driverFields(v, req.admin, 'admin.');
  const c = req.company;
  v.text('company.name', c?.name, { min: 2, max: 80, label: 'Brand name' });
  v.text('company.legalName', c?.legalName, { min: 2, max: 160, label: 'Legal name' });
  taxId(v, 'company.taxId', c?.taxId, c?.address?.country);
  if (c?.website && !URL_RE.test(c.website)) v.add('company.website', 'Enter a valid https:// URL');
  v.email('company.supportEmail', c?.supportEmail);
  v.phone('company.supportPhone', c?.supportPhone, true);
  if (c?.brandColor !== undefined && !HEX_COLOR_RE.test(c.brandColor)) v.add('company.brandColor', 'Use a hex colour like #00B37E');
  address(v, 'company.address', c?.address);
  if (c?.categories !== undefined) categories(v, 'company.categories', c.categories);
  if (req.commissionPlan !== undefined) v.oneOf('commissionPlan', req.commissionPlan, COMMISSION_PLAN_IDS, 'Plan');
  if (!req.acceptedTermsVersion) v.add('acceptedTermsVersion', 'You must accept the vendor terms');
  v.throwIfInvalid();
}

export function validateVendorPatch(patch: VendorProfileUpdate, country: string): void {
  const v = new Validator();
  if (patch.name !== undefined) v.text('name', patch.name, { min: 2, max: 80, label: 'Brand name' });
  if (patch.legalName !== undefined) v.text('legalName', patch.legalName, { min: 2, max: 160, label: 'Legal name' });
  if (patch.taxId !== undefined) taxId(v, 'taxId', patch.taxId, patch.address?.country ?? country);
  if (patch.website !== undefined && patch.website !== '' && !URL_RE.test(patch.website)) v.add('website', 'Enter a valid https:// URL');
  if (patch.supportEmail !== undefined) v.email('supportEmail', patch.supportEmail);
  if (patch.supportPhone !== undefined) v.phone('supportPhone', patch.supportPhone, true);
  if (patch.brandColor !== undefined && !HEX_COLOR_RE.test(patch.brandColor)) v.add('brandColor', 'Use a hex colour like #00B37E');
  if (patch.address !== undefined) address(v, 'address', patch.address);
  if (patch.categories !== undefined) categories(v, 'categories', patch.categories);
  v.throwIfInvalid();
}

export function validateProfile(req: UpdateProfileRequest): void {
  const v = new Validator();
  if (req.name !== undefined) v.text('name', req.name, { min: 2, max: 80, label: 'Name' });
  if (req.phone !== undefined && req.phone !== '') v.phone('phone', req.phone);
  if (req.avatarUrl !== undefined && typeof req.avatarUrl !== 'string') v.add('avatarUrl', 'Invalid image');
  v.throwIfInvalid();
}

export function validateVehicle(input: Partial<VehicleInput>, partial: boolean): void {
  const v = new Validator();
  if (!partial || input.make !== undefined) v.text('make', input.make, { min: 1, max: 40, label: 'Make' });
  if (!partial || input.model !== undefined) v.text('model', input.model, { min: 1, max: 60, label: 'Model' });
  if (input.nickname !== undefined) v.text('nickname', input.nickname, { max: 40, required: false, label: 'Nickname' });
  if (input.batteryKwh !== undefined) v.number('batteryKwh', input.batteryKwh, { exclusiveMin: 0, max: 300, label: 'Battery capacity' });
  if (!partial || input.connectorTypes !== undefined) {
    if (!Array.isArray(input.connectorTypes) || input.connectorTypes.length === 0) v.add('connectorTypes', 'Select at least one connector');
    else input.connectorTypes.forEach((t, i) => v.oneOf(`connectorTypes.${i}`, t, CONNECTOR_TYPES, 'Connector type'));
  }
  if (input.isPrimary !== undefined) v.boolean('isPrimary', input.isPrimary);
  v.throwIfInvalid();
}

export function validateReview(req: CreateReviewRequest): void {
  const v = new Validator();
  if (!Number.isInteger(req.rating) || req.rating < 1 || req.rating > 5) v.add('rating', 'Rating must be between 1 and 5');
  if (req.comment !== undefined) v.text('comment', req.comment, { max: 1000, required: false, label: 'Comment' });
  if (req.connectorType !== undefined) v.oneOf('connectorType', req.connectorType, CONNECTOR_TYPES, 'Connector type');
  if (req.chargedSuccessfully !== undefined) v.boolean('chargedSuccessfully', req.chargedSuccessfully);
  v.throwIfInvalid();
}

export function validateIssue(req: CreateIssueRequest, connectorIds: string[], categories: readonly string[]): void {
  const v = new Validator();
  v.oneOf('category', req.category, categories, 'Category');
  if (req.connectorId !== undefined && !connectorIds.includes(req.connectorId)) v.add('connectorId', 'Unknown connector for this station');
  if (req.description !== undefined) v.text('description', req.description, { max: 1000, required: false, label: 'Description' });
  v.throwIfInvalid();
}

export function validateApiKey(req: CreateApiKeyRequest): void {
  const v = new Validator();
  v.text('label', req.label, { min: 1, max: 60, label: 'Label' });
  if (!Array.isArray(req.scopes) || req.scopes.length === 0) v.add('scopes', 'Select at least one scope');
  else req.scopes.forEach((s, i) => v.oneOf(`scopes.${i}`, s, API_KEY_SCOPES, 'Scope'));
  v.throwIfInvalid();
}

export function validateStationInput(input: StationInput): void {
  const v = new Validator();
  v.text('name', input.name, { min: 3, max: 120, label: 'Station name' });
  v.text('description', input.description, { max: 2000, required: false, label: 'Description' });
  address(v, 'address', input.address);
  if (!isValidGeoPoint(input.location) || (input.location.lat === 0 && input.location.lng === 0)) {
    v.add('location', 'Pick the station location on the map');
  }
  const hours = input.openingHours;
  if (!hours || typeof hours.twentyFourSeven !== 'boolean') v.add('openingHours', 'Opening hours are required');
  else if (!hours.twentyFourSeven) {
    if (!Array.isArray(hours.periods) || hours.periods.length === 0) v.add('openingHours.periods', 'Add at least one opening period');
    else
      hours.periods.forEach((p, i) => {
        if (!Number.isInteger(p.weekday) || p.weekday < 0 || p.weekday > 6) v.add(`openingHours.periods.${i}.weekday`, 'Invalid day');
        if (!HHMM_RE.test(p.open) || p.open === '24:00') v.add(`openingHours.periods.${i}.open`, 'Use HH:mm');
        if (!HHMM_RE.test(p.close)) v.add(`openingHours.periods.${i}.close`, 'Use HH:mm');
        if (p.open === p.close) v.add(`openingHours.periods.${i}.close`, 'Closing time must differ from opening time');
      });
  }
  if (!Array.isArray(input.amenities)) v.add('amenities', 'Invalid amenities');
  else input.amenities.forEach((a, i) => v.oneOf(`amenities.${i}`, a, AMENITIES, 'Amenity'));
  v.oneOf('accessType', input.accessType, ACCESS_TYPES, 'Access type');
  v.boolean('parkingFee', input.parkingFee);
  v.text('parkingNotes', input.parkingNotes, { max: 500, required: false, label: 'Parking notes' });
  v.phone('phone', input.phone);
  if (!Array.isArray(input.photos) || input.photos.some((p) => typeof p !== 'string')) v.add('photos', 'Invalid photos');
  else if (input.photos.length > 10) v.add('photos', 'Up to 10 photos');
  v.boolean('isPublished', input.isPublished);

  if (!Array.isArray(input.connectors) || input.connectors.length === 0) v.add('connectors', 'Add at least one connector');
  else if (input.connectors.length > 20) v.add('connectors', 'Up to 20 connectors per station');
  else
    input.connectors.forEach((c, i) => {
      const f = `connectors.${i}`;
      v.oneOf(`${f}.type`, c.type, CONNECTOR_TYPES, 'Connector type');
      v.oneOf(`${f}.powerType`, c.powerType, POWER_TYPES, 'Power type');
      if (CONNECTOR_TYPES.includes(c.type) && POWER_TYPES.includes(c.powerType) && !CONNECTOR_META[c.type].powerTypes.includes(c.powerType)) {
        v.add(`${f}.powerType`, `${CONNECTOR_META[c.type].short ?? c.type} does not support this power type`);
      }
      v.number(`${f}.maxPowerKw`, c.maxPowerKw, { exclusiveMin: 0, max: 1000, label: 'Power' });
      if (!c.tariff) v.add(`${f}.tariff`, 'Tariff is required');
      else {
        if (typeof c.tariff.currency !== 'string' || !/^[A-Z]{3}$/.test(c.tariff.currency)) v.add(`${f}.tariff.currency`, 'Use a 3-letter currency code');
        v.number(`${f}.tariff.pricePerKwh`, c.tariff.pricePerKwh, { min: 0, max: 1000, label: 'Price' });
        for (const k of ['pricePerMinute', 'sessionFee', 'idleFeePerMinute'] as const) {
          if (c.tariff[k] !== undefined) v.number(`${f}.tariff.${k}`, c.tariff[k], { min: 0, max: 10000, label: 'Fee' });
        }
      }
      if (c.status !== undefined) v.oneOf(`${f}.status`, c.status, CONNECTOR_STATUSES, 'Status');
    });
  v.throwIfInvalid();
}

// ---------------------------------------------------------------------------
// Super app (commerce)
// ---------------------------------------------------------------------------

function categories(v: Validator, field: string, value: unknown): void {
  if (!Array.isArray(value) || value.length === 0) return v.add(field, 'Choose at least one category');
  value.forEach((c, i) => v.oneOf(`${field}.${i}`, c, PARTNER_CATEGORIES, 'Category'));
}

const isInt = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n);

export function validateTopUp(req: TopUpRequest): void {
  const v = new Validator();
  if (!isInt(req?.amountMinor)) v.add('amountMinor', 'Amount must be a whole number of paise');
  else if (req.amountMinor < MIN_TOP_UP_MINOR || req.amountMinor > MAX_TOP_UP_MINOR) {
    v.add('amountMinor', `Top up between ₹${MIN_TOP_UP_MINOR / 100} and ₹${(MAX_TOP_UP_MINOR / 100).toLocaleString('en-IN')}`);
  }
  v.oneOf('method', req?.method, PAYMENT_METHODS, 'Payment method');
  v.throwIfInvalid();
}

export function validateStartSession(req: StartSessionRequest): void {
  const v = new Validator();
  v.text('connectorId', req?.connectorId, { max: 64, label: 'Connector' });
  const m = req?.reserveMinutes;
  if (m !== undefined && (!isInt(m) || m < 0 || m > MAX_RESERVE_MINUTES)) v.add('reserveMinutes', `Reserve for 0–${MAX_RESERVE_MINUTES} minutes`);
  v.throwIfInvalid();
}

export function validateServiceQuery(q: ServiceSearchQuery): void {
  const v = new Validator();
  if (q.category !== undefined) v.oneOf('category', q.category, PARTNER_CATEGORIES, 'Category');
  if ((q.lat === undefined) !== (q.lng === undefined)) v.add('lat', 'Provide both lat and lng');
  if (q.lat !== undefined && q.lng !== undefined && !isValidGeoPoint({ lat: q.lat, lng: q.lng })) v.add('lat', 'Invalid coordinates');
  if (q.radiusKm !== undefined) v.number('radiusKm', q.radiusKm, { exclusiveMin: 0, max: 500, label: 'Radius' });
  if (q.q !== undefined) v.text('q', q.q, { max: 100, required: false, label: 'Search' });
  if (q.page !== undefined && (!isInt(q.page) || q.page < 1)) v.add('page', 'Page must be 1 or more');
  if (q.pageSize !== undefined && (!isInt(q.pageSize) || q.pageSize < 1 || q.pageSize > 100)) v.add('pageSize', 'Page size must be 1–100');
  v.throwIfInvalid();
}

export function validateServiceInput(input: ServiceInput): void {
  const v = new Validator();
  v.oneOf('category', input?.category, PARTNER_CATEGORIES, 'Category');
  if (input?.category && PARTNER_CATEGORY_META[input.category] && !PARTNER_CATEGORY_META[input.category].bookable) {
    v.add('category', 'Charging is listed through stations, not services');
  }
  v.text('title', input?.title, { min: 3, max: 80, label: 'Title' });
  v.text('description', input?.description, { min: 10, max: 1000, label: 'Description' });
  if (!isInt(input?.priceMinor) || input.priceMinor < 100 || input.priceMinor > 1_00_000_00) v.add('priceMinor', 'Price must be between ₹1 and ₹1,00,000');
  if (input?.durationMinutes !== undefined && input.durationMinutes !== null && (!isInt(input.durationMinutes) || input.durationMinutes < 5 || input.durationMinutes > 10_080)) {
    v.add('durationMinutes', 'Duration must be 5 minutes – 7 days');
  }
  v.text('serviceArea', input?.serviceArea, { min: 2, max: 80, label: 'Service area' });
  if (input?.location !== undefined && input.location !== null && !isValidGeoPoint(input.location)) v.add('location', 'Invalid coordinates');
  if (input?.photoUrl !== undefined && input.photoUrl !== '' && !URL_RE.test(input.photoUrl)) v.add('photoUrl', 'Enter a valid https:// URL');
  v.boolean('isPublished', input?.isPublished);
  v.throwIfInvalid();
}

export function validateBooking(req: CreateBookingRequest, nowMs: number): void {
  const v = new Validator();
  v.text('serviceId', req?.serviceId, { max: 64, label: 'Service' });
  const t = typeof req?.scheduledAt === 'string' ? Date.parse(req.scheduledAt) : NaN;
  if (!Number.isFinite(t)) v.add('scheduledAt', 'Choose a date and time');
  else if (t < nowMs + 30 * 60_000) v.add('scheduledAt', 'Choose a time at least 30 minutes from now');
  else if (t > nowMs + 90 * 86_400_000) v.add('scheduledAt', 'Bookings can be made up to 90 days ahead');
  if (req?.address !== undefined) v.text('address', req.address, { max: 300, required: false, label: 'Address' });
  if (req?.notes !== undefined) v.text('notes', req.notes, { max: 500, required: false, label: 'Notes' });
  v.throwIfInvalid();
}

export function validateDays(days: unknown): void {
  const v = new Validator();
  if (!isInt(days) || days < 1 || days > 365) v.add('days', 'Days must be 1–365');
  v.throwIfInvalid();
}

export function validateCommission(req: UpdateVendorCommissionRequest): void {
  const v = new Validator();
  v.oneOf('plan', req?.plan, COMMISSION_PLAN_IDS, 'Plan');
  const r = req?.rateOverridePct;
  if (r !== undefined && r !== null) v.number('rateOverridePct', r, { min: 0, max: 100, label: 'Commission rate' });
  v.throwIfInvalid();
}

/** POST /me/bookings/:id/review — whole stars 1..5; comment trimmed (empty = none), ≤ SERVICE_REVIEW_COMMENT_MAX. */
export function validateServiceReview(input: ServiceReviewInput): { rating: number; comment?: string } {
  const v = new Validator();
  const rating: unknown = input?.rating;
  if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 5) v.add('rating', 'Rating must be a whole number from 1 to 5');
  const raw: unknown = input?.comment;
  let comment: string | undefined;
  if (raw !== undefined && raw !== null) {
    if (typeof raw !== 'string') v.add('comment', 'Comment must be text');
    else {
      comment = raw.trim() || undefined;
      if (comment && comment.length > SERVICE_REVIEW_COMMENT_MAX) v.add('comment', `Comment must be at most ${SERVICE_REVIEW_COMMENT_MAX} characters`);
    }
  }
  v.throwIfInvalid();
  return comment ? { rating: rating as number, comment } : { rating: rating as number };
}

/** PUT /vendor/commission-plan */
export function validatePlanChange(req: ChangeCommissionPlanRequest): void {
  const v = new Validator();
  v.oneOf('plan', req?.plan, COMMISSION_PLAN_IDS, 'Plan');
  v.throwIfInvalid();
}

const PAYOUT_FIELD_LABELS: Record<PayoutAccountField, string> = {
  method: 'Payout method',
  accountHolderName: 'Account holder name',
  accountNumber: 'Account number',
  ifsc: 'IFSC',
  upiId: 'UPI ID',
};

const PAYOUT_INVALID_MESSAGES: Record<PayoutAccountField, string> = {
  method: 'Payout method is not supported',
  accountHolderName: 'Account holder name must be 2–100 characters',
  accountNumber: 'Enter a valid account number (9–18 digits)',
  ifsc: 'Enter a valid 11-character IFSC, e.g. HDFC0001234',
  upiId: 'Enter a valid UPI ID, e.g. name@okhdfc',
};

/** Normalised payout destination (what the demo backend derives its stored, masked record from). */
export type NormalizedPayoutAccount =
  | { method: 'BANK_ACCOUNT'; accountHolderName: string; accountNumber: string; ifsc: string }
  | { method: 'UPI'; accountHolderName: string; upiId: string };

const optString = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

/**
 * PUT /vendor/payout-account — the shared rules (validatePayoutAccountInput) as VALIDATION_FAILED
 * naming the field. Returns trimmed / normalised values (digits only, IFSC upper-case).
 */
export function validatePayoutAccount(input: PayoutAccountInput): NormalizedPayoutAccount {
  const raw: Partial<Record<keyof PayoutAccountInput, unknown>> = input && typeof input === 'object' ? input : {};
  const clean: PayoutAccountInput = {
    method: (optString(raw.method) ?? '') as PayoutAccountInput['method'],
    accountHolderName: optString(raw.accountHolderName) ?? '',
    accountNumber: optString(raw.accountNumber),
    ifsc: optString(raw.ifsc),
    upiId: optString(raw.upiId),
  };
  const result = validatePayoutAccountInput(clean);
  if (!result.ok) {
    const v = new Validator();
    v.add(result.field, result.reason === 'REQUIRED' ? `${PAYOUT_FIELD_LABELS[result.field]} is required` : PAYOUT_INVALID_MESSAGES[result.field]);
    v.throwIfInvalid();
  }
  const accountHolderName = clean.accountHolderName.trim();
  return clean.method === 'BANK_ACCOUNT'
    ? { method: 'BANK_ACCOUNT', accountHolderName, accountNumber: (clean.accountNumber ?? '').replace(/\s+/g, ''), ifsc: (clean.ifsc ?? '').trim().toUpperCase() }
    : { method: 'UPI', accountHolderName, upiId: (clean.upiId ?? '').trim() };
}
