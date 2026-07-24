# Ellie Admin Console — Design Spec

- **Date:** 2026-06-28
- **Status:** Approved (ready for implementation planning)
- **Scope:** `backend/` (new admin router + auth gate + decide refactor) and `web/` (new `/admin` console)
- **Migration required:** None (reuses existing `couples` + `quotes` tables)

---

## 1. Problem

The manual-quote pipeline already works end to end: a couple signs up → `POST /api/quotes` → `couples.quote_status` flips to `requested` → the team gets an emailed signed link → opens `app/quote/[token]/page.tsx` (token-authed, no login) → sets a price + note → approve auto-creates and emails a Stripe invoice → the couple pays → the `invoice.paid` webhook stamps `quotes.paid_at` → Accept unlocks the planner.

What's missing is a **management surface**. The team handles each quote through a one-off emailed token link, the Stripe dashboard for payment status, and the Supabase table editor for accounts. There is no central place to see all requests/accounts or to act on them. The one-link-per-request model does not scale and gives no overview.

## 2. Goals / Non-goals

**Goals**
- One screen listing every couple with their quote status, price, paid/unpaid, and wedding details.
- Triage quote requests **inline** (approve/decline + set price) without the emailed token link.
- Account actions: comp (unlock without charge), resend the invoice/quote email, manually relock/reset status.
- Real per-person login + audit trail (reuse Supabase auth).
- Preserve existing conventions: provider isolation, one code path for invoice issuance, an `agent_actions` row per mutation.

**Non-goals (deferred / YAGNI)**
- A dedicated `admins` DB table (env allowlist is enough for a small team).
- Editing the couple's wedding brief from the console (read-only for now).
- Bulk actions, analytics, CSV export.
- A separate admin app/deployment — it lives inside the existing `web/`.

## 3. Approach

**Approach A — Full in-app `/admin` console** (chosen over a read-only deep-link dashboard or an external Retool/SQL tool). Rejected the external-tool option specifically because deciding a quote is not just a DB write — it creates + emails a Stripe invoice and writes an audit row in Python; a SQL/Retool decision would silently skip the invoice and bypass the audit trail.

## 4. Access model — the only real boundary is the backend

- **Backend `require_admin`** (new dependency in `apps/api/auth.py`): wraps `require_user`, then checks `request.state.user_email` against a comma-separated `ADMIN_EMAILS` env allowlist; raises 403 otherwise. Honors the existing `AUTH_DISABLED` dev bypass (dev sentinel user passes) so local dev keeps working. **This is the actual security gate** — all console data flows through it.
- **Frontend `web/app/admin/layout.tsx`** (server component): soft gate using `supabase-server` `getUser()` + the same allowlist (exposed to the server as `ADMIN_EMAILS`; if a client check is ever needed use `NEXT_PUBLIC_ADMIN_EMAILS`). Non-admins get a "not authorized" screen. This is UX only, not security.
- **`proxy.ts`**: no change needed — `/admin` is not in `PUBLIC_ROUTES`, so it is already session-gated for anonymous users.

## 5. Data model — no migration

Reuse the existing tables as-is:
- `couples`: `id`, `user_id`, `partner_one_name`, `partner_two_name`, `wedding_date`, `region`, `guest_count`, `budget_cents`, `quote_status`.
- `quotes`: `id`, `couple_id` (unique), `status`, `message`, `couple_email`, `amount_cents`, `team_note`, `invoice_id`, `invoice_url`, `paid_at`, `accepted_at`, `created_at`, `decided_at`.

No schema change. A dedicated `admins` table is a possible later upgrade.

## 6. Backend — new `apps/api/routes/admin.py` (mounted at `/api/admin`)

All endpoints depend on `require_admin`. All mutations write an `agent_actions` row in the same transaction (with the acting admin's `user_id`).

| Method & path | Body | Behavior |
|---|---|---|
| `GET /api/admin/couples?status=&q=` | — | One `couples LEFT JOIN quotes` query → list of couples with their quote (status, price, `paid_at`, invoice URL, dates). `status` filters on `quote_status`; `q` searches name/email. Ordered by `quotes.created_at` desc (nulls last), then `wedding_date`. |
| `GET /api/admin/couples/{couple_id}` | — | Full detail: brief + quote + recent `agent_actions` for that couple. 404 if not found. |
| `POST /api/admin/couples/{couple_id}/decide` | `{decision: "approve"\|"decline", amount_cents?: int, note?: str}` | Inline approve/decline. Calls the shared `_decide_quote(...)` helper (§7). 404 if the couple has no quote row. |
| `POST /api/admin/couples/{couple_id}/comp` | — | Unlock without charge: stamp `paid_at = now()` even if an unpaid invoice exists (deliberate). Couple can then Accept. |
| `POST /api/admin/couples/{couple_id}/resend` | — | Re-send the invoice/quote email to `couple_email`. Idempotent. |
| `POST /api/admin/couples/{couple_id}/status` | `{quote_status: "none"\|"requested"\|"approved"\|"accepted"\|"declined"}` | Manual relock/reset. Updates both `couples.quote_status` and (where meaningful) `quotes.status`. |

## 7. Key refactor — one decide code path

Extract the body of `quotes.decide_quote` into a shared helper so the emailed token route and the new admin route run identical logic (Stripe invoice creation, couple email, audit write):

```
async def _decide_quote(
    conn, *, quote_id, decision, amount_cents, note,
    acting_user_id, email_client, payments,
) -> Quote: ...
```

- The existing **token route (`POST /api/quotes/review/{token}`) stays behavior-identical** — it just calls the helper.
- The admin route resolves `couple_id → quote_id`, then calls the same helper with `acting_user_id = <admin user_id>`.
- Result: exactly one place that can issue an invoice; the audit row records who acted.

## 8. Frontend — new `web/app/admin/`

- `layout.tsx` (server) — soft admin gate (§4).
- `page.tsx` — the console:
  - Filterable table of couples: name · wedding date · region · status badge · price · paid? · requested-at.
  - Status tabs: Requested / Approved / Accepted / Declined / All. Search box (name/email).
  - Row → detail drawer: the brief + action buttons — Approve (price + note), Decline, Comp, Resend, Relock. Reuse the warm-editorial styling from `app/quote/[token]/page.tsx`.
- `lib/api.ts` — add typed helpers: `adminListCouples`, `adminGetCouple`, `adminDecide`, `adminComp`, `adminResend`, `adminSetStatus` (JWT auto-attached, as today).
- Optional mock-fallback rows so the screen renders offline, matching the `_lib/hooks.ts` convention.

## 9. Error handling & edge cases

- Non-admin → 403 (backend) / "not authorized" screen (frontend).
- Decide/act on a couple with no quote row → 404 (only couples who actually requested ever appear in the list).
- **Comp** = deliberately stamp `paid_at` even when an unpaid invoice exists — that is the feature, not a bug.
- Concurrency → reuse the `select … for update` row lock already in `decide_quote`.
- `resend` and `comp` are idempotent.
- Email/Stripe side effects stay best-effort (the DB write is the source of truth), matching the current route.

## 10. Testing

- **Backend** `tests/test_admin.py` (DB-gated like `test_events.py`; run solo — the DB tests share one dev user and are not parallel-safe):
  - 403 for a non-allowlisted email vs 200 for an allowlisted one.
  - The join list returns couples with their quote fields; `status`/`q` filters work.
  - Admin-decide produces the **same** result as the token route (proves the shared helper) — including invoice creation in mock mode.
  - `comp` stamps `paid_at`; `relock`/`status` flips status.
  - Use `AUTH_DISABLED` + `ADMIN_EMAILS` env in tests.
- **Frontend**: gate on `npm run build` + `npm run lint` (no JS test runner in `web/`).

## 11. Prerequisites

- Migrations `0016–0019` (quotes, accept, invoice, paid) must be applied to the Supabase project. Memory indicates the live DB is migrated through 0011, so confirm these four are live before testing against real data. **No new migration is introduced by this work.**
- Set `ADMIN_EMAILS` in the backend env (and the same value where the frontend server layout can read it).

## 12. Locked decisions

- **(a)** Admins via `ADMIN_EMAILS` env allowlist (not a DB table).
- **(b)** `/admin` lives inside the existing `web/` app (not a separate app).
- **(c)** Comp = mark paid + unlock.

## 13. File-by-file change list (for the build conversation)

**backend/**
- `apps/api/auth.py` — add `require_admin` dependency.
- `apps/api/routes/quotes.py` — extract `_decide_quote(...)` helper; token route calls it.
- `apps/api/routes/admin.py` — **new** router (6 endpoints above).
- `apps/api/main.py` — mount the admin router at `/api/admin`.
- `core/schemas.py` — add admin request/response models (`AdminCoupleRow`, `AdminSetStatus`, reuse `QuoteDecision`).
- `tests/test_admin.py` — **new**.
- `.env.example` — document `ADMIN_EMAILS`.

**web/**
- `app/admin/layout.tsx` — **new** (soft admin gate).
- `app/admin/page.tsx` — **new** (console table + drawer).
- `lib/api.ts` — add admin helpers + types.
- `.env.local.example` — document the admin allowlist var.
