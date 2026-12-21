# eChargeX — Data Model

> The **contract** is `packages/shared/src/domain.ts` (TypeScript, zero dependencies). The **storage** model is the
> Drizzle schema in `apps/api/src/database/schema.ts` (PostgreSQL + PostGIS). This document shows both, how they
> map, the invariants the database enforces, and the mapping to **OCPI 2.2.1**.

## 1. Conventions

| Topic | Contract (`domain.ts`) | Storage (PostgreSQL) |
|---|---|---|
| Ids | `UUID` strings | `uuid` PK, `gen_random_uuid()` default |
| Time | ISO-8601 UTC strings | `timestamptz` |
| Money | Decimal number in currency **major** unit (e.g. `18.5` INR) | `numeric(12,4)`; currency `char(3)` ISO 4217 per connector |
| Coordinates | `GeoPoint { lat, lng }` WGS84 | `lat`, `lng` `double precision` + generated `geog geography(Point,4326)` |
| Enums | `as const` arrays + string-literal unions | `pgEnum`s generated **from the same arrays** (lock-step) |
| Text search | — | `pg_trgm` GIN indexes on station name/city and vendor name |
| Emails | `string` | `citext` (case-insensitive unique) |
| Soft delete | — | `users.deleted_at`; stations/vendors use status/publish flags + audit |

## 2. Entity-relationship diagram

```mermaid
erDiagram
  VENDORS ||--o{ STATIONS : operates
  VENDORS ||--o{ API_KEYS : issues
  USERS }o--o| VENDORS : "admin of"
  STATIONS ||--o{ CONNECTORS : has
  CONNECTORS ||--o{ CONNECTOR_STATUS_EVENTS : logs
  STATIONS ||--o{ REVIEWS : receives
  USERS ||--o{ REVIEWS : writes
  USERS ||--o{ FAVORITES : saves
  STATIONS ||--o{ FAVORITES : "saved in"
  USERS ||--o{ VEHICLES : owns
  STATIONS ||--o{ ISSUES : "reported at"
  ISSUES }o--o| CONNECTORS : concerns
  USERS ||--o{ ISSUES : files
  USERS ||--o{ REFRESH_TOKENS : holds
  USERS ||--o{ PASSWORD_RESET_TOKENS : requests
  API_KEYS }o--o| USERS : "created by"

  VENDORS {
    uuid id PK
    text name "brand shown to drivers"
    text legal_name
    text tax_id UK "GSTIN in India"
    text website
    text support_email
    text support_phone
    text brand_color
    text logo_url
    jsonb address "PostalAddress"
    vendor_status status "PENDING APPROVED REJECTED SUSPENDED"
    text status_reason
    text ocpi_party_id UK "e.g. IN*ECX"
    real rating_avg
    int rating_count
    text accepted_terms_version
    timestamptz approved_at
    timestamptz created_at
    timestamptz updated_at
  }
  USERS {
    uuid id PK
    citext email UK
    text password_hash "Argon2id"
    text name
    text phone
    user_role role "DRIVER VENDOR_ADMIN PLATFORM_ADMIN"
    uuid vendor_id FK "set for VENDOR_ADMIN"
    text avatar_url
    timestamptz last_login_at
    timestamptz deleted_at
  }
  STATIONS {
    uuid id PK
    uuid vendor_id FK
    text name
    text description
    text address_line1
    text city
    text state
    text postal_code
    char country "ISO 3166-1 alpha-2"
    float lat
    float lng
    geography geog "generated, GiST"
    text time_zone "IANA, default Asia/Kolkata"
    jsonb opening_hours "OpeningHours"
    amenity_array amenities "GIN"
    access_type access_type
    bool parking_fee
    text parking_notes
    text phone
    text_array photos
    real rating_avg
    int rating_count
    bool is_published
    bool is_verified
  }
  CONNECTORS {
    uuid id PK
    uuid station_id FK
    text evse_id UK "IN*ECX*E1001*1"
    connector_type type
    power_type power_type
    real max_power_kw "0 < kW <= 1000"
    connector_status status
    char currency "ISO 4217"
    numeric price_per_kwh ">= 0"
    numeric price_per_minute
    numeric session_fee
    numeric idle_fee_per_minute
    smallint position
    timestamptz last_status_at
  }
  CONNECTOR_STATUS_EVENTS {
    uuid id PK
    uuid connector_id FK
    connector_status status
    status_source source "VENDOR_PORTAL INTEGRATION SEED SYSTEM"
    timestamptz occurred_at
  }
  REVIEWS {
    uuid id PK
    uuid station_id FK
    uuid user_id FK
    smallint rating "1..5"
    text comment
    connector_type connector_type
    bool charged_successfully
    text vendor_reply_message
    timestamptz vendor_reply_at
  }
  FAVORITES {
    uuid user_id PK
    uuid station_id PK
    timestamptz created_at
  }
  VEHICLES {
    uuid id PK
    uuid user_id FK
    text make
    text model
    text nickname
    real battery_kwh
    connector_type_array connector_types
    bool is_primary "max one per user"
  }
  ISSUES {
    uuid id PK
    uuid station_id FK
    uuid connector_id FK
    uuid user_id FK
    issue_category category
    text description
    issue_status status "OPEN ACKNOWLEDGED RESOLVED"
    timestamptz resolved_at
  }
  API_KEYS {
    uuid id PK
    uuid vendor_id FK
    text label
    text prefix "shown in UI"
    text key_hash UK "secret never stored"
    scope_array scopes
    uuid created_by_id FK
    timestamptz last_used_at
    timestamptz revoked_at
  }
  REFRESH_TOKENS {
    uuid id PK
    uuid user_id FK
    uuid family_id "rotation family"
    text token_hash
    timestamptz expires_at
    timestamptz revoked_at
    uuid replaced_by_id
  }
  PASSWORD_RESET_TOKENS {
    uuid id PK
    uuid user_id FK
    text token_hash UK
    timestamptz expires_at
    timestamptz used_at
  }
  AUDIT_LOG {
    uuid id PK
    actor_type actor_type "USER API_KEY SYSTEM"
    uuid actor_id
    text action
    text entity_type
    text entity_id
    jsonb metadata
    text ip
    text request_id
    timestamptz created_at
  }
```

## 3. Contract ↔ storage mapping

| Domain type / field | Storage | Notes |
|---|---|---|
| `Station.address: PostalAddress` | `address_line1/2`, `city`, `state`, `postal_code`, `country` | Flattened for indexing/search |
| `Station.location: GeoPoint` | `lat`, `lng` → generated `geog` | Only `lat/lng` are written; `geog` is derived |
| `Station.vendorName` | join `vendors.name` | Denormalised in the contract for list rendering |
| `Station.openingHours` | `opening_hours jsonb` | Evaluated in SQL by `ecx_is_open(hours, time_zone, at)` |
| `Station.amenities`, `photos` | `amenity[]`, `text[]` | GIN index on amenities |
| `Station.rating: RatingSummary` | `rating_avg`, `rating_count` | Maintained on review write/moderation |
| `Station.connectors` | `connectors` rows ordered by `position` | Replaced as a set on station update (ids preserved when supplied) |
| `Connector.tariff: Tariff` | `currency`, `price_per_kwh`, `price_per_minute`, `session_fee`, `idle_fee_per_minute` | `numeric(12,4)` → JS `number` at the mapper |
| `Connector.lastStatusAt` | `last_status_at` | Every change also appends `connector_status_events` |
| `Review.userName` | join `users.name` | Display name only; email never exposed |
| `Review.vendorReply` | `vendor_reply_message`, `vendor_reply_at` | One reply per review |
| `Vendor.address` | `address jsonb` | Not searched by component |
| `Vendor.stationCount` | `count(stations)` | Computed |
| `User.vehicles` | `vehicles` rows | Loaded with `/me` |
| Favourites (no domain type; ids / `StationSearchResult[]`) | `favorites (user_id, station_id)` composite PK | |
| `ApiKey.prefix` / `CreatedApiKey.secret` | `prefix`, `key_hash` | Secret returned once at creation, never stored |
| `StationSearchResult.distanceKm` | `ST_Distance(geog, point)/1000` | Request-time |
| `…availability` | `summarizeAvailability(connectors)` | Same rule in API, mock and app |
| `…maxPowerKw`, `minPricePerKwh`, `currency` | Aggregates over connectors | Candidates for materialisation (scaling stage S1) |
| `…isOpenNow` | `ecx_is_open(...)` in the **station's** time zone | Mock/app use `isOpenAt` (device time zone) — identical for single-TZ India |
| *(persistence-only)* | `stations.time_zone`, `users.password_hash/last_login_at/deleted_at`, `vendors.accepted_terms_version/approved_at`, `connectors.position`, `api_keys.created_by_id`, `issues.resolved_at` | Not in the public contract |

## 4. Invariants enforced in the database

| Invariant | Mechanism |
|---|---|
| One account per email (case-insensitive) | `users_email_uq` on `citext` |
| One vendor per tax id; unique OCPI party id | `vendors_tax_id_uq`, `vendors_ocpi_party_id_uq` |
| EVSE ids are globally unique (stricter than the contract's "unique per vendor") | `connectors_evse_id_uq` |
| One review per driver per station | `reviews_user_station_uq` |
| Ratings 1–5; power 0 < kW ≤ 1000; price ≥ 0; valid lat/lng | `CHECK` constraints |
| At most one primary vehicle per user | Partial unique index `vehicles_one_primary_per_user_uq WHERE is_primary` |
| Refresh-token replay detection | `family_id` + `replaced_by_id` chain; reuse revokes the family |
| Cascades | Station delete cascades connectors/reviews/favourites/issues; user delete cascades personal rows; issues keep station history when a connector is removed (`SET NULL`) |

**Derived availability rule** (`packages/shared/src/availability.ts`): station is `AVAILABLE` if any connector is
available; else `BUSY` if any is occupied or reserved; else `OFFLINE` if **all** are out of service; else `UNKNOWN`.

## 5. Enumerations

| Enum | Values |
|---|---|
| `ConnectorType` | `CCS2`, `CCS1`, `CHADEMO`, `TYPE2`, `TYPE1`, `GBT_DC`, `NACS`, `BHARAT_AC001`, `BHARAT_DC001` |
| `PowerType` | `AC_1_PHASE`, `AC_3_PHASE`, `DC` |
| `ConnectorStatus` | `AVAILABLE`, `OCCUPIED`, `RESERVED`, `OUT_OF_SERVICE`, `UNKNOWN` |
| `StationAvailability` | `AVAILABLE`, `BUSY`, `OFFLINE`, `UNKNOWN` |
| `Amenity` | `RESTROOM`, `CAFE`, `RESTAURANT`, `WIFI`, `SHOPPING`, `LOUNGE`, `ATM`, `PHARMACY`, `HOTEL`, `PLAYGROUND`, `CAR_WASH`, `COVERED_PARKING`, `SECURITY_24X7`, `WHEELCHAIR_ACCESS` |
| `AccessType` | `PUBLIC`, `CUSTOMERS_ONLY`, `RESIDENTS_ONLY`, `FLEET_ONLY` |
| `VendorStatus` | `PENDING`, `APPROVED`, `REJECTED`, `SUSPENDED` |
| `UserRole` | `DRIVER`, `VENDOR_ADMIN`, `PLATFORM_ADMIN` |
| `IssueCategory` | `CONNECTOR_BROKEN`, `STATION_OFFLINE`, `WRONG_LOCATION`, `WRONG_PRICE`, `ACCESS_BLOCKED`, `PAYMENT_PROBLEM`, `OTHER` |
| `IssueStatus` | `OPEN`, `ACKNOWLEDGED`, `RESOLVED` |
| `ApiKeyScope` | `stations:read`, `stations:write`, `status:write` |
| `StationSort` | `DISTANCE`, `POWER`, `PRICE`, `RATING` |
| *(storage)* `status_source` | `VENDOR_PORTAL`, `INTEGRATION`, `SEED`, `SYSTEM` |
| *(storage)* `actor_type` | `USER`, `API_KEY`, `SYSTEM` |

## 6. OCPI 2.2.1 mapping

eChargeX plays the role closest to an **eMSP / navigation service** receiving CPO data. v1.0 does not expose OCPI
module endpoints; this mapping governs the v1.5 *Locations/Tariffs pull* and v2.0 roaming work so that no data
model rewrite is needed.

### 6.1 Object hierarchy

```mermaid
flowchart LR
  subgraph OCPI["OCPI 2.2.1"]
    P[CPO party<br/>country_code + party_id] --> L[Location]
    L --> E[EVSE<br/>uid, evse_id, status]
    E --> C[Connector<br/>id, standard, format, power_type]
    C -. tariff_ids .-> T[Tariff<br/>elements, price_components]
  end
  subgraph ECX["eChargeX"]
    V[Vendor<br/>ocpiPartyId] --> S[Station]
    S --> K[Connector<br/>evseId + status + tariff]
  end
  P === V
  L === S
  E === K
  C === K
  T === K
```

eChargeX **collapses EVSE and Connector** into one `Connector` that carries both the OCPI `evse_id` and the status.
This matches the common 1 EVSE : 1 connector case. For multi-connector EVSEs (e.g. a DC dispenser with CCS2 +
CHAdeMO guns that can't be used simultaneously) see gap G4.

### 6.2 Party ↔ Vendor

| OCPI | eChargeX | Rule |
|---|---|---|
| `country_code` + `party_id` | `Vendor.ocpiPartyId` (`"IN*ECX"`) | Split on `*` |
| `BusinessDetails.name` | `Vendor.name` | |
| `BusinessDetails.website` | `Vendor.website` | |
| `BusinessDetails.logo` (Image) | `Vendor.logoUrl` | |
| Credentials / roles | — | v2.0 (roaming) |

### 6.3 Location ↔ Station

| OCPI `Location` | eChargeX `Station` | Rule / note |
|---|---|---|
| `id` | `id` | OCPI id ≤ 36 chars — UUID fits |
| `publish` | `isPublished` (and vendor `APPROVED`) | |
| `publish_allowed_to` | `accessType` = `RESIDENTS_ONLY` / `FLEET_ONLY` | Lossy; such stations exported with `publish = false` |
| `name` | `name` | |
| `address` | `address.line1` + `line2` | |
| `city`, `postal_code`, `state` | `address.city`, `postalCode`, `state` | |
| `country` (ISO 3166-1 **alpha-3**) | `address.country` (**alpha-2**) | Convert `IN` ↔ `IND` |
| `coordinates {latitude, longitude}` (strings) | `location {lat, lng}` (numbers) | Format to ≤ 7 decimals |
| `parking_type` | `amenities ∋ COVERED_PARKING` | `PARKING_GARAGE` when covered, else `PARKING_LOT` (lossy) |
| `evses[]` | `connectors[]` | See § 6.4 |
| `directions[]` (DisplayText) | `parkingNotes` | `{ language: "en", text }` |
| `operator` / `owner` | `vendorName` / vendor | BusinessDetails |
| `facilities[]` | `amenities[]` | See § 6.7 |
| `time_zone` (required) | `stations.time_zone` (storage only today) | Gap G1 — expose in contract |
| `opening_times` | `openingHours` | See § 6.8 |
| `charging_when_closed` | — | Default `true` on export; ignored on import |
| `images[]` (Image) | `photos[]` | `category: LOCATION`, type from extension |
| `energy_mix` | — | Not modelled (roadmap: green-energy badge) |
| `last_updated` | `updatedAt` | |
| — | `description`, `phone`, `parkingFee`, `rating`, `isVerified` | eChargeX value-add; no OCPI field (phone not in BusinessDetails) |

### 6.4 EVSE + Connector ↔ Connector

| OCPI | eChargeX `Connector` | Rule / note |
|---|---|---|
| `EVSE.uid` | `id` | |
| `EVSE.evse_id` (eMI3 format) | `evseId` (`IN*ECX*E1001*1`) | Already eMI3-style |
| `EVSE.status` | `status` | See § 6.5 |
| `EVSE.capabilities[]` | — | Not modelled (e.g. `RESERVABLE`, `RFID_READER`) |
| `EVSE.parking_restrictions[]` | `Station.accessType` | `CUSTOMERS_ONLY` → `CUSTOMERS` |
| `EVSE.last_updated` | `lastStatusAt` | |
| `Connector.id` | `position` (1-based) | Unique within the EVSE |
| `Connector.standard` | `type` | See table below |
| `Connector.format` (`SOCKET` / `CABLE`) | — | Gap G2 |
| `Connector.power_type` | `powerType` | `AC_2_PHASE`, `AC_2_PHASE_SPLIT` → `AC_1_PHASE` on import (lossy) |
| `Connector.max_voltage`, `max_amperage` (required) | — | Gap G3; on export derive from `maxPowerKw` with conservative defaults |
| `Connector.max_electric_power` (W) | `maxPowerKw × 1000` | |
| `Connector.tariff_ids[]` | `tariff` (embedded) | Export one Tariff per distinct connector tariff, id = hash of values |

**Connector standard mapping**

| eChargeX `ConnectorType` | OCPI 2.2.1 `ConnectorType` | Note |
|---|---|---|
| `CCS2` | `IEC_62196_T2_COMBO` | |
| `CCS1` | `IEC_62196_T1_COMBO` | |
| `CHADEMO` | `CHADEMO` | |
| `TYPE2` | `IEC_62196_T2` | |
| `TYPE1` | `IEC_62196_T1` | |
| `GBT_DC` | `GBT_DC` | |
| `NACS` | `TESLA_S` | Closest value; OCPI 2.2.1 predates NACS/SAE J3400 standardisation |
| `BHARAT_AC001` | `IEC_60309_2_single_16` | Bharat AC-001 uses industrial IEC 60309 sockets (lossy) |
| `BHARAT_DC001` | `GBT_DC` | Bharat DC-001 uses the GB/T DC connector at low voltage (lossy) |

Lossy mappings carry the original eChargeX type in a vendor-extension field (e.g. `x_echargex_connector_type`) so
round-trips preserve meaning.

### 6.5 Status mapping

| OCPI `Status` | → eChargeX `ConnectorStatus` | eChargeX → OCPI |
|---|---|---|
| `AVAILABLE` | `AVAILABLE` | `AVAILABLE` ← `AVAILABLE` |
| `CHARGING` | `OCCUPIED` | `CHARGING` ← `OCCUPIED` |
| `BLOCKED` (bay physically blocked) | `OCCUPIED` | — |
| `RESERVED` | `RESERVED` | `RESERVED` ← `RESERVED` |
| `INOPERATIVE` | `OUT_OF_SERVICE` | — |
| `OUTOFORDER` | `OUT_OF_SERVICE` | `OUTOFORDER` ← `OUT_OF_SERVICE` |
| `PLANNED` | connector not imported / station unpublished | — |
| `REMOVED` | connector deleted | — |
| `UNKNOWN` | `UNKNOWN` | `UNKNOWN` ← `UNKNOWN` |

### 6.6 Tariff ↔ Tariff

| OCPI `PriceComponent.type` | eChargeX `Tariff` field | Rule |
|---|---|---|
| `ENERGY` (per kWh) | `pricePerKwh` | `step_size` 1 Wh |
| `TIME` (per **hour** of charging) | `pricePerMinute` | `price = pricePerMinute × 60` |
| `FLAT` | `sessionFee` | |
| `PARKING_TIME` (per **hour** not charging) | `idleFeePerMinute` | `price = idleFeePerMinute × 60`; OCPI restrictions can express grace periods (not modelled) |
| `Tariff.currency` | `currency` | ISO 4217 |
| `PriceComponent.vat` | — | OCPI prices are **excl. VAT** with a `vat` %; eChargeX displays tax-inclusive prices (PRD A3) → export needs the vendor's declared tax rate: `excl = incl ÷ (1 + vat/100)` (gap G5) |
| `TariffRestrictions` (time of day, weekday, kWh, power) | — | Time-of-day pricing not modelled (gap G6) |

### 6.7 Facilities ↔ Amenities

| eChargeX `Amenity` | OCPI `Facility` |
|---|---|
| `CAFE` | `CAFE` |
| `RESTAURANT` | `RESTAURANT` |
| `HOTEL` | `HOTEL` |
| `WIFI` | `WIFI` |
| `SHOPPING` | `MALL` (or `SUPERMARKET` on import) |
| `PLAYGROUND` | `RECREATION_AREA` (lossy) |
| `COVERED_PARKING` | via `parking_type` (§ 6.3) |
| `RESTROOM`, `LOUNGE`, `ATM`, `PHARMACY`, `CAR_WASH`, `SECURITY_24X7`, `WHEELCHAIR_ACCESS` | — (eChargeX-only; extension field) |
| — | Transit facilities (`BUS_STOP`, `METRO_STATION`, `AIRPORT`, …) ignored on import |

### 6.8 Opening hours

| OCPI `Hours` | eChargeX `OpeningHours` | Rule |
|---|---|---|
| `twentyfourseven` | `twentyFourSeven` | |
| `regular_hours[].weekday` (1 = Monday … 7 = Sunday) | `periods[].weekday` (0 = Sunday … 6 = Saturday) | `ocpi = w === 0 ? 7 : w`; `ecx = o === 7 ? 0 : o` |
| `period_begin` / `period_end` (`HH:MM`) | `open` / `close` (`HH:mm`, `close` may be `24:00`) | Overnight periods (close ≤ open) are split at midnight on export for receiver compatibility |
| `exceptional_openings` / `exceptional_closings` | — | Holidays not modelled (gap G7) |

## 7. Gaps and recommended additive contract changes

All changes must be **additive and backwards-compatible** (optional fields / new enum values with client fallback).

| # | Change | Why | Target |
|---|---|---|---|
| G1 | `Station.timeZone?: string` (IANA) — already stored as `stations.time_zone` | OCPI requires it; correct *open now* across time zones | v1.1 (before any non-IST market) |
| G2 | `Connector.format?: 'SOCKET' \| 'CABLE'` | Drivers must know whether to bring a cable (common for AC Type 2); OCPI field | v1.5 |
| G3 | `Connector.maxVoltage?`, `maxAmperage?` | Required by OCPI; useful for 2W/LEV compatibility | v1.5 |
| G4 | `Connector.evseUid?` (group connectors sharing one physical EVSE) | Prevents over-counting availability for multi-gun dispensers | v1.5 |
| G5 | `Tariff.taxIncluded?: boolean`, `taxRatePct?: number` | Correct OCPI export and multi-country price display | v1.5 |
| G6 | Time-of-day tariff elements | Many CPOs price peak/off-peak | v2.0 |
| G7 | `OpeningHours.exceptions?` | Holiday closures | v1.5 |
| G8 | New `ConnectorType` values for 2W/3W (e.g. `LECCS`) + `Station.vehicleCategories?` | Serve the 2W/3W majority of India's EV fleet (PRD R9) | v1.1 |
| G9 | `Review.status?: 'VISIBLE' \| 'REPORTED' \| 'HIDDEN'` + `review_reports` table | Store UGC policy (FR-42, FR-93) | v1.0 (Should) / v1.1 |
| G10 | `IssueReport.resolutionNote?`, `updatedAt` | Driver-facing issue tracking (FR-44) | v1.1 |
