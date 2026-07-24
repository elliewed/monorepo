# Quote accept step (review-what-we-sent before the planner)

**Date:** 2026-06-26
**Scope:** `backend/` + `web/`. Extends the quote gate.

## Goal
After the team **approves**, the couple isn't dropped straight into the planner.
They're emailed, and on return they see a **QuoteAcceptScreen** showing the quote
we sent (price + note), with one **Accept** button. Accept unlocks the planner.

## State
Lifecycle: `none → requested → approved → accepted → planner` (`declined`
terminal). `approved` now means "awaiting the couple's acceptance"; `accepted`
means unlocked.

## Migration `0017_quote_accept.sql` (user applies)
- Extend CHECKs on `couples.quote_status` and `quotes.status` to allow
  `'accepted'`.
- Add `quotes.accepted_at timestamptz`.
- **Grandfather** (first-run only, guarded on `accepted_at` not existing): move
  existing `quote_status='approved'` couples → `'accepted'`. They had full access
  under the old model, so they skip the new accept step. Idempotent (guarded
  backfill + drop-if-exists/re-add constraints).

## Backend
- `GET /api/quotes/me` (couple) → the couple's quote (`status, amount_cents,
  team_note, accepted_at, …`) so the accept screen can show **what we sent**.
- `POST /api/quotes/accept` (couple) → require current status `approved`; set
  `quotes.status='accepted'`, `accepted_at=now()`, `couples.quote_status='accepted'`;
  audit. Returns the quote.
- `core/schemas.py`: add `accepted_at` to `Quote`; `_build_quote` maps it.
- Tweak the approval email copy to "log in to **review & accept** your quote."
  (Still `EMAIL_MODE=mock` — the in-app accept gate enforces it regardless.)

## Frontend
- `adapters.ts`: `RawQuote.accepted_at`; **default `quoteStatus` to `'accepted'`**
  (was `'approved'`) so a missing field / old backend never traps at the accept
  screen.
- `hooks.ts`: `fallbackCouple.quoteStatus = 'accepted'` (demo/offline skip the
  gate); `acceptQuote()` helper.
- `api.ts`: `QuoteApi.me()` + `QuoteApi.accept()`.
- New **`QuoteAcceptScreen`** — fetches `GET /api/quotes/me`, shows the price +
  team note + a recap, one **Accept** button (acknowledge-only; payment deferred).
  On accept → `refreshCouple()` → planner.
- `PlannerApp` gate: `approved` → `QuoteAcceptScreen`; `accepted` → planner.
  (`requested`/`declined`/onboarding gates unchanged.)

## Blast radius
Only inserts one screen + state between `approved` and the planner. The approve
action, request/declined/onboarding gates are untouched. Demo/offline default to
`accepted`.

## Verification
`npm run build` + `lint`, backend imports; user applies `0017`; drive: request →
approve → **accept screen shows the price/note** → Accept → planner unlocks.
Note: to see the accept step, the couple must be freshly approved post-0017 (the
migration grandfathers already-approved couples straight to `accepted`).
