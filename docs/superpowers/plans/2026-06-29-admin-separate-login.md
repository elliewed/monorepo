# Separate Admin Login + DB-Backed Roles — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give admins a dedicated `/admin/login` door and replace the `ADMIN_EMAILS` env allowlist with a DB-backed `admins` table, keeping the env var only as an emergency bootstrap fallback.

**Architecture:** Same Supabase Auth pool and `signInWithPassword` underneath — separation is *logical*. A new `admins` table is the source of truth; the backend's `require_admin` checks it (OR'd with the `ADMIN_EMAILS` fallback) via one indexed lookup. A new `GET /api/admin/me` returns `{is_admin}` so both login doors and a couple-side guard can route correctly. Admin and couple roles are mutually exclusive, enforced at both login doors (not at the DB level for v1).

**Tech Stack:** Backend — FastAPI, asyncpg, PyJWT, pytest. Frontend — Next.js 16 (App Router), React 19, `@supabase/ssr`, Tailwind v4.

## Global Constraints

- Backend lives in `backend/` (its own git repo); web in `web/` (its own git repo). The parent `nowadays_clone/` is **not** a repo — commit in each sub-repo separately. The spec at `docs/superpowers/specs/2026-06-29-admin-separate-login-design.md` lives at the (non-repo) root.
- Migrations are pure SQL applied manually via asyncpg (no `db_setup.py`). Next migration number is **0022** (latest is 0021).
- DB-backed tests are gated on `DATABASE_URL` and are **not parallel-safe** — run pytest solo.
- `web/` has **no JS test runner**: frontend tasks gate on `npm run build` + `npm run lint`, not unit tests.
- Provider isolation: business logic must not import vendor SDKs directly (existing convention). The admins lookup uses the existing `core.db` pool, not a new client.
- `require_admin` must keep working in the existing **DB-free** unit tests (no `DATABASE_URL`): the DB lookup degrades to `False` and the `ADMIN_EMAILS` fallback covers those tests.

---

## Backend (`backend/`)

### Task 1: Migration `0022_admins.sql` — admins table

**Files:**
- Create: `backend/db/migrations/0022_admins.sql`
- Test: `backend/tests/test_admin.py` (add one DB-gated test)

**Interfaces:**
- Produces: `admins` table with columns `user_id uuid PK`, `email text`, `note text`, `created_by uuid`, `created_at timestamptz`, `active boolean`. Read by Task 2 (`_is_db_admin`), written by Task 4 (`add_admin.py`).

- [ ] **Step 1: Write the migration SQL**

Create `backend/db/migrations/0022_admins.sql`:

```sql
-- 0022_admins.sql — DB-backed admin role.
--
-- Source of truth for who is an admin. The backend's require_admin queries
-- this table (OR'd with the ADMIN_EMAILS env fallback). RLS is enabled with
-- NO policies, so only the service-role backend (asyncpg, which bypasses RLS)
-- can read it — it is never exposed via PostgREST to anon/authenticated.
--
-- Seeding from the existing ADMIN_EMAILS allowlist is a data step run via
-- scripts/add_admin.py --from-env (see that script), not done here, because it
-- needs to resolve emails against auth.users at run time.

create table if not exists admins (
    user_id    uuid primary key,
    email      text not null,
    note       text,
    created_by uuid,
    created_at timestamptz not null default now(),
    active     boolean not null default true
);

alter table admins enable row level security;
-- Intentionally no policies: deny all to anon/authenticated; the backend's
-- service-role connection bypasses RLS.
```

- [ ] **Step 2: Apply the migration to your DB**

Run (from `backend/`, with `DATABASE_URL` set):

```bash
uv run python -c "import asyncio, asyncpg, os; asyncio.run((lambda: None)())" 2>/dev/null; \
uv run python - <<'PY'
import asyncio, os, asyncpg, pathlib
async def main():
    sql = pathlib.Path("db/migrations/0022_admins.sql").read_text()
    conn = await asyncpg.connect(os.environ["DATABASE_URL"], statement_cache_size=0)
    try:
        await conn.execute(sql)
        print("0022 applied")
    finally:
        await conn.close()
asyncio.run(main())
PY
```

Expected: prints `0022 applied`.

- [ ] **Step 3: Write the failing DB-gated test**

Add to `backend/tests/test_admin.py` (in the Layer 2 DB-gated section, after the existing `db_only` definition):

```python
@db_only
def test_admins_table_exists() -> None:
    import asyncio

    import asyncpg

    async def run() -> list[str]:
        conn = await asyncpg.connect(os.environ["DATABASE_URL"], statement_cache_size=0)
        try:
            rows = await conn.fetch(
                "select column_name from information_schema.columns "
                "where table_name = 'admins' order by column_name"
            )
            return sorted(r["column_name"] for r in rows)
        finally:
            await conn.close()

    cols = asyncio.run(run())
    assert {"user_id", "email", "note", "created_by", "created_at", "active"} <= set(cols)
```

- [ ] **Step 4: Run the test**

Run: `uv run pytest tests/test_admin.py::test_admins_table_exists -v`
Expected: PASS (FAIL if you skipped Step 2 — apply the migration first).

- [ ] **Step 5: Commit**

```bash
git add db/migrations/0022_admins.sql tests/test_admin.py
git commit -m "feat(db): add admins table for DB-backed admin role (0022)"
```

---

### Task 2: `require_admin` becomes async + DB-backed

**Files:**
- Modify: `backend/apps/api/auth.py` (add `import logging`; add `_is_db_admin`, `is_admin`; rewrite `require_admin`)
- Test: `backend/tests/test_admin.py` (add Layer 1 DB-free tests)

**Interfaces:**
- Consumes: `admins` table (Task 1); existing `require_user`, `_is_dev_bypass`, `_admin_emails`.
- Produces:
  - `async def _is_db_admin(user_id: str) -> bool` — `True` iff an active `admins` row exists; `False` (never raises) if no DB or on error.
  - `async def is_admin(request: Request, user_id: str) -> bool` — dev-bypass OR DB OR allowlist. Consumed by Task 3.
  - `async def require_admin(request, user_id=Depends(require_user)) -> str` — 403 unless `is_admin`.

- [ ] **Step 1: Write the failing tests**

Add to `backend/tests/test_admin.py` Layer 1 section (after `test_no_token_401`):

```python
import apps.api.auth as auth_mod


async def _db_admin_true(user_id: str) -> bool:  # noqa: ARG001
    return True


async def _db_admin_false(user_id: str) -> bool:  # noqa: ARG001
    return False


def test_db_admin_passes_without_allowlist(monkeypatch: pytest.MonkeyPatch) -> None:
    # A DB admin row grants access even with an empty ADMIN_EMAILS.
    monkeypatch.delenv("AUTH_DISABLED", raising=False)
    monkeypatch.setenv("SUPABASE_JWT_SECRET", "test-secret")
    monkeypatch.delenv("ADMIN_EMAILS", raising=False)
    monkeypatch.setattr(auth_mod, "_is_db_admin", _db_admin_true)
    token = _make_token("test-secret", "44444444-4444-4444-4444-444444444444", "nobody@x.test")
    client = TestClient(_gate_app())
    r = client.get("/admin-only", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200, r.text


def test_db_miss_falls_back_to_allowlist(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("AUTH_DISABLED", raising=False)
    monkeypatch.setenv("SUPABASE_JWT_SECRET", "test-secret")
    monkeypatch.setenv("ADMIN_EMAILS", "boss@ellie.com")
    monkeypatch.setattr(auth_mod, "_is_db_admin", _db_admin_false)
    token = _make_token("test-secret", "55555555-5555-5555-5555-555555555555", "boss@ellie.com")
    client = TestClient(_gate_app())
    r = client.get("/admin-only", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200, r.text


def test_db_miss_no_allowlist_403(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("AUTH_DISABLED", raising=False)
    monkeypatch.setenv("SUPABASE_JWT_SECRET", "test-secret")
    monkeypatch.delenv("ADMIN_EMAILS", raising=False)
    monkeypatch.setattr(auth_mod, "_is_db_admin", _db_admin_false)
    token = _make_token("test-secret", "66666666-6666-6666-6666-666666666666", "rando@gmail.com")
    client = TestClient(_gate_app())
    r = client.get("/admin-only", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 403
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `uv run pytest tests/test_admin.py -k "db_admin or db_miss" -v`
Expected: FAIL — `AttributeError: module 'apps.api.auth' has no attribute '_is_db_admin'`.

- [ ] **Step 3: Implement the new auth logic**

In `backend/apps/api/auth.py`, add `import logging` near the top imports:

```python
import logging
import os
```

Add a module logger after the imports (below `_DEV_BYPASS_USER`):

```python
logger = logging.getLogger(__name__)
```

Then **replace** the existing `require_admin` function (the whole `def require_admin(...): ...` block) with:

```python
async def _is_db_admin(user_id: str) -> bool:
    """True iff user_id has an active row in the admins table.

    Returns False (never raises) when no DB is configured or the lookup fails,
    so require_admin degrades to the ADMIN_EMAILS bootstrap fallback rather than
    locking everyone out.
    """
    if not os.environ.get("DATABASE_URL"):
        return False
    try:
        from core.db import get_conn

        async with get_conn() as conn:
            row = await conn.fetchrow(
                "select 1 from admins where user_id = $1::uuid and active",
                user_id,
            )
        return row is not None
    except Exception:  # noqa: BLE001 — bootstrap fallback must never raise
        logger.warning(
            "auth: admins lookup failed for %s; falling back to ADMIN_EMAILS",
            user_id,
        )
        return False


async def is_admin(request: Request, user_id: str) -> bool:
    """Whether the caller is an admin: dev-bypass OR admins-table OR the
    ADMIN_EMAILS bootstrap allowlist. Used by require_admin and /api/admin/me.
    """
    if _is_dev_bypass():
        return True
    if await _is_db_admin(user_id):
        return True
    email = getattr(request.state, "user_email", None)
    return bool(email and email.strip().lower() in _admin_emails())


async def require_admin(
    request: Request,
    user_id: str = Depends(require_user),
) -> str:
    """FastAPI dependency: like require_user, but additionally requires the
    caller to be an admin (admins table OR ADMIN_EMAILS bootstrap fallback).

    This is the real security boundary for the admin console. The AUTH_DISABLED
    dev bypass passes so local dev keeps working without an allowlist.
    """
    if await is_admin(request, user_id):
        return user_id
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="admin access required",
    )
```

Leave `_admin_emails` exactly as-is (still used by `is_admin`).

- [ ] **Step 4: Run tests to verify they pass**

Run: `uv run pytest tests/test_admin.py -k "db_admin or db_miss or allowlist or dev_bypass or no_token" -v`
Expected: PASS for all (the pre-existing Layer 1 tests still pass — the allowlist path is unchanged).

- [ ] **Step 5: Commit**

```bash
git add apps/api/auth.py tests/test_admin.py
git commit -m "feat(auth): DB-backed require_admin with ADMIN_EMAILS bootstrap fallback"
```

---

### Task 3: `GET /api/admin/me` endpoint

**Files:**
- Modify: `backend/apps/api/routes/admin.py` (import `require_user`, `is_admin`, `Request`; add `/me` route)
- Test: `backend/tests/test_admin.py` (add `/me` tests)

**Interfaces:**
- Consumes: `is_admin` (Task 2), existing `require_user`.
- Produces: `GET /api/admin/me` → `{"is_admin": bool}`. Depends on `require_user` (200 for any authed user), **not** `require_admin` (so couples get `false`, not 403). Consumed by all frontend tasks.

- [ ] **Step 1: Write the failing tests**

Add to `backend/tests/test_admin.py` Layer 1 section:

```python
def _me_app() -> FastAPI:
    from apps.api.routes.admin import router as admin_router

    app = FastAPI()
    app.include_router(admin_router)
    return app


def test_me_dev_bypass_is_admin(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AUTH_DISABLED", "true")
    client = TestClient(_me_app())
    r = client.get("/api/admin/me")
    assert r.status_code == 200, r.text
    assert r.json() == {"is_admin": True}


def test_me_non_admin_is_false(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("AUTH_DISABLED", raising=False)
    monkeypatch.setenv("SUPABASE_JWT_SECRET", "test-secret")
    monkeypatch.delenv("ADMIN_EMAILS", raising=False)
    monkeypatch.setattr(auth_mod, "_is_db_admin", _db_admin_false)
    token = _make_token("test-secret", "77777777-7777-7777-7777-777777777777", "couple@x.test")
    client = TestClient(_me_app())
    r = client.get("/api/admin/me", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200, r.text
    assert r.json() == {"is_admin": False}


def test_me_anonymous_401(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("AUTH_DISABLED", raising=False)
    client = TestClient(_me_app())
    r = client.get("/api/admin/me")
    assert r.status_code == 401
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `uv run pytest tests/test_admin.py -k "me_" -v`
Expected: FAIL — 404 (route not defined yet).

- [ ] **Step 3: Add the endpoint**

In `backend/apps/api/routes/admin.py`, update the auth import line:

```python
from apps.api.auth import is_admin, require_admin, require_user
```

Add `Request` to the FastAPI import:

```python
from fastapi import APIRouter, Depends, HTTPException, Request
```

Add this route (place it directly under the `router = APIRouter(...)` / `logger = ...` lines, before the couples routes):

```python
@router.get("/me")
async def admin_me(
    request: Request,
    user_id: str = Depends(require_user),
) -> dict[str, bool]:
    """Whether the caller is an admin. Depends on require_user (not
    require_admin) so couples get {is_admin: false} instead of a 403 — the
    frontend uses this to route between /admin and /plan.
    """
    return {"is_admin": await is_admin(request, user_id)}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `uv run pytest tests/test_admin.py -k "me_" -v`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add apps/api/routes/admin.py tests/test_admin.py
git commit -m "feat(admin): add GET /api/admin/me returning {is_admin}"
```

---

### Task 4: `scripts/add_admin.py` provisioning script

**Files:**
- Create: `backend/scripts/add_admin.py`
- Test: `backend/tests/test_admin.py` (add one DB-gated test)

**Interfaces:**
- Consumes: `admins` table (Task 1), `auth.users` (Supabase), `couples` table.
- Produces: `async def _grant(conn, email: str, note: str | None) -> bool` — resolves email → `auth.users.id`, upserts the admins row, warns on couple overlap; returns `False` if no account exists. CLI: `python -m scripts.add_admin <email>` / `--from-env`.

- [ ] **Step 1: Write the script**

Create `backend/scripts/add_admin.py`:

```python
"""Grant admin access by inserting into the admins table.

    uv run python -m scripts.add_admin <email> [--note "..."]
    uv run python -m scripts.add_admin --from-env    # seed from ADMIN_EMAILS

Resolves the email to an existing Supabase auth.users row and upserts an
admins row (reactivating a soft-disabled one). The person must already have a
Supabase account — sign-up or create them in the dashboard first; creating
brand-new auth users is out of scope for v1.

Mutual exclusivity (admin != couple) is guarded at the login doors, not the DB;
this script warns if the target also has a couple profile but does not block.
"""
from __future__ import annotations

import argparse
import asyncio
import os
import sys

import asyncpg


async def _grant(conn: asyncpg.Connection, email: str, note: str | None) -> bool:
    email = email.strip().lower()
    row = await conn.fetchrow(
        "select id from auth.users where lower(email) = $1", email
    )
    if row is None:
        print(f"  skip: no Supabase account for {email} (have them sign up first)")
        return False
    user_id = row["id"]
    couple = await conn.fetchrow("select 1 from couples where user_id = $1", user_id)
    if couple:
        print(f"  warn: {email} also has a couple profile (mutual exclusivity)")
    await conn.execute(
        """
        insert into admins (user_id, email, note)
        values ($1, $2, $3)
        on conflict (user_id) do update
            set active = true, email = excluded.email
        """,
        user_id,
        email,
        note,
    )
    print(f"  ok: {email} is now an admin")
    return True


async def _main() -> None:
    parser = argparse.ArgumentParser(description="Grant admin access.")
    parser.add_argument("email", nargs="?", help="email of an existing Supabase user")
    parser.add_argument(
        "--from-env",
        action="store_true",
        help="grant every email in the ADMIN_EMAILS env var",
    )
    parser.add_argument("--note", default=None, help="optional note stored on the row")
    args = parser.parse_args()

    dsn = os.environ.get("DATABASE_URL")
    if not dsn:
        print("DATABASE_URL not set", file=sys.stderr)
        sys.exit(1)

    if args.from_env:
        raw = os.environ.get("ADMIN_EMAILS", "")
        emails = [e.strip() for e in raw.split(",") if e.strip()]
        if not emails:
            print("ADMIN_EMAILS is empty; nothing to seed")
            return
    elif args.email:
        emails = [args.email]
    else:
        parser.error("provide an email or --from-env")
        return  # unreachable; keeps type-checkers happy

    conn = await asyncpg.connect(dsn, statement_cache_size=0)
    try:
        for e in emails:
            await _grant(conn, e, args.note)
    finally:
        await conn.close()


if __name__ == "__main__":
    asyncio.run(_main())
```

- [ ] **Step 2: Write the failing DB-gated test**

Add to `backend/tests/test_admin.py` Layer 2 (DB-gated) section:

```python
@db_only
def test_add_admin_skips_unknown_email() -> None:
    import asyncio

    import asyncpg

    from scripts.add_admin import _grant

    async def run() -> bool:
        conn = await asyncpg.connect(os.environ["DATABASE_URL"], statement_cache_size=0)
        try:
            return await _grant(conn, "definitely-not-a-user@nowhere.test", None)
        finally:
            await conn.close()

    assert asyncio.run(run()) is False
```

- [ ] **Step 3: Run the test**

Run: `uv run pytest tests/test_admin.py::test_add_admin_skips_unknown_email -v`
Expected: PASS (requires the 0022 migration applied so `admins` exists; reads `auth.users`).

- [ ] **Step 4: Seed existing admins from the env allowlist (one-time data step)**

Run (with `DATABASE_URL` + `ADMIN_EMAILS` set):

```bash
uv run python -m scripts.add_admin --from-env
```

Expected: one `ok:` / `skip:` line per email in `ADMIN_EMAILS`.

- [ ] **Step 5: Commit**

```bash
git add scripts/add_admin.py tests/test_admin.py
git commit -m "feat(scripts): add_admin.py to provision/seed DB-backed admins"
```

---

### Task 5: Docs — re-document ADMIN_EMAILS as bootstrap-only

**Files:**
- Modify: `backend/.env.example` (ADMIN_EMAILS comment)
- Modify: `backend/DEPLOY.md` (admin section)

**Interfaces:** none (docs only).

- [ ] **Step 1: Update `.env.example`**

Find the `ADMIN_EMAILS` entry in `backend/.env.example` and replace its comment + line with:

```bash
# Admin access. The admins DB table (migration 0022) is the source of truth;
# manage admins with `uv run python -m scripts.add_admin <email>`. ADMIN_EMAILS
# below is a BOOTSTRAP/EMERGENCY fallback only (OR'd with the table check) so you
# can never lock yourself out. Comma-separated, case-insensitive.
ADMIN_EMAILS=
```

- [ ] **Step 2: Update `DEPLOY.md`**

In `backend/DEPLOY.md`, find the admin/ADMIN_EMAILS section and add a note describing the new model. Insert this paragraph there:

```markdown
### Admin access

Admins are stored in the `admins` table (migration `0022_admins.sql`). To add an
admin, ensure the person has a Supabase account, then run:

    uv run python -m scripts.add_admin their-email@example.com

`ADMIN_EMAILS` remains as a bootstrap/emergency fallback only — it is OR'd with
the table check so you can recover access if the table is empty. To migrate an
existing `ADMIN_EMAILS` allowlist into the table once, run
`uv run python -m scripts.add_admin --from-env`.

Admins sign in at `/admin/login` (separate from the couple login at `/login`);
the two roles are mutually exclusive.
```

- [ ] **Step 3: Verify no broken references**

Run: `uv run pytest tests/test_admin.py -v`
Expected: all non-skipped tests PASS (docs change doesn't affect tests; this is a sanity gate).

- [ ] **Step 4: Commit**

```bash
git add .env.example DEPLOY.md
git commit -m "docs: ADMIN_EMAILS is now bootstrap-only; document add_admin + /admin/login"
```

---

## Frontend (`web/`)

### Task 6: `AdminApi.me` + `AdminGate` + admin layout rewrite

**Files:**
- Modify: `web/app/_lib/api.ts` (add `me` to `AdminApi`)
- Create: `web/app/admin/AdminGate.tsx`
- Modify: `web/app/admin/layout.tsx` (replace server allowlist check with `<AdminGate>`)

**Interfaces:**
- Consumes: `GET /api/admin/me` (Task 3) via `apiFetch`.
- Produces: `AdminApi.me(): Promise<{ is_admin: boolean }>`; `<AdminGate>` client component that renders children only for admins.

- [ ] **Step 1: Add `me` to `AdminApi`**

In `web/app/_lib/api.ts`, inside the `export const AdminApi = { ... }` object, add as the first entry (before `listCouples`):

```typescript
  me: () => apiFetch<{ is_admin: boolean }>("/api/admin/me"),
```

- [ ] **Step 2: Create the `AdminGate` client component**

Create `web/app/admin/AdminGate.tsx`:

```tsx
"use client";

// Client-side admin gate. Calls GET /api/admin/me (JWT auto-attached by
// apiFetch). The backend's require_admin is the real security boundary; this is
// UX routing only:
//   - admin            → render the console
//   - authed non-admin → NotAuthorized
//   - unauthenticated  → /admin/login
// Demo mode / unconfigured Supabase short-circuits to render (backend still gates).

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { AdminApi } from "../_lib/api";

function NotAuthorized() {
  return (
    <div className="min-h-screen bg-canvas flex flex-col items-center justify-center px-6 text-center">
      <div className="w-14 h-14 rounded-full bg-clay/10 flex items-center justify-center">
        <span className="font-display text-2xl text-clay">!</span>
      </div>
      <h1 className="mt-5 font-display font-medium text-3xl tracking-tight text-ink">
        Not authorized
      </h1>
      <p className="mt-2 max-w-sm text-sm text-mute">
        This area is for the Ellie team. Your account isn&apos;t an admin account.
      </p>
      <Link
        href="/plan"
        className="mt-6 font-mono text-[11px] uppercase tracking-[0.2em] text-pine hover:underline"
      >
        ← Back to the planner
      </Link>
    </div>
  );
}

type GateState = "checking" | "ok" | "denied";

export function AdminGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const demo = process.env.NEXT_PUBLIC_ELLIE_DEMO === "1";
  const [state, setState] = useState<GateState>(demo ? "ok" : "checking");

  useEffect(() => {
    if (demo) return;
    let active = true;
    AdminApi.me()
      .then((r) => {
        if (!active) return;
        setState(r.is_admin ? "ok" : "denied");
      })
      .catch((err: unknown) => {
        if (!active) return;
        const msg = err instanceof Error ? err.message : "";
        if (msg.includes("401")) {
          router.replace("/admin/login");
        } else {
          // Backend unreachable or unexpected error → treat as not-admin.
          setState("denied");
        }
      });
    return () => {
      active = false;
    };
  }, [demo, router]);

  if (state === "checking") {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center">
        <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-mute">
          Checking access…
        </span>
      </div>
    );
  }
  if (state === "denied") return <NotAuthorized />;
  return <>{children}</>;
}
```

- [ ] **Step 3: Rewrite the admin layout to use `AdminGate`**

Replace the entire contents of `web/app/admin/layout.tsx` with:

```tsx
// Admin console layout. The access check is delegated to <AdminGate> (a client
// component that calls /api/admin/me); the backend's require_admin is the real
// security boundary. proxy.ts routes anonymous /admin/* visitors to /admin/login.

import { AdminGate } from "./AdminGate";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <style>{`html, body { background: #f0ebe1 !important; color: #21241d; }`}</style>
      <AdminGate>{children}</AdminGate>
    </>
  );
}
```

- [ ] **Step 4: Build + lint**

Run (from `web/`): `npm run build && npm run lint`
Expected: build succeeds, no lint errors. (The old `createSupabaseServerClient` import in the layout is gone — confirm no unused-import errors.)

- [ ] **Step 5: Commit**

```bash
git add app/_lib/api.ts app/admin/AdminGate.tsx app/admin/layout.tsx
git commit -m "feat(admin-web): client-side AdminGate via /api/admin/me"
```

---

### Task 7: `/admin/login` page

**Files:**
- Create: `web/app/admin/login/page.tsx`

**Interfaces:**
- Consumes: `createSupabaseBrowserClient` (`signInWithPassword`), `AdminApi.me` (Task 6), `AuthShell` + class exports.
- Produces: the `/admin/login` route (sign-in only).

- [ ] **Step 1: Create the page**

Create `web/app/admin/login/page.tsx`:

```tsx
"use client";

// Separate admin login. Same Supabase Auth pool as the couple login, but after
// sign-in it confirms the account is an admin (GET /api/admin/me) and routes to
// /admin. A non-admin who signs in here is rejected and signed back out
// (admin/couple roles are mutually exclusive). No signup — admins are
// provisioned via scripts/add_admin.py.

import { useRouter } from "next/navigation";
import { useState } from "react";

import {
  AuthShell,
  authInputClass,
  authLabelClass,
  authSubmitClass,
} from "@/app/_components/AuthShell";
import { AdminApi } from "@/app/_lib/api";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (signInError) {
        setError(signInError.message);
        setBusy(false);
        return;
      }
      // Confirm the account is actually an admin before letting them in.
      const { is_admin } = await AdminApi.me();
      if (!is_admin) {
        await supabase.auth.signOut();
        setError("This isn't an admin account. Use the couple sign-in at /login.");
        setBusy(false);
        return;
      }
      router.replace("/admin");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed");
      setBusy(false);
    }
  }

  return (
    <AuthShell
      kicker="Ellie team"
      title="Admin sign in"
      subtitle="Team access to the Ellie console."
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <label className="block">
          <span className={authLabelClass}>Email</span>
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@ellie.com"
            className={authInputClass}
          />
        </label>

        <label className="block">
          <span className={authLabelClass}>Password</span>
          <input
            type="password"
            autoComplete="current-password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={authInputClass}
          />
        </label>

        {error && <p className="text-sm text-clay">{error}</p>}

        <button type="submit" disabled={busy} className={authSubmitClass}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </AuthShell>
  );
}
```

- [ ] **Step 2: Build + lint**

Run (from `web/`): `npm run build && npm run lint`
Expected: build succeeds; `/admin/login` appears in the route list; no lint errors.

- [ ] **Step 3: Commit**

```bash
git add app/admin/login/page.tsx
git commit -m "feat(admin-web): dedicated /admin/login page"
```

---

### Task 8: `proxy.ts` — make `/admin/login` public and route admins there

**Files:**
- Modify: `web/proxy.ts`

**Interfaces:** none new — edge routing only.

- [ ] **Step 1: Add `/admin/login` to public routes**

In `web/proxy.ts`, add `"/admin/login"` to the `PUBLIC_ROUTES` set:

```typescript
const PUBLIC_ROUTES = new Set([
  "/", // public marketing landing — the planner app lives at /plan (gated)
  "/login",
  "/admin/login",
  "/signup",
  "/reset-password",
  "/auth/callback",
  "/terms",
  "/privacy",
]);
```

- [ ] **Step 2: Route anonymous `/admin/*` to `/admin/login`**

In `web/proxy.ts`, replace the `if (!user) { ... }` block with:

```typescript
  if (!user) {
    const loginUrl = req.nextUrl.clone();
    loginUrl.pathname = pathname.startsWith("/admin") ? "/admin/login" : "/login";
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }
```

- [ ] **Step 3: Build + lint**

Run (from `web/`): `npm run build && npm run lint`
Expected: build succeeds, no lint errors.

- [ ] **Step 4: Commit**

```bash
git add proxy.ts
git commit -m "feat(admin-web): /admin/login public + anonymous /admin/* routes there"
```

---

### Task 9: Couple-side mutual-exclusivity bounce

**Files:**
- Create: `web/app/(main)/AdminBounce.tsx`
- Modify: `web/app/(main)/layout.tsx` (render `<AdminBounce />`)

**Interfaces:**
- Consumes: `AdminApi.me` (Task 6).
- Produces: `<AdminBounce>` — renders nothing; redirects admins who land on the planner to `/admin`.

- [ ] **Step 1: Create the bounce component**

Create `web/app/(main)/AdminBounce.tsx`:

```tsx
"use client";

// Mutual-exclusivity guard for the couple-side planner. Admin accounts have no
// couple/planner data, so if an admin lands here we bounce them to /admin.
// Renders nothing. Demo mode skips the check (no backend).

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { AdminApi } from "../_lib/api";

export function AdminBounce() {
  const router = useRouter();
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_ELLIE_DEMO === "1") return;
    let active = true;
    AdminApi.me()
      .then((r) => {
        if (active && r.is_admin) router.replace("/admin");
      })
      .catch(() => {
        // Non-admin, unauthenticated, or backend down → stay on the planner.
      });
    return () => {
      active = false;
    };
  }, [router]);
  return null;
}
```

- [ ] **Step 2: Render it in the planner layout**

In `web/app/(main)/layout.tsx`, add the import and render `<AdminBounce />`. The file becomes:

```tsx
// Nested layout for the Ellie planner. Forces the body background to the warm
// cream canvas (#F0EBE1) so the surface extends past the page wrapper on long
// scrolls, without affecting the supabase-auth pages rooted elsewhere.

import { AdminBounce } from "./AdminBounce";
import { ConnectionBanner } from "../_components/ConnectionBanner";

export default function PlannerLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <style>{`
        html, body { background: #f0ebe1 !important; color: #21241d; }
      `}</style>
      {/* Admin accounts have no planner — bounce them to /admin. */}
      <AdminBounce />
      {children}
      {/* Surfaces backend outages / demo mode so the UI never silently shows
          mock data as if it were the couple's real plan. */}
      <ConnectionBanner />
    </>
  );
}
```

- [ ] **Step 3: Build + lint**

Run (from `web/`): `npm run build && npm run lint`
Expected: build succeeds, no lint errors.

- [ ] **Step 4: Commit**

```bash
git add "app/(main)/AdminBounce.tsx" "app/(main)/layout.tsx"
git commit -m "feat(web): bounce admin accounts off the couple planner to /admin"
```

---

## Final verification

- [ ] **Backend:** `cd backend && uv run pytest tests/test_admin.py tests/test_auth.py -v` → all non-skipped PASS. (With `DATABASE_URL` set + 0022 applied, the DB-gated tests also PASS; run solo.)
- [ ] **Frontend:** `cd web && npm run build && npm run lint` → clean.
- [ ] **Manual smoke (optional, needs running stack):**
  - Anonymous visit to `/admin` → redirected to `/admin/login`.
  - Sign in at `/admin/login` as a non-admin → "This isn't an admin account", signed back out.
  - Sign in at `/admin/login` as a seeded admin → lands on `/admin`.
  - Admin visiting `/plan` → bounced to `/admin`.

---

## Self-review notes (addressed)

- **Spec coverage:** migration+seed (Tasks 1,4), DB-backed `require_admin` + bootstrap fallback (Task 2), `/api/admin/me` (Task 3), `add_admin.py` CLI (Task 4), docs (Task 5), `/admin/login` page (Task 7), admin layout via `/me` (Task 6), couple-side bounce (Task 9), proxy public route (Task 8). All covered.
- **Deviation from spec (intentional, narrower):** `add_admin.py` resolves *existing* `auth.users` rows by email rather than creating new Supabase users via the Auth Admin API. Rationale: keeps the script pure-SQL, fully testable, and avoids an untested write path; creating accounts is done via signup/dashboard first. Mutual exclusivity is warned-on, not DB-enforced (matches spec's v1 trade-off).
- **Type consistency:** `is_admin` / `_is_db_admin` signatures are identical across Tasks 2–3; `AdminApi.me()` returns `{ is_admin: boolean }` consumed identically in Tasks 6, 7, 9.
- **DB-free test safety:** Task 2/3 unit tests monkeypatch `_is_db_admin`, so they pass without `DATABASE_URL`; the `require_admin` DB lookup short-circuits to `False` when `DATABASE_URL` is unset.
