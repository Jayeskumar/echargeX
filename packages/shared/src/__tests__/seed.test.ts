/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CONNECTOR_META } from '../constants';
import { CONNECTOR_STATUSES, CONNECTOR_TYPES } from '../domain';
import { haversineKm, isValidGeoPoint } from '../geo';
import {
  createSeedDataset,
  DEMO_PASSWORD,
  generateNearbyDataset,
  generateStationsAround,
  GSTIN_PATTERN,
  gstinCheckChar,
  ratingFromReviews,
} from '../seed';

const NOW = new Date('2026-12-21T06:00:00.000Z');
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('createSeedDataset', () => {
  const data = createSeedDataset({ seed: 42, now: NOW });

  it('is deterministic for the same seed and now', () => {
    assert.deepEqual(createSeedDataset({ seed: 42, now: NOW }), data);
  });

  it('differs for a different seed', () => {
    const other = createSeedDataset({ seed: 7, now: NOW });
    assert.notEqual(other.stations[0]!.id, data.stations[0]!.id);
  });

  it('has the expected shape and size', () => {
    const charging = data.vendors.filter((v) => v.categories?.includes('CHARGING_NETWORK'));
    assert.equal(charging.length, 10);
    assert.equal(data.vendors.length, 22);
    assert.ok(data.stations.length >= 110 && data.stations.length <= 150, `stations=${data.stations.length}`);
    assert.ok(data.reviews.length > data.stations.length);
    // One pending charging network (Ohmlet) + one pending partner brand (ZipKey).
    assert.equal(data.vendors.filter((v) => v.status === 'PENDING').length, 2);
  });

  it('keeps referential integrity and unique ids', () => {
    const vendorIds = new Set(data.vendors.map((v) => v.id));
    const stationIds = new Set(data.stations.map((s) => s.id));
    assert.equal(stationIds.size, data.stations.length);
    assert.equal(new Set(data.reviews.map((r) => r.id)).size, data.reviews.length);
    const connectorIds = new Set<string>();
    const evseIds = new Set<string>();
    for (const s of data.stations) {
      assert.ok(vendorIds.has(s.vendorId), `station ${s.name} has unknown vendor`);
      assert.equal(s.vendorName, data.vendors.find((v) => v.id === s.vendorId)!.name);
      assert.ok(UUID_RE.test(s.id));
      assert.ok(s.connectors.length >= 1 && s.connectors.length <= 8);
      for (const c of s.connectors) {
        assert.equal(c.stationId, s.id);
        assert.ok(!connectorIds.has(c.id));
        connectorIds.add(c.id);
        assert.ok(!evseIds.has(c.evseId), `duplicate evseId ${c.evseId}`);
        evseIds.add(c.evseId);
        assert.match(c.evseId, /^IN\*[A-Z]{3}\*E\d+\*\d+$/);
        assert.ok(CONNECTOR_TYPES.includes(c.type));
        assert.ok(CONNECTOR_STATUSES.includes(c.status));
        assert.ok(CONNECTOR_META[c.type].powerTypes.includes(c.powerType), `${c.type} ${c.powerType}`);
        assert.ok(c.maxPowerKw > 0);
        assert.ok(c.tariff.pricePerKwh >= 0 && c.tariff.currency === 'INR');
      }
    }
    for (const r of data.reviews) assert.ok(stationIds.has(r.stationId));
    for (const u of data.users) if (u.vendorId) assert.ok(vendorIds.has(u.vendorId));
  });

  it('has valid coordinates inside India', () => {
    for (const s of data.stations) {
      assert.ok(isValidGeoPoint(s.location));
      assert.ok(s.location.lat > 8 && s.location.lat < 30 && s.location.lng > 72 && s.location.lng < 81, s.name);
      assert.match(s.address.postalCode, /^\d{6}$/);
    }
  });

  it('keeps station and vendor ratings consistent with reviews', () => {
    for (const s of data.stations) {
      assert.deepEqual(s.rating, ratingFromReviews(data.reviews.filter((r) => r.stationId === s.id)));
    }
    for (const v of data.vendors.filter((x) => x.categories?.includes('CHARGING_NETWORK'))) {
      const published = data.stations.filter((s) => s.vendorId === v.id && s.isPublished);
      assert.equal(v.stationCount, published.length);
      const ids = new Set(published.map((s) => s.id));
      assert.deepEqual(v.rating, ratingFromReviews(data.reviews.filter((r) => ids.has(r.stationId))));
    }
  });

  it('pending vendor has no published stations; tax ids are well-formed GSTINs', () => {
    const pending = data.vendors.find((v) => v.status === 'PENDING')!;
    assert.equal(data.stations.filter((s) => s.vendorId === pending.id && s.isPublished).length, 0);
    for (const v of data.vendors) {
      assert.match(v.taxId, GSTIN_PATTERN);
      assert.equal(v.taxId.charAt(14), gstinCheckChar(v.taxId.slice(0, 14)));
      assert.ok(v.supportEmail.endsWith('.example'));
    }
  });

  it('includes the demo accounts', () => {
    const emails = data.users.map((u) => u.email).sort();
    assert.deepEqual(emails, [
      'admin@echargex.demo',
      'driver@echargex.demo',
      'pending.vendor@echargex.demo',
      'service.partner@echargex.demo',
      'vendor@echargex.demo',
    ]);
    assert.ok(data.users.every((u) => u.password === DEMO_PASSWORD));
    const driver = data.users.find((u) => u.role === 'DRIVER')!;
    assert.equal(driver.vehicles.filter((v) => v.isPrimary).length, 1);
    const vendorAdmin = data.users.find((u) => u.email === 'vendor@echargex.demo')!;
    assert.equal(vendorAdmin.vendorId, data.vendors[0]!.id);
  });

  it('has a realistic status mix', () => {
    const all = data.stations.flatMap((s) => s.connectors);
    const share = (st: string) => all.filter((c) => c.status === st).length / all.length;
    assert.ok(share('AVAILABLE') > 0.45 && share('AVAILABLE') < 0.75);
    assert.ok(data.stations.some((s) => s.connectors.every((c) => c.status === 'OUT_OF_SERVICE')));
    assert.ok(data.stations.filter((s) => s.connectors.every((c) => c.tariff.pricePerKwh === 0)).length >= 2);
  });
});

describe('generateStationsAround', () => {
  const { vendors } = createSeedDataset({ seed: 42, now: NOW });
  const centers = [
    { lat: 12.9716, lng: 77.5946 },
    { lat: 51.5072, lng: -0.1276 },
    { lat: 37.7749, lng: -122.4194 },
    { lat: -33.8688, lng: 151.2093 },
  ];

  it('is deterministic and within 1–15 km', () => {
    for (const center of centers) {
      const a = generateStationsAround(center, 24, 99, vendors, NOW);
      const b = generateStationsAround(center, 24, 99, vendors, NOW);
      assert.deepEqual(a, b);
      assert.equal(a.length, 24);
      for (const s of a) {
        const d = haversineKm(center, s.location);
        assert.ok(d >= 0.99 && d <= 15.01, `distance ${d}`);
        assert.ok(isValidGeoPoint(s.location));
        assert.ok(s.isPublished);
        const vendor = vendors.find((v) => v.id === s.vendorId)!;
        assert.equal(vendor.status, 'APPROVED');
      }
    }
  });

  it('produces reviews consistent with ratings and unique ids', () => {
    const { stations, reviews } = generateNearbyDataset(centers[0]!, 24, 5, vendors, NOW);
    assert.equal(new Set(stations.map((s) => s.id)).size, 24);
    assert.equal(new Set(stations.flatMap((s) => s.connectors.map((c) => c.evseId))).size, stations.flatMap((s) => s.connectors).length);
    for (const s of stations) assert.deepEqual(s.rating, ratingFromReviews(reviews.filter((r) => r.stationId === s.id)));
  });

  it('picks a local currency outside India', () => {
    const [london] = generateStationsAround(centers[1]!, 1, 3, vendors, NOW);
    assert.equal(london!.connectors[0]!.tariff.currency, 'GBP');
  });

  it('returns nothing without vendors', () => {
    assert.deepEqual(generateStationsAround(centers[0]!, 5, 1, [], NOW), []);
  });
});
