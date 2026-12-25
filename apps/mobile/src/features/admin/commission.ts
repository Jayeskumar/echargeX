import type { CommissionPlanId, Vendor } from '@echargex/shared';

/** Highest negotiated commission an admin may set (platform policy). */
export const MAX_OVERRIDE_PCT = 50;

export type OverrideResult = { ok: true; value: number | null } | { ok: false; error: 'number' | 'range' | 'decimals' };

/** Validates the negotiated-rate field: empty = use the plan rate; else 0–50 with ≤ 2 decimals. */
export function validateOverride(raw: string): OverrideResult {
  const s = raw.trim().replace(/%$/, '').trim();
  if (s === '') return { ok: true, value: null };
  if (!/^\d+(\.\d+)?$/.test(s)) return { ok: false, error: 'number' };
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return { ok: false, error: 'decimals' };
  const n = Number(s);
  if (n < 0 || n > MAX_OVERRIDE_PCT) return { ok: false, error: 'range' };
  return { ok: true, value: n };
}

export function currentCommission(v: Pick<Vendor, 'commissionPlan' | 'commissionRateOverridePct'>): { plan: CommissionPlanId; override: number | null } {
  return { plan: v.commissionPlan ?? 'STARTER', override: typeof v.commissionRateOverridePct === 'number' ? v.commissionRateOverridePct : null };
}

export function overrideToText(v: number | null): string {
  return v === null ? '' : String(v);
}
