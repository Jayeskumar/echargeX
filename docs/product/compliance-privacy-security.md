# eChargeX — Compliance, Privacy & Security

> Product/engineering summary for building compliant features. **Not legal advice** — every item marked ⚖️ needs
> confirmation by counsel before GA. Owner: Product (privacy lead) with Engineering (security lead).

## 1. Scope and roles

| Role | Party | Notes |
|---|---|---|
| **Data Fiduciary** (DPDP) / **Controller** (GDPR) | eChargeX | For driver accounts, vendor-admin accounts, reviews, reports, analytics |
| **Data Processors** | Cloud hosting, transactional email, crash reporting (v1.1), analytics pipeline | Written DPA, India-region hosting preferred |
| **Independent fiduciaries** | Vendors (CPOs) for their own customer relationships | eChargeX shares **no** driver identities with vendors (reviews show display name only; analytics aggregated) |
| **Navigation apps** | Google Maps / Apple Maps | Only the destination coordinates are passed on hand-off; disclosed in privacy policy |

## 2. India — Digital Personal Data Protection Act, 2023 (DPDP)

The DPDP Rules, 2025 phase in obligations over a transition period. ⚖️ Counsel to confirm the applicable dates;
we design for full compliance at GA regardless.

| DPDP obligation | How eChargeX meets it | Feature / control |
|---|---|---|
| **Notice** — itemised, plain-language description of data and purposes, before/with consent | Short-form notice at sign-up and location primer; full privacy notice linked; available in English at GA, Indic languages with v1.1 ⚖️ | FR-01, FR-03, FR-103 |
| **Consent** — free, specific, informed, unconditional, unambiguous, affirmative; withdrawable as easily as given | Separate toggles: account terms (required for account), analytics (opt-out), location (OS permission, optional — app works without). Withdrawal in Settings → Privacy | FR-103; consent records |
| **Legitimate uses** | Security logging, fraud prevention and legal obligations processed under legitimate uses where permitted ⚖️ | Audit log, rate limiting |
| **Purpose & storage limitation** | Data used only for stated purposes; deleted when purpose ends (see § 4) | Retention jobs |
| **Accuracy** | Users edit profile, vehicles, reviews; vendors edit business data | FR-31, FR-55 |
| **Reasonable security safeguards** | Encryption, access control, logging, monitoring (§ 8). Penalties for failures can be severe (up to ₹250 crore per the Act's schedule) | NFR-20…28 |
| **Breach intimation** to the Data Protection Board and to each affected Data Principal | Incident runbook with DPDP notification step; templates prepared ([release plan § 9](./release-and-qa-plan.md#9-incident-response)) ⚖️ timelines per Rules | IR runbook |
| **Rights of Data Principals** — access summary, correction & erasure, grievance redressal, nomination | *Request my data* (export JSON), in-app correction, *Delete account*, grievance contact in app & policy; nomination handled via support ⚖️ | FR-08, FR-103 |
| **Grievance redressal** | Published grievance officer contact; tracked SLA ⚖️ (response period per Rules) | Support process |
| **Children** (< 18) — verifiable parental consent; no tracking/behavioural monitoring/targeted ads | Accounts restricted to 18+ (age confirmation at sign-up); guest browsing collects no personal data beyond transient location; no ads SDKs | FR-03 |
| **Cross-border transfer** | Permitted except to restricted countries notified by Government; primary storage in India region | NFR-33 |
| **Significant Data Fiduciary** (if notified later) | Not expected at launch; DPIA and audit capability designed in | — |

## 3. GDPR readiness (for future EU/EEA/UK launch)

| GDPR area | Readiness |
|---|---|
| Lawful basis | Contract (account, favourites, reviews), legitimate interest (security, fraud, aggregated product analytics with opt-out), consent (precise location via OS, marketing — none in v1.0) |
| Records of processing (Art. 30) | Data inventory § 4 is the seed RoPA |
| DPIA | Required before launching location-history or route-planner features; template ready |
| Data subject rights | Same in-app flows as DPDP (access/export, rectification, erasure); add restriction/objection via support |
| International transfers | SCCs with processors; EU region deployment option in architecture |
| Breach notification | 72-hour supervisory-authority notification step in runbook |
| Representative / DPO | Appoint on EU launch ⚖️ |
| Cookies/ePrivacy | Mobile app only; web pages (later) need consent banner |

## 4. Data inventory and retention

| Data element | Subjects | Source | Purpose | Storage | Retention | Shared with |
|---|---|---|---|---|---|---|
| Name, email, phone (optional), password hash (Argon2id), role | Drivers, vendor admins, admins | User | Account, auth, support | PostgreSQL (India) | Until account deletion; erased ≤ 30 days; backups age out ≤ 35 days | — |
| Access/refresh tokens | All users | System | Session | Device: Keychain/Keystore; server: hashed refresh token | Refresh: 30 days or revocation (+30 days for reuse detection) | — |
| Vehicles (make, model, connectors, battery) | Drivers | User | Filters, future route planning | PostgreSQL | Until deleted / account deletion | — |
| Favourites | Drivers | User | Quick access | PostgreSQL; device cache | Until removed / account deletion | — |
| Reviews (rating, comment, connector, charged flag) | Drivers | User | Public UGC, station ratings | PostgreSQL | Until deleted; **deleted with account** and ratings recomputed | Public (display name + text) |
| Issue reports | Drivers | User | Fault resolution | PostgreSQL | 24 months; reporter id **pseudonymised** on account deletion | Vendor (no reporter identity) |
| **Device location** | All app users | Device (OS permission) | Nearby search, distance | **Not stored** server-side; transient in request; logs truncate to 3 dp; analytics geohash-5 | Request lifetime; truncated logs per log retention | Navigation app (destination only) |
| Search parameters (filters, text) | All users | App | Search; aggregated demand insight | Access logs (no precise location) | 180 days (CERT-In log floor) | Aggregated only |
| Vendor business data (brand, legal name, GSTIN/tax id, address, support contacts) | Vendors | Vendor | Verification, public listing | PostgreSQL | Relationship + 3 years ⚖️ | Public: brand, support contacts |
| Station data, photos | Vendors | Vendor | Public listing | PostgreSQL, object storage + CDN | Until removed (soft-delete kept for audit) | Public |
| Photo EXIF | Vendors | Camera | — | **Stripped before upload** | None | — |
| API keys | Vendors | System | M2M auth | Hash + prefix only | Revoked + 1 year (audit) | — |
| Connector status events | — (not personal) | Vendor / API | Utilisation analytics, disputes | PostgreSQL (partitioned) | 25 months | Vendor (own data) |
| Audit log | Admins, vendor admins | System | Accountability, security | Append-only store | 1 year hot + 2 years archive (≥ 180 days CERT-In floor) | — |
| Analytics events | All users (pseudonymous) | App | Product improvement | Event pipeline/warehouse | 13 months, then aggregated | — |
| Crash reports (v1.1) | All users (pseudonymous) | App | Stability | Processor (DPA) | 90 days | Processor |
| Support correspondence | Users | Email | Support | Helpdesk | 24 months | — |
| Consent records (terms version, analytics choice, timestamps) | All users | System | Proof of consent | PostgreSQL | Life of account + 3 years ⚖️ | — |

**Erasure on account deletion** — profile, vehicles, favourites, reviews, refresh tokens and analytics identity
(`user_id_hash` mapping) deleted; issue reports and audit entries kept with the user reference pseudonymised.

## 5. Location data and consent

| Principle | Implementation |
|---|---|
| Ask in context | Primer screen explains *"to show chargers near you and distances"* before the OS dialog (FR-01); "Not now" never triggers the OS dialog. |
| Foreground only | iOS `NSLocationWhenInUseUsageDescription`; Android `ACCESS_COARSE/FINE_LOCATION`. `ACCESS_BACKGROUND_LOCATION` is **blocked** in the manifest — never requested. |
| Approximate is enough | Works with Android 12+ approximate and iOS "Precise: Off"; distances labelled approximate. |
| App works without it | Default centre + text search (FR-17). |
| Minimise server-side | Coordinates sent only as the search centre; not persisted; logs truncated to 3 dp (≈ 110 m); analytics geohash-5. |
| Revocable | Settings → Privacy shows current status and links to OS settings. |
| Vendor-side camera/photos | Permission requested only when a vendor adds photos; purpose strings describe operator use. |

## 6. App Store & Play Store policy notes

| Policy area | Google Play | Apple App Store | eChargeX status |
|---|---|---|---|
| **Account deletion** | Apps with account creation must offer in-app deletion **and** a web link to request deletion (declared in Data safety) | Apps supporting account creation must allow deletion within the app (Guideline 5.1.1(v)) | FR-08 in-app; web deletion form required before submission |
| **Location** | Foreground location with clear in-app disclosure; background location needs a separate declaration (not applicable — blocked) | Purpose string required; request only when needed (5.1.1, 5.1.5) | Primer + purpose strings present |
| **Privacy disclosures** | Data safety form | Privacy nutrition labels + **privacy manifest** (`PrivacyInfo.xcprivacy`, required-reason APIs) | Prepare from § 4; verify Expo-generated manifest |
| **Tracking** | — | App Tracking Transparency only if tracking across apps | No tracking → no ATT prompt (NFR-34) |
| **User-generated content** | UGC policy: moderation, in-app reporting, policy against objectionable content | Guideline 1.2: filter objectionable content, report mechanism, ability to block abusive users, published contact info | FR-42, FR-43, FR-93; add *block user* in v1.1 ⚠️ |
| **Sign-in** | — | Guideline 4.8: if third-party/social login is offered, an equivalent privacy-focused option (e.g. Sign in with Apple) is required | v1.0 email/password only → N/A; revisit if social login added |
| **Review access** | Provide test credentials | Demo account required for review (2.1) | Use `driver@echargex.demo` / `vendor@echargex.demo` / `admin@echargex.demo` on the review build |
| **Target API level** | Must target a recent Android API level (Play raises the bar yearly) | Built with current Xcode/SDK | Track annually in release checklist |
| **Encryption export** | — | `ITSAppUsesNonExemptEncryption` declared | Set to `false` (standard HTTPS only) |
| **Minimum functionality** | — | 4.2 — must be more than a web wrapper | Native map, offline cache, rich flows ✓ |

## 7. Accessibility commitments

eChargeX commits to **WCAG 2.2 Level AA** (applied to native mobile per W3C guidance on applying WCAG to mobile) and
aligns with Indian accessibility expectations (Rights of Persons with Disabilities Act, 2016; IS 17802 for ICT
accessibility ⚖️).

| WCAG 2.2 criterion | Commitment in eChargeX |
|---|---|
| 1.1.1 Non-text content | Station photos have alt text (station name + "photo n of m"); icons paired with labels |
| 1.3.1 Info & relationships | Headings, lists and form labels exposed to TalkBack/VoiceOver |
| **1.3.4 Orientation** | ⚠️ The app is currently portrait-locked (`orientation: portrait`). Landscape must be supported (at least on tablets) or the lock justified as essential — **gap tracked for v1.1** |
| 1.4.1 Use of colour | Availability and status always shown with icon + text (`CONNECTOR_STATUS_META`) |
| 1.4.3 / 1.4.11 Contrast | Text ≥ 4.5:1, UI components & map pins ≥ 3:1 in light and dark themes |
| 1.4.4 / 1.4.10 Resize & reflow | Dynamic type to 200 %; no fixed-height text containers |
| 2.4.3 Focus order / 2.4.11 Focus not obscured | Logical order; bottom sheets don't hide the focused element |
| **2.5.7 Dragging movements** (new in 2.2) | Every map task possible without dragging: list view, zoom buttons, recenter, search this area button |
| **2.5.8 Target size (minimum)** (new in 2.2) | We exceed it: 44×44 pt minimum for all touchables |
| 3.3.1 / 3.3.3 Error identification & suggestion | Inline, specific form errors (zod messages) |
| **3.3.7 Redundant entry** (new in 2.2) | Vendor wizard pre-fills admin contact into support contact; address reused |
| **3.3.8 Accessible authentication** (new in 2.2) | Password managers and paste allowed; no cognitive puzzles/CAPTCHAs |
| 4.1.2 Name, role, value | `accessibilityRole`, `accessibilityLabel`, `accessibilityState` on all controls |
| Motion | Respect OS reduce-motion for map fly-to and sheet animations |

Verification: automated lint rules + component tests for labels, manual TalkBack/VoiceOver scripts per release,
annual external audit.

## 8. Security controls summary

| Domain | Control | Reference |
|---|---|---|
| **Identity & auth** | Argon2id password hashing; login throttling; JWT access (15 min) + rotating refresh (30 days) with reuse detection and family revocation; sign-out revokes | ASVS V2/V3, NFR-22/23 |
| **Authorisation** | RBAC (`DRIVER`, `VENDOR_ADMIN`, `PLATFORM_ADMIN`) enforced server-side; tenant isolation by `vendorId` on every vendor query; role never accepted from client input | ASVS V4, NFR-26 |
| **M2M auth** | Vendor API keys: prefixed, hashed at rest, scoped (`stations:read`, `stations:write`, `status:write`), revocable, last-used tracking, per-key rate limits | NFR-24 |
| **Transport** | TLS 1.2+ (1.3 preferred), HSTS; certificate pinning evaluated for v1.1 | MASVS-NETWORK |
| **Mobile storage** | Tokens only in `expo-secure-store` (Keychain / Android Keystore); persisted query cache excludes secrets and private vendor data; API-key secret never persisted on device | MASVS-STORAGE |
| **Input validation** | DTO validation on every endpoint (whitelist, reject unknown fields), shared zod schemas on client; parameterised SQL via ORM | ASVS V5 |
| **Abuse protection** | Rate limits (IP, user, key); WAF; pagination and radius caps (`MAX_PAGE_SIZE` 200, 200 km); DB statement timeouts | NFR-25 |
| **Secrets** | Cloud secret manager; no secrets in repo or app bundle; rotation runbook | NFR-28 |
| **Logging & audit** | Structured logs with trace id, PII redaction (tokens, passwords, emails, precise coordinates); append-only audit log | NFR-27, NFR-71 |
| **Supply chain** | Lockfiles, dependency audit and secret scanning in CI, SAST; mobile binary scan (MobSF-style) before release | — |
| **Testing** | Threat model ([STRIDE](../architecture/system-architecture.md#82-stride-threat-model-summary)); third-party pen test before GA; remediation SLAs: critical 48 h, high 7 days, medium 30 days | — |
| **Data protection** | Encryption at rest (DB, backups, object storage); least-privilege IAM; PITR backups | NFR-11 |
| **Vendor trust** | GSTIN checksum validation, manual verification, suspension, audit | FR-51, FR-90…92 |

## 9. Other regulatory notes (India)

| Area | Note |
|---|---|
| **CERT-In Directions (2022)** | Report specified cyber incidents to CERT-In within **6 hours** of noticing; maintain ICT system logs for **180 days** (in India); synchronise clocks to NTP. Built into logging and IR runbook. ⚖️ |
| **IT Act, 2000 & Intermediary Rules** | Reviews make eChargeX an intermediary for UGC: publish rules/terms, grievance officer, act on lawful takedown requests within prescribed timelines. ⚖️ |
| **Consumer protection** | Tariffs shown must be clear; we display vendor-declared prices "incl. taxes" with last-updated time and a disclaimer that the operator's price at the charger prevails. |
| **Payments (v2.0)** | Use a licensed payment aggregator; RBI rules on card storage/tokenisation apply to the partner; no card data handled by eChargeX. |

## 10. Pre-GA compliance checklist

- [ ] Privacy notice and terms (version `2026-12-01`) published; in-app links live.
- [ ] Web account-deletion request page live; Play Data safety and Apple privacy labels completed from § 4.
- [ ] Grievance officer and contact published.
- [ ] DPAs signed with all processors; hosting in India region confirmed.
- [ ] Retention jobs implemented and tested (deletion ≤ 30 days).
- [ ] Pen test completed; no open critical/high findings.
- [ ] Accessibility audit (TalkBack + VoiceOver) passed; orientation gap decision recorded.
- [ ] Incident runbook includes CERT-In 6-hour and DPDP Board/principal notification steps.
- [ ] UGC: report review, moderation queue, objectionable-content policy live.
