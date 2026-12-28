# eChargeX CPO Integration Guide (API v1)

This guide is for **charging-point operators (CPOs)** and their CPMS vendors who want their stations
listed on eChargeX with **live connector availability**. It covers onboarding, authentication, the
station and status endpoints, error handling, limits, and how the model maps to **OCPI 2.2.1**.

* Base URL: `https://api.echargex.app/v1` (local: `http://localhost:3000/v1`)
* Machine-readable contract: [`openapi.json`](./openapi.json) · interactive docs: `<host>/docs`
* All payloads are JSON (`Content-Type: application/json`), timestamps ISO-8601 UTC, money in decimal
  major units with ISO-4217 currency codes, power in kW.

---

## 1. Onboarding

1. **Register your organisation** in the eChargeX app (Vendor sign-up) or via the API:

   ```bash
   curl -sX POST $API/auth/register-vendor -H 'Content-Type: application/json' -d '{
     "admin":   { "name": "Asha Menon", "email": "ops@zapline.example", "password": "Str0ngPassw0rd" },
     "company": { "name": "Zapline Charge", "legalName": "Zapline Charge Pvt Ltd", "taxId": "29ABCDE1234F1Z5",
                  "supportEmail": "support@zapline.example", "supportPhone": "+91 80 4000 1234",
                  "website": "https://zapline.example",
                  "address": { "line1": "12 Residency Road", "city": "Bengaluru", "state": "Karnataka",
                               "postalCode": "560025", "country": "IN" } },
     "acceptedTermsVersion": "2026-12-01"
   }'
   ```

   The response is an auth session plus your `vendor` (status **`PENDING`**, with an assigned OCPI-style
   party id such as `IN*ZPL`).
2. While **PENDING** you can complete your profile and prepare **unpublished draft** stations. Publishing
   stations and creating API keys answer `403 VENDOR_NOT_APPROVED` until a platform admin verifies you.
3. After **APPROVED**, publish stations and create an API key for your CPMS (section 2).
4. A **REJECTED** vendor can correct its profile (`PATCH /vendor/me`), which re-submits it as PENDING.
   A **SUSPENDED** vendor's stations disappear from driver search immediately, and its API keys are refused.

## 2. Authentication

| Caller | Mechanism | Header |
|---|---|---|
| Vendor staff (portal / app) | e-mail + password → JWT access token (15 min) + rotating refresh token | `Authorization: Bearer <accessToken>` |
| CPMS / backend integration | Vendor API key, scoped | `X-API-Key: ecx_live_…` |

Create a key (vendor admin, APPROVED vendor). The `secret` is shown **once** — store it in your secret
manager; eChargeX only keeps a SHA-256 hash and the 13-character prefix shown in listings.

```bash
TOKEN=$(curl -sX POST $API/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"ops@zapline.example","password":"Str0ngPassw0rd"}' | jq -r .tokens.accessToken)

curl -sX POST $API/vendor/api-keys -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"label":"CPMS production","scopes":["status:write","stations:read"]}'
# → { "id": "…", "label": "CPMS production", "prefix": "ecx_live_Ab3d", "scopes": [...], "secret": "ecx_live_Ab3d…" }
```

| Scope | Grants |
|---|---|
| `status:write` | `PUT /integrations/connectors/{evseId}/status`, `PUT /integrations/connectors/status` |
| `stations:read` | `GET /integrations/stations`, `GET /integrations/stations/{id}` |
| `stations:write` | `POST /integrations/stations`, `PUT /integrations/stations/{id}` |

Grant the minimum scopes per system; rotate by creating a new key, deploying it, then revoking the old
one (`DELETE /vendor/api-keys/{id}` — revocation is effective immediately and always allowed).

## 3. Stations

A station is a physical site (OCPI *Location*) with one or more connectors (OCPI *EVSE + Connector*;
eChargeX models one connector per EVSE). Create or replace stations from the portal or with
`stations:write`:

```bash
curl -sX POST $API/integrations/stations -H "X-API-Key: $KEY" -H 'Content-Type: application/json' -d '{
  "name": "Zapline Residency Road",
  "description": "Basement level B1, bays 14–17",
  "address": { "line1": "12 Residency Road", "city": "Bengaluru", "state": "Karnataka", "postalCode": "560025", "country": "IN" },
  "location": { "lat": 12.9725, "lng": 77.6011 },
  "openingHours": { "twentyFourSeven": false, "periods": [
      { "weekday": 1, "open": "06:00", "close": "23:00" }, { "weekday": 2, "open": "06:00", "close": "23:00" } ] },
  "amenities": ["CAFE", "RESTROOM", "WIFI"],
  "accessType": "PUBLIC",
  "parkingFee": true,
  "parkingNotes": "First hour free for charging customers",
  "phone": "+91 80 4000 1234",
  "photos": ["https://cdn.zapline.example/sites/rr-1.jpg"],
  "connectors": [
    { "evseId": "IN*ZPL*E1001*1", "type": "CCS2", "powerType": "DC", "maxPowerKw": 60,
      "tariff": { "currency": "INR", "pricePerKwh": 18, "sessionFee": 10 }, "status": "AVAILABLE" },
    { "type": "TYPE2", "powerType": "AC_3_PHASE", "maxPowerKw": 22,
      "tariff": { "currency": "INR", "pricePerKwh": 12, "idleFeePerMinute": 2 } }
  ],
  "isPublished": true
}'
```

* `evseId` is optional; when omitted eChargeX generates `<country>*<party>*E<8 hex>*<n>`. EVSE ids are
  globally unique (`409 CONFLICT` if taken); pattern `[A-Za-z0-9*._-]{3,48}`.
* `PUT /integrations/stations/{id}` is a **full replacement**: connectors with an `id` are updated, without
  `id` created, omitted ones deleted. The `status` of **existing** connectors is never changed by a station
  update (a stale form or catalogue sync must not overwrite live status); new connectors may set an initial
  status (default `AVAILABLE`).
* Opening hours are evaluated in the station's local time zone; `close` may be `24:00`, and a period whose
  `close` is earlier than `open` runs past midnight.
* Only **published** stations of **APPROVED** vendors are visible to drivers.

## 4. Live connector status

Push a status change whenever a connector changes state at the charger (OCPI `PUT` of an EVSE status).

```bash
# single EVSE — the id may be sent raw or URL-encoded (IN%2AZPL%2AE1001%2A1)
curl -sX PUT "$API/integrations/connectors/IN*ZPL*E1001*1/status" \
  -H "X-API-Key: $KEY" -H 'Content-Type: application/json' \
  -d '{"status":"OCCUPIED","observedAt":"2026-12-21T10:15:00Z"}'
# → 200 Connector { "id": "…", "evseId": "IN*ZPL*E1001*1", "status": "OCCUPIED", "lastStatusAt": "2026-12-21T10:15:00.000Z", … }

# batch — up to 500 EVSEs, applied in one transaction (ideal after a reconnect / periodic full sync)
curl -sX PUT $API/integrations/connectors/status -H "X-API-Key: $KEY" -H 'Content-Type: application/json' -d '{
  "updates": [
    { "evseId": "IN*ZPL*E1001*1", "status": "AVAILABLE", "observedAt": "2026-12-21T10:40:00Z" },
    { "evseId": "IN*ZPL*E1001*2", "status": "OUT_OF_SERVICE" }
  ] }'
# → { "updated": 2, "ignored": 0, "notFound": [] }
```

Semantics:

* **Idempotent** — re-sending the same status is harmless.
* **Out-of-order protection** — send `observedAt` (when the charger observed the state). An update older
  than the stored `lastStatusAt` is acknowledged (`200`) but **ignored**; the single-EVSE response then
  contains the current, newer state and the batch response counts it under `ignored`. Future timestamps
  are clamped to the server clock. Without `observedAt` the server receive time is used. (`timestamp` is
  accepted as a deprecated alias.)
* EVSE ids of other vendors are indistinguishable from unknown ones (`404` / `notFound`).
* Every change is appended to the connector's status history with source `INTEGRATION` and the API key as actor.
* Drivers see changes on their next refresh (clients poll station details every 30 s while visible).

| eChargeX `ConnectorStatus` | OCPI 2.2.1 `Status` | Shown to drivers as |
|---|---|---|
| `AVAILABLE` | `AVAILABLE` | Available |
| `OCCUPIED` | `CHARGING`, `BLOCKED` | In use |
| `RESERVED` | `RESERVED` | Reserved (counts as busy) |
| `OUT_OF_SERVICE` | `OUTOFORDER`, `INOPERATIVE`, `REMOVED` | Out of service |
| `UNKNOWN` | `UNKNOWN`, `PLANNED` | Unknown |

Recommended CPMS behaviour: push on every OCPP `StatusNotification`; run a batch full sync every
15 minutes and after any connectivity loss; retry `429`/`5xx` with exponential back-off and jitter
(e.g. 1 s, 2 s, 4 s … max 60 s); never retry `400/401/403/404` without fixing the request.

## 5. Errors

All errors share one envelope (`ApiErrorBody`):

```json
{
  "type": "https://api.echargex.app/problems/validation-failed",
  "title": "Validation failed",
  "status": 400,
  "code": "VALIDATION_FAILED",
  "detail": "Request validation failed",
  "traceId": "8f0b8c2e-3a4d-4f0e-9a51-0d9a2f6c1b77",
  "errors": [{ "field": "connectors.0.maxPowerKw", "message": "maxPowerKw must not be less than 0.5" }]
}
```

| HTTP | `code` | Meaning / action |
|---|---|---|
| 400 | `VALIDATION_FAILED` | Fix the fields listed in `errors[].field` (dot paths). Unknown properties are rejected. |
| 401 | `UNAUTHENTICATED` | Missing, malformed, unknown or revoked API key / token. |
| 403 | `FORBIDDEN` | Key lacks the scope, or the resource belongs to another vendor. |
| 403 | `VENDOR_NOT_APPROVED` | Your organisation is not APPROVED (pending verification, rejected or suspended). |
| 402 | `INSUFFICIENT_FUNDS` | Driver wallet below the required balance (commerce endpoints) — top up first. |
| 404 | `NOT_FOUND` | Unknown station / EVSE (or not yours). |
| 409 | `CONFLICT` | Duplicate EVSE id, e-mail or tax id; invalid booking/session state transition; booking already rated; blocked plan change (extra members `reason`, `availableAt`). |
| 409 | `CONNECTOR_UNAVAILABLE` | The connector is not `AVAILABLE` (charging sessions). |
| 413 | `VALIDATION_FAILED` | Body larger than 256 kB — split batches. |
| 429 | `RATE_LIMITED` | Slow down; honour `Retry-After-integration`. |
| 5xx | `INTERNAL` | Retry with back-off; quote the `traceId` to support. |

Send your own `X-Request-Id` (8–128 chars of `[A-Za-z0-9._:-]`) to correlate logs; it is echoed back and used as `traceId`.

## 6. Limits

| Limit | Value |
|---|---|
| Integration requests | 600 per minute **per API key** (`429` beyond) |
| Batch size | 500 EVSEs per request |
| Connectors per station | 64 |
| Photos per station | 12 (`https://` URLs recommended) |
| Request body | 256 kB |
| Active API keys | 20 per vendor |

## 7. OCPI 2.2.1 mapping

eChargeX's domain model is OCPI-aligned so that a full OCPI 2.2.1 peer connection (Locations & Tariffs
modules, planned for v1.5) can be added without data migration.

| eChargeX | OCPI 2.2.1 | Notes |
|---|---|---|
| `Vendor` | Party (`country_code` + `party_id`), `BusinessDetails` | `ocpiPartyId` = `IN*ZPL` (country `IN`, party `ZPL`) |
| `Station` | `Location` | `id` ↔ `Location.id` (UUID) |
| `Station.name` / `address.*` | `name`, `address`, `city`, `postal_code`, `state`, `country` | eChargeX `country` is ISO-3166 alpha-2; OCPI uses alpha-3 (`IN` ↔ `IND`) |
| `Station.location` | `coordinates { latitude, longitude }` | OCPI sends decimal strings |
| `Station.openingHours` | `opening_times { twentyfourseven, regular_hours[] }` | `weekday` 0 = Sunday … 6 = Saturday; OCPI 1 = Monday … 7 = Sunday |
| `Station.amenities` | `facilities[]` | `CAFE`→`CAFE`, `RESTAURANT`→`RESTAURANT`, `SHOPPING`→`MALL`, `HOTEL`→`HOTEL`, `WIFI`→`WIFI`, `CAR_WASH`→`CARWASH`, `COVERED_PARKING`→`PARKING_LOT`; `RESTROOM`, `LOUNGE`, `ATM`, `PHARMACY`, `PLAYGROUND`, `SECURITY_24X7`, `WHEELCHAIR_ACCESS` have no OCPI facility (kept as eChargeX extensions) |
| `Station.accessType` | `parking_type` / `parking_restrictions` | `PUBLIC` (no restriction), `CUSTOMERS_ONLY`→`CUSTOMERS`, `RESIDENTS_ONLY` / `FLEET_ONLY` → not published to roaming partners (`publish=false`) |
| `Station.photos[]` | `images[] { url, category }` | |
| `Station.timeZone` | `time_zone` | IANA zone |
| `Connector` | `EVSE` with exactly one `Connector` | |
| `Connector.evseId` | `EVSE.evse_id` (eMI3 format) | `IN*ZPL*E1001*1` |
| `Connector.type` | `Connector.standard` | `CCS2`→`IEC_62196_T2_COMBO`, `CCS1`→`IEC_62196_T1_COMBO`, `TYPE2`→`IEC_62196_T2`, `TYPE1`→`IEC_62196_T1`, `CHADEMO`→`CHADEMO`, `GBT_DC`→`GBT_DC`, `NACS` (SAE J3400)→`TESLA_S`, `BHARAT_AC001`/`BHARAT_DC001` → no OCPI 2.2.1 standard (not roamed until an agreed mapping exists) |
| `Connector.powerType` | `Connector.power_type` | `AC_1_PHASE`, `AC_3_PHASE`, `DC` (identical) |
| `Connector.maxPowerKw` | `Connector.max_electric_power` (W) | × 1000 |
| `Connector.status` | `EVSE.status` | see table in § 4 |
| `Connector.lastStatusAt` | `EVSE.last_updated` | `observedAt` on push |
| `Tariff.pricePerKwh` | `TariffElement` with `ENERGY` price component | excl./incl. VAT per local display rules |
| `Tariff.pricePerMinute` | `TIME` price component | per minute (OCPI: per hour ÷ 60) |
| `Tariff.sessionFee` | `FLAT` price component | |
| `Tariff.idleFeePerMinute` | `PARKING_TIME` component with idle restriction | |

## 8. Partner commerce (super app)

eChargeX is a multi-brand EV super app: drivers pay **in the app** from a wallet, and partners of any
category (`CHARGING_NETWORK`, `BATTERY_SWAP`, `EV_SERVICE`, `HOME_CHARGER_INSTALL`, `ROADSIDE_ASSISTANCE`,
`EV_RENTAL`, `INSURANCE`, `ACCESSORIES`) are paid out weekly, net of the platform commission. The contract is
`packages/shared/src/commerce.ts`; money is always an **integer in minor units** (paise).

**Registering.** `POST /v1/auth/register-vendor` accepts `company.categories` (default `["CHARGING_NETWORK"]`) and
`commissionPlan` (`STARTER` default · `GROWTH` · `ENTERPRISE`; see `GET /v1/commission-plans`). Platform admins can
change the plan or set a negotiated rate (`PUT /v1/admin/vendors/{id}/commission` `{ "plan": "ENTERPRISE",
"rateOverridePct": 3.5 }`; omitted/`null` = plan rate; audited as `vendor.commission_changed`). New rates apply to
transactions written afterwards — each ledger row keeps the plan and rate it was written with.

**Switching plan yourself.** A partner admin can switch plan without contacting eChargeX, at most once every
`PLAN_CHANGE_COOLDOWN_DAYS` (30) days (shared rule `canChangePlanSelfServe`):

```http
PUT /v1/vendor/commission-plan   { "plan": "GROWTH" }    → 200 Vendor (owner view, with commissionPlanChangedAt)
```

PENDING and APPROVED partners only (REJECTED / SUSPENDED → `403 FORBIDDEN`); an unknown plan id → `400`. A blocked
switch answers `409 CONFLICT` with two extra problem members so the app can show the right message:

```json
{ "type": "https://api.echargex.app/problems/conflict", "title": "Conflict", "status": 409, "code": "CONFLICT",
  "detail": "You can switch plan once every 30 days; your next switch is possible from 2027-01-27T09:30:00.000Z.",
  "reason": "COOLDOWN", "availableAt": "2027-01-27T09:30:00.000Z" }
```

`reason` is `SAME_PLAN` (already on it), `NEGOTIATED_RATE` (an admin-negotiated rate is set — switching would drop
it, so talk to partner success) or `COOLDOWN` (with `availableAt`). The new plan applies to transactions from that
moment; the switch is audited as `vendor.plan_changed` `{ from, to }`. Public vendor views never show plan, rate or
`commissionPlanChangedAt`.

**Commission.** For every paid transaction: `commission = round(gross × rate%) + fixedFee` (capped at gross),
`GST on commission = round(commission × 18%)`, `net = gross − commission − GST`. Refunds write negative rows with the
original split.

**Marketplace services** (partner portal, VENDOR_ADMIN JWT):

```http
POST /v1/vendor/services          # draft allowed while PENDING; isPublished=true needs APPROVED (403 VENDOR_NOT_APPROVED)
                                  # category: any bookable one (CHARGING_NETWORK is listed via stations) · ₹1–₹1,00,000
                                  # title 3–80 · description 10–1000 · serviceArea 2–80 · durationMinutes 5–10080
{ "category": "EV_SERVICE", "title": "Full EV health check", "description": "Battery & motor diagnostics",
  "priceMinor": 149900, "durationMinutes": 60, "serviceArea": "Bengaluru",
  "location": { "lat": 12.97, "lng": 77.59 }, "isPublished": true }
PUT    /v1/vendor/services/{id}   # full replace · DELETE → 204 (existing bookings are kept)
GET    /v1/vendor/bookings?status=CONFIRMED
POST   /v1/vendor/bookings/{id}/status   { "status": "IN_PROGRESS" | "COMPLETED" | "CANCELLED" }
```

Bookings are paid from the wallet at booking time for slots 30 minutes – 90 days ahead (partners cannot book their own
services). Transitions: `CONFIRMED → IN_PROGRESS | COMPLETED | CANCELLED`, `IN_PROGRESS → COMPLETED | CANCELLED`
(others `409`). A partner cancellation always refunds the driver; a driver cancellation is refunded only when made
more than **2 hours** before `scheduledAt`. Refunds write a negated `REFUND` ledger row. `priceMinor` is GST-inclusive.

Every `ServiceBooking` carries its timeline: `startedAt` (→ `IN_PROGRESS`), `completedAt` (→ `COMPLETED`),
`cancelledAt` + `cancelledBy` (`DRIVER` for `POST /v1/me/bookings/{id}/cancel`, `PARTNER` for your status endpoint) and
`refundedMinor` whenever money went back to the driver. Drivers open one booking with `GET /v1/me/bookings/{id}`
(their own only; anyone else's is `404`).

**Service reviews.** Drivers rate a booking once it is `COMPLETED`:

```http
POST /v1/me/bookings/{id}/review   { "rating": 5, "comment": "Quick and tidy work" }   → 200 ServiceBooking (with review)
GET  /v1/services/{id}/reviews?page=1&pageSize=20                                    → Paginated<ServiceReview>, newest first
```

`rating` is a whole number 1–5; `comment` is trimmed (empty = none) and at most `SERVICE_REVIEW_COMMENT_MAX` (500)
characters (`400` otherwise). Not your booking → `404`; not `COMPLETED` or already rated → `409`. The review is public
under the author's first name and last initial (`"Aarav S."`; `"Deleted user"` once the account is deleted) and
updates the service's `rating` (`addToRating`) and your overall partner `rating` in the same transaction. A partner's
rating combines the reviews of its published stations with the ratings of its published services, weighted by review
count (shared `ratingFromServices`), and is recomputed whenever a review lands or a station/service is (un)published or
deleted. The public list covers published services of
APPROVED partners only (`404` otherwise), `pageSize` 1–50 (default 20). Reviews also appear as `review` on the booking in
`GET /v1/vendor/bookings` and `GET /v1/me/bookings`.

**Charging sessions** run on your published connectors: reserving sets the connector `RESERVED` and charges the
non-refundable reservation fee (`RESERVATION_FEE_PER_MINUTE_MINOR` × reserved minutes → a `RESERVATION` ledger row for
you) up front; charging sets it `OCCUPIED`; stop charges the rest (`total − reservation fee` → a `CHARGING` ledger row);
stop / cancel / expiry set it back to `AVAILABLE` (a manual `OUT_OF_SERVICE`/`FAULTED` set meanwhile is kept). Status
changes appear in your status history with source `SYSTEM`. Wallets are prepaid: a session needs ≥ ₹200 to start and
auto-limits to what the wallet can pay. Until an OCPP/OCPI session feed exists, energy is simulated from the connector
power (capped at 90% of the driver's battery, 60 kWh without a vehicle).

**Earnings & payouts.** Payouts are weekly: the net of each Monday–Sunday (UTC) week is paid the following Tuesday
10:00 UTC. `GET /v1/vendor/payouts` lists them newest first (`SCHEDULED` until paid, then `PAID` with the bank/UTR
`reference`). `GET /v1/vendor/earnings?days=30` returns gross / commission / GST / net and paid transactions for the
period, a zero-filled daily series (UTC days), the 20 latest ledger rows, `pendingPayoutMinor` (SCHEDULED payouts),
`paidOutMinor` (payouts paid within the period) and `nextPayoutDate`.

**Payout account.** Tell eChargeX where to send your payouts (one account per partner; `PUT` replaces it):

```http
GET /v1/vendor/payout-account     → 200 PayoutAccount, or 200 with JSON null when none is set up yet
PUT /v1/vendor/payout-account     { "method": "BANK_ACCOUNT", "accountHolderName": "MotoMend Services Pvt Ltd",
                                    "accountNumber": "50100123454321", "ifsc": "HDFC0001234" }
                                  { "method": "UPI", "accountHolderName": "Priya K", "upiId": "priya.k@okhdfc" }
→ 200 { "vendorId": "…", "method": "BANK_ACCOUNT", "accountHolderName": "MotoMend Services Pvt Ltd",
        "bankAccountLast4": "4321", "ifsc": "HDFC0001234", "bankName": "HDFC Bank", "status": "VERIFIED", "updatedAt": "…" }
```

Inputs are checked with the shared `validatePayoutAccountInput` (holder name 2–100 characters; account number 9–18
digits, spaces ignored; IFSC `AAAA0XXXXXX`, any case; UPI id `name@handle`); a `400 VALIDATION_FAILED` names the field in
`errors[0].field`. **The full account number and UPI id are never stored, logged or returned**: they are handed to the
payout provider, and only the holder name, last 4 digits, upper-case IFSC with its bank name, or a masked UPI id
(`pr****@okhdfc`) are kept. Accounts are `VERIFIED` immediately in the simulated payment mode (a real deployment runs a
₹1 penny-drop first: `PENDING_VERIFICATION`). Changes are audited as `vendor.payout_account_updated` with the method and
last 4 digits only.

## 9. Planned (not in v1.0)

* **Webhooks to CPOs** (`review.created`, `issue.reported`, `vendor.status_changed`) — HMAC-SHA256 signed
  (`X-ECX-Signature: t=<unix>,v1=<hex>` over `<t>.<body>`), at-least-once delivery with retries and a
  delivery log; consumers must de-duplicate on the event `id`.
* **OCPI 2.2.1** Locations/Tariffs pull and `PUT/PATCH` push as a credentials-based peer (v1.5), roaming (v2.0).
* OAuth2 client-credentials and mTLS for Enterprise-tier integrations.
* A sandbox environment with synthetic chargers that replay realistic status changes.
