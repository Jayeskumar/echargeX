import { buildBookingDays, buildTimeSlots, firstDayWithSlots, makeBookingSchema, requiresAddress } from './bookingLogic';

const msgs = { slot: 'slot', address: 'address', tooLong: 'long' };

describe('booking logic', () => {
  const now = new Date(2026, 11, 25, 10, 15).getTime();

  it('builds the next 7 days starting today', () => {
    const days = buildBookingDays(now);
    expect(days).toHaveLength(7);
    expect(days[0]!.isToday).toBe(true);
    expect(days[0]!.key).toBe('2026-12-25');
    expect(days[6]!.key).toBe('2026-12-31');
  });

  it('skips slots inside the lead time and outside opening hours', () => {
    const [today, tomorrow] = buildBookingDays(now);
    const todaySlots = buildTimeSlots(today!.startMs, now).map((s) => s.label);
    expect(todaySlots[0]).toBe('12:00');
    expect(todaySlots.at(-1)).toBe('19:00');
    expect(buildTimeSlots(tomorrow!.startMs, now)).toHaveLength(12);
  });

  it('rolls over to tomorrow late in the evening', () => {
    const late = new Date(2026, 11, 25, 21, 0).getTime();
    expect(firstDayWithSlots(buildBookingDays(late), late)!.key).toBe('2026-12-26');
  });

  it('requires an address only for on-site categories', () => {
    expect(requiresAddress('ROADSIDE_ASSISTANCE')).toBe(true);
    expect(requiresAddress('EV_RENTAL')).toBe(false);
    const onSite = makeBookingSchema('ROADSIDE_ASSISTANCE', msgs);
    expect(onSite.safeParse({ scheduledAtMs: now, address: '', notes: '' }).success).toBe(false);
    expect(onSite.safeParse({ scheduledAtMs: now, address: '12 MG Road', notes: '' }).success).toBe(true);
    const rental = makeBookingSchema('EV_RENTAL', msgs);
    expect(rental.safeParse({ scheduledAtMs: now, address: '', notes: '' }).success).toBe(true);
    expect(rental.safeParse({ scheduledAtMs: 0, address: '', notes: '' }).success).toBe(false);
  });
});
