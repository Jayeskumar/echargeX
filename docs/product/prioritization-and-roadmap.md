# eChargeX — Prioritisation & Roadmap

> Companion to the [PRD](./PRD.md). Quarters are calendar 2027. Reach, impact and effort figures are
> **planning estimates** made before launch data exists; they are re-scored at every quarterly planning
> using real usage from [metrics-and-analytics.md](./metrics-and-analytics.md).

## 1. Method — RICE

`RICE = (Reach × Impact × Confidence) ÷ Effort`

| Factor | Scale used |
|---|---|
| **Reach** | Users affected per quarter. Driver features: drivers; vendor features: vendor organisations. Scores are therefore compared **within** each table, not across them. |
| **Impact** | 3 = massive, 2 = high, 1 = medium, 0.5 = low, 0.25 = minimal (on the north-star / supply KPIs). |
| **Confidence** | 100 % = data-backed, 80 % = strong signal (interviews, analogues), 50 % = educated guess, ≤ 40 % = speculative. |
| **Effort** | Person-months across mobile, backend, design, QA. |

Strategic overrides (regulation, store policy, platform foundations, business model) are called out explicitly —
RICE informs the order, it doesn't replace judgement.

## 2. RICE — driver (demand-side) candidates

| Rank | Feature | Reach | Impact | Conf. | Effort | **RICE** | Release |
|---|---|---|---|---|---|---|---|
| 1 | Navigation hand-off to Google/Apple Maps (deep links) | 90,000 | 2 | 100 % | 0.5 | **360,000** | v1.0 |
| 2 | "Fits my vehicle" connector auto-filter | 90,000 | 2 | 90 % | 1.5 | **108,000** | v1.0 |
| 3 | Live availability + freshness labels | 80,000 | 3 | 80 % | 3 | **64,000** | v1.0 |
| 3 | 2W/3W connector types (LECCS, low-power AC) + vehicle category filter | 20,000 | 2 | 80 % | 0.5 | **64,000** | v1.1 ¹ |
| 5 | Place search autocomplete (Google Places, needs key) | 50,000 | 0.5 | 80 % | 0.5 | **40,000** | v1.1 |
| 6 | Hindi + Tamil, Kannada, Marathi | 40,000 | 1 | 80 % | 1.5 | **21,333** | v1.1 |
| 7 | Offline cached results (24 h) | 30,000 | 1 | 70 % | 1 | **21,000** | v1.0 |
| 8 | "Did you charge?" post-visit check-in | 45,000 | 0.5 | 80 % | 1 | **18,000** | v1.1 |
| 9 | Reviews & issue reporting | 40,000 | 1 | 80 % | 2 | **16,000** | v1.0 ² |
| 10 | Push alerts when a favourite becomes available | 35,000 | 1 | 70 % | 2 | **12,250** | v1.1 |
| 11 | Route planner with charging stops | 25,000 | 3 | 50 % | 6 | **6,250** | v1.5 |
| 12 | Android Auto / Apple CarPlay | 15,000 | 2 | 50 % | 5 | **3,000** | v1.5 (pilot) |
| 12 | In-app payments + session start/stop (via CPO) | 30,000 | 3 | 40 % | 12 | **3,000** | v2.0 ³ |
| 14 | Loyalty / rewards | 20,000 | 0.5 | 50 % | 3 | **1,667** | v2.0 |
| 15 | Reservations / slot booking | 10,000 | 2 | 40 % | 6 | **1,333** | v2.0 |
| 16 | Plug & Charge (ISO 15118) | 5,000 | 2 | 30 % | 8 | **375** | Backlog |

¹ Scheduled after v1.0 only because it needs an additive change to the shared connector enum and seed data; it is
the top v1.1 item.
² Reviews/issues are **strategically required in v1.0**: they are the crowd signal that keeps status honest (PRD R2)
and the UGC reporting flow is a store-policy requirement.
³ Low RICE today (low confidence, high effort) but it is the **business-model unlock** (transaction revenue) and
the end-state of the vision — hence a deliberate v2.0 bet, de-risked by v1.5 OCPI work.

## 3. RICE — vendor (supply-side) candidates

| Rank | Feature | Reach (orgs) | Impact | Conf. | Effort | **RICE** | Release |
|---|---|---|---|---|---|---|---|
| 1 | Self-serve vendor onboarding & station editor (mobile) | 300 | 3 | 80 % | 2 | **360** | v1.0 |
| 2 | Bulk station import (CSV template) | 120 | 2 | 80 % | 1.5 | **128** | v1.1 |
| 3 | Claim-your-listing (crowd-sourced → vendor-verified) | 200 | 2 | 60 % | 2 | **120** | v1.1 |
| 4 | API keys + status push (incl. batch) | 80 | 3 | 80 % | 2 | **96** | v1.0 ⁴ |
| 5 | Web vendor console | 250 | 2 | 70 % | 4 | **87.5** | v1.5 |
| 6 | OCPI 2.2.1 Locations/Tariffs pull from CPOs | 60 | 3 | 60 % | 3 | **60** | v1.5 |
| 6 | Multi-user vendor teams & roles (owner, editor, viewer) | 150 | 1 | 80 % | 2 | **60** | v1.1 |
| 8 | Demand analytics v2 (search-gap heatmaps) | 200 | 1 | 50 % | 3 | **33** | v1.5 |
| 9 | Featured listings (clearly labelled "Sponsored") | 60 | 1 | 50 % | 1.5 | **20** | v1.5 |
| 10 | SSO (SAML/OIDC) for enterprise vendors | 20 | 1 | 80 % | 2 | **8** | v2.0 |
| 11 | Full OCPI 2.2.1 roaming via hub (eMSP role) | 40 | 3 | 50 % | 8 | **7.5** | v2.0 |

⁴ Reach is small in count but these are the **largest networks**, which hold most connectors; API push is the only
scalable path to live status (PRD G2), so it ships in v1.0.

## 4. Release plan

```mermaid
gantt
  title eChargeX release plan 2027
  dateFormat YYYY-MM-DD
  axisFormat %b %Y
  section v1.0 Find and Go
  Preview APK (demo mode)            :milestone, m0, 2026-12-21, 0d
  Hardening, pen test, closed beta   :b1, 2026-12-22, 2027-02-15
  Store GA (Android + iOS)           :milestone, m1, 2027-03-01, 0d
  section v1.1 Trust and Reach
  Languages, push, 2W connectors, bulk import :b2, 2027-03-01, 2027-06-15
  section v1.5 Plan and Operate
  Route planner, web console, OCPI pull       :b3, 2027-06-15, 2027-09-30
  section v2.0 Charge and Pay
  Payments, sessions, reservations, roaming   :b4, 2027-09-15, 2027-12-15
```

| Release | Target | Theme | Headline scope | Exit criteria |
|---|---|---|---|---|
| **v1.0 MVP** | Preview APK **Dec 2026** · GA **Q1 2027** | **Find & Go** — one app for every network | Guest discovery (map/list/search/filters), station details with live status & tariffs, navigation hand-off, favourites, vehicles, reviews, issue reports, vendor self-onboarding & verification, station/connector management, API keys & status push, vendor dashboard, admin queue, audit log, light/dark, a11y, offline cache, demo mode | All Must stories done; NFR budgets met; pen-test highs fixed; crash-free ≥ 99.5 % in beta; 25 verified vendors / 1,000 stations at GA *(target)* |
| **v1.1** | **Q2 2027** | **Trust & Reach** | Hindi, Tamil, Kannada, Marathi; push notifications (favourite available, issue updates, vendor decisions); LECCS/2W connectors + vehicle category; place autocomplete (if Google key provided); bulk CSV import; claim-your-listing; "Did you charge?" check-in; vendor teams; OTA JS updates; crash reporting SDK | ≥ 40 % live-status coverage; D30 retention +5 pp vs v1.0 |
| **v1.5** | **Q3 2027** | **Plan & Operate** | Route planner with charging stops (uses vehicle battery kWh + connector); web vendor console; OCPI 2.2.1 Locations/Tariffs **pull** from CPOs; demand analytics v2; sponsored listings; station time zones (multi-country readiness); Redis geo-cell cache and vector-tile station layer; CarPlay/Android Auto pilot | 3 CPOs integrated via OCPI; web console used by ≥ 50 % of active vendors |
| **v2.0** | **Q4 2027** | **Charge & Pay** | In-app payments (UPI, cards) via licensed payment partner; start/stop sessions through CPO (OCPI Commands); CDR ingestion → real sessions/energy/revenue analytics; reservations; OCPI hub roaming (eMSP role); loyalty; open-network adapter (Beckn-based initiatives such as UEI, subject to maturity) | First transaction revenue; payment success ≥ 98 % |

### 4.1 Explicit v1.0 cut-line

| In v1.0 | Deferred | Why deferred |
|---|---|---|
| Navigation hand-off | In-app turn-by-turn | Commodity; Google/Apple do it better; no key needed |
| Pull-based freshness (≤ 60 s) | WebSockets / push to clients | Polling meets NFR-05 at v1.0 scale; simpler ops |
| Manual + API status | OCPI module endpoints | REST push gets 80 % of value at 20 % of effort; model already OCPI-aligned |
| Vendor-listed stations only | Crowd-sourced listings | Trust first; claim flow needs moderation tooling |
| English (i18n-ready) | Indic languages | Translation + QA capacity; framework ships now |
| Estimated vendor revenue | Real revenue | Needs session/CDR data (v2.0) |

## 5. Dependency notes

```mermaid
flowchart LR
  A[v1.0 Shared OCPI-aligned domain model] --> B[v1.5 OCPI Locations/Tariffs pull]
  B --> C[v2.0 OCPI Commands: start/stop sessions]
  C --> D[v2.0 CDRs: real sessions, energy, revenue]
  E[v2.0 Payment partner + RBI-compliant flows] --> C
  F[v1.1 Push notification infra FCM/APNs] --> G[v1.1 Favourite availability alerts]
  H[v1.0 Vehicle garage: battery kWh, connectors] --> I[v1.5 Route planner]
  J[v1.5 Station time zone field] --> K[Multi-country launch]
  L[v1.0 Status events history] --> M[v1.5 Demand analytics v2]
  N[v1.1 Additive enum: LECCS / 2W] --> O[v1.1 2W/3W filters]
  P[v1.0 API keys + scopes] --> B
```

| Dependency | Type | Impact if late | Mitigation |
|---|---|---|---|
| Shared domain enum/field additions (LECCS, `timeZone`, connector `format`) | Technical — contract | Blocks v1.1/v1.5 items | Additive, backwards-compatible changes only; versioned API |
| Push infrastructure (FCM/APNs credentials, notification service) | Technical + accounts | Blocks alerts | Provision in v1.0 hardening |
| Google Maps Platform key (Places) | Commercial | Autocomplete stays on built-in text search | Optional add-on; text search already covers names/cities |
| Payment aggregator partner and regulatory review | Legal / commercial | Blocks v2.0 | Start partner selection in Q2 2027 |
| CPO willingness to expose OCPI endpoints | Partner | Slower v1.5 | REST push remains; design-partner programme |
| Translation vendor + native-speaker QA | Operational | Delays v1.1 languages | Start string freeze for v1.0 copy early |
| Store review cycles | External | Release slip | Submit 2 weeks ahead; checklist in [release plan](./release-and-qa-plan.md) |

## 6. Capacity assumptions (v1.0)

| Item | Value |
|---|---|
| v1.0 backlog | 72 stories · **237 SP** (Must 181 · Should 49 · Could 7) — see [user-stories.md](./user-stories.md) |
| Core team (steady state) | PM, designer, 2 mobile, 2 backend, 1 QA/SDET, 0.5 DevOps/SRE |
| Expected velocity | ~55–65 SP per 2-week sprint (to be calibrated after sprint 2) |
| Policy | Musts first; Shoulds fill remaining capacity; Coulds only if ahead. Anything not done by the GA cut-line moves to v1.1 with PM sign-off. |
