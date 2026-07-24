# Separate admin login + DB-backed roles — design

**Date:** 2026-06-29
**Status:** Approved design, pending implementation plan
**Scope:** Backend (`backend/`) + Web (`web/`)

## Problem

Today admins and couples share one Supabase Auth pool. "Admin" is just an email
listed in the `ADMIN_EMAILS` env var, checked by the backend's `require_admin`
dependency (the real security boundary) and softly re-checked by the `/admin`
layout. Admins sign in through the *same* `/login` page couples use (branded
"Couple account"), then navigate to `/admin`. There is no separate admin door
and roles are managed in an env var rather than data.

## Goal

1. A dedicated, team-branded `/admin/login` page.
2. Replace the email-allowlist with a DB-backed admin role (`admins` table).
3. Admin and couple roles are **mutually exclusive**, enforced at both doors.
4. Never lock ourselves out: `ADMIN_EMAILS` survives as an emergency bootstrap
   fallback only.

## Decisions (locked)

| Decision | Choice |
|---|---|
| Scope | Separate admin login page **+** DB-backed roles |
| Role overlap | **Mutually exclusive** (admin account ≠ couple account) |
| Role check | **DB query** in `require_admin` (matches codebase async/DB patterns) |
| `ADMIN_EMAILS` | Migrate into table, **keep as bootstrap fallback** (OR'd with DB check) |
| New-admin provisioning | **CLI script only** (`scripts/add_admin.py`) — no in-console UI |
| Couple-side bounce | **Client hook on `/plan` entry** (proxy.ts can't reach our DB) |

## Architecture

Same Supabase Auth pool and `signInWithPassword` underneath — separation is
**logical** (a role + a distinct login UX), not a separate identity provider.

```
Admin   → /admin/login → Supabase session → backend confirms admins-table membership → /admin
Couple  → /login        → Supabase session → if account is an admin, bounce to /admin (no /plan)
```

## Backend changes (`backend/`)

### Migration `0022_admins.sql` (next after 0021)

```sql
create table if not exists admins (
    user_id    uuid primary key,
    email      text not null,
    note       text,
    created_by uuid,
    created_at timestamptz not null default now(),
    active     boolean not null default true
);
alter table admins enable row level security;
-- No policies: only the service-role backend (asyncpg, bypasses RLS) reads it.
-- Never exposed via PostgREST to anon/authenticated.
```

- **Seed step:** populate `admins` from the current `ADMIN_EMAILS` values by
  resolving each email → `user_id`. Emails that don't resolve to an existing
  Supabase user are logged and skipped (not an error). This is a data step run
  alongside the schema migration (the repo applies migrations via asyncpg; the
  email→user_id resolution uses the Supabase Auth Admin API via the identity
  service / `SUPABASE_SERVICE_ROLE_KEY`).
- **One-time overlap check:** log any seeded admin `user_id` that also has a row
  in `couples` (violates mutual exclusivity); surface as a warning for manual
  cleanup, do not block.

### `apps/api/auth.py` — `require_admin` becomes async + DB-backed

New resolution order:
1. Dev bypass (`AUTH_DISABLED`, non-prod) → pass (unchanged).
2. Verify JWT (unchanged — gives `user_id` + `email`).
3. `SELECT 1 FROM admins WHERE user_id = $1 AND active` → admin.
4. **OR** email ∈ `ADMIN_EMAILS` (bootstrap fallback) → admin.
5. Else → 403.

One indexed PK lookup per admin request. `require_admin` gains a DB dependency
(`get_db`); all existing `Depends(require_admin)` call sites are unaffected
(FastAPI resolves the new sub-dependency).

### New endpoint `GET /api/admin/me`

- Depends on `require_user` (**not** `require_admin`) so couples get a 200 with
  `is_admin: false` rather than a 403.
- Returns `{ "is_admin": bool }` using the same DB-OR-bootstrap check.
- Consumed by: `/admin/login`, `/admin/layout`, and the couple-side `/plan`
  guard.

### Provisioning script `scripts/add_admin.py`

- `python -m scripts.add_admin <email> [--note "..."]`.
- Resolves the email to an existing Supabase user, or creates one via the Auth
  Admin API (temp password, admin completes a password reset). Inserts the
  `admins` row (`created_by` left null / "cli"). Idempotent (upsert on
  `user_id`). Reuses `SUPABASE_SERVICE_ROLE_KEY` (already used by the identity
  service) — no new env vars.

## Frontend changes (`web/`)

### New `/admin/login` page

- Team-branded `AuthShell` ("Ellie team" kicker), **sign-in only** (no signup —
  admins are provisioned via the CLI).
- After `signInWithPassword`: call `GET /api/admin/me`.
  - `is_admin: true` → `router.replace("/admin")`.
  - `is_admin: false` → `supabase.auth.signOut()` + "This isn't an admin
    account" error (mutual exclusivity at the admin door).

### `app/admin/layout.tsx`

- Replace the env-allowlist email check with an `/api/admin/me` call.
- Unauthenticated → redirect to **`/admin/login`** (not `/login`).
- Authenticated non-admin → existing `NotAuthorized` screen.
- Keep the demo-mode / Supabase-unconfigured render-unchecked escape hatch (the
  backend stays the real gate).

### Couple-side mutual-exclusivity guard

- In the `(main)` planner entry (layout or its data hook in `_lib/hooks.ts`):
  call `/api/admin/me`; if `is_admin` → `router.replace("/admin")`.
- One lightweight call on planner load; bounces an admin who lands on the couple
  side directly.

### `proxy.ts`

- Add `/admin/login` to `PUBLIC_ROUTES` so it's reachable while signed out.
- Anonymous `/admin/*` still passes through the Supabase session check; the admin
  layout routes them to `/admin/login` rather than `/login`.

## Config & docs

- `.env.example` / `DEPLOY.md`: re-document `ADMIN_EMAILS` as **bootstrap-only**,
  point to `scripts/add_admin.py` as the normal path for adding admins.
- No new required env vars.

## Testing

**Backend (`test_admin.py`, DB-gated, run solo per the DB-test convention):**
- `require_admin` DB path: admin row present → pass; absent → 403; `active=false`
  → 403.
- `ADMIN_EMAILS` bootstrap fallback still grants access when no DB row exists.
- `GET /api/admin/me`: admin → `is_admin: true`; couple → `is_admin: false`;
  unauthenticated → 401.
- Dev-bypass still passes `require_admin`.

**Frontend:** gated on `npm run build` + `npm run lint` (no JS test runner in
`web/`).

## Out of scope / YAGNI

- In-console admin management UI (explicitly deferred — CLI only).
- JWT custom-claim role (chose DB query instead).
- Separate Supabase project / fully isolated identity store.
- Granular admin permission levels (single flat admin role for now).

## Risks / notes

- **Lockout:** mitigated by the `ADMIN_EMAILS` bootstrap fallback remaining OR'd
  into the check.
- **Mutual-exclusivity drift:** an account could in principle have both an
  `admins` row and a `couples` row; the migration logs overlaps and the two
  login doors guard against creating new ones, but nothing hard-prevents it at
  the DB level (acceptable for v1).
- **`require_admin` now hits the DB:** trivial PK lookup, but it adds a DB
  dependency to a previously pure function — verify all call sites resolve.
