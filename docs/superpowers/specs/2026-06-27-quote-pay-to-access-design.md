# Quote pay-to-access (v2)

**Date:** 2026-06-27
**Scope:** `backend/` + `web/`. Builds on the Stripe-invoice v1.

## Goal
The accept screen's "continue" button only enables once the invoice is **actually
paid**, and the backend refuses to accept until then. Paid state is **durable +
server-side** (set by Stripe's webhook), so it survives the couple leaving to pay
and reloading / returning later / on another device.

## Source of truth
`quotes.paid_at` (DB). Set by Stripe `invoice.paid` webhook (real) or the mock-pay
endpoint (dev). The frontend only ever *reads* it via `GET /api/quotes/me`, so a
reload always reflects the true state — polling is just live-update sugar.

## Migration `0019_quote_paid.sql`
`alter table quotes add column if not exists paid_at timestamptz;` (idempotent).

## Backend
- `schemas.Quote`: add `paid_at`; `_build_quote` maps it.
- `POST /api/quotes/stripe-webhook` (unauthenticated; **signature-verified** with
  `STRIPE_WEBHOOK_SECRET`): on `invoice.paid` / `invoice.payment_succeeded`, set
  `paid_at = now()` on the quote matching `invoice_id`. 400 if no secret / bad sig.
- `POST /api/quotes/pay-mock/{token}` (token-authed; **mock mode only**, 404 in
  real): stamps `paid_at` — simulates payment so the flow is testable without
  Stripe.
- `accept_quote`: now **409 unless paid** — but only when an invoice exists
  (`invoice_id` set). No-invoice/no-price approvals stay acknowledge-only.
- `decide_quote` (approve): for a **mock** invoice, set `invoice_url` to the local
  mock checkout `{BOOKER_LINK_BASE}/quote/pay-mock/{quote_token}?amt=<dollars>`
  (real invoices keep the Stripe `hosted_invoice_url`).

## Frontend
- `adapters.RawQuote`: add `paid_at`.
- `api.ts`: `QuotePayApi.payMock(token)` (no-auth `bookerFetch`).
- `QuoteAcceptScreen`: **poll `GET /api/quotes/me` every 3s** while unpaid; button ②
  is disabled with "Waiting for payment…" until `paid_at` is set, then enables
  ("Continue to your planner"). Stops polling once paid.
- New **`/quote/pay-mock/[token]`** page: a minimal test checkout ("Test invoice —
  $X · Pay") → `payMock` → redirect to `/plan`. Public (proxy already allows
  `/quote/*`).

## Config
`STRIPE_WEBHOOK_SECRET` (from the Stripe webhook / CLI). `PAYMENTS_MODE=mock` uses
the mock checkout; `real` uses Stripe + the webhook.

## Verification
build + lint, backend imports. Mock drive: approve w/ price → accept screen button
② disabled → open mock checkout → Pay → `/plan` reload → button ② enabled →
continue → planner. Confirm reload-after-pay (not just live poll) enables it.

## Local real-Stripe testing
`stripe listen --forward-to localhost:8000/api/quotes/stripe-webhook` (Stripe CLI
prints the `whsec_…` to use as `STRIPE_WEBHOOK_SECRET`).
