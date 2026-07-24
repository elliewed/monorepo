# Nowadays-Style Couple-Side Fees — Design

**Date:** 2026-07-11
**Status:** Approved in brainstorm — awaiting spec review
**Supersedes:** `2026-07-11-vendor-success-fee-design.md` (vendor-side fee dropped)
**Scope:** `backend/` + `web/` (terms page, deposit copy, admin billing view)
**Reference model:** Nowadays ToS (https://www.nowadays.ai/terms-of-service), §5 Payment of Fees, §6 Payment Failure, §7 Term and Termination

## Problem

Ellie's only revenue is a manually priced concierge-fee invoice
(`backend/apps/api/routes/quotes.py`). Vendor bookings — the value the platform
creates — generate nothing. Per direction, we mirror Nowadays' monetization as
closely as possible: the **couple** pays; vendors pay nothing (supply side stays
frictionless). No couple→vendor money moves through Ellie in this phase
(`create_checkout_session` / `create_payout` stubs untouched).

## Pricing model (mirrors Nowadays)

1. **$500 refundable deposit** to commence planning (`ELLIE_DEPOSIT_CENTS`,
   default 50000). Applied toward the total (credited on the final invoice).
   Refundable if the couple is not satisfied — admin-mediated.
2. **Tiered service fee on total contract value** booked through Ellie,
   Nowadays' table verbatim:

   | Total contract value | Fee |
   |---|---|
   | under $100,000 | 7% |
   | $100,000 – $500,000 | 6% |
   | $500,000 – $1,000,000 | 5% |
   | $1,000,000 – $2,000,000 | 4% |
   | $2,000,000 or more | 3% |

   In practice weddings land in the 7% tier; keeping the full table preserves
   parity with the reference model and costs nothing.
3. **2.9% processing fee** if payments are handled through Ellie — declared in
   the terms now; only becomes chargeable when Stripe Connect lands (Phase 6).
4. **1% administrative fee on payment failure** — terms + admin-applied manual
   charge; not automated in v0.
5. **Cancellation schedule** (mapped to Ellie states, see below): full refund
   before sourcing starts; $500 (deposit forfeited) after sourcing begins but
   before a confirmed booking; non-refundable after a confirmed booking.
6. **Event-detail changes**: first two free, further changes may incur a fee —
   terms-only in v0, no enforcement mechanism.

## The deposit — reshaping the quote gate

Today `POST /api/quotes` triggers a manual team-review flow that prices the fee
per couple. Nowadays-style pricing is standard, so:

- New config `QUOTE_MODE` = `deposit` (default) | `manual` (legacy fallback,
  behavior unchanged).
- In `deposit` mode, `POST /api/quotes` creates the quote pre-approved at
  `ELLIE_DEPOSIT_CENTS` and immediately sends the Stripe invoice via the
  existing `create_and_send_invoice` path — no team-review email, no
  `/quote/{token}` step. All downstream machinery (invoice webhook, `paid_at`,
  pay-to-access gate blocking sourcing until paid, mock pay page) is reused
  as-is.
- `quotes.kind` column (`manual` | `deposit`) records which flow produced the
  row. Deposit quotes are the credit source for the final invoice.
- Refunds: executed in the Stripe dashboard by a human; admin console gains a
  "mark refunded" action stamping `quotes.refunded_at` (audit-logged). No
  refund API integration in v0.

## Contract value capture (load-bearing)

The service fee needs a per-booking contract value. At booking confirmation
(the `confirmed` branch of `services/inbound/handler.py`, same transaction as
the confirmation write and its `agent_actions` row), insert a `booking_charges`
row with `contract_value_cents` resolved in priority order:

1. The thread's latest counter `fee_cents` (a negotiated number exists).
2. The `candidate_fee` heuristic already used by the booker offer page
   (`services/booker/page.py`).
3. The vendor's `fee_min_cents` band floor.

`source` records which rung was used (`negotiated` | `heuristic` |
`couple_provided` | `admin`). Couple-added already-booked vendors
(`mode='booked'` in `POST /{item_id}/vendors`, which store `fee_cents` as a
degenerate band) also create a row, `source='couple_provided'`. Admins can edit
any row's value (audit-logged) — this number drives money, so the heuristic
must have an escape hatch.

## Data model — migration 0026

```sql
create table booking_charges (
    id                    uuid primary key default gen_random_uuid(),
    event_id              uuid not null references events(id) on delete cascade,
    candidate_id          uuid unique references coordination_candidates(id),
        -- null for couple_provided rows created outside the candidate flow
    vendor_id             uuid not null references vendors(id),
    contract_value_cents  int  not null check (contract_value_cents >= 0),
    source                text not null,
        -- 'negotiated' | 'heuristic' | 'couple_provided' | 'admin'
    status                text not null default 'accrued',
        -- 'accrued' | 'invoiced' | 'paid' | 'voided'
    final_invoice_id      uuid,          -- FK added after final_invoices exists
    created_at / updated_at timestamptz
);

create table final_invoices (
    id                    uuid primary key default gen_random_uuid(),
    event_id              uuid not null references events(id) on delete cascade,
    subtotal_cents        int  not null,  -- Σ contract_value_cents at draft time
    fee_percent           numeric not null,  -- tier applied (e.g. 7.0)
    fee_cents             int  not null,
    deposit_credit_cents  int  not null default 0,
    total_cents           int  not null,  -- fee - deposit credit, floor 0
    status                text not null default 'draft',
        -- 'draft' | 'sent' | 'paid' | 'voided'
    invoice_id            text,           -- Stripe id (null until sent)
    invoice_url           text,
    drafted_at / sent_at / paid_at / created_at / updated_at timestamptz
);
-- partial unique: one non-voided final invoice per event
create unique index uq_final_invoices_event_live
    on final_invoices (event_id) where status <> 'voided';

alter table quotes
    add column kind        text not null default 'manual',  -- 'manual' | 'deposit'
    add column refunded_at timestamptz;
```

Touch triggers + RLS enabled, parity with existing tables. No vendor-side
columns anywhere — vendors are never billed.

## The final invoice flow

1. **Accrual:** `booking_charges` rows accumulate as bookings confirm. A
   cancelled/dropped booking voids its row (same lifecycle hook that flips the
   candidate status).
2. **Draft:** a new engine tick (follows the existing loop pattern in
   `apps/workers/engine.py`, leader-gated) drafts a `final_invoices` row at
   **T-30 days before the wedding date** for events with ≥1 accrued charge and
   no live final invoice. Draft computes: subtotal, tier percent from the
   table, fee, deposit credit (paid, non-refunded deposit quote for the
   couple), total. Snapshot semantics: the draft freezes numbers; charges
   confirmed after drafting require a redraft (admin voids + tick redrafts).
3. **Send (HITL):** admin reviews the draft in the console and approves →
   `create_and_send_invoice` to the couple's email, status `sent`, linked
   charges flip `accrued → invoiced`. Consistent with the gatekeeper ethos:
   no money email leaves without a human click.
4. **Paid:** the existing Stripe webhook (`quotes.py` `stripe_webhook`,
   signature verification unchanged) gains a third lookup: `invoice.paid` →
   `final_invoices` by `invoice_id` (`where paid_at is null`, idempotent);
   linked charges flip to `paid`.
5. **Cancellation acceleration:** if the couple cancels after a confirmed
   booking, the draft is created immediately instead of at T-30 (see below).

## Cancellation mapping

Nowadays' schedule mapped to Ellie's observable states ("contract signed" has
no e-sign yet; first confirmed booking is the proxy):

| Couple cancels… | Outcome |
|---|---|
| Before any outreach sent for the event | Deposit refunded (admin-mediated) |
| After outreach, before any confirmed booking | Deposit forfeited; nothing else owed |
| After ≥1 confirmed booking | Non-refundable; service fee on confirmed bookings invoiced immediately |

v0 ships this as **policy + admin tooling** (a cancel action on the event that
computes the applicable outcome and, in the third case, triggers the immediate
draft). No couple-facing self-serve cancellation flow yet.

## Terms page

Public `/terms` route in `web/` mirroring the Nowadays ToS structure for the
payment-relevant sections: deposit, service-fee table, processing fee (future),
payment-failure fee, cancellation schedule, change-fee note. Linked from
signup and from the deposit invoice description. The existing couple
`terms_accepted` flow (migration 0021) points at this page. Legal review of
the copy is out of scope for engineering but the page ships with the fee
schedule accurate to this spec.

## Admin console

New billing view (backend `apps/api/routes/admin.py` + `web/app/admin/`):

- Per-event ledger: booking charges (value, source, status), deposit status,
  final invoice status.
- Actions (all audit-logged, existing admin auth):
  - **Edit charge value** (source flips to `admin`).
  - **Void charge** (booking fell through).
  - **Approve & send final invoice** / **void draft** (forces redraft).
  - **Mark deposit refunded** / **mark final invoice paid** (off-Stripe
    payment or dashboard refund).
  - **Cancel event** with the computed cancellation outcome.

## Error handling

- Invoice sends are best-effort with retry-next-tick (same posture as the
  existing quote invoice); a draft can never block anything.
- Webhook: idempotent updates; unknown `invoice_id` (not quote, not final
  invoice) logs and returns 200.
- Duplicate confirm on one candidate: `candidate_id unique` +
  `on conflict do nothing` — one charge.
- Missing wedding date: event never hits the T-30 trigger; admin can draft
  manually from the console.
- Contract value resolution finds nothing (no counter, no band): row is
  created with value 0 and `source='heuristic'`, surfaced in the admin ledger
  as needing attention — a booking must never silently escape the ledger.

## Testing

Offline-first; DB-gated tests follow the conftest remote-guard:

1. Deposit mode: quote auto-approved at configured amount, invoice sent, gate
   blocks until paid; `manual` mode unchanged (regression).
2. Charge creation on confirm: resolution priority (negotiated > heuristic >
   band floor), couple-provided path, idempotency, zero-value fallback.
3. Tier function: boundary values across all five tiers.
4. Draft tick: T-30 selection, snapshot math with deposit credit, no-live-
   invoice uniqueness, redraft after void.
5. Webhook fork: quote vs final invoice vs unknown id.
6. Cancellation: all three outcome branches, immediate draft on the third.
7. Admin actions audit-logged.

## Out of scope (deliberate)

- Stripe Connect / processing fee collection (declared in terms only).
- Automated payment-failure fee, change-fee enforcement, dunning beyond
  Stripe's reminders.
- Couple self-serve cancellation UI.
- Stripe refund API integration (dashboard + admin mark in v0).
- E-sign; "contract signed" proxied by first confirmed booking.
- Vendor-side fees of any kind (superseded design).
