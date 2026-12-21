# eChargeX — Epics & User Stories (v1.0)

> Format: *As a … I want … so that …*, acceptance criteria in **Given / When / Then**, priority in **MoSCoW**,
> estimate in **story points** (Fibonacci; 1 SP ≈ ½ ideal dev-day incl. tests). Each story traces to PRD
> requirements (FR-xx). Personas: [personas-and-journeys.md](./personas-and-journeys.md).

## Summary

| Epic | Name | Stories | Must SP | Should SP | Could SP | Total SP |
|---|---|---|---|---|---|---|
| E1 | Onboarding & Auth | 8 | 23 | 3 | 0 | 26 |
| E2 | Discover (map / list / search / filters) | 10 | 34 | 5 | 0 | 39 |
| E3 | Station Details | 7 | 14 | 8 | 0 | 22 |
| E4 | Favourites & Vehicles | 5 | 9 | 2 | 3 | 14 |
| E5 | Reviews & Issue Reporting | 5 | 11 | 3 | 2 | 16 |
| E6 | Vendor Onboarding & Verification | 5 | 9 | 6 | 0 | 15 |
| E7 | Station Management | 8 | 27 | 2 | 0 | 29 |
| E8 | Live Availability & Integrations | 7 | 14 | 10 | 0 | 24 |
| E9 | Vendor Analytics | 4 | 11 | 3 | 0 | 14 |
| E10 | Platform Admin | 6 | 14 | 3 | 2 | 19 |
| E11 | Settings, Accessibility & Localisation | 7 | 15 | 4 | 0 | 19 |
| | **Total** | **72** | **181** | **49** | **7** | **237** |

**Definition of Ready:** story has persona, AC, FR link, design reference (or "follows design system"),
analytics events named ([taxonomy](./metrics-and-analytics.md#6-event-taxonomy)), and API contract identified in
`packages/shared/src/domain.ts`. **Definition of Done:** see [release-and-qa-plan.md § 5](./release-and-qa-plan.md#5-definition-of-done).

---

## E1 — Onboarding & Auth

#### US-1.1 · First-run onboarding with location primer
**Must** · **3 SP** · FR-01
As a **first-time driver**, I want a short introduction that explains why the app needs my location, so that I
can make an informed choice before the system dialog appears.
- **Given** a fresh install **When** I open the app **Then** I see ≤ 3 value screens with a visible *Skip*.
- **Given** I reach the location primer **When** I tap *Allow location* **Then** the OS "while using the app" dialog appears; **When** I tap *Not now* **Then** no OS dialog is shown and the map opens at the default centre.
- **Given** onboarding was completed or skipped **When** I relaunch **Then** onboarding is not shown again.

#### US-1.2 · Browse as a guest
**Must** · **2 SP** · FR-02
As a **driver trying the app**, I want to browse chargers without creating an account, so that I can judge its value first.
- **Given** I am not signed in **When** I use map, list, search, filters or details **Then** everything works without prompts.
- **Given** I am a guest **When** I tap *Favourite*, *Write review* or *Report issue* **Then** I see a sign-in sheet, and **after** signing in the original action completes.

#### US-1.3 · Register as a driver
**Must** · **3 SP** · FR-03
As a **driver**, I want to create an account with my email, so that my favourites, vehicles and reviews are saved.
- **Given** the registration form **When** I submit a password that doesn't meet policy **Then** I see the unmet rule inline and the form is not submitted.
- **Given** valid details and accepted terms **When** I submit **Then** I am signed in as `DRIVER` and land on the map.
- **Given** the email is already registered **When** I submit **Then** the API returns `CONFLICT` and I see "An account with this email already exists — sign in or reset your password" (registration is rate-limited per IP to limit account enumeration).

#### US-1.4 · Sign in (incl. demo accounts)
**Must** · **2 SP** · FR-04
As a **returning user**, I want to sign in with email and password, so that I get my role-specific experience.
- **Given** correct credentials **When** I sign in **Then** I land on my role's home (US-1.6).
- **Given** wrong credentials **When** I sign in **Then** I see "Email or password is incorrect" and auth endpoints are throttled (default 10 requests/min per client, `RATE_LIMITED` beyond).
- **Given** demo mode **When** I open sign-in **Then** I can one-tap fill driver / vendor / admin demo accounts.

#### US-1.5 · Stay signed in securely
**Must** · **5 SP** · FR-05
As a **signed-in user**, I want my session to persist and refresh silently, so that I'm not asked to log in repeatedly.
- **Given** an expired access token **When** any request returns `UNAUTHENTICATED` **Then** the app refreshes once (single-flight for concurrent requests) and retries transparently.
- **Given** the refresh token is invalid or reused **When** refresh fails **Then** I am signed out, tokens are wiped from secure storage, and I see the sign-in screen with my previous route preserved.
- **Given** I tap *Sign out* **Then** the refresh token is revoked server-side and local tokens and private cached data are cleared.

#### US-1.6 · Role-based home
**Must** · **3 SP** · FR-06
As a **vendor admin or platform admin**, I want the app to open my workspace, so that I can work without navigating through driver screens.
- **Given** role `VENDOR_ADMIN` **When** I sign in **Then** I land on the vendor dashboard and can switch to *Driver view*.
- **Given** role `PLATFORM_ADMIN` **When** I sign in **Then** I land on the verification queue.
- **Given** a `DRIVER` **When** I deep-link to a vendor or admin route **Then** I am redirected to my home with no data exposed.

#### US-1.7 · Reset my password
**Should** · **3 SP** · FR-07
As a **user who forgot my password**, I want to reset it by email, so that I can regain access.
- **Given** I request a reset **When** the email exists or not **Then** I always see the same confirmation message.
- **Given** a valid reset code **When** I set a new password **Then** all existing refresh tokens are revoked.

#### US-1.8 · Delete my account
**Must** · **5 SP** · FR-08
As a **user**, I want to delete my account from within the app, so that my personal data is erased (store & DPDP requirement).
- **Given** Settings → Privacy **When** I choose *Delete account* **Then** I see what will be deleted (profile, vehicles, favourites, reviews) and must re-enter my password.
- **Given** confirmation **When** deletion succeeds **Then** I am signed out, local data is wiped, and the server completes erasure within 30 days.
- **Given** I am the only admin of a vendor **When** I try to delete **Then** I am told to contact support / transfer ownership first.

---

## E2 — Discover (map / list / search / filters)

#### US-2.1 · See chargers near me on a map
**Must** · **8 SP** · FR-10, FR-16
As a **driver**, I want a map of chargers around me, so that I can see my options at a glance.
- **Given** location is granted **When** the map loads **Then** it centres on me and shows stations within 25 km as clustered pins.
- **Given** pins **Then** each conveys availability by colour **and** glyph, with an accessible label "Station name, 2 of 4 available, 60 kilowatts".
- **Given** a cluster **When** I tap it **Then** the map zooms to expand it; **Given** a pin **When** I tap it **Then** a preview card shows name, network, distance, `x of y available`, max kW, from-price and open-now.
- **Given** 5,000 stations in the source **When** I pan and zoom **Then** rendering stays at 60 fps on the reference device (NFR-02).

#### US-2.2 · Switch to a list and sort
**Must** · **5 SP** · FR-11
As a **driver**, I want a list of the same results, so that I can compare stations precisely.
- **Given** results on the map **When** I toggle *List* **Then** the same result set appears with the same filters, sorted by distance.
- **When** I choose sort *Power* / *Price* / *Rating* **Then** the list reorders (price ascending, power and rating descending; ties by distance).
- **Given** 200 results **When** I scroll **Then** the list is virtualised and scrolls without dropped frames.

#### US-2.3 · Search by name, network or place
**Must** · **3 SP** · FR-12
As a **driver**, I want to type a station, network or locality, so that I can find a specific place quickly.
- **Given** I type ≥ 2 characters **When** I pause 300 ms **Then** results update (debounced) and matching text is highlighted.
- **Given** a city name **When** I search **Then** stations in that city are returned even if beyond my current radius.

#### US-2.4 · Filter by connector and power
**Must** · **5 SP** · FR-13
As a **driver**, I want to filter by my connector and minimum power, so that I only see chargers I can use at a useful speed.
- **Given** the filter sheet **When** I select CCS2 and *50 kW+* **Then** only stations with at least one CCS2 connector ≥ 50 kW are shown, and the filter button shows a count badge "2".
- **When** I tap *Reset* **Then** all filters clear and the full result set returns.

#### US-2.5 · Filter by availability, hours, amenities, networks, rating and parking
**Must** · **5 SP** · FR-13
As a **driver**, I want richer filters, so that the results fit my situation (night-time, with a café, a network I trust).
- **Given** *Available now* **Then** only stations with ≥ 1 `AVAILABLE` connector (matching other connector filters) are shown.
- **Given** *Open now* or *24×7 only* **Then** opening hours are evaluated including overnight periods.
- **Given** amenities, networks, minimum rating or free parking selected **Then** all selected criteria are combined with AND (amenities: station has all selected).

#### US-2.6 · "Fits my vehicle"
**Should** · **3 SP** · FR-14
As a **driver with a saved vehicle**, I want results to match my car's connectors automatically, so that I don't set filters every time.
- **Given** a primary vehicle with CCS2 and Type 2 **When** I open the map **Then** the *Fits my vehicle* chip is on and connector filters = {CCS2, Type 2}.
- **When** I switch the chip off **Then** connector filters return to my manual selection.

#### US-2.7 · Search this area
**Must** · **3 SP** · FR-15
As a **driver planning ahead**, I want to search where I've moved the map, so that I can check chargers at my destination.
- **Given** I pan more than ~30 % of the viewport away from the last search centre **Then** a *Search this area* button appears.
- **When** I tap it **Then** a search runs at the map centre with the radius fitted to the visible region (≤ 200 km).

#### US-2.8 · Use the app without location
**Must** · **3 SP** · FR-17
As a **driver who denied location**, I want the app still to work, so that I can search manually.
- **Given** location is denied **When** the map opens **Then** it centres on the default city, a dismissible banner offers *Enable location* (opens OS settings), and distances are hidden or computed from the map centre with a label.
- **Given** only approximate location **Then** search works and distances are labelled "approx.".

#### US-2.9 · Availability stays current
**Must** · **2 SP** · FR-18
As a **driver**, I want availability to refresh while I'm looking, so that I don't act on stale information.
- **Given** the map or list is focused **Then** results refetch at most every 60 s; **Given** the app is backgrounded **Then** polling stops.
- **When** I pull to refresh **Then** results refetch immediately and a timestamp updates.

#### US-2.10 · Helpful empty states
**Should** · **2 SP** · FR-19
As a **driver with strict filters**, I want suggestions when nothing matches, so that I'm not stuck.
- **Given** zero results **Then** I see which filter to relax with the number of stations it would reveal, and a *Reset filters* action.

---

## E3 — Station Details

#### US-3.1 · View station details
**Must** · **5 SP** · FR-20
As a **driver**, I want everything about a station on one screen, so that I can decide whether to go.
- **Given** I open a station **Then** I see photos, name, network with verified badge, address, distance, opening hours with *Open now/Closed · opens 06:00*, access type, parking fee & notes, phone and amenities.
- **Given** I came from a preview card **Then** the header renders instantly from cached data while the full record loads.
- **Given** the station is `CUSTOMERS_ONLY`/`RESIDENTS_ONLY`/`FLEET_ONLY` **Then** a prominent access notice is shown.

#### US-3.2 · See connectors with status, power and price
**Must** · **3 SP** · FR-21
As a **driver**, I want each connector's status, power and tariff, so that I know what I'll get and pay.
- **Given** a station **Then** connectors are grouped by type and power with status icon + label, max kW, and tariff (₹/kWh, plus per-minute, session and idle fees when present) marked "incl. taxes".
- **Given** a connector **Then** its last-updated time is shown ("Updated 3 min ago").

#### US-3.3 · Navigate to the station
**Must** · **3 SP** · FR-22
As a **driver**, I want one tap to start navigation in my maps app, so that I can drive there immediately.
- **Given** Android **When** I tap *Navigate* **Then** Google Maps opens in navigation mode to the station coordinates; if not installed, a `geo:` intent or browser maps URL opens.
- **Given** iOS **Then** Apple Maps opens by default, or Google Maps if set as preferred and installed.
- **Then** a `navigation_started` event is recorded with station availability at hand-off.

#### US-3.4 · Share a station
**Should** · **2 SP** · FR-23
As a **driver**, I want to share a station with a friend, so that we can meet or they can charge there.
- **When** I tap *Share* **Then** the OS share sheet opens with the station name, address and a deep link.

#### US-3.5 · Read reviews and vendor replies
**Must** · **3 SP** · FR-24
As a **driver**, I want recent reviews, so that I can judge reliability from other drivers' experience.
- **Given** a station with reviews **Then** I see the average rating, count, and the 3 most recent reviews incl. "Charged successfully ✓/✗" and any vendor reply.
- **When** I tap *See all* **Then** a paginated list loads.

#### US-3.6 · Know how fresh the status is
**Should** · **3 SP** · FR-25
As a **driver**, I want to know when status was last confirmed, so that I can judge whether to trust it.
- **Given** a connector's `lastStatusAt` is older than 15 min **Then** "Updated N min/h ago" is shown in neutral tone.
- **Given** older than 24 h **Then** status reads "Not recently confirmed" and the connector does not satisfy *Available now*.

#### US-3.7 · Open a station from a link
**Should** · **3 SP** · FR-26
As a **driver who received a link**, I want it to open the station in the app, so that I don't need to search.
- **Given** `echargex://station/{id}` **When** the app is cold or warm **Then** the details screen opens (with back navigation to the map).
- **Given** the id no longer exists or is unpublished **Then** I see "This station is no longer available" with *Find nearby chargers*.

---

## E4 — Favourites & Vehicles

#### US-4.1 · Favourite a station
**Must** · **3 SP** · FR-30
As a **signed-in driver**, I want to save stations I use, so that I can check them quickly.
- **When** I tap the heart on a preview card, list row or details **Then** it toggles optimistically and syncs; on failure it reverts with a toast.

#### US-4.2 · See favourites with live availability
**Must** · **3 SP** · FR-30, FR-32
As a **commuter**, I want my favourites in one list with current availability, so that I can pick one before leaving.
- **Given** the Favourites tab **Then** each station shows availability, distance and freshness, refreshed on focus.
- **Given** I'm offline **Then** the last synced list shows with an "as of" timestamp.

#### US-4.3 · Add my vehicle
**Must** · **3 SP** · FR-31
As a **driver**, I want to add my EV, so that filters match its connectors.
- **Given** the vehicle form **When** I enter make, model and ≥ 1 connector type **Then** the vehicle is saved; the first vehicle becomes primary automatically.
- **Given** invalid battery size (≤ 0 or > 300 kWh) **Then** inline validation blocks save.

#### US-4.4 · Manage multiple vehicles
**Should** · **2 SP** · FR-31
As a **household with two EVs**, I want to switch the primary vehicle, so that filters follow the car I'm driving.
- **When** I set another vehicle as primary **Then** exactly one vehicle is primary and *Fits my vehicle* uses it.
- **When** I delete the primary vehicle **Then** the next vehicle (if any) becomes primary.

#### US-4.5 · Pick my vehicle from a catalogue
**Could** · **3 SP** · FR-33
As a **driver**, I want to pick my model from a list, so that connectors are pre-filled correctly.
- **Given** I type a model **Then** suggestions appear and selecting one pre-fills connector types and battery size (editable).

---

## E5 — Reviews & Issue Reporting

#### US-5.1 · Rate and review a station
**Must** · **5 SP** · FR-40
As a **driver who charged**, I want to leave a rating and comment, so that others benefit from my experience.
- **Given** I'm signed in **When** I submit 1–5 stars with optional comment, connector and *Charged successfully?* **Then** the review appears at the top and the station's rating summary updates.
- **Given** I already reviewed this station **When** I submit again **Then** my existing review is updated, not duplicated.
- **Given** a comment > 1,000 characters **Then** submission is blocked with a counter.

#### US-5.2 · Report an issue
**Must** · **3 SP** · FR-41
As a **driver at a broken charger**, I want to report it in seconds, so that others are warned and the operator fixes it.
- **Given** station details **When** I tap *Report issue* **Then** I choose a category, optionally a connector and description, and submit.
- **Then** I see a confirmation and the vendor's issue inbox shows the report as `OPEN`.

#### US-5.3 · Report an abusive review
**Must** · **3 SP** · FR-42
As a **driver or vendor**, I want to flag abusive or fake reviews, so that the platform stays trustworthy.
- **When** I choose *Report* on a review and pick a reason **Then** it enters the moderation queue; the same user cannot report the same review twice.

#### US-5.4 · Content safety on reviews
**Should** · **3 SP** · FR-43
As **trust & safety**, I want basic automated checks, so that obvious abuse never goes live.
- **Given** a review containing a phone number, URL or profanity-list match **Then** it is rejected with guidance or the matched content is masked.
- **Given** > 5 reviews by one user in 1 hour **Then** further submissions are rate-limited (`RATE_LIMITED`).

#### US-5.5 · Track my issue report
**Could** · **2 SP** · FR-44
As a **driver who reported a fault**, I want to see its progress, so that I know if the charger is fixed.
- **Given** Account → My reports **Then** I see each report's status (`OPEN` / `ACKNOWLEDGED` / `RESOLVED`).

---

## E6 — Vendor Onboarding & Verification

#### US-6.1 · Register my charging business
**Must** · **5 SP** · FR-50, FR-51
As a **CPO operations manager**, I want to register my company in the app, so that I can list my stations.
- **Given** the vendor registration wizard **When** I enter admin details and company details (brand, legal name, tax id, support email/phone, address, brand colour) and accept terms **Then** my account (`VENDOR_ADMIN`) and vendor (`PENDING`) are created.
- **Given** country `IN` **When** the GSTIN fails format or checksum **Then** I see "Enter a valid 15-character GSTIN".
- **Given** a vendor with the same tax id exists **Then** I see `CONFLICT` guidance to contact support.

#### US-6.2 · Understand my verification status
**Must** · **2 SP** · FR-52, FR-53
As a **pending vendor**, I want to know where I stand, so that I'm not left guessing.
- **Given** status `PENDING` **Then** the dashboard shows "Under review — usually within 2 business days" and what I can do meanwhile.
- **Given** `REJECTED` or `SUSPENDED` **Then** the reason (`statusReason`) and next step are shown.

#### US-6.3 · Prepare stations while pending
**Must** · **2 SP** · FR-52
As a **pending vendor**, I want to build my stations before approval, so that I can go live the moment I'm verified.
- **Given** `PENDING` **When** I create a station **Then** it saves unpublished; **When** I try to publish **Then** I see "Publishing unlocks after verification" (`VENDOR_NOT_APPROVED`).

#### US-6.4 · Resubmit after rejection
**Should** · **3 SP** · FR-54
As a **rejected vendor**, I want to fix my details and resubmit, so that I can still join.
- **Given** `REJECTED` **When** I edit details and tap *Resubmit* **Then** status returns to `PENDING` and the queue shows it as a resubmission.

#### US-6.5 · Edit vendor profile
**Should** · **3 SP** · FR-55
As a **vendor admin**, I want to keep support contacts and branding current, so that drivers can reach us.
- **When** I change support phone, email, website, colour or logo **Then** changes are live immediately.
- **When** I change legal name or tax id **Then** the vendor returns to `PENDING` re-verification, stations stay published, and admins are notified.

---

## E7 — Station Management

#### US-7.1 · Create a station
**Must** · **8 SP** · FR-60
As a **vendor admin**, I want to add a station with location and details, so that drivers can find it.
- **Given** the station editor **When** I set the pin on a map (or *Use my location*), address, name, access type and parking info **Then** I can save a draft.
- **Given** required fields are missing **Then** inline errors point to them (zod schema shared with API validation).
- **Given** coordinates outside valid ranges or 0,0 **Then** save is blocked.

#### US-7.2 · Set opening hours
**Must** · **3 SP** · FR-60
As a **vendor admin**, I want to set 24×7 or weekly hours incl. overnight, so that *Open now* is accurate.
- **Given** *24×7* off **When** I add periods per weekday (e.g. Fri 20:00 → 02:00) **Then** they save and the driver app evaluates overnight periods correctly.
- **Given** overlapping periods on the same day **Then** validation blocks save.

#### US-7.3 · Manage connectors and tariffs
**Must** · **5 SP** · FR-61
As a **vendor admin**, I want to describe each connector and its price, so that drivers know compatibility and cost.
- **When** I pick a connector type **Then** power type options are limited to those valid for that type (e.g. CCS2 → DC).
- **Given** a new connector **Then** an EVSE id is generated (`IN*<party>*E<n>*<k>`) unique within my vendor; I may override it with a unique value.
- **Given** tariff **Then** price per kWh is required (≥ 0, currency defaulted from vendor country); per-minute, session and idle fees are optional.

#### US-7.4 · Add station photos
**Must** · **5 SP** · FR-60, FR-66
As a **vendor admin**, I want to add photos, so that drivers recognise the site on arrival.
- **When** I add from camera or gallery **Then** images are resized (≤ 1600 px long edge), EXIF (incl. GPS) stripped, and uploaded; max 10 per station.
- **When** I reorder or delete photos **Then** the first photo becomes the cover.

#### US-7.5 · Publish or unpublish a station
**Must** · **2 SP** · FR-62
As a **vendor admin**, I want to control visibility, so that only ready stations appear to drivers.
- **Given** an approved vendor and ≥ 1 connector **When** I publish **Then** the station appears in driver search within 60 s.
- **Given** no photos **When** I publish **Then** I see a recommendation warning but can continue.

#### US-7.6 · Quickly update connector status
**Must** · **2 SP** · FR-63
As a **site manager without an integration**, I want to flip a connector's status, so that drivers aren't sent to a broken charger.
- **When** I set a connector to *Out of service* **Then** `lastStatusAt` updates, a status event (`source = VENDOR_PORTAL`) is stored, and drivers see it on next refresh.

#### US-7.7 · See all my stations
**Must** · **2 SP** · FR-65
As a **vendor admin**, I want a searchable list of my stations with status, so that I can spot problems.
- **Then** each row shows name, city, published/draft, `x of y available`, open issues count.

#### US-7.8 · Delete a station
**Should** · **2 SP** · FR-64
As a **vendor admin**, I want to remove a decommissioned station, so that drivers aren't misled.
- **When** I delete and confirm by typing the station name **Then** it disappears from all lists (soft-deleted, retained for audit).

---

## E8 — Live Availability & Integrations

#### US-8.1 · Create an API key
**Must** · **3 SP** · FR-70
As a **vendor admin**, I want to create a scoped API key, so that our systems can update eChargeX automatically.
- **When** I enter a label and choose scopes **Then** the full secret is shown **once** with *Copy* and a warning; afterwards only the prefix is visible.
- **Given** a `PENDING` vendor **Then** key creation is allowed but status pushes affect only unpublished stations until approval.

#### US-8.2 · Revoke an API key
**Must** · **1 SP** · FR-70
As a **vendor admin**, I want to revoke a key immediately, so that a leaked key can't be abused.
- **When** I revoke **Then** subsequent calls with that key return `UNAUTHENTICATED` within 60 s and the key shows *Revoked* with timestamp.

#### US-8.3 · Push a connector status
**Must** · **5 SP** · FR-71, FR-76
As an **integration engineer**, I want to update a connector status by EVSE id, so that drivers see live availability.
- **Given** a valid key with `status:write` **When** I send status for an EVSE my vendor owns **Then** I get `200` with the updated connector and `lastStatusAt`.
- **Given** an EVSE of another vendor or unknown **Then** `404 NOT_FOUND`; **Given** missing scope **Then** `403 FORBIDDEN`.
- **Given** an `observedAt` older than the stored `lastStatusAt` **Then** the update is ignored and the response says so (no error).
- **Given** > configured rate **Then** `429 RATE_LIMITED` with `Retry-After`.

#### US-8.4 · Push statuses in bulk
**Should** · **5 SP** · FR-72
As an **integration engineer at a large CPO**, I want to reconcile many connectors in one call, so that we stay within rate limits.
- **Given** ≤ 500 items **When** I post a batch **Then** I receive a per-item result (`updated` / `ignored_stale` / `not_found` / `invalid`) and partial failures don't fail the batch.

#### US-8.5 · Read and upsert stations via API
**Should** · **5 SP** · FR-73
As an **integration engineer**, I want to sync our station catalogue, so that listings mirror our CSMS.
- **Given** `stations:read` **Then** I can list my vendor's stations incl. connectors and EVSE ids.
- **Given** `stations:write` **When** I upsert a station with the same DTO as the app **Then** it's validated identically and audit-logged with actor = API key.

#### US-8.6 · Explore API docs and sandbox
**Must** · **2 SP** · FR-74
As an **integration engineer**, I want OpenAPI docs and a sandbox, so that I can build and test without touching production.
- **Given** the preview environment **Then** OpenAPI UI documents every endpoint, auth scheme, error code and example; sandbox keys never affect production.

#### US-8.7 · Keep a status history
**Must** · **3 SP** · FR-75
As a **vendor and as eChargeX**, we want every status change recorded, so that utilisation can be computed and disputes resolved.
- **When** status changes via app or API **Then** an event (connector, from, to, source, actor, observedAt, receivedAt) is appended; history is never edited.

---

## E9 — Vendor Analytics

#### US-9.1 · See my network at a glance
**Must** · **5 SP** · FR-80
As a **vendor admin**, I want a dashboard, so that I know how my network performs.
- **Then** I see stations (published/total), connectors by status, average rating, 7-day utilisation %, open issues, and 7-day sessions / energy / revenue charts labelled *estimated* (derived from occupancy) until session data exists.
- **Given** zero stations **Then** the dashboard shows an onboarding checklist instead of empty charts.

#### US-9.2 · Reply to reviews
**Must** · **3 SP** · FR-81
As a **vendor admin**, I want to respond publicly to reviews, so that I can resolve concerns and show we care.
- **When** I reply to a review **Then** the reply appears under it in the driver app with "Response from <vendor>"; I can edit my reply.

#### US-9.3 · Work the issue inbox
**Must** · **3 SP** · FR-82
As a **vendor admin**, I want to triage driver-reported issues, so that faults are fixed fast.
- **Given** the inbox filtered by `OPEN` **When** I acknowledge **Then** status → `ACKNOWLEDGED`; **When** I resolve **Then** → `RESOLVED` with optional note; counts update on the dashboard.
- **Given** an issue on a specific connector **Then** I can set that connector *Out of service* from the issue screen.

#### US-9.4 · Understand driver demand per station
**Should** · **3 SP** · FR-83
As a **vendor admin**, I want to see views and navigations per station, so that I can prioritise maintenance and expansion.
- **Then** each station shows 7/30-day views and navigation starts (aggregated, no driver identities).

---

## E10 — Platform Admin

#### US-10.1 · Work the verification queue
**Must** · **3 SP** · FR-90
As a **platform admin**, I want pending vendors oldest-first, so that we meet the 2-business-day SLA.
- **Then** each row shows brand, legal name, tax id, country, submitted time and age; items older than 48 h are highlighted.

#### US-10.2 · Approve or reject a vendor
**Must** · **3 SP** · FR-90
As a **platform admin**, I want to approve or reject with a reason, so that decisions are fair and explained.
- **When** I approve **Then** status → `APPROVED`, vendor is notified, and publishing unlocks.
- **When** I reject **Then** a reason (≥ 10 chars) is mandatory and shown to the vendor.

#### US-10.3 · Suspend or reinstate a vendor
**Must** · **3 SP** · FR-91
As a **platform admin**, I want to suspend a vendor, so that harmful listings disappear immediately.
- **When** I suspend with a reason **Then** all the vendor's stations vanish from driver search within 60 s, API keys stop authorising writes, and the vendor sees the reason.
- **When** I reinstate **Then** previously published stations reappear.

#### US-10.4 · Audit trail
**Must** · **5 SP** · FR-92
As **compliance**, I want an immutable log of privileged actions, so that we can investigate incidents and disputes.
- **Given** any admin action, vendor station/key change or API-key write **Then** an audit record (actor, role/key, action, target, before/after diff, reason, IP hash, trace id, timestamp) is appended and cannot be modified via the API.

#### US-10.5 · Moderate reported reviews
**Should** · **3 SP** · FR-93
As a **platform admin**, I want to hide or restore reported reviews, so that UGC stays within policy.
- **When** I hide a review **Then** it disappears from drivers, the station rating recomputes, and the author is notified.

#### US-10.6 · Platform overview
**Could** · **2 SP** · FR-94
As a **platform admin**, I want headline counts, so that I can monitor marketplace health.
- **Then** I see vendors by status, published stations, connectors, drivers, open reports.

---

## E11 — Settings, Accessibility & Localisation

#### US-11.1 · Choose appearance
**Must** · **2 SP** · FR-100
As a **user**, I want light, dark or system theme, so that the app is comfortable day and night.
- **When** I choose *Dark* **Then** the app and the map style switch immediately and the choice persists.

#### US-11.2 · Units and language
**Should** · **3 SP** · FR-101
As a **user**, I want distance units and language that suit me, so that information is easy to read.
- **When** I switch to miles **Then** all distances and radius labels update.
- **Given** the language list **Then** English is available and the device locale is respected for number, currency and date formats.

#### US-11.3 · Preferred navigation app
**Should** · **1 SP** · FR-102
As a **driver**, I want to choose my maps app, so that *Navigate* opens the one I use.

#### US-11.4 · Privacy centre
**Must** · **3 SP** · FR-103
As a **user**, I want to see and control how my data is used, so that I trust the app.
- **Then** I see location permission status (with *Open settings*), an analytics opt-out toggle (effective immediately), links to the privacy policy and terms, and *Request my data*.

#### US-11.5 · About and demo controls
**Must** · **2 SP** · FR-104
As a **tester or support agent**, I want to see version, build and environment, so that issues are reproducible.
- **Given** demo mode **Then** a *DEMO* badge is visible in Settings and *Reset demo data* restores the seed dataset after confirmation.

#### US-11.6 · Use the app with a screen reader
**Must** · **5 SP** · FR-105
As a **driver using TalkBack or VoiceOver**, I want every control labelled and every map task available as a list, so that I can use eChargeX independently.
- **Given** a screen reader **Then** all touchables announce role + label + state (e.g. "Favourite, toggle button, selected").
- **Given** the map **Then** the list view, search and filters give equal access to all stations (no drag needed).

#### US-11.7 · Large text and reduced motion
**Must** · **3 SP** · FR-105
As a **user with low vision or motion sensitivity**, I want large text and calm transitions, so that the app is usable for me.
- **Given** system font scale 200 % **Then** no text is truncated without access to the full value, and no content overlaps.
- **Given** *Reduce motion* **Then** map fly-to animations and sheet springs are replaced by instant transitions.

---

## Traceability matrix

| FR | Stories | FR | Stories | FR | Stories |
|---|---|---|---|---|---|
| FR-01 | US-1.1 | FR-26 | US-3.7 | FR-63 | US-7.6 |
| FR-02 | US-1.2 | FR-30 | US-4.1, US-4.2 | FR-64 | US-7.8 |
| FR-03 | US-1.3 | FR-31 | US-4.3, US-4.4 | FR-65 | US-7.7 |
| FR-04 | US-1.4 | FR-32 | US-4.2 | FR-66 | US-7.4 |
| FR-05 | US-1.5 | FR-33 | US-4.5 | FR-70 | US-8.1, US-8.2 |
| FR-06 | US-1.6 | FR-40 | US-5.1 | FR-71 | US-8.3 |
| FR-07 | US-1.7 | FR-41 | US-5.2 | FR-72 | US-8.4 |
| FR-08 | US-1.8 | FR-42 | US-5.3 | FR-73 | US-8.5 |
| FR-10 | US-2.1 | FR-43 | US-5.4 | FR-74 | US-8.6 |
| FR-11 | US-2.2 | FR-44 | US-5.5 | FR-75 | US-8.7 |
| FR-12 | US-2.3 | FR-50 | US-6.1 | FR-76 | US-8.3 |
| FR-13 | US-2.4, US-2.5 | FR-51 | US-6.1 | FR-80 | US-9.1 |
| FR-14 | US-2.6 | FR-52 | US-6.2, US-6.3 | FR-81 | US-9.2 |
| FR-15 | US-2.7 | FR-53 | US-6.2 | FR-82 | US-9.3 |
| FR-16 | US-2.1 | FR-54 | US-6.4 | FR-83 | US-9.4 |
| FR-17 | US-2.8 | FR-55 | US-6.5 | FR-90 | US-10.1, US-10.2 |
| FR-18 | US-2.9 | FR-60 | US-7.1, US-7.2, US-7.4 | FR-91 | US-10.3 |
| FR-19 | US-2.10 | FR-61 | US-7.3 | FR-92 | US-10.4 |
| FR-20 | US-3.1 | FR-62 | US-7.5 | FR-93 | US-10.5 |
| FR-21 | US-3.2 | | | FR-94 | US-10.6 |
| FR-22 | US-3.3 | | | FR-100 | US-11.1 |
| FR-23 | US-3.4 | | | FR-101 | US-11.2 |
| FR-24 | US-3.5 | | | FR-102 | US-11.3 |
| FR-25 | US-3.6 | | | FR-103 | US-11.4 |
| | | | | FR-104 | US-11.5 |
| | | | | FR-105 | US-11.6, US-11.7 |
