# Monetisation — commission business model

> **Source of truth:** `packages/shared/src/commerce.ts` (`DEFAULT_COMMISSION_PLANS`, `computeCommission`,
> `COMMISSION_TAX_PCT`, `computeSessionCost`). Numbers below are derived from it; if the code changes,
> the code wins. This model **supersedes the pricing hypotheses** in
> [market-and-business.md § 5.3](./market-and-business.md#53-vendor-tiers-pricing-hypotheses--validate-with-design-partners)
> (the discovery-is-free principles of § 5.1 still hold).
> Markers: *(assumption)* = modelling input to validate; ⚖️ = needs tax/legal confirmation.

## 1. How eChargeX makes money

Drivers pay **inside the app** (wallet top-up via UPI / card / netbanking) for charging sessions,
reservations and partner services. For every paid transaction the platform keeps a **commission**
set by the partner's plan, plus **GST on that commission**; the remainder is **paid out to the partner**.
Drivers always see the partner's GST-inclusive price — never the commission line.

```
Driver pays ₹ gross (GST-inclusive retail price set by the partner)
   └─ eChargeX commission = round(gross × rate%) + fixed fee   (fixed fee = 0 on all current plans)
   └─ GST 18 % on the commission                               (COMMISSION_TAX_PCT)
   └─ Partner net = gross − commission − GST on commission     → weekly / daily payout
```

Discovery (map, filters, navigation, reviews) stays **free for drivers**, and listing stays free for
partners (Starter has no monthly fee) — revenue only exists when a transaction happens.

## 2. Commission plans

| | **Starter** | **Growth** | **Enterprise** |
|---|---|---|---|
| Commission (`ratePct`) | **10 %** | **7 %** | **5 %** (negotiable per partner via `rateOverridePct`) |
| Monthly fee (`monthlyFeeMinor`) | ₹0 | **₹4,999** | **₹24,999** |
| Fixed fee per transaction | ₹0 | ₹0 | ₹0 |
| Payout cadence | weekly | weekly | **daily** |
| Features | listing on map & marketplace, in-app payments, weekly payouts | + featured placement, live status API, priority support | + negotiable rate, dedicated manager, daily payouts |
| Best for (break-even, see § 2.1) | GMV < ₹1.67 L / month | ₹1.67 L – ₹10 L / month | > ₹10 L / month |

Monthly fees are quoted **exclusive of 18 % GST** *(assumption — the code models GST only on commission)*.
Admins can set a per-partner override rate (`PUT /admin/vendors/:id/commission`); the override wins
over the plan rate (`effectiveCommissionRate`).

### 2.1 Which plan is cheapest for a partner?

Monthly platform cost = GMV × rate + monthly fee (+ 18 % GST on both, recoverable as input tax credit
by a GST-registered partner).

| Switch | Saves | Costs extra | Break-even GMV / month |
|---|---|---|---|
| Starter → Growth | 3 % of GMV | ₹4,999 | **₹1,66,633** |
| Growth → Enterprise | 2 % of GMV | ₹20,000 | **₹10,00,000** |
| Starter → Enterprise | 5 % of GMV | ₹24,999 | ₹4,99,980 (but Growth is cheaper until ₹10 L) |

The vendor portal should recommend a plan from the partner's trailing-30-day GMV (`GET /vendor/earnings`).

## 3. Worked examples (exact `computeCommission` output)

### 3.1 One ₹500 DC charging session

| Plan | Commission | GST on commission (18 %) | Partner net | Platform keeps (ex-GST) |
|---|---|---|---|---|
| Starter 10 % | ₹50.00 | ₹9.00 | **₹441.00** | ₹50.00 |
| Growth 7 % | ₹35.00 | ₹6.30 | **₹458.70** | ₹35.00 |
| Enterprise 5 % | ₹25.00 | ₹4.50 | **₹470.50** | ₹25.00 |

The ₹500 retail price already contains the partner's own output GST (`CONSUMER_TAX_PCT` 18 % →
₹76.27 at 18/118); remitting it remains the partner's obligation. The ₹9.00 on the commission is
billed by eChargeX to the partner on a tax invoice and is claimable as input tax credit ⚖️.

### 3.2 Session price itself (`computeSessionCost`)

Tariff ₹18/kWh + ₹0/min + ₹10 session fee, 24.5 kWh delivered, 5-minute reservation:
energy ₹441.00 + session fee ₹10.00 + reservation 5 × ₹2 = ₹10.00 → **total ₹461.00**
(GST included: ₹70.32). On Growth: commission ₹32.27, GST ₹5.81, partner net ₹422.92.

### 3.3 A month for a regional CPO

10 DC chargers × 6 sessions/day × ₹350 × 30 days = **₹6,30,000 GMV** *(assumption)*.

| Plan | Commission | Monthly fee | Platform cost (ex-GST) | Effective take |
|---|---|---|---|---|
| Starter | ₹63,000 | ₹0 | ₹63,000 | 10.0 % |
| **Growth** | ₹44,100 | ₹4,999 | **₹49,099** | **7.8 %** |
| Enterprise | ₹31,500 | ₹24,999 | ₹56,499 | 9.0 % |

### 3.4 A service booking

₹1,499 doorstep EV service booked by a Starter partner: commission ₹149.90, GST ₹26.98,
partner net ₹1,322.12. Driver cancels > 2 h before → full refund to wallet, ledger entry `REFUND`
reverses commission and GST.

## 4. Payouts

| Item | Rule |
|---|---|
| Ledger | Every paid transaction writes a `LedgerEntry` (gross, commission, GST on commission, net) of kind `CHARGING` / `RESERVATION` / `SERVICE` / `REFUND` |
| Cadence | Starter & Growth: **weekly** (Mon 00:00 – Sun 23:59 IST cycle, paid T+2 working days *(assumption)*); Enterprise: **daily** |
| Amount | Σ net of the period − refunds; subscription fee netted off the first payout of the month *(assumption)* |
| Minimum | ₹500 carry-forward threshold *(assumption)* |
| Status | `Payout.status` `SCHEDULED → PAID` (with bank UTR in `reference`) or `FAILED` (retried next cycle) |
| Pre-requisites | Partner `APPROVED` + payout KYC: PAN, GSTIN (if registered), bank account verified by penny-drop (roadmap, see [super-app.md](./super-app.md#5-roadmap)) |
| Statutory deductions ⚖️ | As an e-commerce operator eChargeX may have to collect **TCS under GST § 52** and deduct **TDS under Income-tax § 194-O** on partner payouts — confirm current rates and applicability with a CA before the real gateway goes live |

## 5. Revenue projections *(all inputs are assumptions)*

| Input | M3 (pilot) | M6 | M12 | M24 |
|---|---|---|---|---|
| Paid charging sessions / month | 5,000 | 25,000 | 1,00,000 | 5,00,000 |
| Avg session ticket | ₹350 | ₹350 | ₹350 | ₹350 |
| Service bookings / month | 200 | 1,000 | 5,000 | 20,000 |
| Avg booking ticket | ₹1,500 | ₹1,500 | ₹1,500 | ₹1,500 |
| Blended take rate (plan mix shifts to Growth/Enterprise as big CPOs join) | 9.0 % | 8.5 % | 8.0 % | 7.0 % |
| Growth / Enterprise subscribers | 2 / 0 | 8 / 1 | 25 / 4 | 80 / 12 |

| Output (per month, ex-GST) | M3 | M6 | M12 | M24 |
|---|---|---|---|---|
| Charging GMV | ₹17.5 L | ₹87.5 L | ₹3.50 Cr | ₹17.5 Cr |
| Services GMV | ₹3.0 L | ₹15.0 L | ₹75.0 L | ₹3.0 Cr |
| **Total GMV** | **₹20.5 L** | **₹1.03 Cr** | **₹4.25 Cr** | **₹20.5 Cr** |
| Commission revenue | ₹1.85 L | ₹8.71 L | ₹34.0 L | ₹1.44 Cr |
| Subscription revenue | ₹0.10 L | ₹0.65 L | ₹2.25 L | ₹7.00 L |
| **Net revenue** | **₹1.94 L** | **₹9.36 L** | **₹36.2 L** | **₹1.50 Cr** |
| Annualised run-rate | ₹23 L | ₹1.12 Cr | ₹4.35 Cr | ₹18.1 Cr |

GST collected on commission/subscriptions is a pass-through to the government and is **not** revenue.
Sensitivity: every ±1 pt of blended take rate moves M24 revenue by ±₹20.5 L/month; every ±₹50 on
the average session ticket moves M24 charging GMV by ±14 %.

## 6. Unit economics (one ₹350 charging session)

| Line | Starter (10 %) | Enterprise (5 %) | Note |
|---|---|---|---|
| Commission revenue | ₹35.00 | ₹17.50 | ex-GST |
| Payment-gateway cost | −₹3.50 | −₹3.50 | ~1 % blended on wallet top-ups (UPI-heavy mix) *(assumption)* |
| Rewards (1 pt / ₹100, 1 pt = ₹0.10) | −₹0.30 | −₹0.30 | `REWARD_POINTS_PER_100`; ≈ 0.1 % of spend |
| Infra + support + refunds/chargebacks | −₹2.00 | −₹2.00 | *(assumption)* |
| **Contribution** | **₹29.20 (83 %)** | **₹11.70 (67 %)** | before marketing / CAC |

Levers: UPI-first top-ups (lowest MDR), larger top-ups (fixed gateway cost amortised), wallet float
retention, subscription mix, partner self-serve onboarding (low supply-side CAC), keyless maps
(no per-map-load cost).

## 7. Risks

| # | Risk | Mitigation |
|---|---|---|
| R-M1 ⚖️ | **Wallet regulation** — a balance usable at many third-party partners is a semi-closed PPI (RBI authorisation) | Launch with a licensed payment aggregator and split settlement (e.g. Razorpay Route) or a PPI-issuer partner; keep top-up limits low; no cash-out |
| R-M2 ⚖️ | GST/TCS/TDS treatment of commission and payouts wrong | CA review before go-live; ledger already separates commission and GST |
| R-M3 | Large CPOs refuse 5–10 % (thin charging margins) | Enterprise override rate, value proof via demand analytics, featured placement |
| R-M4 | Disintermediation (drivers pay at the CPO's own app) | Cross-network wallet, rewards, one app for all brands + services marketplace |
| R-M5 | Refund / dispute load from simulated → real sessions (OCPP failures) | Auto-refund rules, session telemetry from CPO APIs / OCPI, dispute SLA |
| R-M6 | Payout fraud / mule accounts | Payout KYC (PAN, GSTIN, penny-drop), velocity limits, admin approval of first payout |
| R-M7 | Projection inputs optimistic | Re-forecast monthly from real GMV; keep burn tied to M3/M6 actuals |

## 8. Current implementation status

- Commission, GST and ledger math: implemented in shared (`computeCommission`), used by the mock
  backend and the API.
- Payments are **simulated** (`paymentReference` = `SIMULATED-…`) — no real money moves until a gateway
  key is configured (roadmap: Razorpay, see [super-app.md](./super-app.md#5-roadmap)).
- Admin revenue dashboard: `GET /admin/revenue`; partner earnings & payouts: `GET /vendor/earnings`,
  `GET /vendor/payouts`.
