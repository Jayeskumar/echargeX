# eChargeX — Metrics & Analytics

> Defines what success means, how it is measured and the analytics event contract that mobile and API teams
> implement. Targets are **hypotheses** until 4 weeks of GA data exist; recalibrate at the first quarterly review.

## 1. North-star metric

### Weekly Qualified Navigations (WQN)

> **The number of navigation hand-offs per week to a published station of an approved vendor that showed at least
> one compatible `AVAILABLE` connector at the moment of hand-off — deduplicated per driver × station × 24 h.**

| Why this metric | |
|---|---|
| Captures the core value | A driver found a charger they could use and **went there** — the moment eChargeX converts discovery into a charging visit. |
| Aligns both sides | Drivers get a working charger; vendors get a customer. It only grows if supply is listed *and* status is trustworthy. |
| Measurable in v1.0 | Triggered client-side (`navigation_started`) with availability context; no payments/sessions required. |
| Hard to game | Dedup window, availability qualifier and verified-vendor qualifier remove accidental taps and junk listings. |

**Counter-metric (quality guardrail): Failed Visit Rate** — share of qualified navigations followed within 6 h by an
issue report on that station, or a review with `chargedSuccessfully = false`. From v1.1 the "Did you charge?"
check-in turns WQN into **Confirmed Charging Visits** (validated north-star v2).

```mermaid
flowchart TD
  NSM["North star: Weekly Qualified Navigations"]
  NSM --> D1[Weekly active drivers]
  NSM --> D2[Discovery to navigation conversion]
  NSM --> D3[Share of navs to AVAILABLE stations]
  D1 --> D1a[New installs x activation rate]
  D1 --> D1b[D7 / D30 retention]
  D2 --> D2a[Search success rate]
  D2 --> D2b[Station detail views per session]
  D2 --> D2c[Filter usage incl. Fits my vehicle]
  D3 --> S1[Published stations and connectors]
  D3 --> S2[Live-status coverage and freshness]
  S1 --> S1a[Vendor onboarding funnel]
  S2 --> S2a[API-integrated vendors]
  S2 --> S2b[Issue time-to-acknowledge]
```

## 2. OKRs — first two quarters after launch (Q1–Q2 2027)

| Objective | Key result | Target *(hypothesis)* |
|---|---|---|
| **O1. Drivers reliably find a usable charger** | KR1 Discovery → navigation conversion (sessions with search) | ≥ 25 % |
| | KR2 Search success rate | ≥ 70 % |
| | KR3 Failed visit rate | ≤ 8 % and falling |
| | KR4 D30 driver retention | ≥ 25 % |
| **O2. Become the cross-vendor source of truth** | KR1 Verified vendors | 50 by end Q2 |
| | KR2 Published connectors | 5,000 by end Q2 |
| | KR3 Live-status coverage (connectors updated < 15 min) | ≥ 40 % |
| | KR4 Vendor verification time p90 | ≤ 2 business days |
| **O3. Enterprise-grade quality** | KR1 Crash-free sessions | ≥ 99.5 % (stretch 99.8 %) |
| | KR2 API availability (driver reads + status ingestion) | ≥ 99.9 % |
| | KR3 Search API p95 | < 300 ms |
| | KR4 Store rating | ≥ 4.4 |

## 3. KPI catalogue

### 3.1 Driver KPIs

| KPI | Definition | Source events | Cadence |
|---|---|---|---|
| WQN (north star) | See § 1 | `navigation_started` | Weekly |
| Weekly / monthly active drivers | Distinct `anonymous_id` with ≥ 1 `search_performed` or `station_viewed` | lifecycle + discover | Weekly / monthly |
| Activation rate | New installs reaching `station_viewed` within first session | F1 | Weekly |
| Discovery → navigation conversion | Sessions with `search_performed` that include `navigation_started` ÷ sessions with `search_performed` | F2 | Daily |
| Search success rate | `search_performed` with `result_count > 0` followed by `station_viewed` within 2 min ÷ all `search_performed` | F2 | Daily |
| Time to first station view | Median ms from `app_opened` to first `station_viewed` | lifecycle | Weekly |
| Account conversion | Guests who complete `sign_up_completed` within 30 days | F3 | Weekly |
| Retention D1/D7/D30 | Returning active drivers by install cohort | lifecycle | Weekly |
| Feature adoption | % of WAD using filters, favourites, vehicles, *Fits my vehicle* | various | Monthly |
| Failed visit rate | § 1 counter-metric | `navigation_started`, `issue_report_submitted`, `review_submitted` | Weekly |
| Crowd contribution | Reviews and issue reports per 1,000 WQN | E5 events | Weekly |

### 3.2 Vendor / supply KPIs

| KPI | Definition | Cadence |
|---|---|---|
| Verified vendors | Vendors with status `APPROVED` | Weekly |
| Published stations / connectors | `isPublished = true` of approved vendors | Weekly |
| Coverage | % of priority corridors/cities with ≥ 1 DC ≥ 50 kW station listed per 50 km of highway / per 5 km² urban cell | Monthly |
| Live-status coverage | % of published connectors with `lastStatusAt` < 15 min | Daily |
| Status freshness | Median and p90 age of `lastStatusAt` across published connectors | Daily |
| API-integrated vendors | Vendors with ≥ 1 status push via API key in last 7 days | Weekly |
| Time to verify | `vendor_registration_submitted` → `vendor_status_changed`; p50/p90 | Weekly |
| Time to first publish | Approval → first `station_published` | Weekly |
| Issue time-to-acknowledge / resolve | p50/p90 from `issue_report_submitted` | Weekly |
| Review reply rate | Reviews with vendor reply within 7 days ÷ reviews | Monthly |
| Vendor portal WAU | Vendor admins with ≥ 1 portal session/week | Weekly |

### 3.3 Platform health KPIs

| KPI | Target | Source |
|---|---|---|
| API availability (per SLO) | 99.9 % | Synthetic checks + load balancer metrics |
| Search latency p95 / p99 | < 300 / 800 ms | API metrics |
| Status push success rate (2xx ÷ non-4xx-client requests) | ≥ 99.9 % | API metrics |
| Crash-free sessions / ANR rate | ≥ 99.5 % / < 0.47 % | Store vitals + crash reporting |
| Cold start p75 (reference Android) | < 2.5 s | `app_opened.launch_ms` |
| Data accuracy audit | ≥ 95 % of sampled stations match reality (location, connectors, price) | Monthly mystery checks (n ≥ 50) |

## 4. Funnels

| ID | Funnel | Steps (events) | Window | Primary cut |
|---|---|---|---|---|
| **F1** | Driver activation | `app_opened{first_open}` → `location_permission_result` → `search_performed{result_count>0}` → `station_viewed` → `navigation_started` | First 7 days | Permission granted vs denied; platform |
| **F2** | Discovery → navigation | `search_performed` → `station_pin_tapped` / `list_item_tapped` → `station_viewed` → `navigation_started` | Same session | Filters used; view mode; city |
| **F3** | Guest → account | `auth_gate_shown{reason}` → `sign_up_started` → `sign_up_completed` → first gated action completed | 30 days | Gate reason (favourite/review/report/vehicle) |
| **F4** | Vendor onboarding | `vendor_registration_started` → `vendor_registration_submitted` → `vendor_status_changed{APPROVED}` → `station_created` → `station_published` → 3+ published → first `connector_status_updated` | 30 days | Vendor size band; country |
| **F5** | Integration activation | `api_key_created{status:write}` → first status push (server) → ≥ 95 % of vendor connectors updated in 24 h | 14 days | Vendor size band |
| **F6** | Issue loop | `issue_report_submitted` → `issue_acknowledged` → `issue_resolved` | 7 days | Category; vendor |

```mermaid
flowchart LR
  A[App first open] --> B[Location granted]
  B --> C[Search with results]
  C --> D[Station viewed]
  D --> E[Navigation started]
  A -. denied .-> B2[Default city + manual search]
  B2 --> C
```

## 5. Analytics principles

1. **Privacy by design** — no names, emails, phone numbers, free-text (review/issue/description), precise coordinates, tokens or API-key secrets in any event. Location context only as **geohash-5** (≈ 5 km) and only if permission is granted.
2. **Consent-aware** — events are dropped client-side when the user opts out (Settings → Privacy); server-side operational metrics (non-personal, aggregated) continue.
3. **Pseudonymous identity** — `anonymous_id` (random per install); `user_id` is a salted hash of the account id, attached only when signed in. Erased with the account.
4. **One taxonomy, two emitters** — client events for UX; server events for authoritative state changes (`vendor_status_changed`, `connector_status_updated`, status push metrics). Names never collide.
5. **Demo isolation** — events in demo mode carry `api_mode = mock` and are excluded from all KPIs.
6. **Schema governance** — event names `object_action` in snake_case, past tense; properties snake_case; enums use the shared domain values (`CCS2`, `AVAILABLE`, …). Changes via PR to this document; breaking changes create a new event name.

## 6. Event taxonomy

### 6.1 Global properties (attached to every client event)

| Property | Type | Example | Notes |
|---|---|---|---|
| `event_id` | uuid | — | Idempotency |
| `ts` | ISO-8601 UTC | `2027-01-14T09:31:22Z` | Client clock; server adds `received_at` |
| `anonymous_id` | uuid | — | Per install |
| `user_id_hash` | string | — | Only when signed in |
| `session_id` | uuid | — | New after 30 min inactivity |
| `user_role` | enum | `guest` / `DRIVER` / `VENDOR_ADMIN` / `PLATFORM_ADMIN` | |
| `app_version` / `build_number` | string | `1.0.0` / `12` | |
| `platform` / `os_version` | string | `android` / `14` | |
| `api_mode` | enum | `mock` / `http` | KPIs use `http` only |
| `locale` / `theme` | string | `en-IN` / `dark` | |
| `network_type` | enum | `wifi` / `cellular` / `offline` | |
| `geohash5` | string | `tdr1v` | Only if location granted |

### 6.2 Lifecycle & onboarding

| Event | Trigger | Key properties |
|---|---|---|
| `app_opened` | App becomes active | `start_type` (cold/warm), `launch_ms`, `first_open` |
| `onboarding_step_viewed` | Each onboarding screen | `step` (1–3, primer) |
| `onboarding_completed` | Finish or skip | `skipped`, `steps_seen` |
| `location_primer_shown` | Primer screen visible | `context` (onboarding/banner) |
| `location_permission_result` | OS dialog resolved | `result` (granted/denied/approximate), `prompt` (os/settings) |

### 6.3 Auth & account

| Event | Trigger | Key properties |
|---|---|---|
| `auth_gate_shown` | Guest hits a gated action | `reason` (favourite/review/report/vehicle) |
| `sign_up_started` / `sign_up_completed` | Form opened / account created | `role` (DRIVER/VENDOR_ADMIN) |
| `sign_in_completed` | Successful sign-in | `method` (password/demo_fill), `role` |
| `sign_in_failed` | Error | `error_code` (`UNAUTHENTICATED`, `RATE_LIMITED`, …) |
| `session_refreshed` | Silent refresh succeeded | — (sampled 10 %) |
| `signed_out` | User signs out / forced | `forced` (bool) |
| `account_deletion_requested` | Confirmed deletion | — |

### 6.4 Discover

| Event | Trigger | Key properties |
|---|---|---|
| `map_viewed` | Map screen focused | `stations_in_view`, `zoom` |
| `search_performed` | Search request settles | `has_text`, `filter_count`, `connector_types[]`, `min_power_kw`, `available_only`, `radius_km`, `sort`, `result_count`, `latency_ms`, `source` (initial/pan/text/refresh), `from_cache` |
| `filter_applied` | Filter sheet applied | `filters` (names), `filter_count`, `fits_my_vehicle` |
| `filters_reset` | Reset tapped | `previous_filter_count` |
| `search_area_tapped` | "Search this area" | `distance_moved_km` |
| `view_mode_toggled` | Map ↔ list | `to` (map/list) |
| `sort_changed` | Sort selection | `sort` (DISTANCE/POWER/PRICE/RATING) |
| `cluster_tapped` | Cluster pressed | `cluster_size`, `zoom` |
| `station_pin_tapped` | Pin pressed | `station_id`, `availability_status`, `distance_bucket` |
| `list_item_tapped` | Row pressed | `station_id`, `position`, `sort` |
| `empty_results_shown` | 0 results | `filter_count`, `suggested_filter` |

### 6.5 Station details

| Event | Trigger | Key properties |
|---|---|---|
| `station_viewed` | Details screen visible | `station_id`, `vendor_id`, `source` (map/list/favourites/deeplink/share), `availability_status`, `available_count`, `max_power_kw`, `distance_bucket`, `is_verified_vendor` |
| `photo_gallery_opened` | Carousel expanded | `station_id`, `photo_count` |
| **`navigation_started`** ★ | Navigate tapped & hand-off succeeded | `station_id`, `vendor_id`, `nav_app` (google_maps/apple_maps/geo_intent/web), `availability_status`, `compatible_available_count`, `distance_bucket`, `source` |
| `station_shared` | Share sheet completed | `station_id`, `channel` (if reported) |
| `phone_call_tapped` | Call tapped | `station_id` |
| `reviews_list_opened` | See all reviews | `station_id`, `review_count` |

★ North-star source event. Qualification (approved vendor, published, dedup) is applied in the warehouse.

### 6.6 Favourites & vehicles

| Event | Trigger | Key properties |
|---|---|---|
| `favourite_added` / `favourite_removed` | Heart toggled (after server ack) | `station_id`, `surface` (card/list/details) |
| `vehicle_added` / `vehicle_updated` / `vehicle_deleted` | Garage changes | `connector_types[]`, `has_battery_kwh`, `is_primary` |
| `fits_my_vehicle_toggled` | Chip toggled | `enabled` |

### 6.7 Reviews & issue reports

| Event | Trigger | Key properties |
|---|---|---|
| `review_started` | Composer opened | `station_id` |
| `review_submitted` | Server ack | `station_id`, `rating`, `has_comment`, `charged_successfully`, `connector_type`, `is_update` |
| `review_reported` | Report confirmed | `review_id`, `reason` |
| `issue_report_submitted` | Server ack | `station_id`, `category`, `has_connector`, `has_description` |

### 6.8 Vendor portal

| Event | Emitter | Trigger | Key properties |
|---|---|---|---|
| `vendor_registration_started` | client | Wizard opened | — |
| `vendor_registration_submitted` | client | Server ack | `country`, `has_website` |
| `vendor_status_changed` | **server** | Admin decision | `vendor_id`, `from`, `to`, `hours_since_submission`, `reason_code` |
| `vendor_dashboard_viewed` | client | Dashboard focused | `station_count`, `open_issues` |
| `station_created` | server | Station saved first time | `vendor_id`, `station_id`, `connector_count`, `photo_count` |
| `station_published` / `station_unpublished` | server | Visibility change | `vendor_id`, `station_id` |
| `station_updated` | server | Station edited | `fields_changed[]`, `actor_type` (user/api_key) |
| `connector_status_updated` | **server** | Any status change | `vendor_id`, `station_id`, `from`, `to`, `source` (app/api), `latency_ms` (observed→received) |
| `photo_uploaded` | client | Upload success | `bytes`, `source` (camera/gallery) |
| `api_key_created` / `api_key_revoked` | server | Key lifecycle | `vendor_id`, `scopes[]` |
| `review_replied` | server | Vendor reply saved | `station_id`, `hours_since_review` |
| `issue_acknowledged` / `issue_resolved` | server | Inbox action | `category`, `hours_since_report` |

### 6.9 Platform admin

| Event | Emitter | Trigger | Key properties |
|---|---|---|---|
| `verification_queue_viewed` | client | Queue focused | `pending_count`, `oldest_age_h` |
| `vendor_verification_opened` | client | Vendor opened | `vendor_id`, `age_h` |
| `vendor_suspended` / `vendor_reinstated` | server | Admin action | `vendor_id`, `reason_code` |
| `review_moderated` | server | Hide/restore | `review_id`, `action` |

### 6.10 Settings, errors & performance

| Event | Trigger | Key properties |
|---|---|---|
| `theme_changed` / `units_changed` / `language_changed` | Setting changed | `value` |
| `analytics_opt_out_changed` | Toggle | `opted_out` (sent **before** opt-out takes effect, then nothing) |
| `demo_data_reset` | Reset confirmed | — |
| `api_error_shown` | User-visible API error | `code` (ApiErrorCode), `endpoint_group`, `status` |
| `offline_banner_shown` | Connectivity lost while in use | `screen` |
| `screen_viewed` | Route focus | `route` (expo-router path template, no ids) |

## 7. Dashboards

| Dashboard | Audience | Panels |
|---|---|---|
| **North star** | Leadership | WQN trend, failed visit rate, WAD, conversion F2, supply (published connectors, live coverage) |
| **Driver growth** | PM / growth | F1, F3 funnels, retention cohorts, adoption by feature, city split |
| **Supply health** | Vendor success | F4, F5 funnels, freshness by vendor, issues SLA, reply rate, verification SLA |
| **Quality & reliability** | Engineering | Crash-free, ANR, cold start, API SLOs, error codes by endpoint |
| **Vendor-facing** (in app) | Each CPO | Views, navigations, utilisation (estimated), rating, issues — only that vendor's aggregated data |

## 8. Implementation notes

- Client: a thin `analytics` service in `src/services` with a typed `track<E extends EventName>(name, props)` API generated from this taxonomy; batching (every 20 events or 30 s), offline queue (max 500), drop on opt-out. Provider is pluggable (no third-party SDK is bundled in v1.0).
- Server: authoritative events emitted from domain services to the same pipeline; status-push volume is exported as **metrics** (counters/histograms), not per-call events.
- Warehouse: raw events retained 13 months, then aggregated; KPI definitions live as versioned SQL models.
