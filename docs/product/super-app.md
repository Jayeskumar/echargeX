# eChargeX super app — one app for every EV brand

> Contract: `packages/shared/src/commerce.ts` (partner categories, wallet, sessions, services,
> bookings, earnings, payouts). Business model: [monetization.md](./monetization.md).
> Markers: *(assumption)*, ⚖️ = needs legal confirmation.

eChargeX started as cross-vendor charger discovery. The super app adds **charge & pay, a wallet,
rewards and an EV services marketplace**, so a driver needs one app regardless of which charging
network, service centre or rental brand they use, and any EV business can register as a partner.

## 1. Partner categories (`PARTNER_CATEGORIES`)

| Category | Examples | Bookable service | How they earn on eChargeX |
|---|---|---|---|
| `CHARGING_NETWORK` | public / semi-public CPOs, hotels, malls, fleet depots | no (sessions instead) | charging sessions + reservation fees |
| `BATTERY_SWAP` | 2W/3W swap stations, fleet swap hubs | yes | swap bookings |
| `EV_SERVICE` | service & repair, diagnostics, tyre/battery health checks | yes | bookings |
| `HOME_CHARGER_INSTALL` | wallbox supply + installation | yes | bookings (site survey, install) |
| `ROADSIDE_ASSISTANCE` | mobile charging vans, towing | yes | bookings |
| `EV_RENTAL` | hourly / daily EV rental | yes | bookings |
| `INSURANCE` | vehicle & battery insurance plans | yes | bookings / leads ⚖️ (IRDAI rules for distribution) |
| `ACCESSORIES` | cables, adapters, portable chargers | yes | bookings / orders |

Every partner registers once (business profile, GSTIN, verification by a platform admin), picks a
commission plan (Starter / Growth / Enterprise) and lists stations and/or services.

## 2. Driver journeys

### 2.1 Charge & pay

```mermaid
sequenceDiagram
  actor D as Driver
  participant A as eChargeX app
  participant P as Platform API
  participant C as Partner (CPO)
  D->>A: Find charger (map/filters) → station → connector
  A->>P: POST /me/sessions {connectorId, reserveMinutes 0..30}
  P-->>A: RESERVED (reservation fee ₹2/min) or CHARGING
  D->>A: Plug in → Start
  A->>P: POST /me/sessions/:id/start
  loop live
    A->>P: GET /me/sessions/:id (kWh, minutes, cost, SoC gained)
  end
  D->>A: Stop
  A->>P: POST /me/sessions/:id/stop
  P-->>A: COMPLETED, wallet debited, reward points credited
  P->>C: ledger entry (gross, commission, GST, net) → next payout
```

Rules: minimum wallet balance ₹200 to start (`MIN_SESSION_BALANCE_MINOR`); cancelling a reservation
keeps the reservation fee (credited to the partner); one active session per driver.
Today sessions are **simulated** (energy ramps from connector power); real control needs OCPI/CPO APIs.

### 2.2 Wallet

- Top up ₹100 – ₹20,000 via UPI / card / netbanking (`POST /me/wallet/top-up`) — currently simulated
  (`SIMULATED-…` reference).
- Transaction history with signed amounts and running balance (`TOP_UP`, `CHARGING_PAYMENT`,
  `RESERVATION_FEE`, `SERVICE_PAYMENT`, `REFUND`, `REWARD`).
- No cash-out and no P2P transfers *(design choice — keeps the regulatory scope small ⚖️, see
  [monetization.md R-M1](./monetization.md#7-risks))*.

### 2.3 Rewards

- 1 point per ₹100 spent (`REWARD_POINTS_PER_100`), 1 point = ₹0.10 of wallet credit (~0.1 % back).
- Roadmap: partner-funded boosts (e.g. 5× points at off-peak hours), streaks, referral credit.

### 2.4 Services marketplace

```mermaid
flowchart LR
  S[Browse /services by category, distance, text] --> V[Service detail: price, duration, area, rating]
  V --> B[Pick slot + address + notes]
  B --> W{Wallet balance ≥ price?}
  W -- no --> T[Top up] --> B
  W -- yes --> C[POST /me/bookings → CONFIRMED, wallet debited]
  C --> X[Partner: IN_PROGRESS → COMPLETED]
  C --> R[Driver cancels > 2 h before → full refund]
```

## 3. Partner journeys

| Journey | Steps | Endpoints |
|---|---|---|
| Onboard | sign up as vendor → business profile + GSTIN → admin verification → `APPROVED` | `/vendor/*`, `/admin/vendors/:id/status` |
| Choose plan | compare plans (break-even guidance in the portal) → Starter / Growth / Enterprise; admin may set a custom rate | `GET /commission-plans`, `PUT /admin/vendors/:id/commission` |
| List supply | stations + connectors + tariffs (CPOs) and/or services with price, duration, area, photo | `/vendor/stations`, `/vendor/services` |
| Operate | live connector status (portal or `X-API-Key` integration API); accept / progress bookings | `/integrations/*`, `/vendor/bookings` |
| Get paid | earnings dashboard (gross, commission, net, daily series), payouts with UTR | `GET /vendor/earnings`, `GET /vendor/payouts` |

Platform admin: verify partners, override commission, watch revenue (`GET /admin/revenue`: GMV,
commission, GST, payouts due, by category/plan).

## 4. Why drivers and partners switch

| Driver | Partner |
|---|---|
| One app and one wallet for every brand | Instant demand from drivers of all brands, no own-app build |
| Book service, swap, rental, roadside help in the same place | Free listing (Starter), pay only on revenue |
| Rewards on everything | Weekly/daily payouts, transparent ledger with GST |
| Honest live status + reviews | Live-status API, featured placement on Growth+ |

## 5. Roadmap

| Phase | Item | Notes |
|---|---|---|
| **Now** | Commission model, wallet, sessions, services, bookings, earnings/payouts — **simulated payments** | Mock backend + API; demo-ready |
| Next (payments go-live) | **Real payment gateway — Razorpay** (UPI intent/collect, cards, netbanking), webhooks for top-up confirmation, idempotent capture | Store only gateway ids, never card data (PCI scope stays with the gateway) |
| | **Split settlement / payouts** via Razorpay Route (or RazorpayX Payouts) to linked partner accounts | Avoid holding third-party funds ourselves ⚖️ (wallet = PPI question, see monetization R-M1) |
| | **Partner KYC for payouts**: PAN + GSTIN verification, bank penny-drop, beneficial-owner details; payouts blocked until verified | Gateway KYC APIs; store verification status, not documents, where possible (DPDP) |
| | GST tax invoices for commission + subscription; TCS (§ 52) / TDS (§ 194-O) handling ⚖️ | Monthly statements per partner |
| Later | **OCPI 2.2.1 roaming** (eMSP role): Locations, Tariffs, Sessions, CDRs, Commands (START/STOP_SESSION, RESERVE_NOW) with CPO partners | Replaces simulated sessions with real start/stop + CDR-based billing |
| | OCPP-native partners via their CSMS; Plug & Charge (ISO 15118) where networks support it | |
| | Rewards 2.0 (partner-funded campaigns), subscriptions for drivers (Driver Plus), fleet accounts with consolidated invoices | |
| | Marketplace expansion: insurance (IRDAI-compliant distribution ⚖️), accessories commerce with logistics partner | |
