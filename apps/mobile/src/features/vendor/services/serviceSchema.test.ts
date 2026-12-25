import { emptyService, makeServiceSchema, parseAmount, serviceToValues, toServiceInput } from './serviceSchema';

const schema = makeServiceSchema(['EV_SERVICE', 'ROADSIDE_ASSISTANCE']);
const valid = {
  category: 'EV_SERVICE' as const,
  title: 'Full EV health check',
  description: 'Battery diagnostics, brake & tyre inspection.',
  price: '1,499.50',
  duration: '60',
  serviceArea: 'Bengaluru',
  isPublished: true,
};
const paths = (r: ReturnType<typeof schema.safeParse>) => (r.success ? [] : r.error.issues.map((i) => i.path.join('.')).sort());

describe('service form schema', () => {
  it('parses rupee amounts', () => {
    expect(parseAmount('1,499.50')).toBe(1499.5);
    expect(parseAmount('₹ 999')).toBe(999);
    expect(parseAmount('12.345')).toBeNaN();
    expect(parseAmount('abc')).toBeNaN();
  });

  it('accepts a valid service and converts the price to minor units', () => {
    const r = schema.safeParse(valid);
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect(toServiceInput(r.data, { canPublish: true })).toEqual({
      category: 'EV_SERVICE',
      title: 'Full EV health check',
      description: 'Battery diagnostics, brake & tyre inspection.',
      priceMinor: 149_950,
      durationMinutes: 60,
      serviceArea: 'Bengaluru',
      location: undefined,
      photoUrl: undefined,
      isPublished: true,
    });
  });

  it('never publishes for unverified partners', () => {
    const r = schema.safeParse(valid);
    if (!r.success) throw new Error('expected valid');
    expect(toServiceInput(r.data, { canPublish: false }).isPublished).toBe(false);
  });

  it('limits categories to what the partner offers and validates price & duration', () => {
    expect(paths(schema.safeParse({ ...valid, category: 'EV_RENTAL' }))).toEqual(['category']);
    expect(paths(schema.safeParse({ ...valid, price: '0' }))).toEqual(['price']);
    expect(paths(schema.safeParse({ ...valid, price: '20,00,000' }))).toEqual(['price']);
    expect(paths(schema.safeParse({ ...valid, duration: '2' }))).toEqual(['duration']);
    expect(paths(schema.safeParse({ ...valid, duration: '' }))).toEqual([]);
    expect(paths(schema.safeParse({ ...valid, title: 'ab', serviceArea: '' })).sort()).toEqual(['serviceArea', 'title']);
  });

  it('round-trips an existing service', () => {
    const values = serviceToValues({
      id: 's1',
      vendorId: 'v1',
      vendorName: 'Volt',
      vendorBrandColor: '#00A366',
      category: 'ROADSIDE_ASSISTANCE',
      title: 'Mobile charging',
      description: 'We bring 10 kWh to you.',
      priceMinor: 99_900,
      currency: 'INR',
      serviceArea: 'Pune',
      rating: { average: 0, count: 0 },
      isPublished: false,
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    });
    expect(values).toMatchObject({ price: '999', duration: '', category: 'ROADSIDE_ASSISTANCE' });
    expect(emptyService(['EV_RENTAL']).category).toBe('EV_RENTAL');
  });
});
