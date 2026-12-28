/**
 * Persistent in-device database for the demo backend.
 *
 * - Each collection is stored under its own AsyncStorage key ("ecx.mockdb.v<schema>.<collection>")
 *   so a write only rewrites what changed.
 * - Loaded lazily into memory once; writes are write-through with a short debounce.
 * - A schema bump (MOCK_DB_SCHEMA_VERSION) discards old data and re-seeds. Auth sessions of users
 *   that still exist after re-seeding are carried over, so an app upgrade doesn't sign anyone out.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createSeedDataset,
  hashString,
  ISSUE_CATEGORIES,
  mulberry32,
  stableId,
  type ApiKey,
  type ChargingSession,
  type LedgerEntry,
  type PartnerService,
  type PayoutAccount,
  type ServiceReview,
  type SeedWalletTransaction,
  type ServiceBooking,
  type Wallet,
  type IssueReport,
  type IssueStatus,
  type Review,
  type Station,
  type User,
  type Vendor,
} from '@echargex/shared';

import { hashPassword, sha256Hex } from './crypto';

export const MOCK_DB_PREFIX = 'ecx.mockdb.';
/**
 * v2: super-app commerce collections (services, wallets, charging sessions, bookings, ledger).
 * v3: service reviews, payout accounts, booking timelines, synthetic driver count.
 */
export const MOCK_DB_SCHEMA_VERSION = 3;

export interface MockUserRecord extends User {
  passwordHash: string;
  passwordSalt: string;
}

export interface SessionRecord {
  accessToken: string;
  refreshToken: string;
  userId: string;
  accessExpiresAt: number;
  refreshExpiresAt: number;
  createdAt: number;
}

export interface ApiKeyRecord extends ApiKey {
  secretHash: string;
}

export interface MockMeta {
  schemaVersion: number;
  seed: number;
  seededAt: string;
  /** Grid cells ("lat,lng" rounded to 0.1°) for which nearby stations were generated. */
  generatedCells: string[];
  /**
   * Seeded drivers that are not on-device accounts (synthetic customers and station reviewers).
   * apps/api seeds them as DRIVER users, so admin stats add them to the driver count.
   */
  syntheticDriverCount: number;
}

export interface MockDbData {
  meta: MockMeta;
  vendors: Vendor[];
  stations: Station[];
  reviews: Review[];
  users: MockUserRecord[];
  /** userId → station ids (most recent first). */
  favorites: Record<string, string[]>;
  issues: IssueReport[];
  apiKeys: ApiKeyRecord[];
  /** Auth sessions (tokens). Charging sessions live in `chargingSessions`. */
  sessions: SessionRecord[];
  // --- Super app (commerce) ---
  services: PartnerService[];
  wallets: Wallet[];
  /** Newest first; `userId` = wallet owner. */
  walletTransactions: SeedWalletTransaction[];
  chargingSessions: ChargingSession[];
  bookings: ServiceBooking[];
  /** Partner ledger (newest first). Payouts are derived from it (see buildPayouts). */
  ledger: LedgerEntry[];
  /** Reviews of completed service bookings (newest first); also embedded as `booking.review`. */
  serviceReviews: ServiceReview[];
  /** At most one per vendor. Masked only: full account numbers / UPI ids are never stored. */
  payoutAccounts: PayoutAccount[];
}

export type Collection = keyof MockDbData;
const COLLECTIONS: Collection[] = [
  'meta',
  'vendors',
  'stations',
  'reviews',
  'users',
  'favorites',
  'issues',
  'apiKeys',
  'sessions',
  'services',
  'wallets',
  'walletTransactions',
  'chargingSessions',
  'bookings',
  'ledger',
  'serviceReviews',
  'payoutAccounts',
];

/** Subset of the AsyncStorage API the store needs (injectable for tests). */
export interface KeyValueStorage {
  multiGet(keys: readonly string[]): Promise<readonly (readonly [string, string | null])[]>;
  multiSet(pairs: [string, string][]): Promise<void>;
  multiRemove(keys: readonly string[]): Promise<void>;
  getAllKeys(): Promise<readonly string[]>;
}

export const storageKey = (collection: Collection, version = MOCK_DB_SCHEMA_VERSION): string =>
  `${MOCK_DB_PREFIX}v${version}.${collection}`;

const DAY_MS = 86_400_000;

const ISSUE_TEXT: Record<string, string> = {
  CONNECTOR_BROKEN: 'The CCS2 gun latch is broken, it does not lock into the car.',
  STATION_OFFLINE: 'Screen is blank and the charger does not respond to the app.',
  WRONG_LOCATION: 'Pin is about 200 m off — the bays are behind the building, near gate 2.',
  WRONG_PRICE: 'Price at the charger is higher than what is shown in the app.',
  ACCESS_BLOCKED: 'Petrol cars parked in both EV bays for over an hour.',
  PAYMENT_PROBLEM: 'UPI payment debited but the session never started.',
  OTHER: 'Bay lighting is not working, very dark at night.',
};

function seedIssues(seed: number, stations: Station[], reviews: Review[], nowMs: number): IssueReport[] {
  const rand = mulberry32(hashString(`${seed}:issues`));
  const reporters = Array.from(new Set(reviews.map((r) => r.userId)));
  const statuses: IssueStatus[] = ['OPEN', 'OPEN', 'OPEN', 'ACKNOWLEDGED', 'ACKNOWLEDGED', 'RESOLVED'];
  const published = stations.filter((s) => s.isPublished);
  // Every vendor gets a few issues; the first vendor (demo vendor account) gets a fuller inbox.
  const byVendor = new Map<string, Station[]>();
  for (const s of published) byVendor.set(s.vendorId, [...(byVendor.get(s.vendorId) ?? []), s]);
  const issues: IssueReport[] = [];
  let n = 0;
  [...byVendor.values()].forEach((list, vendorIndex) => {
    const count = vendorIndex === 0 ? 7 : 2;
    for (let i = 0; i < count; i++) {
      const station = list[Math.floor(rand() * list.length)]!;
      const category = ISSUE_CATEGORIES[Math.floor(rand() * ISSUE_CATEGORIES.length)]!;
      const connector = category === 'CONNECTOR_BROKEN' || category === 'STATION_OFFLINE' ? station.connectors[0] : undefined;
      const issue: IssueReport = {
        id: stableId(seed, 'issue', String(n++)),
        stationId: station.id,
        userId: reporters[Math.floor(rand() * reporters.length)] ?? stableId(seed, 'reviewer', 'anonymous'),
        category,
        description: ISSUE_TEXT[category],
        status: statuses[(i + vendorIndex) % statuses.length]!,
        createdAt: new Date(nowMs - Math.floor(rand() * 20 * DAY_MS) - 3_600_000).toISOString(),
      };
      if (connector) issue.connectorId = connector.id;
      issues.push(issue);
    }
  });
  return issues.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Builds a fresh database from the shared seed dataset. */
export function buildSeedDb(seed: number, now: Date): MockDbData {
  const data = createSeedDataset({ seed, now });
  const nowMs = now.getTime();
  const users: MockUserRecord[] = data.users.map(({ password, ...user }) => {
    const passwordSalt = sha256Hex(`${seed}:salt:${user.email}`).slice(0, 16);
    return { ...user, passwordSalt, passwordHash: hashPassword(password, passwordSalt) };
  });
  const userIds = new Set(users.map((u) => u.id));
  const driver = users.find((u) => u.role === 'DRIVER');
  const favorites: Record<string, string[]> = {};
  if (driver) {
    // A few favourites so the Favourites tab isn't empty on first sign-in.
    favorites[driver.id] = data.stations
      .filter((s) => s.isPublished && s.address.city === 'Bengaluru')
      .slice(0, 3)
      .map((s) => s.id);
  }
  const firstVendor = data.vendors[0];
  const apiKeys: ApiKeyRecord[] = firstVendor
    ? [
        {
          id: stableId(seed, 'api-key', 'csms'),
          vendorId: firstVendor.id,
          label: 'Production CSMS',
          prefix: 'ecx_live_3f9a',
          scopes: ['stations:read', 'status:write'],
          createdAt: new Date(nowMs - 120 * DAY_MS).toISOString(),
          lastUsedAt: new Date(nowMs - 2 * 3_600_000).toISOString(),
          secretHash: sha256Hex(`${seed}:demo-key-secret`),
        },
      ]
    : [];
  const syntheticDriverIds = new Set([...data.customers.map((c) => c.id), ...data.reviews.map((r) => r.userId)].filter((id) => !userIds.has(id)));
  return {
    meta: {
      schemaVersion: MOCK_DB_SCHEMA_VERSION,
      seed,
      seededAt: now.toISOString(),
      generatedCells: [],
      syntheticDriverCount: syntheticDriverIds.size,
    },
    vendors: data.vendors,
    stations: data.stations,
    reviews: data.reviews,
    users,
    favorites,
    issues: seedIssues(seed, data.stations, data.reviews, nowMs),
    apiKeys,
    sessions: [],
    // Commerce: only on-device users' wallets/sessions are kept (synthetic customers' history lives on
    // in bookings + ledger, which partner and admin screens aggregate).
    services: data.services,
    wallets: data.wallets.filter((w) => userIds.has(w.userId)),
    walletTransactions: data.walletTransactions.filter((t) => userIds.has(t.userId)),
    chargingSessions: data.sessions.filter((x) => userIds.has(x.userId)),
    bookings: data.bookings,
    ledger: data.ledger,
    serviceReviews: data.serviceReviews,
    payoutAccounts: data.payoutAccounts,
  };
}

const isSessionRecord = (v: unknown): v is SessionRecord => {
  if (!v || typeof v !== 'object') return false;
  const r = v as Record<string, unknown>;
  return (
    typeof r.accessToken === 'string' &&
    typeof r.refreshToken === 'string' &&
    typeof r.userId === 'string' &&
    typeof r.accessExpiresAt === 'number' &&
    typeof r.refreshExpiresAt === 'number' &&
    typeof r.createdAt === 'number'
  );
};

export interface MockStoreOptions {
  storage?: KeyValueStorage;
  seed?: number;
  now?: () => Date;
  /** Debounce for write-through persistence (ms). */
  debounceMs?: number;
  onError?: (message: string, error: unknown) => void;
}

export class MockStore {
  private data: MockDbData | null = null;
  private loading: Promise<MockDbData> | null = null;
  private readonly dirty = new Set<Collection>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private writing: Promise<void> = Promise.resolve();
  private readonly storage: KeyValueStorage;
  private readonly seed: number;
  private readonly now: () => Date;
  private readonly debounceMs: number;
  private readonly onError: (message: string, error: unknown) => void;

  constructor(opts: MockStoreOptions = {}) {
    this.storage = opts.storage ?? AsyncStorage;
    this.seed = opts.seed ?? 42;
    this.now = opts.now ?? (() => new Date());
    this.debounceMs = opts.debounceMs ?? 250;
    this.onError = opts.onError ?? (() => undefined);
  }

  /** In-memory database (loaded from storage or seeded on first access). */
  get(): Promise<MockDbData> {
    if (this.data) return Promise.resolve(this.data);
    if (!this.loading) {
      this.loading = this.load().then(
        (db) => {
          this.data = db;
          this.loading = null;
          return db;
        },
        (e: unknown) => {
          this.loading = null;
          throw e;
        },
      );
    }
    return this.loading;
  }

  private async load(): Promise<MockDbData> {
    try {
      const keys = COLLECTIONS.map((c) => storageKey(c));
      const entries = await this.storage.multiGet(keys);
      const raw = new Map(entries.map(([k, v]) => [k, v]));
      const metaRaw = raw.get(storageKey('meta'));
      if (metaRaw) {
        const meta = JSON.parse(metaRaw) as MockMeta;
        if (meta.schemaVersion === MOCK_DB_SCHEMA_VERSION && meta.seed === this.seed) {
          const parsed: Partial<Record<Collection, unknown>> = { meta };
          for (const c of COLLECTIONS) {
            if (c === 'meta') continue;
            const value = raw.get(storageKey(c));
            if (value == null) throw new Error(`Missing collection ${c}`);
            parsed[c] = JSON.parse(value);
          }
          return parsed as MockDbData;
        }
      }
    } catch (e) {
      this.onError('Demo database unreadable — re-seeding', e);
    }
    const legacySessions = await this.readLegacySessions();
    await this.removeStaleVersions();
    const db = buildSeedDb(this.seed, this.now());
    if (legacySessions.length) {
      // Upgraded from an older schema: seeded user ids are stable, so keep those users signed in.
      const userIds = new Set(db.users.map((u) => u.id));
      const t = this.now().getTime();
      db.sessions = legacySessions.filter((s) => userIds.has(s.userId) && s.refreshExpiresAt > t);
    }
    this.data = db;
    COLLECTIONS.forEach((c) => this.dirty.add(c));
    await this.flush();
    return db;
  }

  /** Auth sessions stored by an older schema version with the same seed (newest version first). */
  private async readLegacySessions(): Promise<SessionRecord[]> {
    try {
      const all = await this.storage.getAllKeys();
      const prefix = `${MOCK_DB_PREFIX}v`;
      const versions = all
        .filter((k) => k.startsWith(prefix) && k.endsWith('.meta'))
        .map((k) => Number(k.slice(prefix.length, -'.meta'.length)))
        .filter((v) => Number.isInteger(v) && v < MOCK_DB_SCHEMA_VERSION)
        .sort((a, b) => b - a);
      for (const version of versions) {
        const entries = new Map(await this.storage.multiGet([storageKey('meta', version), storageKey('sessions', version)]));
        const metaRaw = entries.get(storageKey('meta', version));
        const sessionsRaw = entries.get(storageKey('sessions', version));
        if (!metaRaw || !sessionsRaw) continue;
        const meta = JSON.parse(metaRaw) as Partial<MockMeta>;
        if (meta.seed !== this.seed) continue;
        const sessions: unknown = JSON.parse(sessionsRaw);
        return Array.isArray(sessions) ? sessions.filter(isSessionRecord) : [];
      }
    } catch (e) {
      this.onError('Could not read sessions from older demo data', e);
    }
    return [];
  }

  private async removeStaleVersions(): Promise<void> {
    try {
      const all = await this.storage.getAllKeys();
      const current = `${MOCK_DB_PREFIX}v${MOCK_DB_SCHEMA_VERSION}.`;
      const stale = all.filter((k) => k.startsWith(MOCK_DB_PREFIX) && !k.startsWith(current));
      if (stale.length) await this.storage.multiRemove(stale);
    } catch (e) {
      this.onError('Failed to remove stale demo data', e);
    }
  }

  /** Marks collections as changed and schedules a debounced write. */
  markDirty(...collections: Collection[]): void {
    collections.forEach((c) => this.dirty.add(c));
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.flush();
    }, this.debounceMs);
  }

  /** Writes all pending changes now. */
  async flush(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const db = this.data;
    if (!db || this.dirty.size === 0) return this.writing;
    const pairs: [string, string][] = [...this.dirty].map((c) => [storageKey(c), JSON.stringify(db[c])]);
    this.dirty.clear();
    this.writing = this.writing
      .then(() => this.storage.multiSet(pairs))
      .catch((e: unknown) => this.onError('Persisting demo data failed', e));
    return this.writing;
  }

  /** Wipes and re-seeds. Sessions of users that still exist after re-seeding are kept (stay signed in). */
  async reset(): Promise<MockDbData> {
    const previous = this.data ?? (await this.get());
    const fresh = buildSeedDb(this.seed, this.now());
    const userIds = new Set(fresh.users.map((u) => u.id));
    fresh.sessions = previous.sessions.filter((s) => userIds.has(s.userId));
    this.data = fresh;
    await this.storage.multiRemove(COLLECTIONS.map((c) => storageKey(c)));
    COLLECTIONS.forEach((c) => this.dirty.add(c));
    await this.flush();
    return fresh;
  }

  /** Drops the in-memory copy (next access reloads from storage). Test helper. */
  async unload(): Promise<void> {
    await this.flush();
    this.data = null;
  }
}

