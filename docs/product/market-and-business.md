# eChargeX — Market & Business

> Market statements are qualitative unless a source is given. Figures marked *(estimate)* are internal planning
> assumptions, not market research, and must be validated before external use. Competitor descriptions are by
> **category**, not by company, and describe typical characteristics only.

## 1. Market overview — India first

| Theme | What we observe | Implication for eChargeX |
|---|---|---|
| **Fragmented supply** | Public charging is built by many kinds of operators: power utilities, oil-marketing companies at fuel stations, auto OEMs and their dealers, venture-backed CPO start-ups, and site hosts (hotels, malls, restaurants, residential societies, highway dhabas). | No single network covers a driver's needs → a **neutral aggregator** has structural value. |
| **App-per-network** | Larger CPOs each run their own app (discovery + payment); many small operators have none. | Drivers juggle several apps; small CPOs are invisible. |
| **Mixed vehicle base** | Two- and three-wheelers account for the large majority of EV unit sales in India; 4W EV adoption is growing from a smaller base. | Product must serve 2W/3W (low-power AC, Bharat AC-001/DC-001, LECCS — v1.1), not only CCS2 cars. |
| **Mixed standards** | CCS2 and Type 2 dominate new 4W; legacy Bharat AC-001/DC-001, CHAdeMO and GB/T sockets remain in the field. | Connector model covers India + global types (`CONNECTOR_TYPES`); "Fits my vehicle" hides irrelevant plugs. |
| **Policy support** | Central schemes (e.g. PM E-DRIVE, announced 2024, which earmarks funding for public charging) and Ministry of Power charging-infrastructure guidelines encourage public charging build-out and online visibility of chargers. Several states have their own EV policies. | Supply will keep growing and fragmenting; vendors need low-cost distribution. *(Verify current scheme details and guideline wording before citing externally.)* |
| **Reliability gap** | Drivers commonly report arriving at chargers that are occupied, faulty, closed or restricted. | Our wedge is **trust**: live status, freshness labels, crowd reports, verified vendors. |
| **Open-network momentum** | Interoperability efforts (OCPI internationally; Beckn-protocol-based initiatives such as the Unified Energy Interface in India) are emerging. | OCPI-aligned data model now; protocol adapters on the roadmap (v1.5/v2.0). |

**Market sizing approach (to be completed with research):** serviceable market = (EV drivers who charge in public
at least monthly) + (operators of public chargers). We will size with bottom-up data from design-partner CPOs
(connectors, sessions/month) and app-store benchmarks rather than quote top-down figures we cannot verify.

## 2. Problems we solve

| For drivers | For CPOs (vendors) |
|---|---|
| Too many apps, none complete | Expensive to acquire drivers; small CPOs can't build apps |
| Unreliable "available" status | Customers churn after a bad visit they never hear about |
| Incompatible connectors and unclear access rules | Listing data on third-party maps is wrong and hard to fix |
| Unknown prices until arrival | No neutral channel to publish live status |
| No way to warn others about broken chargers | Faults reported late, through social media |

## 3. Competitive landscape (by category)

| Category | Typical strengths | Typical limitations | eChargeX position |
|---|---|---|---|
| **Single-CPO apps** (a network's own app) | Accurate data for own chargers; payments and session control; loyalty | Shows only one network; driver needs many apps | Complement, not replace: we bring them drivers who don't have their app; deep links to their app for payment until v2.0 |
| **Aggregator / discovery apps** | Multi-network listings; community data | Coverage, freshness and verification vary; some are also CPOs, which can raise neutrality concerns for rival operators | **Strict neutrality** (we operate no chargers), verified vendors, vendor-owned data with API push, freshness transparency |
| **OEM / connected-car apps** | Integrated with vehicle state of charge; in-car display | Tied to one car brand; coverage depends on partnerships | Brand-agnostic; future OEM partnerships (data feed / white-label) |
| **General map apps** (e.g. Google Maps, Apple Maps) | Ubiquitous; great navigation and search | EV data depth (connector status, tariffs, amenities, issue reports) varies by region and source | We **hand off** navigation to them and focus on charging-specific depth |
| **Fleet / telematics platforms** | Depot charging, fleet management | B2B-focused, not for public discovery | Fleet driver persona served in v1.0; fleet accounts later |

## 4. Differentiation

1. **Neutral by design** — eChargeX operates no chargers. Organic ranking is by the driver's chosen sort (distance, power, price, rating); paid placement is never mixed into organic order and is always labelled "Sponsored".
2. **Vendor-owned, verified data** — operators list and maintain their own stations, are verified (GSTIN, manual checks) before publishing, and can push live status by API. Each connector shows *when* its status was last confirmed.
3. **Built for India's mix** — 2W/3W and Bharat standards alongside CCS2/Type 2; INR-first pricing with tax-inclusive display; works on mid-range Android and on patchy highway networks (offline cache).
4. **Zero map-licensing lock-in** — MapLibre + OpenFreeMap: no per-map-load fees and no API key required, so the free driver tier scales at near-zero marginal map cost ([ADR-002](../architecture/decisions.md#adr-002--maplibre--openfreemap-instead-of-google-maps-sdk)).
5. **Integration-friendly** — OpenAPI-documented REST with scoped API keys today; data model aligned with OCPI 2.2.1 so roaming is an evolution, not a rewrite.
6. **Enterprise-grade operations** — audit log, RBAC, tenant isolation, SLOs, DPDP-ready privacy.

## 5. Business model

### 5.1 Principles

- **Drivers never pay to find a charger.** Discovery stays free forever; monetisation must not degrade trust.
- **Vendors pay for growth tools, not for existence.** Basic listing is free so supply is complete.
- **Transaction revenue only when we add transaction value** (payments, sessions, roaming in v2.0).

### 5.2 Revenue streams

| Stream | Who pays | Start | Notes |
|---|---|---|---|
| **Vendor SaaS tiers** | CPOs | v1.1 (founding partners free until then) | See tiers below |
| **Sponsored listings** | CPOs, site hosts | v1.5 | Separate "Sponsored" slot on map/list; never changes organic order or filters |
| **Transaction fee** | CPO (take rate) and/or driver convenience fee | v2.0 | On payments processed via eChargeX; low single-digit % *(hypothesis)* |
| **Roaming / eMSP fees** | CPOs and partner eMSPs | v2.0 | OCPI-based roaming settlements |
| **Driver Plus** (optional) | Drivers | v1.5+ | Premium planning features (route planner with advanced SoC, alerts); core discovery remains free |
| **Aggregated insights** | CPOs, site hosts, public agencies | v2.0 | Anonymised, aggregated demand (search-gap) data; DPDP-compliant, no personal data |

### 5.3 Vendor tiers *(pricing hypotheses — validate with design partners)*

| | **Starter** | **Growth** | **Enterprise** |
|---|---|---|---|
| Target | Single-site hosts, small CPOs | Regional CPOs | National CPOs, OEM networks |
| Price | Free | Per connector / month *(TBD, INR)* | Annual contract |
| Station listing, photos, hours, tariffs | ✓ | ✓ | ✓ |
| Manual status updates, reviews & replies, issue inbox | ✓ | ✓ | ✓ |
| Basic dashboard (7-day) | ✓ | ✓ | ✓ |
| Status push API & API keys | Limited (1 key, lower rate) | ✓ | ✓ (higher limits) |
| Demand analytics (views, navigations per station) | — | ✓ | ✓ |
| Bulk import, multi-user teams | — | ✓ | ✓ |
| OCPI integration, SSO, custom SLA, dedicated support | — | — | ✓ |

**Founding Partner programme (launch):** first 50 verified vendors get Growth features free for 12 months in exchange
for live-status integration and feedback sessions.

### 5.4 Unit-economics levers

| Lever | Why it matters |
|---|---|
| Keyless open maps | Removes the largest variable cost of a free map app |
| Pull-based status, CDN images | Keeps infra cost per active driver low at v1.0 scale |
| Self-serve vendor onboarding | Low CAC on supply side; admin review is the main manual cost |
| API push instead of scraping | Data cost borne by vendor integration once; accurate thereafter |

## 6. Go-to-market

### 6.1 Supply side (vendors) — first, because drivers come for coverage

| Motion | Tactics | KPI |
|---|---|---|
| **Design partners** | 10 CPOs (2 large, 4 regional, 4 small) co-design status API and dashboard pre-GA | Partners live at GA |
| **Founding Partner programme** | Free Growth tier, onboarding concierge, co-marketing ("Live on eChargeX" badge) | 50 verified vendors by end Q2 2027 *(target)* |
| **Corridor-first coverage** | Prioritise high-traffic inter-city corridors and top metros (Bengaluru, Delhi NCR, Mumbai–Pune, Hyderabad, Chennai) | Coverage KPI per corridor |
| **Site-host channel** | Hotel, mall and restaurant chains with chargers; listing in under 30 minutes | Time to first publish |
| **Industry bodies & states** | CPO associations, state nodal agencies, EV expos | Leads → registrations |
| **Claim your listing (v1.1)** | Seed crowd-sourced locations marked unverified; invite operators to claim and verify | Claim conversion |

### 6.2 Demand side (drivers)

| Motion | Tactics | KPI |
|---|---|---|
| **Communities** | EV owner clubs and forums, highway-trip guides, referral of "found a working charger" | Installs by channel |
| **Fleet & ride-hailing** | Driver onboarding at fleet depots; cost-saving message (sort by price) | Fleet WAD |
| **OEM & dealer** | Leaflet/QR at delivery; future OEM app integration | Installs by dealer QR |
| **ASO** | Keywords: EV charging station near me, CCS2 charger, fast charger; localised listings (v1.1) | Store conversion rate |
| **Vendor co-marketing** | Vendors promote "Find us on eChargeX" at sites (QR → station deep link) | Deep-link opens |
| **Shareable station links** | Share sheet + web station pages (later) for SEO | Share → install |

### 6.3 Launch sequence

1. **Dec 2026** — preview APK (demo mode) for stakeholders and design partners.
2. **Jan–Feb 2027** — closed beta: ~200 drivers in 2 metros + 1 corridor; 10 design-partner CPOs live.
3. **Q1 2027** — public GA on Google Play and App Store (India).
4. **Q2 2027** — languages + push notifications → broader driver marketing push.

## 7. Key business risks

| Risk | Mitigation |
|---|---|
| Large CPOs decline to list | Neutrality guarantees, demand analytics value, deep links to their app for payment |
| Monetisation erodes trust | Strict organic/sponsored separation; published ranking policy |
| Competitor with own network copies features | Neutrality and vendor-owned data are hard to copy for a CPO-owned app |
| Payment regulation complexity (v2.0) | Partner with a licensed payment aggregator; legal review from Q2 2027 |
