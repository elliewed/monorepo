# Stripe invoice on approve (v1)

**Date:** 2026-06-27
**Scope:** `backend/` + `web/`. v1 = approve sends a Stripe invoice; Accept still
unlocks (acknowledge-to-access). Webhook auto-unlock (`invoice.paid`) is v2.

## Goal
When the team approves a quote with a price, the backend creates and sends a
Stripe invoice for that amount (Stripe emails the couple a hosted pay page). The
couple's accept screen shows a **Pay your invoice** link. Payment confirmation
stays manual in v1.

## Payments adapter (provider-isolated)
- `protocol.py`: add `Invoice` model (`invoice_id, hosted_invoice_url, amount_cents,
  currency, status, provider`) + `create_and_send_invoice(customer_email,
  amount_cents, currency, description, days_until_due=7) -> Invoice`.
- `mock.py`: deterministic fake invoice (`hosted_invoice_url=https://mock.invoice.local/<id>`,
  status `mock`) — the flow works with `PAYMENTS_MODE=mock`, no Stripe key.
- `stripe_real.py`: implement `__init__` (`stripe.api_key = STRIPE_SECRET_KEY`) +
  `create_and_send_invoice` (Customer → InvoiceItem → Invoice(send_invoice) →
  finalize/send; return `hosted_invoice_url`). `create_checkout_session`/`create_payout`
  stay `NotImplementedError` (out of scope). Add `stripe` to `pyproject.toml`.

## Backend
- Migration `0018_quote_invoice.sql`: add `quotes.invoice_id text`, `quotes.invoice_url text`.
- `schemas.Quote`: add `invoice_id`, `invoice_url`; `_build_quote` maps them.
- `decide_quote` (approve branch): inject `get_payments`; if `amount_cents` is set,
  call `create_and_send_invoice(couple_email, amount, STRIPE_CURRENCY (default usd),
  "Ellie planning — <couple>")`; store `invoice_id`/`invoice_url` on the quote.
  **Best-effort** — wrapped so a Stripe failure logs + skips but still approves.
  No price → no invoice (note-only approve, unchanged).

## Frontend
- `adapters.RawQuote`: add `invoice_url` (+ `invoice_id`).
- `QuoteAcceptScreen`: when `quote.invoice_url` is present, show a **Pay your
  invoice** link (opens the hosted page) above Accept. Accept still unlocks.
- `/quote/[token]` review page: approve button → "Approve & send invoice."

## Config
`STRIPE_CURRENCY` (default `usd`), `STRIPE_INVOICE_DUE_DAYS` (default `7`),
`STRIPE_SECRET_KEY` (already present, empty). `PAYMENTS_MODE=mock` keeps it offline.

## Out of scope (v2)
`invoice.paid` webhook → auto-unlock (true pay-to-access). Checkout/payouts.

## Verification
`uv sync` (installs stripe), backend imports (mock + stripe_real module), build +
lint. Drive mock: approve with a price → quote gets a (mock) `invoice_url` → accept
screen shows the Pay link.
