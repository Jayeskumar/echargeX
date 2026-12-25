# eChargeX — Product & Architecture Documentation

**eChargeX** is an enterprise-grade, cross-vendor EV charging-station discovery platform. Any charging-point operator
(CPO), whatever the brand, registers and lists its stations; EV drivers use one app (iOS + Android, single React
Native codebase) to find, filter and navigate to a compatible, available charger. Initial market: India.

> **Status (2026-12-21):** v1.0 MVP built; preview APK runs in demo mode (on-device mock backend). Store GA targeted
> for Q1 2027. Engineering conventions: [AGENTS.md](../../AGENTS.md).

## Start here

| If you are… | Read |
|---|---|
| New to the product | [PRD](./PRD.md) → [Personas & journeys](./personas-and-journeys.md) |
| Planning work | [User stories](./user-stories.md) → [Prioritisation & roadmap](./prioritization-and-roadmap.md) |
| Building the app or API | [System architecture](../architecture/system-architecture.md) → [Mobile architecture](../architecture/mobile-architecture.md) → [Data model](../architecture/data-model.md) → [Decisions](../architecture/decisions.md) |
| Shipping a release | [Release & QA plan](./release-and-qa-plan.md) → [Compliance, privacy & security](./compliance-privacy-security.md) |
| Measuring success | [Metrics & analytics](./metrics-and-analytics.md) |
| Talking to partners/investors | [Market & business](./market-and-business.md) → [Monetisation (commission model)](./monetization.md) → [Super app](./super-app.md) |
| Deploying the backend | [Deploy guide](../operations/deploy.md) |

## Product (`docs/product/`)

| # | Document | What's inside |
|---|---|---|
| 1 | [PRD.md](./PRD.md) | Problem, vision, goals/non-goals, personas, JTBD, v1.0 scope, **FR-01…FR-105** by epic, **NFR-01…NFR-74** (performance, reliability, security, privacy, accessibility, offline, localisation), assumptions, dependencies, risks, success metrics |
| 2 | [personas-and-journeys.md](./personas-and-journeys.md) | 8 personas (4 driver, 2 vendor, integration engineer, platform admin); journeys with mermaid journey + sequence diagrams: highway fast charge, vendor onboarding, live-status integration, vendor verification |
| 3 | [user-stories.md](./user-stories.md) | 11 epics, 72 stories, Given/When/Then acceptance criteria, MoSCoW, story points (237 SP), FR traceability matrix |
| 4 | [prioritization-and-roadmap.md](./prioritization-and-roadmap.md) | RICE scoring (driver & vendor tables), release plan v1.0 → v1.1 → v1.5 → v2.0 (2027), cut-line, dependency graph |
| 5 | [metrics-and-analytics.md](./metrics-and-analytics.md) | North-star (Weekly Qualified Navigations), OKRs, KPI catalogue, funnels F1–F6, privacy-safe event taxonomy |
| 6 | [market-and-business.md](./market-and-business.md) | India market dynamics, competitive landscape by category, differentiation, business model & vendor tiers, go-to-market |
| 7 | [compliance-privacy-security.md](./compliance-privacy-security.md) | DPDP Act 2023, GDPR readiness, data inventory & retention, location consent, store policies, WCAG 2.2 AA commitments, security controls, CERT-In |
| 8 | [release-and-qa-plan.md](./release-and-qa-plan.md) | Environments, versioning, release train, test pyramid, device matrix, Definition of Done, beta programme, store checklists, incident response |
| 9 | [monetization.md](./monetization.md) | Commission plans (Starter 10 % · Growth 7 % + ₹4,999/mo · Enterprise 5 % + ₹24,999/mo), GST on commission, payouts, worked examples, revenue projections, unit economics, risks |
| 10 | [super-app.md](./super-app.md) | Partner categories, driver journeys (charge & pay, wallet, rewards, services marketplace), partner journeys, roadmap (Razorpay, KYC for payouts, OCPI roaming) |

## Architecture (`docs/architecture/`)

| # | Document | What's inside |
|---|---|---|
| 9 | [system-architecture.md](../architecture/system-architecture.md) | C4 context/container/component diagrams, search & status-push & auth flows, deployment view, scalability stages, observability, security architecture, STRIDE |
| 10 | [mobile-architecture.md](../architecture/mobile-architecture.md) | Layering (routes → screens → components → hooks → adapter → mock \| http), folder structure, state, offline, maps, theming, i18n, errors, performance, testing |
| 11 | [data-model.md](../architecture/data-model.md) | ER diagram aligned with `domain.ts` and the Drizzle schema, invariants, enums, **OCPI 2.2.1 mapping**, recommended additive contract changes |
| 12 | [decisions.md](../architecture/decisions.md) | ADR-lite: Expo single codebase, MapLibre + OpenFreeMap, mock backend, NestJS + PostGIS + Drizzle, monorepo, JWT + rotating refresh, API keys, shared contract, state, navigation hand-off, polling, error envelope |
| — | `docs/architecture/adr/` | API-internal ADRs (owned by the API workstream) |

## Key facts at a glance

| Topic | Decision |
|---|---|
| Clients | Expo SDK 58 · React Native 0.88 · one codebase → iOS + Android; role-based (Driver / Vendor portal / Platform admin) |
| Backend | NestJS 11 REST `/v1` · PostgreSQL + PostGIS · Drizzle ORM · OpenAPI |
| Auth | JWT access (15 min) + rotating refresh (30 days) · RBAC · vendor API keys (`X-API-Key`, scoped) |
| Maps | MapLibre + OpenFreeMap (no key) · navigation hand-off to Google/Apple Maps |
| Data contract | `packages/shared/src/domain.ts` — OCPI 2.2.1-aligned |
| Demo mode | `EXPO_PUBLIC_API_MODE=mock` (default for preview APK) · accounts `driver@` / `vendor@` / `admin@echargex.demo` |
| North-star | Weekly Qualified Navigations |
| Roadmap | v1.0 Find & Go (Q1 2027) · v1.1 Trust & Reach (Q2) · v1.5 Plan & Operate (Q3) · v2.0 Charge & Pay (Q4) |

## Glossary

| Term | Meaning |
|---|---|
| **CPO** | Charge Point Operator — runs chargers; a "vendor" in eChargeX |
| **eMSP** | e-Mobility Service Provider — offers charging access to drivers across CPOs |
| **CSMS** | Charging Station Management System — the CPO back office speaking OCPP to chargers |
| **OCPP** | Open Charge Point Protocol — charger ↔ CSMS |
| **OCPI** | Open Charge Point Interface — CPO ↔ eMSP roaming/data exchange (v2.2.1 referenced) |
| **EVSE** | Electric Vehicle Supply Equipment — a charging point; `evseId` like `IN*ECX*E1001*1` |
| **CCS2 / Type 2 / CHAdeMO / GB/T / Bharat AC-001 / DC-001 / LECCS** | Connector standards (see [data model § 5](../architecture/data-model.md#5-enumerations)) |
| **GSTIN** | Indian GST registration number (15 characters) used for vendor verification |
| **DPDP** | India's Digital Personal Data Protection Act, 2023 |
| **WQN** | Weekly Qualified Navigations — the north-star metric |
| **Freshness** | Age of a connector's `lastStatusAt`; "live" when < 15 min |

## Document conventions

- Requirement ids: `FR-xx` (functional), `NFR-xx` (non-functional), `US-x.y` (stories), `R-x` / `A-x` / `Q-x` (risks, assumptions, questions), `ADR-xxx`.
- Estimates and targets are labelled *(estimate)* / *(hypothesis)*; ⚖️ marks items needing legal confirmation; ⚠️ marks known gaps.
- Diagrams are mermaid (render on GitHub/GitLab and most IDEs).
- Changes to scope go through the PRD first; architecture changes add an ADR entry.
