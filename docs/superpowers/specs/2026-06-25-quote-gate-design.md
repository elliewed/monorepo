# Quote gate (manual concierge-fee paywall)

**Date:** 2026-06-25
**Scope:** `backend/` + `web/`. Payment/Stripe deferred.

## Goal
After signup + onboarding, a couple must **request a quote** for Ellie's service.
The request emails the team a **signed approve link** (booker-token pattern). The
team opens a no-login review page, sets a price + note, and **Approve/Declines**,
which emails the couple and unlocks (or blocks) the planner. The planner is gated
until `approved`.

## Decisions (locked with user)
- Quote = access gate / concierge fee (planner gated until approved).
- Vetting = magic approve link emailed to the team (reuse `BOOKER_TOKEN_SECRET`).
- Quote request is its own screen after onboarding.
- Payment deferred — approval just unlocks; team puts a pay link in their note.
- One quote per couple (re-request resets to `requested`).

## States (`couples.quote_status`)
`none` → QuoteRequestScreen · `requested` → pending screen (gated) · `approved` →
planner unlocks · `declined` → declined screen. Existing couples backfilled to
`approved` so nobody is locked out.

## Backend
- **Migration `0016_quotes.sql`** (DO-block, idempotent): add
  `couples.quote_status text not null default 'none'` (+ CHECK), backfill existing
  to `'approved'`; create `quotes` table (`id, couple_id unique, status, message,
  couple_email, amount_cents, team_note, created_at, decided_at`); enable RLS
  (parity — backend connects as owner, bypasses).
- **`core/schemas.py`**: `Quote`, `QuoteCreate{message}`, `QuoteDecision{decision,
  amount_cents?, note?}`; add `quote_status` to `Couple` (+ `_build_couple` map).
- **`apps/api/quote_tokens.py`**: mirror `booker_tokens.py` — `mint_quote_token`/
  `decode_quote_token` over `BOOKER_TOKEN_SECRET`, 30-day TTL, link base =
  `BOOKER_LINK_BASE` (frontend, `:3000`), URL `{base}/quote/{token}`.
- **`apps/api/routes/quotes.py`** (mounted in `main.py`):
  - `POST /api/quotes` (couple, `require_user` + `request` for email): upsert quote
    (status `requested`, message, `couple_email` from `request.state.user_email`),
    set `couples.quote_status='requested'`, email the team
    (`QUOTE_NOTIFY_EMAIL` → else `EMAIL_OVERRIDE_TO` → else default) with the review
    link, write `agent_actions`.
  - `GET /api/quotes/review/{token}` (no auth): decode token → quote + couple detail.
  - `POST /api/quotes/review/{token}` (no auth): `QuoteDecision` → set quote +
    `couples.quote_status` (`approved`/`declined`), email the couple, audit.

## Frontend
- **`api.ts`**: `QuoteApi.request` (authed `apiFetch`), `QuoteReviewApi.get/decide`
  (`bookerFetch`, no auth); `RawCouple.quote_status` + `CoupleProfile.quoteStatus`
  (adapter default `'approved'`); `fallbackCouple.quoteStatus='approved'`.
- **`hooks.ts`**: `requestQuote(message)` → `QuoteApi.request` then refresh couple.
- **Screens**: `QuoteRequestScreen` (summary + message + Send), `QuoteStatusScreen`
  (pending / declined). Warm-editorial, reuse primitives.
- **`PlannerApp.tsx` gate** (after the onboarding gate): branch on
  `couple.quoteStatus` → request / pending / declined / (approved → app).
- **`/quote/[token]/page.tsx`**: token-authed review page (mirror `/b/[token]`):
  couple + wedding + message, price field + note, Approve / Decline.
- **`proxy.ts`**: make `/quote/*` public (like `/b/*`).

## Scope boundaries
No Stripe in v1 (manual pay link in the team note). Token = the auth for the review
page (same trust as booker links). `EMAIL_MODE=mock` → emails land in the mock
outbox (testable offline).

## Verification
`npm run build` + `lint`, backend imports, then user applies `0016`; drive: fresh
account → onboarding → **request quote** (pending) → hit the emailed review link →
approve → couple unlocked.
