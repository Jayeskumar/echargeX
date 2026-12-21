# eChargeX — Personas & Journeys

> Personas are composites built from common EV-owner and CPO-operator patterns in India. Names and companies
> are fictional. Requirement references (FR-xx) point to the [PRD](./PRD.md).

## 1. Persona overview

```mermaid
mindmap
  root((eChargeX users))
    Drivers
      Priya · daily commuter
      Arjun · inter-city traveller
      Ravi · fleet / taxi driver
      Meena · 2W/3W rider
    Vendors · CPOs
      Kavya · small-network ops manager
      Sandeep · large-network ops head
      Vikram · integration engineer
    Platform
      Farah · trust & safety / ops
```

## 2. Driver personas

### 2.1 Priya — the daily urban commuter

| | |
|---|---|
| **Context** | Product manager, Bengaluru. 18–25 km daily commute. Lives in an apartment without a dedicated home charger. |
| **Vehicle** | Compact electric SUV, CCS2 DC + Type 2 AC, ~40 kWh. |
| **Goals** | A reliable charger near office or home that is free when she arrives; predictable price; minimal app juggling. |
| **Pains** | Has 4 CPO apps installed; each shows only its own chargers. Mall chargers are often occupied by 6 pm. "Available" in one app was wrong twice last month. |
| **Behaviours** | Checks availability before leaving office; prefers Type 2 AC at work (cheaper) and DC on weekends. Uses dark mode. |
| **Key features** | Favourites with live availability (FR-30), "Fits my vehicle" (FR-14), freshness labels (FR-25), price per kWh in list (FR-11). |
| **Success looks like** | "I open one app, tap my office charger, and know if it's free." |

### 2.2 Arjun — the inter-city traveller

| | |
|---|---|
| **Context** | Sales lead, drives Bengaluru ↔ Mysuru and Bengaluru ↔ Chennai monthly. |
| **Vehicle** | Mid-size electric sedan, CCS2, ~60 kWh, peaks ~ 80 kW DC. |
| **Goals** | A **fast (≥ 50 kW), working, available** charger on the highway, ideally with restroom and café. |
| **Pains** | Range anxiety on unfamiliar stretches; patchy 4G on highways; arriving at an occupied or broken charger costs 45+ minutes. |
| **Behaviours** | Plans roughly before leaving, re-checks at 30–40 % battery; uses Google Maps for navigation. |
| **Key features** | Power filter 50 kW+ (FR-13), available-now filter, amenities filter, offline cache (NFR-50), navigation hand-off (FR-22), reviews with "charged successfully" (FR-40). |
| **Success looks like** | "Two taps and I'm navigating to a 60 kW charger with a café, and it actually works." |

### 2.3 Ravi — the fleet / taxi driver

| | |
|---|---|
| **Context** | Drives an electric sedan for a ride-hailing fleet in Delhi NCR; 200+ km/day; charges 2–3 times daily. |
| **Vehicle** | Fleet electric sedan, CCS2. |
| **Goals** | Cheapest compatible charger with the shortest queue; time is money. |
| **Pains** | Price varies widely between networks; some chargers are fleet-only or customers-only and he only finds out on arrival. Low-end Android phone with limited storage. |
| **Behaviours** | Sorts by price; uses the app many times a day; Hindi-first (English UI acceptable). |
| **Key features** | Sort by price (FR-11), access-type display (FR-20), fast cold start on low-end devices (NFR-01), Hindi in v1.1. |
| **Success looks like** | "I save ₹ every day and never drive to a charger I can't use." |

### 2.4 Meena — the 2W/3W rider

| | |
|---|---|
| **Context** | Delivery rider in Pune on an electric scooter; sometimes rents an e-auto. |
| **Vehicle** | Electric scooter (low-power AC / Bharat AC-001-style socket or portable charger). |
| **Goals** | Nearby low-power points to top up during breaks; cheap; safe and lit at night. |
| **Pains** | Most apps are designed for cars; filters assume CCS2; small 2W points are rarely listed. |
| **Behaviours** | Short sessions; uses list view; often on prepaid data. |
| **Key features** | Bharat AC-001 / 7 kW+ filter (FR-13), 24×7 security amenity, list view (FR-11), low data usage (NFR-07). |
| **Gap noted** | LECCS and proprietary 2W connectors are not in the v1.0 connector enum → planned additive change (PRD R9). |

## 3. Vendor & platform personas

### 3.1 Kavya — operations manager, small CPO (≈ 12 sites)

| | |
|---|---|
| **Company** | "Nilgiri EV Points" (fictional) — 12 sites, 30 connectors across Coimbatore and Ooty, mostly hotels and restaurants. |
| **Goals** | Be discovered by drivers who don't know the brand; keep listings correct with minimal effort; respond to complaints. |
| **Pains** | Can't afford to build an app; no CSMS integration skills; hears about broken chargers days later. |
| **Key features** | Self-serve registration (FR-50), station editor with map picker and photos (FR-60), quick status toggles (FR-63), issue inbox (FR-82), dashboard (FR-80). |
| **Success looks like** | "Listed in an afternoon; I get told about a broken gun the same hour." |

### 3.2 Sandeep — head of network operations, large CPO

| | |
|---|---|
| **Company** | "Arcadia Power Networks" (fictional) — 900+ sites, 2,000+ connectors, own driver app. |
| **Goals** | Reach drivers outside the own app; protect brand accuracy; prefer machine integration over manual work. |
| **Pains** | Aggregators showing stale or wrong data about the network; fear of losing the customer relationship. |
| **Key features** | API keys and status push (FR-70/71/72), brand colour on pins, verified badge, neutral ranking, demand analytics (FR-83). |
| **Success looks like** | "Our live status shows everywhere, correctly, without my team touching it." |

### 3.3 Vikram — integration engineer at a CPO

| | |
|---|---|
| **Context** | Backend engineer owning the CPO's CSMS (OCPP 1.6J/2.0.1 central system) integrations. |
| **Goals** | Clear OpenAPI spec, sandbox, predictable rate limits and error codes, idempotent endpoints. |
| **Pains** | Every aggregator has a different, undocumented API; no sandbox; silent failures. |
| **Key features** | OpenAPI docs + sandbox (FR-74), scoped API keys, RFC 7807 error envelope with `code` and `traceId`, batch push (FR-72), out-of-order protection (FR-76). |

### 3.4 Farah — trust & safety / platform operations, eChargeX

| | |
|---|---|
| **Goals** | Verify genuine businesses within 2 business days; keep fraud, spam and abusive reviews out; full traceability. |
| **Pains** | Incomplete submissions; no evidence trail; manual GSTIN checks. |
| **Key features** | Verification queue (FR-90), reject with reason, suspend (FR-91), audit log (FR-92), review moderation (FR-93). |

## 4. Journey 1 — Arjun finds a fast charger on a highway trip

**Scenario.** Arjun is driving Bengaluru → Mysuru. Near Ramanagara the car shows 32 %. He pulls over at a
toll plaza (weak 4G) and opens eChargeX.

```mermaid
journey
  title Arjun — highway fast-charge stop
  section Open & locate
    Open app (cold start, cached map): 4: Arjun
    Location granted, map centres on highway: 5: Arjun
  section Filter
    "Fits my vehicle" auto-applies CCS2: 5: Arjun
    Add 50 kW+ and Available now: 4: Arjun
    Clusters along the corridor, list sorted by distance: 4: Arjun
  section Decide
    Open station - 2 of 4 CCS2 free, 60 kW, cafe, restroom: 5: Arjun
    Check "updated 2 min ago" and recent reviews: 5: Arjun
  section Go & charge
    Navigate hands off to Google Maps: 5: Arjun
    Arrives, charges 32 to 80 percent: 4: Arjun
    Leaves 5-star review, charged successfully: 3: Arjun
```

| Stage | Doing | Thinking / feeling | Pain point | Opportunity → requirement |
|---|---|---|---|---|
| Open | Opens app at 32 % | "Is there anything fast nearby?" | Weak network | Persisted cache, cold start < 2.5 s (NFR-01, NFR-50) |
| Filter | Applies DC 50 kW+, available now | "Don't show me 3 kW plugs" | Filter overload | Vehicle auto-filter (FR-14), power bands (FR-13) |
| Decide | Compares two stations | "Which one is *really* free?" | Stale status | Last-updated per connector (FR-21), freshness (FR-25) |
| Go | Taps Navigate | "Just get me there" | App switching | Deep-link hand-off (FR-22) |
| After | Charges, leaves | Relief | Review friction | One-screen review with "charged successfully" (FR-40) |

```mermaid
sequenceDiagram
  autonumber
  actor A as Arjun (driver)
  participant App as eChargeX app
  participant Q as Query cache (persisted)
  participant API as eChargeX API /v1
  participant DB as PostgreSQL + PostGIS
  participant GM as Google Maps app
  A->>App: Open app
  App->>Q: Restore last results (≤ 24 h)
  Q-->>App: Cached stations (shown with "as of")
  App->>App: Get foreground location
  App->>API: Search(center, 25 km, CCS2, minPower 50, availableOnly)
  API->>DB: ST_DWithin + connector filters, KNN order
  DB-->>API: Stations + connectors
  API-->>App: StationSearchResult[] (distance, availability, minPrice)
  App-->>A: Clustered map + list
  A->>App: Open station details
  App->>API: Get station (refetch every 30 s while focused)
  API-->>App: Station with connector status + lastStatusAt
  A->>App: Navigate
  App->>GM: Deep link with destination lat,lng
  Note over App: analytics: navigation_started (north-star event)
```

## 5. Journey 2 — Kavya onboards and lists 3 stations

**Scenario.** Kavya registers "Nilgiri EV Points" and lists three sites: a hotel in Ooty (2 × Type 2 AC 22 kW),
a highway restaurant (1 × CCS2 60 kW + 1 × Type 2 22 kW) and a mall in Coimbatore (2 × CCS2 30 kW).

```mermaid
journey
  title Kavya — vendor onboarding to first published stations
  section Register
    Create admin account and company details: 4: Kavya
    Enter GSTIN, validated instantly: 4: Kavya
    Submitted, status PENDING with expectations: 3: Kavya
  section Prepare while pending
    Create 3 draft stations with map pin picker: 4: Kavya
    Add connectors, tariffs and photos: 3: Kavya
  section Verified
    Admin approves within 2 business days: 4: Kavya, Farah
    Publish all 3 stations: 5: Kavya
  section Operate
    Toggle a connector to out of service: 5: Kavya
    Reply to first review, acknowledge an issue: 4: Kavya
    Check dashboard utilisation: 4: Kavya
```

```mermaid
sequenceDiagram
  autonumber
  actor K as Kavya (vendor admin)
  participant App as eChargeX app (vendor portal)
  participant API as eChargeX API /v1
  actor F as Farah (platform admin)
  K->>App: Register business (admin + company + terms)
  App->>API: POST register vendor
  API-->>App: Session (role VENDOR_ADMIN), vendor status PENDING
  loop 3 stations
    K->>App: Create station (unpublished) + connectors + photos
    App->>API: POST station (isPublished = false)
    API-->>App: 201 Station (draft)
  end
  K->>App: Try to publish
  App->>API: PATCH station isPublished = true
  API-->>App: 403 VENDOR_NOT_APPROVED
  App-->>K: Banner "Publishing unlocks after verification"
  F->>API: Approve vendor (audit logged)
  API-->>K: Email + in-app status APPROVED
  K->>App: Publish 3 stations
  App->>API: PATCH isPublished = true (×3)
  API-->>App: 200 — stations now visible in driver search
```

| Stage | Pain point | Opportunity → requirement |
|---|---|---|
| Register | Long form, unclear what's needed | Inline validation, GSTIN checksum (FR-51), progress indicator |
| Pending | "Am I stuck?" | Clear PENDING state + expected time; draft stations allowed (FR-52) |
| Station setup | Coordinates are hard | Map pin picker / use my location (FR-60) |
| Publish | Errors on publish | Pre-publish checklist (≥ 1 connector, photo recommended) (FR-62) |
| Operate | Hearing about faults late | Issue inbox, quick status toggle (FR-63, FR-82) |

## 6. Journey 3 — Vikram pushes live connector status

**Scenario.** Arcadia Power Networks is approved. Sandeep (vendor admin) creates an API key with
`status:write` + `stations:read`; Vikram wires the CSMS's OCPP `StatusNotification` events to eChargeX.

```mermaid
sequenceDiagram
  autonumber
  participant CP as Charge point (OCPP)
  participant CSMS as CPO CSMS
  participant W as CPO integration worker
  participant API as eChargeX API /v1
  participant DB as PostgreSQL
  participant App as Driver app
  actor S as Sandeep (vendor admin)
  S->>API: Create API key (label "CSMS prod", scopes status:write, stations:read)
  API-->>S: Secret shown once (ecx_live_…)
  S->>W: Store secret in CPO secret manager
  W->>API: GET stations (X-API-Key) — build evseId map
  CP->>CSMS: StatusNotification(connectorId, Charging)
  CSMS->>W: Event (evse IN*APN*E1042*1, OCCUPIED, ts)
  W->>API: PUT connector status by evseId (X-API-Key, status OCCUPIED, observedAt ts)
  API->>API: Verify key hash, scope, vendor owns EVSE, ts newer than lastStatusAt
  API->>DB: Update connector + insert status event + audit
  API-->>W: 200 Connector (lastStatusAt)
  alt Rate limited
    API-->>W: 429 RATE_LIMITED + Retry-After
    W->>W: Exponential backoff with jitter, coalesce per EVSE
  end
  App->>API: Refetch station (≤ 30 s while focused)
  API-->>App: Connector OCCUPIED, "updated just now"
```

| Integration concern | eChargeX behaviour |
|---|---|
| Authentication | `X-API-Key` header; keys hashed at rest; scoped; revocable; `lastUsedAt` visible to vendor. |
| Ownership | Updates only to EVSEs belonging to the key's vendor; others → `404 NOT_FOUND` (no existence leak). |
| Idempotency | Same status + timestamp is a no-op success. |
| Ordering | Older `observedAt` than stored `lastStatusAt` is ignored (FR-76). |
| Errors | RFC 7807-style body with `code` (`VALIDATION_FAILED`, `RATE_LIMITED`, …) and `traceId` for support. |
| Throughput | Batch endpoint (≤ 500 updates) for reconciliation every 5–15 min (FR-72). |

## 7. Journey 4 — Farah verifies a vendor

```mermaid
journey
  title Farah — vendor verification
  section Triage
    Open verification queue, oldest first: 4: Farah
    Open "Nilgiri EV Points" submission: 4: Farah
  section Verify
    GSTIN format already validated, check legal name on GST portal: 3: Farah
    Check website and support phone or email: 3: Farah
    Review draft stations and photos for plausibility: 4: Farah
  section Decide
    Approve with note (audit logged): 5: Farah
    Vendor notified, publishing unlocked: 5: Farah, Kavya
```

```mermaid
sequenceDiagram
  autonumber
  actor F as Farah (PLATFORM_ADMIN)
  participant App as eChargeX app (admin)
  participant API as eChargeX API /v1
  participant Audit as Audit log
  participant Mail as Email service
  F->>App: Open verification queue
  App->>API: GET vendors?status=PENDING (sorted by createdAt asc)
  API-->>App: Pending vendors
  F->>App: Review details, external checks (GST portal, website)
  alt Genuine
    F->>App: Approve
    App->>API: POST vendor approve
    API->>Audit: vendor.approve (actor, before PENDING, after APPROVED)
    API->>Mail: "You're verified"
  else Insufficient / fraudulent
    F->>App: Reject with reason
    App->>API: POST vendor reject {reason}
    API->>Audit: vendor.reject (reason)
    API->>Mail: "Action needed" + reason
  end
  API-->>App: Updated vendor
```

**Verification checklist (v1.0, manual):**

1. Legal name matches the GSTIN record (GST portal public search).
2. Support email domain matches website where a website is given; support phone reachable.
3. Registered address plausible and in the same state as the GSTIN state code (first 2 digits).
4. Draft station photos/locations plausible (not stock images, not water bodies).
5. No duplicate of an existing vendor (same GSTIN / legal name).
6. Decision recorded with reason; SLA ≤ 2 business days (p90).

## 8. Pain → feature map (summary)

| Pain | Who | Feature | Release |
|---|---|---|---|
| Juggling many CPO apps | All drivers | Cross-vendor map & list | v1.0 |
| Arrive at occupied/broken charger | Arjun, Priya | Live status + freshness + issue reports | v1.0 |
| Incompatible connector | All drivers | Vehicle garage + "Fits my vehicle" | v1.0 |
| Price uncertainty | Ravi | Tariffs per connector, sort by price | v1.0 |
| 2W connectors not modelled | Meena | LECCS / 2W connector types | v1.1 |
| Needs Hindi | Ravi | Hindi + regional languages | v1.1 |
| Planning long trips | Arjun | Route planner with charging stops | v1.5 |
| Paying in many apps | All drivers | In-app payments & session start | v2.0 |
| Can't build an app | Kavya | Self-serve vendor portal | v1.0 |
| Manual status updates at scale | Sandeep, Vikram | API keys + status push; OCPI later | v1.0 / v2.0 |
| Slow, untraceable verification | Farah | Queue + audit log | v1.0 |
