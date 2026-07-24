# Ellie Billing Model Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the direct billing model from `BILLING-MODEL-PROPOSAL.md` §3 — deposit credited toward a flat package fee that becomes due at first vendor confirmation, vendor contact details gated until the fee is paid, refund tiers computed mechanically from pipeline state, and metered brief changes after outreach begins.

**Architecture:** All backend (`backend/` is its own git repo). One new table (`billing_fees`), one pure-policy module (`core/billing.py`), one service module (`services/billing/fees.py`), one new route module (`apps/api/routes/billing.py`), plus surgical hooks in the two existing confirm chokepoints, the couple-facing vendor serializers, and `patch_event`. Reuses the existing quotes pay-to-access template exactly: `create_and_send_invoice` → Stripe webhook stamps `paid_at` → downstream gate checks `paid_at IS NOT NULL`. The **deposit is the existing quotes flow** — no changes to it beyond crediting its paid amount against the package fee.

**Tech Stack:** FastAPI + asyncpg + Pydantic; Stripe via the existing `services/payments` adapter (`PAYMENTS_MODE=mock` works offline); pytest with the repo's offline/DB-gated split.

## Global Constraints

- Run every command from `c:\Users\karst\Documents\Cortyze\nowadays_clone\backend` (its own git repo; the parent dir is NOT a repo). Use `uv run` for everything.
- CI gates that must stay green: `uv run ruff check .` and `uv run mypy .` (strict mode comes from config — annotate all new code fully, `from __future__ import annotations` at top of every new module).
- **Never gate on the full pytest suite** (~73 min, ~54 pre-existing failures). Gate only on the focused files this plan creates: `tests/test_billing_policy.py` (offline) and `tests/test_billing.py` (DB).
- DB tests need a **local** `DATABASE_URL`; `conftest.py` refuses Supabase hosts and auto-applies migrations once per session. Never set `ALLOW_TESTS_AGAINST_REMOTE`. DB tests share the dev sentinel user — run pytest solo, never two processes at once.
- Migrations must be idempotent (`if not exists` guards) — the test suite applies them twice.
- Every state-mutating write also writes an `agent_actions` row **in the same transaction** via `write_agent_action` (`apps/api/routes/_helpers.py:21`).
- `PaymentsClient` methods are **sync** — call without `await`. Never call Stripe inside an open DB transaction (mirror `quotes.py::_decide_quote`, which invoices after the transaction commits).
- Env knobs (all business-tunable, defaults in code): `BILLING_TIER_SMALL_CENTS=150000` (≤1 slot), `BILLING_TIER_STANDARD_CENTS=250000` (≤4 slots), `BILLING_TIER_FULL_CENTS=400000` (5+ slots), `BILLING_FREE_CHANGES=2`, `BILLING_CHANGE_FEE_CENTS=15000`.
- Policy decisions locked in by this plan (flag to the user if they need to change, don't silently deviate): fee triggers only on **Ellie-sourced** confirmations (not `add_own_vendor`); contact details are redacted for the couple **until the package fee is paid** (including before any fee exists); `cascade_resync` brief rewrites are vendor-driven and are **not** metered; refund execution stays manual (no Stripe refund API in v1); admin and vendor-facing surfaces are never redacted.
- The dev-bypass user id (used by all route tests via `AUTH_DISABLED=true`) is `00000000-0000-0000-0000-000000000000`.
- Frontend (`web/`) is **out of scope** — server-side redaction degrades gracefully (the FE just sees fewer `attributes` keys; `booker_name` is kept). A follow-up FE plan adds the billing banner and `/billing/pay-mock` page.

---

### Task 1: `billing_fees` table (migration 0026)

**Files:**
- Create: `db/migrations/0026_billing.sql`
- Test: `tests/test_billing.py` (new file — later tasks append to it)

**Interfaces:**
- Produces: table `billing_fees(id uuid, event_id uuid FK, kind 'package'|'change', amount_cents int, status 'due'|'invoiced'|'paid'|'waived', description text, invoice_id text, invoice_url text, created_at timestamptz, paid_at timestamptz)` with a **partial unique index on (event_id) where kind='package'** — at most one package fee per event; unlimited change rows.

- [ ] **Step 1: Write the failing test**

Create `tests/test_billing.py`:

```python
"""Billing — DB-backed tests (migration, fee service, routes, gates)."""
from __future__ import annotations

import asyncio
import os
import uuid

import asyncpg
import pytest

DB_AVAILABLE = bool(os.environ.get("DATABASE_URL"))
pytestmark = pytest.mark.skipif(
    not DB_AVAILABLE, reason="DATABASE_URL not set; skipping DB-backed tests"
)

DEV_USER = "00000000-0000-0000-0000-000000000000"


async def _connect() -> asyncpg.Connection:
    return await asyncpg.connect(os.environ["DATABASE_URL"])


async def _seed_event(user_id: str = DEV_USER, status: str = "sourcing") -> str:
    conn = await _connect()
    try:
        event_id = await conn.fetchval(
            "insert into events (user_id, name, brief, status) "
            "values ($1::uuid, 'Billing test', '{}'::jsonb, $2) returning id",
            user_id,
            status,
        )
        return str(event_id)
    finally:
        await conn.close()


async def test_billing_fees_one_package_per_event() -> None:
    event_id = await _seed_event()
    conn = await _connect()
    try:
        await conn.execute(
            "insert into billing_fees (event_id, kind, amount_cents) "
            "values ($1::uuid, 'package', 250000)",
            event_id,
        )
        with pytest.raises(asyncpg.UniqueViolationError):
            await conn.execute(
                "insert into billing_fees (event_id, kind, amount_cents) "
                "values ($1::uuid, 'package', 250000)",
                event_id,
            )
        # change rows are unlimited
        for _ in range(2):
            await conn.execute(
                "insert into billing_fees (event_id, kind, amount_cents, status) "
                "values ($1::uuid, 'change', 0, 'waived')",
                event_id,
            )
        n = await conn.fetchval(
            "select count(*) from billing_fees where event_id = $1::uuid", event_id
        )
        assert n == 3
    finally:
        await conn.close()
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_billing.py::test_billing_fees_one_package_per_event -v`
Expected: FAIL with `UndefinedTableError: relation "billing_fees" does not exist` (skips instead if no local `DATABASE_URL` — set one up; DB coverage is required for this plan).

- [ ] **Step 3: Write the migration**

Create `db/migrations/0026_billing.sql`:

```sql
-- 0026: billing_fees — the direct billing model (BILLING-MODEL-PROPOSAL.md §3).
-- The deposit stays on the existing quotes table; this table holds the flat
-- package fee (one per event, created at first Ellie-sourced vendor
-- confirmation) and metered brief-change fees. paid_at is stamped by the
-- Stripe invoice.paid webhook or the dev pay-mock endpoint — same
-- pay-to-access pattern as quotes. Idempotent.
create table if not exists billing_fees (
    id            uuid        primary key default gen_random_uuid(),
    event_id      uuid        not null references events(id) on delete cascade,
    kind          text        not null check (kind in ('package', 'change')),
    amount_cents  int         not null check (amount_cents >= 0),
    status        text        not null default 'due'
                              check (status in ('due', 'invoiced', 'paid', 'waived')),
    description   text,
    invoice_id    text,
    invoice_url   text,
    created_at    timestamptz not null default now(),
    paid_at       timestamptz
);
-- at most one package fee per event; change fees unlimited
create unique index if not exists uq_billing_package
    on billing_fees (event_id) where kind = 'package';
create index if not exists idx_billing_event
    on billing_fees (event_id, created_at desc);

alter table billing_fees enable row level security;
```

- [ ] **Step 4: Run test to verify it passes**

Run: `uv run pytest tests/test_billing.py::test_billing_fees_one_package_per_event -v`
Expected: PASS (conftest auto-applies pending migrations at session start).

- [ ] **Step 5: Commit**

```bash
cd /c/Users/karst/Documents/Cortyze/nowadays_clone/backend
git add db/migrations/0026_billing.sql tests/test_billing.py
git commit -m "feat(billing): billing_fees table (migration 0026)"
```

---

### Task 2: Pure billing policy — `core/billing.py`

**Files:**
- Create: `core/billing.py`
- Test: `tests/test_billing_policy.py` (offline — no DB)
- Modify: `.env.example` (append the five billing env knobs with comments)

**Interfaces:**
- Produces (exact signatures later tasks import):
  - `package_fee_cents(slot_count: int) -> int`
  - `package_fee_after_credit(slot_count: int, deposit_credit_cents: int) -> int`
  - `free_changes() -> int`
  - `change_fee_cents(prior_metered_changes: int) -> int`
  - `refund_tier(*, outreach_sent: bool, any_confirmed: bool) -> str` (returns `'full_refund' | 'deposit_forfeit' | 'non_refundable'`)
  - `redact_vendor_contact(attributes: dict[str, Any]) -> dict[str, Any]`
  - `CONTACT_KEYS: tuple[str, ...]`

- [ ] **Step 1: Write the failing tests**

Create `tests/test_billing_policy.py`:

```python
"""Pure billing-policy tests — no DB, runs in the offline suite."""
from __future__ import annotations

import pytest

from core import billing


def test_package_tiers_defaults(monkeypatch: pytest.MonkeyPatch) -> None:
    for var in (
        "BILLING_TIER_SMALL_CENTS",
        "BILLING_TIER_STANDARD_CENTS",
        "BILLING_TIER_FULL_CENTS",
    ):
        monkeypatch.delenv(var, raising=False)
    assert billing.package_fee_cents(0) == 150_000
    assert billing.package_fee_cents(1) == 150_000
    assert billing.package_fee_cents(2) == 250_000
    assert billing.package_fee_cents(4) == 250_000
    assert billing.package_fee_cents(5) == 400_000
    assert billing.package_fee_cents(12) == 400_000


def test_package_tier_env_override(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("BILLING_TIER_SMALL_CENTS", "99000")
    assert billing.package_fee_cents(1) == 99_000


def test_deposit_credit_reduces_and_floors_at_zero(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("BILLING_TIER_STANDARD_CENTS", raising=False)
    assert billing.package_fee_after_credit(3, 50_000) == 200_000
    assert billing.package_fee_after_credit(3, 10_000_000) == 0
    assert billing.package_fee_after_credit(3, -500) == 250_000  # negative credit ignored


def test_refund_tiers() -> None:
    assert billing.refund_tier(outreach_sent=False, any_confirmed=False) == "full_refund"
    assert billing.refund_tier(outreach_sent=True, any_confirmed=False) == "deposit_forfeit"
    assert billing.refund_tier(outreach_sent=True, any_confirmed=True) == "non_refundable"
    # confirmed without recorded outreach still means the deal is locked
    assert billing.refund_tier(outreach_sent=False, any_confirmed=True) == "non_refundable"


def test_change_fee_free_allowance(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("BILLING_FREE_CHANGES", raising=False)
    monkeypatch.delenv("BILLING_CHANGE_FEE_CENTS", raising=False)
    assert billing.change_fee_cents(0) == 0
    assert billing.change_fee_cents(1) == 0
    assert billing.change_fee_cents(2) == 15_000
    assert billing.change_fee_cents(9) == 15_000
    monkeypatch.setenv("BILLING_FREE_CHANGES", "0")
    assert billing.change_fee_cents(0) == 15_000


def test_redact_vendor_contact() -> None:
    attrs = {
        "booker_email": "b@x.com",
        "contact_email": "c@x.com",
        "booker_phone": "+1555",
        "phone": "+1666",
        "email": "e@x.com",
        "booker_name": "Tarryn Vance",
        "negotiated": "$35,400",
    }
    out = billing.redact_vendor_contact(attrs)
    assert out == {"booker_name": "Tarryn Vance", "negotiated": "$35,400"}
    assert attrs["booker_email"] == "b@x.com"  # input not mutated
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `uv run pytest tests/test_billing_policy.py -v`
Expected: FAIL with `ModuleNotFoundError: No module named 'core.billing'` (or ImportError).

- [ ] **Step 3: Write the implementation**

Create `core/billing.py`:

```python
"""Billing policy — pure functions, no I/O (BILLING-MODEL-PROPOSAL.md §3).

Flat package tiers by coordination scope (slot count) instead of a % of
contract value: couples sign and pay vendors directly, so Ellie never audits
contract totals. Every knob is env-tunable so the business can reprice
without a deploy; env is read at call time so tests can monkeypatch.
"""
from __future__ import annotations

import os
from typing import Any

# (max_slots inclusive, env var, default cents). None = no upper bound.
_TIERS: tuple[tuple[int | None, str, int], ...] = (
    (1, "BILLING_TIER_SMALL_CENTS", 150_000),
    (4, "BILLING_TIER_STANDARD_CENTS", 250_000),
    (None, "BILLING_TIER_FULL_CENTS", 400_000),
)

# Attribute keys stripped from couple-facing vendor payloads until the
# package fee is paid (the anti-leakage handoff gate). Display fields like
# booker_name stay visible.
CONTACT_KEYS: tuple[str, ...] = (
    "booker_email",
    "contact_email",
    "booker_phone",
    "phone",
    "email",
)


def _env_int(name: str, default: int) -> int:
    raw = os.environ.get(name)
    if raw is None or not raw.strip():
        return default
    try:
        return int(raw)
    except ValueError:
        return default


def package_fee_cents(slot_count: int) -> int:
    for max_slots, env_name, default in _TIERS:
        if max_slots is None or slot_count <= max_slots:
            return _env_int(env_name, default)
    raise AssertionError("unreachable — last tier is unbounded")


def package_fee_after_credit(slot_count: int, deposit_credit_cents: int) -> int:
    return max(package_fee_cents(slot_count) - max(deposit_credit_cents, 0), 0)


def free_changes() -> int:
    return _env_int("BILLING_FREE_CHANGES", 2)


def change_fee_cents(prior_metered_changes: int) -> int:
    """Fee for the (prior+1)-th metered brief change; 0 within the free allowance."""
    if prior_metered_changes < free_changes():
        return 0
    return _env_int("BILLING_CHANGE_FEE_CENTS", 15_000)


def refund_tier(*, outreach_sent: bool, any_confirmed: bool) -> str:
    """Mechanical refund tier from pipeline state (proposal §3.4)."""
    if any_confirmed:
        return "non_refundable"
    if outreach_sent:
        return "deposit_forfeit"
    return "full_refund"


def redact_vendor_contact(attributes: dict[str, Any]) -> dict[str, Any]:
    """Copy of `attributes` without direct-contact channels."""
    return {k: v for k, v in attributes.items() if k not in CONTACT_KEYS}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `uv run pytest tests/test_billing_policy.py -v`
Expected: 6 PASS.

- [ ] **Step 5: Append env docs to `.env.example`**

Append (adjust wording to match the file's existing comment style):

```bash
# --- Billing (BILLING-MODEL-PROPOSAL.md §3; all optional, defaults in core/billing.py)
# Flat package tiers by vendor-slot count, in cents.
# BILLING_TIER_SMALL_CENTS=150000      # <= 1 slot
# BILLING_TIER_STANDARD_CENTS=250000   # <= 4 slots
# BILLING_TIER_FULL_CENTS=400000       # 5+ slots
# Metered brief changes after outreach begins.
# BILLING_FREE_CHANGES=2
# BILLING_CHANGE_FEE_CENTS=15000
```

- [ ] **Step 6: Lint, typecheck, commit**

Run: `uv run ruff check core/billing.py tests/test_billing_policy.py` then `uv run mypy core/billing.py`
Expected: clean.

```bash
git add core/billing.py tests/test_billing_policy.py .env.example
git commit -m "feat(billing): pure billing policy (tiers, refund tiers, change metering, redaction)"
```

---

### Task 3: Fee service — `services/billing/fees.py`

**Files:**
- Create: `services/billing/__init__.py` (empty docstring module)
- Create: `services/billing/fees.py`
- Test: `tests/test_billing.py` (append)

**Interfaces:**
- Consumes: `core.billing.package_fee_after_credit`, `apps.api.routes._helpers.write_agent_action` (precedent for services importing it: `services/inbound/handler.py`), `apps.api.quote_tokens.mint_quote_token` / `link_base`, `services.payments.protocol.PaymentsClient` (+ `Invoice`).
- Produces (later tasks import these exact names from `services.billing.fees`):
  - `ensure_package_fee(conn: asyncpg.Connection, event_id: str) -> asyncpg.Record` — DB-only, idempotent, safe inside an open transaction. Creates the package fee at the tier for the event's slot count minus the couple's paid deposit; `amount_cents == 0` → created directly as `status='paid'`, `paid_at=now()`.
  - `invoice_package_fee(conn: asyncpg.Connection, payments: PaymentsClient, fee_id: str) -> None` — best-effort Stripe invoice; call **outside** any transaction.
  - `deposit_credit_cents(conn: asyncpg.Connection, user_id: str) -> int`
  - `outreach_begun(conn: asyncpg.Connection, event_id: str) -> bool` (exists `agent_actions` row with `action_name='engine.transmit_initial_wave'` for the event — the provable "sourcing began" timestamp)
  - `any_confirmed(conn: asyncpg.Connection, event_id: str) -> bool`
  - `contact_unlocked(conn: asyncpg.Connection, event_id: str) -> bool` (package fee exists and `paid_at` set)

- [ ] **Step 1: Write the failing tests**

Append to `tests/test_billing.py`:

```python
async def _seed_couple_with_deposit(
    user_id: str, amount_cents: int | None, *, paid: bool
) -> None:
    """Upsert the couple + quote for user_id (tests share the DEV_USER couple)."""
    conn = await _connect()
    try:
        couple_id = await conn.fetchval(
            "insert into couples (user_id, partner_one_name) values ($1::uuid, 'Test') "
            "on conflict (user_id) do update set partner_one_name = excluded.partner_one_name "
            "returning id",
            user_id,
        )
        await conn.execute(
            "insert into quotes (couple_id, status, couple_email, amount_cents, paid_at) "
            "values ($1::uuid, 'accepted', 'couple@test.example', $2, case when $3 then now() end) "
            "on conflict (couple_id) do update set status = 'accepted', "
            "couple_email = 'couple@test.example', amount_cents = $2, "
            "paid_at = case when $3 then now() end",
            couple_id,
            amount_cents,
            paid,
        )
    finally:
        await conn.close()


async def _add_slots(event_id: str, n: int) -> None:
    conn = await _connect()
    try:
        for i in range(n):
            await conn.execute(
                "insert into coordination_items (event_id, slot_type, slot_key) "
                "values ($1::uuid, 'vendor', $2)",
                event_id,
                f"slot_{i}_{uuid.uuid4().hex[:6]}",
            )
    finally:
        await conn.close()


async def _fetch_package_fee(event_id: str) -> asyncpg.Record | None:
    conn = await _connect()
    try:
        return await conn.fetchrow(
            "select * from billing_fees where event_id = $1::uuid and kind = 'package'",
            event_id,
        )
    finally:
        await conn.close()


async def test_ensure_package_fee_tier_minus_deposit_and_idempotent() -> None:
    from services.billing.fees import ensure_package_fee

    await _seed_couple_with_deposit(DEV_USER, 50_000, paid=True)
    event_id = await _seed_event()
    await _add_slots(event_id, 3)  # standard tier, 250_000 default
    conn = await _connect()
    try:
        row = await ensure_package_fee(conn, event_id)
        assert row["amount_cents"] == 200_000
        assert row["status"] == "due"
        assert row["paid_at"] is None
        again = await ensure_package_fee(conn, event_id)
        assert again["id"] == row["id"]
        audit = await conn.fetchval(
            "select count(*) from agent_actions "
            "where event_id = $1::uuid and action_name = 'billing.package_fee_created'",
            event_id,
        )
        assert audit == 1
    finally:
        await conn.close()


async def test_ensure_package_fee_unpaid_deposit_not_credited() -> None:
    from services.billing.fees import ensure_package_fee

    await _seed_couple_with_deposit(DEV_USER, 50_000, paid=False)
    event_id = await _seed_event()
    await _add_slots(event_id, 3)
    conn = await _connect()
    try:
        row = await ensure_package_fee(conn, event_id)
        assert row["amount_cents"] == 250_000
    finally:
        await conn.close()


async def test_ensure_package_fee_fully_covered_by_deposit_is_paid(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from services.billing.fees import ensure_package_fee

    monkeypatch.setenv("BILLING_TIER_SMALL_CENTS", "40000")
    await _seed_couple_with_deposit(DEV_USER, 50_000, paid=True)
    event_id = await _seed_event()
    await _add_slots(event_id, 1)
    conn = await _connect()
    try:
        row = await ensure_package_fee(conn, event_id)
        assert row["amount_cents"] == 0
        assert row["status"] == "paid"
        assert row["paid_at"] is not None
    finally:
        await conn.close()


async def test_invoice_package_fee_mock_provider() -> None:
    from services.billing.fees import ensure_package_fee, invoice_package_fee
    from services.payments.mock import MockPaymentsClient

    await _seed_couple_with_deposit(DEV_USER, 50_000, paid=True)
    event_id = await _seed_event()
    await _add_slots(event_id, 3)
    conn = await _connect()
    try:
        row = await ensure_package_fee(conn, event_id)
        await invoice_package_fee(conn, MockPaymentsClient(), str(row["id"]))
        after = await conn.fetchrow(
            "select * from billing_fees where id = $1::uuid", row["id"]
        )
        assert after is not None
        assert after["status"] == "invoiced"
        assert after["invoice_id"]
        assert "/billing/pay-mock/" in (after["invoice_url"] or "")
        # idempotent — second call is a no-op
        await invoice_package_fee(conn, MockPaymentsClient(), str(row["id"]))
        again = await conn.fetchrow(
            "select invoice_id from billing_fees where id = $1::uuid", row["id"]
        )
        assert again is not None and again["invoice_id"] == after["invoice_id"]
    finally:
        await conn.close()
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `uv run pytest tests/test_billing.py -v -k ensure_package_fee`
Expected: FAIL with `ModuleNotFoundError: No module named 'services.billing'`.

- [ ] **Step 3: Write the implementation**

Create `services/billing/__init__.py`:

```python
"""Billing service — package/change fee creation and invoicing."""
```

Create `services/billing/fees.py`:

```python
"""Package-fee lifecycle (BILLING-MODEL-PROPOSAL.md §3).

`ensure_package_fee` is DB-only and idempotent so the confirm chokepoints can
call it inside their existing transactions. `invoice_package_fee` talks to
Stripe and must run after the transaction commits — same split as
quotes._decide_quote, and for the same reason: a Stripe hiccup must never
roll back a confirmed vendor deal.
"""
from __future__ import annotations

import logging
import os
from typing import TYPE_CHECKING

import asyncpg

from apps.api.quote_tokens import link_base, mint_quote_token
from apps.api.routes._helpers import write_agent_action
from core.billing import package_fee_after_credit

if TYPE_CHECKING:
    from services.payments import PaymentsClient

logger = logging.getLogger(__name__)


async def deposit_credit_cents(conn: asyncpg.Connection, user_id: str) -> int:
    """The couple's paid deposit (the quotes concierge fee), creditable
    against the package fee. 0 if no quote or unpaid."""
    row = await conn.fetchrow(
        """
        select q.amount_cents
          from quotes q
          join couples c on c.id = q.couple_id
         where c.user_id = $1::uuid and q.paid_at is not null
        """,
        user_id,
    )
    if row is None or row["amount_cents"] is None:
        return 0
    return int(row["amount_cents"])


async def outreach_begun(conn: asyncpg.Connection, event_id: str) -> bool:
    """Provable 'sourcing began' — the initial-wave transmit audit row."""
    return bool(
        await conn.fetchval(
            "select exists(select 1 from agent_actions "
            "where event_id = $1::uuid and action_name = 'engine.transmit_initial_wave')",
            event_id,
        )
    )


async def any_confirmed(conn: asyncpg.Connection, event_id: str) -> bool:
    return bool(
        await conn.fetchval(
            """
            select exists(
                select 1
                  from coordination_candidates cc
                  join coordination_items ci on ci.id = cc.coordination_item_id
                 where ci.event_id = $1::uuid and cc.status = 'confirmed'
            )
            """,
            event_id,
        )
    )


async def contact_unlocked(conn: asyncpg.Connection, event_id: str) -> bool:
    """Handoff gate: vendor contact details unlock once the package fee is paid."""
    return bool(
        await conn.fetchval(
            "select exists(select 1 from billing_fees "
            "where event_id = $1::uuid and kind = 'package' and paid_at is not null)",
            event_id,
        )
    )


async def ensure_package_fee(conn: asyncpg.Connection, event_id: str) -> asyncpg.Record:
    """Create (idempotently) the event's package fee at first confirmation.

    Amount = flat tier for the event's slot count, minus the couple's paid
    deposit, floored at 0 (a fully-credited fee is created already paid).
    Safe inside an open transaction — no network I/O.
    """
    existing = await conn.fetchrow(
        "select * from billing_fees where event_id = $1::uuid and kind = 'package'",
        event_id,
    )
    if existing is not None:
        return existing

    event = await conn.fetchrow("select * from events where id = $1::uuid", event_id)
    if event is None:
        raise ValueError(f"event {event_id} not found")
    slot_count = int(
        await conn.fetchval(
            "select count(*) from coordination_items where event_id = $1::uuid",
            event_id,
        )
    )
    credit = await deposit_credit_cents(conn, str(event["user_id"]))
    amount = package_fee_after_credit(slot_count, credit)
    description = f"Ellie package fee — {slot_count} vendor slot(s)"
    if credit:
        description += f", ${credit // 100:,} deposit credited"

    row = await conn.fetchrow(
        """
        insert into billing_fees (event_id, kind, amount_cents, status, description, paid_at)
        values ($1::uuid, 'package', $2,
                case when $2 = 0 then 'paid' else 'due' end,
                $3,
                case when $2 = 0 then now() end)
        on conflict (event_id) where kind = 'package' do nothing
        returning *
        """,
        event_id,
        amount,
        description,
    )
    if row is None:  # lost a concurrent race — the winner's row is the fee
        row = await conn.fetchrow(
            "select * from billing_fees where event_id = $1::uuid and kind = 'package'",
            event_id,
        )
        assert row is not None
        return row

    await write_agent_action(
        conn,
        user_id=str(event["user_id"]),
        event_id=event_id,
        agent_name="engine",
        action_name="billing.package_fee_created",
        input={
            "amount_cents": amount,
            "slot_count": slot_count,
            "deposit_credit_cents": credit,
        },
    )
    return row


async def invoice_package_fee(
    conn: asyncpg.Connection, payments: PaymentsClient, fee_id: str
) -> None:
    """Create + send the invoice for a 'due' package fee. Best-effort; call
    OUTSIDE any open transaction. No-op if already invoiced/paid/waived."""
    row = await conn.fetchrow("select * from billing_fees where id = $1::uuid", fee_id)
    if (
        row is None
        or row["kind"] != "package"
        or row["status"] != "due"
        or row["invoice_id"] is not None
    ):
        return
    email = await conn.fetchval(
        """
        select q.couple_email
          from billing_fees f
          join events e on e.id = f.event_id
          join couples c on c.user_id = e.user_id
          join quotes q on q.couple_id = c.id
         where f.id = $1::uuid
        """,
        fee_id,
    )
    if not email:
        logger.info("[billing] no couple email for fee %s — skipping invoice", fee_id)
        return
    try:
        inv = payments.create_and_send_invoice(
            customer_email=email,
            amount_cents=row["amount_cents"],
            currency=os.environ.get("STRIPE_CURRENCY", "usd"),
            description=row["description"] or "Ellie package fee",
            days_until_due=int(os.environ.get("STRIPE_INVOICE_DUE_DAYS", "7")),
        )
        pay_url = inv.hosted_invoice_url
        if inv.provider == "mock":
            token, _ = mint_quote_token(str(row["id"]))
            pay_url = f"{link_base()}/billing/pay-mock/{token}?amt={row['amount_cents'] // 100}"
        await conn.execute(
            "update billing_fees set invoice_id = $2, invoice_url = $3, status = 'invoiced' "
            "where id = $1::uuid and status = 'due'",
            fee_id,
            inv.invoice_id,
            pay_url,
        )
        logger.info("[billing] invoice %s sent for fee %s: %s", inv.invoice_id, fee_id, pay_url)
    except Exception:  # noqa: BLE001 — invoice is best-effort; the fee row is durable
        logger.exception("[billing] invoice create/send failed for fee %s", fee_id)
```

Note: check the exact `Invoice`/`PaymentsClient` import path in `services/payments/__init__.py` — if the protocol types re-export from the package root (they do for other adapters), import `PaymentsClient` from `services.payments`; otherwise from `services.payments.protocol`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `uv run pytest tests/test_billing.py -v -k "ensure_package_fee or invoice_package_fee"`
Expected: 4 PASS.

- [ ] **Step 5: Lint, typecheck, commit**

Run: `uv run ruff check services/billing tests/test_billing.py` then `uv run mypy services/billing`
Expected: clean.

```bash
git add services/billing tests/test_billing.py
git commit -m "feat(billing): package-fee service (idempotent creation + best-effort invoicing)"
```

---

### Task 4: Wire the confirm chokepoints

**Files:**
- Modify: `apps/api/routes/coordination.py:569-620` (`accept_candidate`)
- Modify: `services/inbound/handler.py:357-378` (`intent == "confirmed"` branch) and its auto-accept counter branch (~lines 292-309, where `coordination_candidates` is set to `'confirmed'`)
- Modify: `apps/api/routes/booker.py:74-87` (`confirm`)
- Test: `tests/test_billing.py` (append)

**Interfaces:**
- Consumes: `ensure_package_fee`, `invoice_package_fee` from `services.billing.fees`; `get_payments` from `apps.api.dependencies`.
- Produces: `handle_inbound`'s returned `side_effects` dict gains key `"package_fee_id": str` when a confirmation created/found the fee.
- NOT wired (policy): `add_own_vendor` / `add_couple_vendor(mode="booked")` — couple-brought vendors don't trigger Ellie's fee.

- [ ] **Step 1: Write the failing test**

Append to `tests/test_billing.py`:

```python
from fastapi.testclient import TestClient  # move to top-of-file imports


@pytest.fixture
def client(monkeypatch: pytest.MonkeyPatch):  # type: ignore[no-untyped-def]
    monkeypatch.setenv("AUTH_DISABLED", "true")
    monkeypatch.setenv("PAYMENTS_MODE", "mock")
    from apps.api.main import create_app

    with TestClient(create_app()) as c:
        yield c


async def _seed_candidate(event_id: str) -> tuple[str, str]:
    """A coordination item with one awaiting candidate backed by a vendor
    whose attributes carry contact details."""
    conn = await _connect()
    try:
        vendor_id = await conn.fetchval(
            "insert into vendors (name, vendor_type, city, attributes) values "
            "('Billing Test Venue', 'venue', 'Whistler', "
            '\'{"booker_email": "book@test.example", "booker_name": "Tarryn Vance"}\'::jsonb) '
            "returning id"
        )
        item_id = await conn.fetchval(
            "insert into coordination_items (event_id, slot_type, slot_key) "
            "values ($1::uuid, 'vendor', $2) returning id",
            event_id,
            f"venue_{uuid.uuid4().hex[:6]}",
        )
        cand_id = await conn.fetchval(
            "insert into coordination_candidates "
            "(coordination_item_id, vendor_id, rank, status) "
            "values ($1::uuid, $2::uuid, 1, 'awaiting') returning id",
            item_id,
            vendor_id,
        )
        return str(item_id), str(cand_id)
    finally:
        await conn.close()


def test_accept_candidate_creates_and_invoices_package_fee(client: TestClient) -> None:
    asyncio.run(_seed_couple_with_deposit(DEV_USER, 50_000, paid=True))
    event_id = asyncio.run(_seed_event())
    item_id, cand_id = asyncio.run(_seed_candidate(event_id))

    r = client.post(
        f"/api/events/{event_id}/coordination/{item_id}/candidates/{cand_id}/accept",
        json={},
    )
    assert r.status_code == 200, r.text

    fee = asyncio.run(_fetch_package_fee(event_id))
    assert fee is not None
    assert fee["amount_cents"] == 100_000  # 1 slot → small tier 150k − 50k deposit
    assert fee["status"] == "invoiced"  # mock invoice attached post-transaction
    assert fee["invoice_id"]
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_billing.py::test_accept_candidate_creates_and_invoices_package_fee -v`
Expected: FAIL — `fee is None` (no billing hook yet).

- [ ] **Step 3: Wire `accept_candidate`**

In `apps/api/routes/coordination.py`, add imports at the top (alongside the existing ones):

```python
from apps.api.dependencies import get_payments
from services.billing.fees import ensure_package_fee, invoice_package_fee
```

and if `TYPE_CHECKING` imports exist, add `PaymentsClient` there; otherwise import under `typing.TYPE_CHECKING`:

```python
if TYPE_CHECKING:
    from services.payments import PaymentsClient
```

Modify `accept_candidate` (lines 569-620): add the dependency, create the fee inside the transaction, invoice after it:

```python
@router.post("/{item_id}/candidates/{candidate_id}/accept", response_model=CoordinationItem)
async def accept_candidate(
    event_id: UUID,
    item_id: UUID,
    candidate_id: UUID,
    body: AcceptBody,
    user_id: str = Depends(require_user),
    conn: asyncpg.Connection = Depends(get_db),
    payments: PaymentsClient = Depends(get_payments),
) -> CoordinationItem:
    async with conn.transaction():
        # ... existing body unchanged through ensure_confirmations(conn, str(event_id)) ...

        # First Ellie-sourced confirmation locks the deal → package fee
        # becomes due (idempotent; proposal §3.2).
        fee_row = await ensure_package_fee(conn, str(event_id))

        # ... existing action/cascade_resync/write_agent_action/item_row code unchanged ...

    # Invoice outside the transaction (best-effort, mirrors quotes._decide_quote).
    if fee_row["status"] == "due" and fee_row["invoice_id"] is None:
        await invoice_package_fee(conn, payments, str(fee_row["id"]))

    return await _build_item(
        conn, item_row, event_row=event_row, artist_row=artist_row, include_equipment=True
    )
```

(Keep every existing line; the additions are the `payments` parameter, the `ensure_package_fee` call after `ensure_confirmations`, and the post-transaction invoice block before the return.)

- [ ] **Step 4: Run test to verify it passes**

Run: `uv run pytest tests/test_billing.py::test_accept_candidate_creates_and_invoices_package_fee -v`
Expected: PASS.

- [ ] **Step 5: Wire the inbound handler (booker/email confirms)**

In `services/inbound/handler.py`, add the import:

```python
from services.billing.fees import ensure_package_fee
```

In the `intent == "confirmed"` branch (lines 357-378), inside the `if candidate is not None:` block, immediately after `await ensure_confirmations(conn, event_id)`:

```python
            fee_row = await ensure_package_fee(conn, event_id)
            side_effects["package_fee_id"] = str(fee_row["id"])
```

In the counter auto-accept branch (~lines 292-309) — the spot that already runs `update coordination_candidates set status = 'confirmed'` and `update coordination_items set status = 'filled'` — add the same two lines right after those updates (it has `conn`, `event_id`, and `side_effects` in scope).

- [ ] **Step 6: Wire the booker confirm route to invoice post-transaction**

In `apps/api/routes/booker.py`, the `confirm` handler (lines 74-87) currently runs `handle_inbound(...)` inside a transaction and discards/uses its result. Modify it to:

1. Add `payments: PaymentsClient = Depends(get_payments)` to the signature (import `get_payments` from `apps.api.dependencies`, `PaymentsClient` under `TYPE_CHECKING` from `services.payments`, and `invoice_package_fee` from `services.billing.fees`).
2. Capture `result = await handle_inbound(...)` (keep the existing arguments verbatim).
3. After the `async with conn.transaction():` block, before building the existing response:

```python
    fee_id = (result.get("side_effects") or {}).get("package_fee_id")
    if fee_id:
        await invoice_package_fee(conn, payments, str(fee_id))
```

Keep the existing response shape (`{ thread_id, status: "confirmed" }` per the API contract) untouched. The email-inbound webhook path deliberately does NOT invoice inline — the couple-facing `POST /billing/invoice` endpoint (Task 5) covers it lazily.

- [ ] **Step 7: Add the booker-path test and run**

Append to `tests/test_billing.py`:

```python
def test_booker_confirm_creates_package_fee(client: TestClient) -> None:
    """Confirm via the inbound handler path (as the booker portal drives it)."""
    from services.inbound.handler import handle_inbound  # noqa: PLC0415

    asyncio.run(_seed_couple_with_deposit(DEV_USER, None, paid=False))
    event_id = asyncio.run(_seed_event())
    item_id, cand_id = asyncio.run(_seed_candidate(event_id))

    async def _confirm_via_handler() -> dict:  # type: ignore[type-arg]
        conn = await _connect()
        try:
            thread_id = await conn.fetchval(
                "insert into outreach_threads (event_id, vendor_id, status) "
                "select $1::uuid, vendor_id, 'awaiting' from coordination_candidates "
                "where id = $2::uuid returning id",
                event_id,
                cand_id,
            )
            await conn.execute(
                "update coordination_candidates set outreach_thread_id = $1 where id = $2::uuid",
                thread_id,
                cand_id,
            )
            from services.llm import get_llm_client  # noqa: PLC0415

            async with conn.transaction():
                return await handle_inbound(
                    conn,
                    get_llm_client(),
                    str(thread_id),
                    "Confirmed, we're in.",
                    intent="confirmed",
                    channel="booker_portal",
                )
        finally:
            await conn.close()

    result = asyncio.run(_confirm_via_handler())
    assert result["side_effects"].get("package_fee_id")
    fee = asyncio.run(_fetch_package_fee(event_id))
    assert fee is not None and fee["kind"] == "package"
```

**Before running:** check the `outreach_threads` columns in `db/migrations/` (grep `create table if not exists outreach_threads`) and adjust the insert's column list to satisfy its NOT NULLs; also check `handle_inbound`'s exact signature at `services/inbound/handler.py:166` and match the call. Run: `uv run pytest tests/test_billing.py -v -k "booker_confirm or accept_candidate"`
Expected: 2 PASS.

- [ ] **Step 8: Lint, typecheck, commit**

Run: `uv run ruff check apps/api/routes/coordination.py apps/api/routes/booker.py services/inbound/handler.py tests/test_billing.py` then `uv run mypy apps/api/routes/coordination.py apps/api/routes/booker.py services/inbound/handler.py`
Expected: clean.

```bash
git add apps/api/routes/coordination.py apps/api/routes/booker.py services/inbound/handler.py tests/test_billing.py
git commit -m "feat(billing): package fee due at first Ellie-sourced confirmation"
```

---

### Task 5: Billing routes + webhook extension

**Files:**
- Modify: `core/schemas.py` (add `BillingFee`, `EventBilling` next to the existing `Quote` model)
- Create: `apps/api/routes/billing.py`
- Modify: `apps/api/main.py:118-134` (register the router; mirror the existing import-alias style at the top of the file)
- Modify: `apps/api/routes/quotes.py:377-383` (`stripe_webhook` — also stamp `billing_fees`)
- Test: `tests/test_billing.py` (append)

**Interfaces:**
- Consumes: everything from `services.billing.fees`; `refund_tier` from `core.billing`; `decode_quote_token` (fee-id tokens minted by `invoice_package_fee`); `resolve_mode` from `core.config`.
- Produces HTTP surface:
  - `GET /api/events/{event_id}/billing` → `EventBilling` (auth: event owner)
  - `POST /api/events/{event_id}/billing/invoice` → `BillingFee` (auth: event owner; lazily creates/re-sends the invoice — covers the email-inbound confirm path)
  - `POST /api/billing/pay-mock/{token}` → `{"paid": true}` (dev-only; 404 when `PAYMENTS_MODE=real`)
- Pydantic models:

```python
class BillingFee(BaseModel):
    id: UUID
    event_id: UUID
    kind: str            # 'package' | 'change'
    amount_cents: int
    status: str          # 'due' | 'invoiced' | 'paid' | 'waived'
    description: str | None = None
    invoice_id: str | None = None
    invoice_url: str | None = None
    created_at: datetime
    paid_at: datetime | None = None

class EventBilling(BaseModel):
    package_fee: BillingFee | None = None
    change_fees: list[BillingFee] = []
    deposit_credit_cents: int = 0
    refund_tier: str     # 'full_refund' | 'deposit_forfeit' | 'non_refundable'
    contact_unlocked: bool = False
```

- [ ] **Step 1: Write the failing tests**

Append to `tests/test_billing.py`:

```python
async def _mark_package_paid(event_id: str) -> None:
    conn = await _connect()
    try:
        await conn.execute(
            "update billing_fees set paid_at = now(), status = 'paid' "
            "where event_id = $1::uuid and kind = 'package'",
            event_id,
        )
    finally:
        await conn.close()


async def _mark_outreach_begun(event_id: str) -> None:
    conn = await _connect()
    try:
        await conn.execute(
            "insert into agent_actions (event_id, agent_name, action_name) "
            "values ($1::uuid, 'engine', 'engine.transmit_initial_wave')",
            event_id,
        )
    finally:
        await conn.close()


def test_billing_summary_refund_tiers(client: TestClient) -> None:
    asyncio.run(_seed_couple_with_deposit(DEV_USER, 50_000, paid=True))
    event_id = asyncio.run(_seed_event())

    r = client.get(f"/api/events/{event_id}/billing")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["refund_tier"] == "full_refund"
    assert body["package_fee"] is None
    assert body["deposit_credit_cents"] == 50_000
    assert body["contact_unlocked"] is False

    asyncio.run(_mark_outreach_begun(event_id))
    assert client.get(f"/api/events/{event_id}/billing").json()["refund_tier"] == "deposit_forfeit"

    item_id, cand_id = asyncio.run(_seed_candidate(event_id))
    r = client.post(
        f"/api/events/{event_id}/coordination/{item_id}/candidates/{cand_id}/accept",
        json={},
    )
    assert r.status_code == 200, r.text
    body = client.get(f"/api/events/{event_id}/billing").json()
    assert body["refund_tier"] == "non_refundable"
    assert body["package_fee"] is not None
    assert body["contact_unlocked"] is False

    asyncio.run(_mark_package_paid(event_id))
    assert client.get(f"/api/events/{event_id}/billing").json()["contact_unlocked"] is True


def test_billing_pay_mock_endpoint(client: TestClient) -> None:
    from apps.api.quote_tokens import mint_quote_token  # noqa: PLC0415

    asyncio.run(_seed_couple_with_deposit(DEV_USER, 50_000, paid=True))
    event_id = asyncio.run(_seed_event())
    item_id, cand_id = asyncio.run(_seed_candidate(event_id))
    r = client.post(
        f"/api/events/{event_id}/coordination/{item_id}/candidates/{cand_id}/accept",
        json={},
    )
    assert r.status_code == 200, r.text
    fee = asyncio.run(_fetch_package_fee(event_id))
    assert fee is not None and fee["paid_at"] is None

    token, _ = mint_quote_token(str(fee["id"]))
    r = client.post(f"/api/billing/pay-mock/{token}")
    assert r.status_code == 200, r.text
    fee = asyncio.run(_fetch_package_fee(event_id))
    assert fee is not None and fee["paid_at"] is not None and fee["status"] == "paid"


def test_billing_invoice_endpoint_lazy(client: TestClient) -> None:
    """The email-inbound confirm path never invoices inline — the couple can
    request the invoice explicitly."""
    asyncio.run(_seed_couple_with_deposit(DEV_USER, 50_000, paid=True))
    event_id = asyncio.run(_seed_event())

    async def _seed_due_fee() -> None:
        conn = await _connect()
        try:
            await conn.execute(
                "insert into billing_fees (event_id, kind, amount_cents, status, description) "
                "values ($1::uuid, 'package', 100000, 'due', 'test fee')",
                event_id,
            )
        finally:
            await conn.close()

    asyncio.run(_seed_due_fee())
    r = client.post(f"/api/events/{event_id}/billing/invoice")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["status"] == "invoiced"
    assert body["invoice_id"]
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `uv run pytest tests/test_billing.py -v -k "billing_summary or pay_mock_endpoint or invoice_endpoint"`
Expected: FAIL with 404s (routes don't exist).

- [ ] **Step 3: Add the schemas**

In `core/schemas.py`, next to the existing `Quote` model, add `BillingFee` and `EventBilling` exactly as specified in the Interfaces block above (match the file's existing import style for `BaseModel`, `UUID`, `datetime`).

- [ ] **Step 4: Write the route module**

Create `apps/api/routes/billing.py`:

```python
"""Billing surface (BILLING-MODEL-PROPOSAL.md §3).

Read-only summary for the couple (fees, deposit credit, mechanical refund
tier, handoff-gate state), an explicit invoice (re)request, and the dev
pay-mock endpoint — the billing twin of quotes.pay_mock.
"""
from __future__ import annotations

from typing import TYPE_CHECKING, Any
from uuid import UUID

import asyncpg
import jwt
from fastapi import APIRouter, Depends, HTTPException

from apps.api.auth import require_user
from apps.api.dependencies import get_payments
from apps.api.quote_tokens import decode_quote_token
from core.billing import refund_tier
from core.config import resolve_mode
from core.db import get_db
from core.schemas import BillingFee, EventBilling
from services.billing.fees import (
    any_confirmed,
    contact_unlocked,
    deposit_credit_cents,
    invoice_package_fee,
    outreach_begun,
)

if TYPE_CHECKING:
    from services.payments import PaymentsClient

router = APIRouter(prefix="/api", tags=["billing"])


def _fee(row: asyncpg.Record) -> BillingFee:
    return BillingFee(
        id=row["id"],
        event_id=row["event_id"],
        kind=row["kind"],
        amount_cents=row["amount_cents"],
        status=row["status"],
        description=row["description"],
        invoice_id=row["invoice_id"],
        invoice_url=row["invoice_url"],
        created_at=row["created_at"],
        paid_at=row["paid_at"],
    )


async def _owned_event(
    conn: asyncpg.Connection, event_id: UUID, user_id: str
) -> asyncpg.Record:
    row = await conn.fetchrow(
        "select * from events where id = $1 and user_id = $2::uuid", event_id, user_id
    )
    if row is None:
        raise HTTPException(status_code=404, detail="event not found")
    return row


@router.get("/events/{event_id}/billing", response_model=EventBilling)
async def get_event_billing(
    event_id: UUID,
    user_id: str = Depends(require_user),
    conn: asyncpg.Connection = Depends(get_db),
) -> EventBilling:
    event = await _owned_event(conn, event_id, user_id)
    rows = await conn.fetch(
        "select * from billing_fees where event_id = $1::uuid order by created_at",
        str(event_id),
    )
    package = next((r for r in rows if r["kind"] == "package"), None)
    return EventBilling(
        package_fee=_fee(package) if package is not None else None,
        change_fees=[_fee(r) for r in rows if r["kind"] == "change"],
        deposit_credit_cents=await deposit_credit_cents(conn, str(event["user_id"])),
        refund_tier=refund_tier(
            outreach_sent=await outreach_begun(conn, str(event_id)),
            any_confirmed=await any_confirmed(conn, str(event_id)),
        ),
        contact_unlocked=await contact_unlocked(conn, str(event_id)),
    )


@router.post("/events/{event_id}/billing/invoice", response_model=BillingFee)
async def request_invoice(
    event_id: UUID,
    user_id: str = Depends(require_user),
    conn: asyncpg.Connection = Depends(get_db),
    payments: PaymentsClient = Depends(get_payments),
) -> BillingFee:
    """(Re)send the package-fee invoice — covers confirms that arrived via
    email inbound, where nothing invoices inline."""
    await _owned_event(conn, event_id, user_id)
    row = await conn.fetchrow(
        "select * from billing_fees where event_id = $1::uuid and kind = 'package'",
        str(event_id),
    )
    if row is None:
        raise HTTPException(status_code=404, detail="no package fee yet")
    if row["status"] == "due" and row["invoice_id"] is None:
        await invoice_package_fee(conn, payments, str(row["id"]))
        refreshed = await conn.fetchrow(
            "select * from billing_fees where id = $1::uuid", row["id"]
        )
        assert refreshed is not None
        row = refreshed
    return _fee(row)


@router.post("/billing/pay-mock/{token}")
async def pay_mock_fee(
    token: str,
    conn: asyncpg.Connection = Depends(get_db),
) -> dict[str, Any]:
    """Dev-only simulated payment for a billing fee (mock mode). 404 in real
    mode — the billing twin of quotes.pay_mock."""
    if resolve_mode("PAYMENTS_MODE") == "real":
        raise HTTPException(status_code=404, detail="not found")
    try:
        fee_id = decode_quote_token(token)
    except jwt.InvalidTokenError as e:
        raise HTTPException(status_code=401, detail=f"invalid token: {e}") from None
    await conn.execute(
        "update billing_fees set paid_at = now(), status = 'paid' "
        "where id = $1::uuid and paid_at is null",
        fee_id,
    )
    return {"paid": True}
```

- [ ] **Step 5: Register the router and extend the webhook**

In `apps/api/main.py`: add the import next to the other route imports (mirror the alias style, e.g. `from apps.api.routes.billing import router as billing_router` — check how `quotes_router` is imported and match it), then after line 120 (`app.include_router(quotes_router)`):

```python
    app.include_router(billing_router)
```

In `apps/api/routes/quotes.py::stripe_webhook`, inside the `if event["type"] in ("invoice.paid", "invoice.payment_succeeded"):` block (lines 377-383), after the existing quotes update:

```python
        await conn.execute(
            "update billing_fees set paid_at = now(), status = 'paid' "
            "where invoice_id = $1 and paid_at is null",
            invoice_id,
        )
```

(One Stripe webhook endpoint serves both fee tables — quotes and billing invoices both come from `create_and_send_invoice`, so `invoice_id` is globally unique.)

- [ ] **Step 6: Run tests to verify they pass**

Run: `uv run pytest tests/test_billing.py -v -k "billing_summary or pay_mock_endpoint or invoice_endpoint"`
Expected: 3 PASS.

- [ ] **Step 7: Lint, typecheck, commit**

Run: `uv run ruff check apps/api/routes/billing.py core/schemas.py apps/api/main.py apps/api/routes/quotes.py` then `uv run mypy apps/api/routes/billing.py core/schemas.py`
Expected: clean.

```bash
git add apps/api/routes/billing.py core/schemas.py apps/api/main.py apps/api/routes/quotes.py tests/test_billing.py
git commit -m "feat(billing): billing summary + invoice + pay-mock routes, webhook stamps billing fees"
```

---

### Task 6: Handoff gate — redact vendor contact until the fee is paid

**Files:**
- Modify: `apps/api/routes/coordination.py:67-84` (`_candidate_from_row`) and its call site inside `_build_items` (~line 164), plus the top of `_build_items` (~line 130-176)
- Modify: `services/live/snapshot.py` (~lines 95-160 — compute `unlocked` once near the candidate fetch; redact after each `_row_to_vendor(c, prefix="v_")`)
- Test: `tests/test_billing.py` (append)

**Interfaces:**
- Consumes: `redact_vendor_contact` from `core.billing`; `contact_unlocked` from `services.billing.fees`.
- Produces: `_candidate_from_row(row, vendor_row, *, contact_unlocked: bool = True)` — new keyword-only param, defaulting to `True` so any call site not touched behaves as before (search `_candidate_from_row(` for other call sites; update all that serve couple-facing responses).
- Scope guard: ONLY couple-facing surfaces redact — coordination routes and the live snapshot. Never touch: the outreach/dispatch path (agents email vendors via these attributes), the vendor-facing booker page (`services/booker/page.py`), or admin routes.

- [ ] **Step 1: Write the failing test**

Append to `tests/test_billing.py`:

```python
def _find_candidate_attrs(items: list[dict], cand_id: str) -> dict:  # type: ignore[type-arg]
    for item in items:
        for cand in item.get("candidates", []):
            if cand["id"] == cand_id and cand.get("vendor"):
                return cand["vendor"]["attributes"] or {}
    raise AssertionError(f"candidate {cand_id} not in response")


def test_vendor_contact_redacted_until_fee_paid(client: TestClient) -> None:
    asyncio.run(_seed_couple_with_deposit(DEV_USER, 50_000, paid=True))
    event_id = asyncio.run(_seed_event())
    item_id, cand_id = asyncio.run(_seed_candidate(event_id))

    # Before any fee exists → redacted (anti-leakage: no contact pre-payment).
    r = client.get(f"/api/events/{event_id}/coordination")
    assert r.status_code == 200, r.text
    attrs = _find_candidate_attrs(r.json(), cand_id)
    assert "booker_email" not in attrs
    assert attrs.get("booker_name") == "Tarryn Vance"  # display fields survive

    # Confirm → fee due, still redacted.
    r = client.post(
        f"/api/events/{event_id}/coordination/{item_id}/candidates/{cand_id}/accept",
        json={},
    )
    assert r.status_code == 200, r.text
    attrs = _find_candidate_attrs(client.get(f"/api/events/{event_id}/coordination").json(), cand_id)
    assert "booker_email" not in attrs

    # Fee paid → unlocked.
    asyncio.run(_mark_package_paid(event_id))
    attrs = _find_candidate_attrs(client.get(f"/api/events/{event_id}/coordination").json(), cand_id)
    assert attrs.get("booker_email") == "book@test.example"
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_billing.py::test_vendor_contact_redacted_until_fee_paid -v`
Expected: FAIL on the first `"booker_email" not in attrs` assertion (nothing redacts yet).

- [ ] **Step 3: Implement redaction in coordination**

In `apps/api/routes/coordination.py`:

Add imports:

```python
from core.billing import redact_vendor_contact
from services.billing.fees import contact_unlocked
```

Change `_candidate_from_row` (lines 67-84) — new keyword param and redaction:

```python
def _candidate_from_row(
    row: asyncpg.Record,
    vendor_row: asyncpg.Record | None,
    *,
    contact_unlocked: bool = True,
) -> CoordinationCandidate:
    vendor = _row_to_vendor(vendor_row) if vendor_row else None
    if vendor is not None and not contact_unlocked:
        # Handoff gate: contact channels stay hidden until the package fee
        # is paid (BILLING-MODEL-PROPOSAL.md §3.2).
        vendor.attributes = redact_vendor_contact(vendor.attributes)
    return CoordinationCandidate(
        # ... existing fields unchanged ...
        vendor=vendor,
    )
```

In `_build_items` (the function containing lines ~130-176): compute the flag once from the first item row's `event_id`, then thread it to the call site at ~line 164:

```python
    unlocked = True
    if item_rows:
        unlocked = await contact_unlocked(conn, str(item_rows[0]["event_id"]))
    ...
    cands_by_item.setdefault(r["coordination_item_id"], []).append(
        _candidate_from_row(
            r, vendors_by_id.get(r["vendor_id"]), contact_unlocked=unlocked
        )
    )
```

Search the file for any other `_candidate_from_row(` call sites and pass the flag there too (same pattern).

Naming note: the local import `contact_unlocked` collides with the keyword argument name inside `_candidate_from_row` — that's fine (the parameter shadows only inside that function), but if ruff complains, import as `from services.billing.fees import contact_unlocked as billing_contact_unlocked` and adjust.

- [ ] **Step 4: Implement redaction in the live snapshot**

In `services/live/snapshot.py`: add the same two imports; near the top of the snapshot builder (before the `for item in item_rows:` loop at ~line 121, where `conn` and `event_id` are in scope):

```python
    unlocked = await contact_unlocked(conn, str(event_id))
```

and immediately after `vendor = _row_to_vendor(c, prefix="v_") if c["v_id"] is not None else None` (~line 126):

```python
            if vendor is not None and not unlocked:
                vendor.attributes = redact_vendor_contact(vendor.attributes)
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `uv run pytest tests/test_billing.py::test_vendor_contact_redacted_until_fee_paid -v` then the pre-existing live-view suite to catch snapshot regressions: `uv run pytest tests/test_live.py -v` (skip if that file doesn't exist — find the live/SSE test file via `ls tests/`).
Expected: PASS (snapshot tests may have pre-existing failures — only flag NEW ones).

- [ ] **Step 6: Lint, typecheck, commit**

Run: `uv run ruff check apps/api/routes/coordination.py services/live/snapshot.py` then `uv run mypy apps/api/routes/coordination.py services/live/snapshot.py`
Expected: clean.

```bash
git add apps/api/routes/coordination.py services/live/snapshot.py tests/test_billing.py
git commit -m "feat(billing): gate vendor contact details behind package-fee payment"
```

---

### Task 7: Metered brief changes after outreach begins

**Files:**
- Modify: `apps/api/routes/events.py:133-182` (`patch_event`)
- Test: `tests/test_billing.py` (append)

**Interfaces:**
- Consumes: `change_fee_cents` from `core.billing`; `outreach_begun` from `services.billing.fees`.
- Policy: meter only couple-initiated `PATCH` calls whose diff contains a non-null `brief`, and only once `outreach_begun` is true. `cascade_resync` brief rewrites (vendor-driven date shifts) are NOT metered. Fees are recorded (`waived` within the free allowance, `due` after) but not auto-invoiced — they surface via `GET /billing` and get invoiced by the team/admin later.

- [ ] **Step 1: Write the failing test**

Append to `tests/test_billing.py`:

```python
def test_brief_changes_metered_after_outreach(client: TestClient) -> None:
    asyncio.run(_seed_couple_with_deposit(DEV_USER, None, paid=False))
    event_id = asyncio.run(_seed_event())

    # Pre-outreach edits are free and unmetered.
    r = client.patch(f"/api/events/{event_id}", json={"brief": {"attendee_count": 70}})
    assert r.status_code == 200, r.text

    asyncio.run(_mark_outreach_begun(event_id))
    for i in range(3):
        r = client.patch(
            f"/api/events/{event_id}", json={"brief": {"attendee_count": 80 + i}}
        )
        assert r.status_code == 200, r.text

    async def _change_rows() -> list[asyncpg.Record]:
        conn = await _connect()
        try:
            return list(
                await conn.fetch(
                    "select * from billing_fees where event_id = $1::uuid "
                    "and kind = 'change' order by created_at",
                    event_id,
                )
            )
        finally:
            await conn.close()

    rows = asyncio.run(_change_rows())
    assert [(r["status"], r["amount_cents"]) for r in rows] == [
        ("waived", 0),
        ("waived", 0),
        ("due", 15_000),
    ]

    # Name-only patches never meter.
    r = client.patch(f"/api/events/{event_id}", json={"name": "Renamed"})
    assert r.status_code == 200, r.text
    assert len(asyncio.run(_change_rows())) == 3
```

- [ ] **Step 2: Run test to verify it fails**

Run: `uv run pytest tests/test_billing.py::test_brief_changes_metered_after_outreach -v`
Expected: FAIL — `rows == []`.

- [ ] **Step 3: Implement metering in `patch_event`**

In `apps/api/routes/events.py`, add imports:

```python
from core.billing import change_fee_cents
from services.billing.fees import outreach_begun
```

Inside `patch_event`'s transaction, after the `update events ...` execute block (line ~171) and before the existing `write_agent_action` call, insert:

```python
        # Metered brief changes (proposal §3.5): couple-initiated brief edits
        # after the initial outreach wave re-trigger real negotiation work.
        # First N are free (waived), then a flat change fee. cascade_resync's
        # vendor-driven brief rewrites bypass this route and are not metered.
        if (
            "brief" in diff
            and diff["brief"] is not None
            and await outreach_begun(conn, str(event_id))
        ):
            prior = int(
                await conn.fetchval(
                    "select count(*) from billing_fees "
                    "where event_id = $1::uuid and kind = 'change'",
                    event_id,
                )
            )
            fee_cents = change_fee_cents(prior)
            await conn.execute(
                "insert into billing_fees (event_id, kind, amount_cents, status, description) "
                "values ($1::uuid, 'change', $2, $3, $4)",
                event_id,
                fee_cents,
                "waived" if fee_cents == 0 else "due",
                f"Brief change #{prior + 1} after outreach",
            )
            await write_agent_action(
                conn,
                user_id=user_id,
                event_id=str(event_id),
                agent_name="engine",
                action_name="billing.change_metered",
                input={"change_number": prior + 1, "amount_cents": fee_cents},
            )
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `uv run pytest tests/test_billing.py::test_brief_changes_metered_after_outreach -v` and the pre-existing events suite for regressions: `uv run pytest tests/test_events.py -v`
Expected: PASS (flag only NEW failures in test_events.py).

- [ ] **Step 5: Lint, typecheck, commit**

Run: `uv run ruff check apps/api/routes/events.py` then `uv run mypy apps/api/routes/events.py`
Expected: clean.

```bash
git add apps/api/routes/events.py tests/test_billing.py
git commit -m "feat(billing): meter brief changes after outreach (2 free, then flat fee)"
```

---

### Task 8: Docs, full verification, final commit

**Files:**
- Modify: `../CLAUDE.md` — wait, NO: the file is `c:\Users\karst\Documents\Cortyze\nowadays_clone\CLAUDE.md` (outside the backend repo — edit it, but it has no git tracking; just save). Update the backend paragraph: migrations now run **0001–0026**; add one sentence: "Billing: `billing_fees` (0026) — flat package fee due at first vendor confirmation, pay-to-unlock vendor contact handoff, metered brief changes; see BILLING-MODEL-PROPOSAL.md."
- Modify: `../architecture/14-ellie-frontend-api-contract.md` (also outside the backend repo) — append a `## Billing` section documenting the three new endpoints (`GET /api/events/{event_id}/billing`, `POST /api/events/{event_id}/billing/invoice`, `POST /api/billing/pay-mock/{token}`), the `EventBilling` response shape, the redaction behavior (couple-facing `vendor.attributes` drop `booker_email`/`contact_email`/`booker_phone`/`phone`/`email` until `contact_unlocked`), and the refund-tier values.

- [ ] **Step 1: Update the two docs** as described above (keep each addition short — a paragraph and a table row set, matching each file's existing style).

- [ ] **Step 2: Full verification gate**

From `backend/`:

```bash
uv run ruff check .
uv run mypy .
uv run pytest tests/test_billing_policy.py tests/test_billing.py -v
```

Expected: ruff clean, mypy clean, all billing tests PASS. Also re-run the neighbor suites touched by hooks: `uv run pytest tests/test_events.py tests/test_coordination.py -v` — compare failures against `CI_BASELINE.md` / the known ~54 pre-existing failures; only NEW failures block.

- [ ] **Step 3: Final commit**

```bash
git add -A
git status   # confirm only intended files
git commit -m "docs(billing): API contract + workspace notes for the billing model"
```

---

## Follow-ups (explicitly out of scope, do not start)

1. **Frontend plan** (`web/`, separate repo): billing banner in the planner (fee status + refund tier from `GET /billing`), a `/billing/pay-mock/[token]` dev page mirroring `/quote/pay-mock`, pay-CTA linking `invoice_url`, and graceful "contact details unlock after payment" copy where redacted attributes render. Gate on `npm run build` + `npm run lint` (no JS test runner).
2. **Apply migration 0026 to the live Supabase DB** (`uv run python -m scripts.apply_migrations`) — only when deploying; never from the test flow.
3. Admin console surface for change-fee invoicing and fee waivers.
4. ToS/legal copy for the tiers, refund policy, and metering (lawyer review — see BILLING-MODEL-PROPOSAL.md §4).
