import type { PartnerCategory } from '@echargex/shared';
import { z } from 'zod';

export interface BookingDay {
  /** Local midnight of the day (ms). */
  startMs: number;
  /** YYYY-MM-DD (local) */
  key: string;
  isToday: boolean;
}

export interface BookingSlot {
  /** Local start time (ms). */
  startMs: number;
  /** "HH:mm" (24h, local) */
  label: string;
}

/** Categories delivered at the driver's location: the address is mandatory. */
const ON_SITE: readonly PartnerCategory[] = ['ROADSIDE_ASSISTANCE', 'HOME_CHARGER_INSTALL', 'EV_SERVICE'];
export const requiresAddress = (category: PartnerCategory): boolean => ON_SITE.includes(category);

const pad = (n: number) => String(n).padStart(2, '0');
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** The next `count` bookable days starting today (local time). */
export function buildBookingDays(nowMs: number, count = 7): BookingDay[] {
  const base = new Date(nowMs);
  base.setHours(0, 0, 0, 0);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    return { startMs: d.getTime(), key: dayKey(d), isToday: i === 0 };
  });
}

/**
 * Hourly slots between `openHour` and `closeHour` (local) on the given day, skipping anything that
 * starts sooner than `leadMinutes` from now so partners have time to confirm.
 */
export function buildTimeSlots(
  dayStartMs: number,
  nowMs: number,
  opts: { openHour?: number; closeHour?: number; stepMinutes?: number; leadMinutes?: number } = {},
): BookingSlot[] {
  const { openHour = 8, closeHour = 20, stepMinutes = 60, leadMinutes = 60 } = opts;
  const slots: BookingSlot[] = [];
  const earliest = nowMs + leadMinutes * 60_000;
  for (let minutes = openHour * 60; minutes < closeHour * 60; minutes += stepMinutes) {
    const d = new Date(dayStartMs);
    d.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
    if (d.getTime() < earliest) continue;
    slots.push({ startMs: d.getTime(), label: `${pad(d.getHours())}:${pad(d.getMinutes())}` });
  }
  return slots;
}

/** First day (from `days`) that still has a free slot. */
export function firstDayWithSlots(days: BookingDay[], nowMs: number): BookingDay | undefined {
  return days.find((d) => buildTimeSlots(d.startMs, nowMs).length > 0);
}

export function makeBookingSchema(category: PartnerCategory, messages: { slot: string; address: string; tooLong: string }) {
  const needsAddress = requiresAddress(category);
  return z.object({
    scheduledAtMs: z.number({ error: messages.slot }).int().positive({ error: messages.slot }),
    address: needsAddress
      ? z.string().trim().min(5, { error: messages.address }).max(200, { error: messages.tooLong })
      : z.string().trim().max(200, { error: messages.tooLong }),
    notes: z.string().trim().max(500, { error: messages.tooLong }),
  });
}

export type BookingFormValues = z.infer<ReturnType<typeof makeBookingSchema>>;
