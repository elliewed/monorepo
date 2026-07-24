# Consultation-first payment flow + toggleable pre-planner gate

**Date:** 2026-07-15
**Status:** Design — approved direction, pending spec review
**Scope:** `web/` (frontend, ~90%) + `backend/` (email copy only) + one env var

---

## 1. Problem & goal

Today the couple hits a **self-serve $300 deposit request** at the Proposals step
(`ConfirmScreen`) before Ellie starts outreach. We want to change the moment of
commitment from "pay a deposit yourself" to **"talk to us first"**:

1. At the Proposals page, before "Send Ellie to work," the couple **books a
   consultation** ("when to meet," linked to our email/calendar) instead of
   self-requesting a deposit. Buying happens *after* the call.
2. Removing the perception of a "quote gate on signup" — browsing Ellie's
   suggestions must stay free. (It already is; see §6.)
3. **Keep it trivial to re-enable a gate before couples can even select event
   details** — a config toggle that restores the old "gate the whole planner"
   behavior, but consultation-first rather than pay-first.

### Decisions locked (from brainstorming)

| Decision | Choice |
|---|---|
| How "when to meet" works | **Embed a Cal.com/Calendly link** (no in-app scheduler) |
| How the couple pays after the call | **Team issues the invoice after the call; couple pays in-app** (existing Stripe machinery) |
| Deposit amount | **Flat $300**, pinned server-side (no backend pricing change) |
| Signup gate | **Already free to browse** — retiring the self-serve request is sufficient |
| Pre-planner gate | **Off by default, re-enabled by one env var** (new requirement) |

---

## 2. Current state (as-built)

- After signup → required **`OnboardingScreen`** (names, date, location, guests,
  budget, T&C). Info collection, *not* payment. Feeds every suggestion.
- Free browsing through Brief → Venue → Vendors → Styling → Rentals. Ellie's
  venue/vendor suggestions are visible without paying.
- Gate lives only on the **Proposals CTA** (`ConfirmScreen`), driven by
  `couple.depositStatus` (`web/app/_lib/adapters.ts:147`):
  `none → requested → approved → accepted` (+ `declined`).
  - `none` → opens `DepositRequestScreen` (self-serve request) → `POST /api/deposit`
    → team emailed a review link.
  - `approved` → `DepositAcceptScreen` → pay Stripe invoice → `accept`.
  - `accepted` → real **"Send Ellie to work"** button → engine kickoff.
- The backend calls the deposit a **"quote"** internally (`request_quote`,
  `_decide_quote`, etc. in `backend/apps/api/routes/deposit.py`).
- The admin console already issues invoices for couples who **never
  self-requested**, via `_ensure_quote_for_decision`
  (`backend/apps/api/routes/admin.py`) behind `POST /api/admin/couples/{id}/decide`.

**Key consequence:** the "team sends invoice after the call" path is already
fully supported by existing endpoints. This change is mostly a frontend reframe.

---

## 3. Design

### 3.1 The Proposals-step gate — reframed state machine

The card that sits where "Send Ellie to work" lives is the shared `DepositGate`
renderer (§3.4), still driven by `couple.depositStatus`. Only the copy and the
`none`-state action change from today:

| `depositStatus` | Card | Action |
|---|---|---|
| **`none`** (most couples) | *"Book a consultation to get started"* + one-line blurb + optional pre-call note | Opens `bookingUrl` in a new tab (pre-filled name/email) **and** calls the existing `requestDeposit(note)` → flips to `requested`, emails the team |
| **`requested`** | *"Your call is booked — we'll send your quote after we talk"* + a "reschedule / book again" link back to `bookingUrl` | Informational (reframe of current pending copy) |
| **`approved`** | *"Review & pay your $300 deposit"* → existing `DepositAcceptScreen` | Pay Stripe invoice in-app (**unchanged**) |
| **`accepted`** | Real **"Send Ellie to work"** button | Engine kickoff (**unchanged**) |
| **`declined`** | *"Not a fit right now"* | Unchanged |

**Booking → `requested` is optimistic:** clicking "Book a call" both opens the
scheduler and posts the request. The couple gets an in-app "booked" confirmation
and the team sees them in the admin queue. Trade-off: an abandoned scheduler tab
still flips to `requested` (team sees a booking with no calendar invite — minor;
the team reconciles against its real calendar). A stricter two-tap
"I've booked my call →" confirm is a documented alternative, not the default.

### 3.2 The scheduler link

- New client env var **`NEXT_PUBLIC_ELLIE_BOOKING_URL`** — the Cal.com/Calendly
  page. Read client-side (same pattern as `NEXT_PUBLIC_ELLIE_DEMO`).
- Pre-fill the couple where the provider supports it (Cal.com / Calendly both
  accept `?name=&email=`).
- **Fallback:** if unset, the button routes to the existing `/contact` page so it
  never dead-ends. (Documented in `.env.example` + `DEPLOYMENT-TODO.md`.)

### 3.3 Toggleable pre-planner gate (new requirement)

A single env var restores gating the whole planner *before event details*
(the Brief / `IntakeScreen`). Consultation-first, not pay-first.

**`NEXT_PUBLIC_ELLIE_PLANNER_GATE`** — tri-state, default **`off`**:

| Value | Behavior |
|---|---|
| **`off`** (default) | No pre-planner gate. Free browsing + suggestions. Book-a-call still lives at Proposals (§3.1). *This is today's behavior.* |
| **`booked`** | Couple must **book a consultation** before entering the flow. Booking (→ `requested`) unlocks the planner. |
| **`paid`** | Couple must have **paid + accepted** the deposit (`accepted`) before entering the flow. Strictest; closest to the old full-app takeover. |

**Enforcement point:** in `PlannerApp`, after onboarding and before the flow is
enterable (i.e. before `startNew()` / `openEvent()` land on the Brief). When the
gate is on and the couple hasn't met the threshold, render a shared
**consultation gate screen** in place of the events flow.

**The gate screen hosts the full pre-unlock path.** Because the gate blocks the
couple *before* Proposals, the booking (and, in `paid` mode, the pay step) can't
live only at Proposals — the gate screen must let a `none` couple book, a
`requested` couple see "you're booked," and an `approved` couple pay. So the gate
screen renders the **same status-driven renderer** as the Proposals CTA (§3.4):
`none → book`, `requested → booked`, `approved → pay` (`DepositAcceptScreen`),
`accepted → fall through into the flow`, `declined → not a fit`. In `booked` mode
a couple who has only booked (`requested`) already passes `plannerUnlocked`, so
they fall through immediately after booking; the `approved`/pay states are only
reachable at the gate in `paid` mode.

**Unlock predicate (single source of truth):**

```ts
// web/app/_lib/gate.ts (new)
type GateMode = "off" | "booked" | "paid";
const GATE: GateMode = (process.env.NEXT_PUBLIC_ELLIE_PLANNER_GATE as GateMode) ?? "off";

// depositStatus ranks: none < requested < approved < accepted
export function plannerUnlocked(status: DepositStatus): boolean {
  if (GATE === "off") return true;
  if (GATE === "booked") return status === "requested" || status === "approved" || status === "accepted";
  return status === "accepted"; // "paid"
}
```

### 3.4 Shared status-driven gate renderer (keep it DRY)

One renderer is the single source of truth for what the couple sees at any
`depositStatus`, so the Proposals CTA and the pre-planner gate screen can never
drift:

- **`web/app/_components/DepositGate.tsx`** (new) — given
  `{ depositStatus, couple, bookingUrl, onBook, onAccepted }`, renders the right
  card:
  - `none` → the "Book a consultation" card (blurb, optional pre-call note, the
    button that opens `bookingUrl` **and** calls `requestDeposit(note)`);
  - `requested` → "you're booked, we'll send your quote after we talk" +
    reschedule link;
  - `approved` → the existing `DepositAcceptScreen` (pay the invoice);
  - `accepted` → the caller's unlock affordance (the real "Send Ellie to work"
    button at Proposals; a "Continue to your planner" pass-through at the gate);
  - `declined` → "not a fit right now."
- `ConfirmScreen` mounts `DepositGate` in its CTA slot (replacing the current
  `DepositGateCard` + `depositFlowOpen` machinery), passing the kickoff as the
  `accepted` affordance.
- The pre-planner gate screen (§3.3) wraps `DepositGate` with page chrome and
  uses the `accepted` affordance to enter the flow.

### 3.5 Backend (copy only, optional)

- `backend/apps/api/routes/deposit.py` `request_quote`: reframe the
  team-notification subject/body from *"New deposit request"* →
  *"New consultation booking"* so the team inbox reads correctly. **No schema or
  logic change.** The couple-facing decision emails already read sensibly.

---

## 4. Files touched

**Frontend (`web/`)**
- `app/_screens/ConfirmScreen.tsx` — mount the shared `DepositGate` renderer in
  the CTA slot; remove the old `DepositGateCard` + `depositFlowOpen →
  DepositRequestScreen` machinery (the pay path now lives inside `DepositGate`).
- `app/_screens/PlannerApp.tsx` — mount the pre-planner gate screen (§3.3) before
  the flow, behind `plannerUnlocked(couple.depositStatus)`.
- `app/_components/DepositGate.tsx` — **new**, shared status-driven gate
  renderer (§3.4).
- `app/_lib/gate.ts` — **new**, `GateMode` + `plannerUnlocked` (§3.3).
- `app/_screens/DepositRequestScreen.tsx` — **retire** (role replaced by
  `ConsultationGate`). Remove its imports/usage.
- `.env.example` — add `NEXT_PUBLIC_ELLIE_BOOKING_URL`,
  `NEXT_PUBLIC_ELLIE_PLANNER_GATE`.

**Backend (`backend/`)**
- `apps/api/routes/deposit.py` — email copy reframe only (optional).

**Docs**
- `DEPLOYMENT-TODO.md` — document the two new env vars.

---

## 5. Explicitly untouched

`DepositAcceptScreen` (pay + accept), Stripe invoice/webhook machinery, admin
`decide`/`comp`/`resend`, engine kickoff, and the separate package-fee /
contact-unlock (`billing_fees`) system. Onboarding, the auth gate (`proxy.ts`),
and free browsing. Deposit amount stays a flat $300, pinned server-side.

---

## 6. "Remove the quote gate on signup" — resolution

Browsing suggestions is **already free**: the auth gate (`proxy.ts`) only
requires login for `/plan`; onboarding collects info (not payment); no deposit
check blocks any content step. The only "quote" action is the self-serve deposit
request at Proposals, which this design **retires** (replaced by book-a-call). So
the ask is satisfied with no new work beyond §3.1 — *unless* the operator turns on
the optional pre-planner gate (§3.3), which is off by default.

---

## 7. Verification

- **`web/`** (no JS test runner, per project convention): gate on `npm run build`
  + `npm run lint`. Manual walk of:
  - all five `depositStatus` states at Proposals;
  - `NEXT_PUBLIC_ELLIE_PLANNER_GATE` = `off` / `booked` / `paid` (planner
    entry blocked/unblocked at the right threshold);
  - `NEXT_PUBLIC_ELLIE_BOOKING_URL` set vs. unset (`/contact` fallback).
- **`backend/`**: existing deposit tests still pass (endpoints unchanged). If we
  do the email-copy reframe, update the one assertion that checks the subject.

---

## 8. Out of scope / future

- A native in-app scheduler with real calendar availability (we chose the
  embedded link instead).
- Custom per-wedding quote amounts (we chose flat $300).
- Any change to the package-fee / contact-unlock billing.
