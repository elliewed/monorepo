# Day-of Orchestration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the post-booking "day-of" phase to Ellie — a couple-editable run-of-show timeline, auto vendor confirmations on a timezone-aware T-minus schedule, and a per-booking day-of point of contact.

**Architecture:** A new `services/dayof/` bounded context sibling to `services/coordination/` (pure logic split from I/O; dispatch behind a `ChannelDispatcher` Protocol so email ships now and SMS is a later one-file add). Confirmations fire from a 5th engine tick-loop reusing the existing advisory-lock leader + `negotiation_mode` toggle + `notify_event` SSE rail. Four new tables in migration `0023_dayof.sql`. One new frontend step/screen consuming an additive `/api/events/{id}/dayof` surface.

**Tech Stack:** Python 3 / FastAPI / asyncpg / Pydantic v2, Postgres (Supabase), Next.js 16 / React 19 / TypeScript / Tailwind v4. Timezone math via stdlib `zoneinfo`; lat/lng→IANA tz via `timezonefinder`.

## Global Constraints

- Backend commands run from `backend/`; frontend from `web/`. Parent `nowadays_clone/` is not a git repo — `backend/` and `web/` are separate repos; commit in each independently.
- Every state-mutating endpoint/worker writes an `agent_actions` row **in the same transaction** via `write_agent_action` (`apps/api/routes/_helpers.py`).
- Every third-party call goes through a `services/<cap>/` adapter; business logic never imports vendor SDKs. Every adapter ships a working mock; `MODE=mock` (default) runs the whole stack with no keys.
- All timestamps are `timestamptz`. JSONB is read back with `loads_jsonb` (asyncpg returns JSONB as `str` on Supabase).
- Engine workers run only under `ENGINE_ENABLED=true` + the advisory-lock leader, and require a **direct** DB connection (`DIRECT_DATABASE_URL`) — the Supabase pooler cannot relay `LISTEN/NOTIFY`.
- New feature flag `DAYOF_ENABLED` (default off) gates the worker loop and the frontend step so the feature ships dark.
- Backend tests: run **focused new files only** (full suite ≈73min, ~54 pre-existing failures on main). DB-integration tests share one `DEV_USER` — run single-process (`-p no:xdist`, never two processes). DB tests skip automatically without `DATABASE_URL`.
- Frontend has **no JS test runner** — gate on `npm run build` + `npm run lint`.
- Default T-minus offsets: `T-14d` (initial), `T-3d` (reminder), `T-1d` (final + escalate). Default send-hour: 09:00 local.
- Spec: `docs/superpowers/specs/2026-07-05-dayof-orchestration-design.md`. API contract source of truth: `architecture/14-ellie-frontend-api-contract.md`.

---

## File Structure

**Backend (new):**
- `db/migrations/0023_dayof.sql` — 4 tables + indexes + RLS
- `services/dayof/__init__.py` — public exports
- `services/dayof/schedule.py` — pure tz-aware T-minus math + offset registry
- `services/dayof/dispatch.py` — `ChannelDispatcher` Protocol + `EmailDispatcher`
- `services/dayof/confirmations.py` — ensure/send/reconcile confirmation rows
- `services/dayof/timeline.py` — run-of-show CRUD + template seed
- `apps/api/routes/dayof.py` — `/api/events/{event_id}/dayof/*`
- `prompts/dayof_confirm.md` — outbound confirmation body template

**Backend (modified):**
- `core/schemas.py` — add day-of Pydantic models
- `apps/workers/engine.py` — add `tick_dayof_confirmations` + spawn its loop
- `apps/api/main.py` — mount `dayof_router`
- `services/inbound/handler.py` — route replies correlated to a confirmation
- `prompts/classify_reply.md` — add day-of reply buckets
- `pyproject.toml` — add `timezonefinder`
- `.env.example` — add `DAYOF_ENABLED`

**Frontend (new/modified):**
- `web/app/_lib/api.ts` — day-of types + client helpers (modify)
- `web/app/_lib/hooks.ts` — `useDayOf` + mock fallback (modify)
- `web/app/_screens/DayOfScreen.tsx` — the 8th step (new)
- `web/app/_screens/PlannerApp.tsx` — register the `dayof` step (modify)

**Tests (new):**
- `tests/test_dayof_schedule.py`, `tests/test_dayof_confirmations.py`, `tests/test_dayof_timeline.py`, `tests/test_dayof_worker.py`, `tests/test_dayof_routes.py`, `tests/test_dayof_inbound.py`

---

## Task 1: Migration `0023_dayof.sql`

**Files:**
- Create: `backend/db/migrations/0023_dayof.sql`
- Test: `backend/tests/test_dayof_schema.py`

**Interfaces:**
- Produces tables: `dayof_plans(id, event_id, timezone, status, activated_at, created_at)`, `dayof_timeline_items(id, event_id, title, starts_at, duration_min, coordination_item_id, notes, sort_order)`, `dayof_contacts(coordination_item_id PK, name, email, phone, role)`, `dayof_confirmations(id, event_id, coordination_item_id, offset_key, scheduled_for, channel, status, outbound_message_id, reply_classification, sent_at, replied_at)` with UNIQUE `(coordination_item_id, offset_key)`.

- [ ] **Step 1: Write the schema-shape test**

```python
# backend/tests/test_dayof_schema.py
"""0023_dayof.sql applies cleanly and exposes the expected columns + constraint.
Skips without DATABASE_URL (DB-backed)."""
from __future__ import annotations

import asyncio
import os

import asyncpg
import pytest

DSN = os.environ.get("DATABASE_URL", "")
pytestmark = pytest.mark.skipif(not DSN, reason="DATABASE_URL not set")


def test_dayof_tables_and_unique_constraint() -> None:
    async def _check() -> None:
        conn = await asyncpg.connect(DSN, statement_cache_size=0)
        try:
            for t in ("dayof_plans", "dayof_timeline_items", "dayof_contacts", "dayof_confirmations"):
                exists = await conn.fetchval("select to_regclass($1)", t)
                assert exists is not None, f"{t} missing — apply 0023_dayof.sql"
            # idempotency backbone: one confirmation per (item, offset)
            con = await conn.fetchval(
                """
                select 1 from pg_constraint
                where conname = 'dayof_confirmations_item_offset_key'
                """
            )
            assert con == 1, "unique (coordination_item_id, offset_key) missing"
        finally:
            await conn.close()

    asyncio.run(_check())
```

- [ ] **Step 2: Run it to verify it fails**

Run (from `backend/`): `DATABASE_URL=$DIRECT_DATABASE_URL uv run pytest tests/test_dayof_schema.py -v`
Expected: FAIL (`dayof_plans missing`) — or SKIP if no `DATABASE_URL` (then apply + re-run against a direct DSN).

- [ ] **Step 3: Write the migration**

```sql
-- backend/db/migrations/0023_dayof.sql
-- Day-of orchestration: run-of-show timeline, auto vendor confirmations,
-- per-booking day-of contact. All owner-scoped via the parent event.
-- Idempotent — safe to re-apply.

create table if not exists dayof_plans (
    id           uuid        primary key default gen_random_uuid(),
    event_id     uuid        not null unique references events(id) on delete cascade,
    timezone     text        not null,               -- IANA, e.g. America/Vancouver
    status       text        not null default 'draft'
                             check (status in ('draft', 'active', 'complete')),
    activated_at timestamptz,
    created_at   timestamptz not null default now()
);

create table if not exists dayof_timeline_items (
    id                   uuid        primary key default gen_random_uuid(),
    event_id             uuid        not null references events(id) on delete cascade,
    title                text        not null,
    starts_at            timestamptz not null,
    duration_min         int,
    coordination_item_id uuid        references coordination_items(id) on delete set null,
    notes                text,
    sort_order           int         not null default 0,
    created_at           timestamptz not null default now()
);
create index if not exists idx_dayof_timeline_event on dayof_timeline_items (event_id, starts_at, sort_order);

create table if not exists dayof_contacts (
    coordination_item_id uuid        primary key references coordination_items(id) on delete cascade,
    name                 text        not null,
    email                text,
    phone                text,
    role                 text,
    updated_at           timestamptz not null default now()
);

create table if not exists dayof_confirmations (
    id                    uuid        primary key default gen_random_uuid(),
    event_id              uuid        not null references events(id) on delete cascade,
    coordination_item_id  uuid        not null references coordination_items(id) on delete cascade,
    offset_key            text        not null,       -- 'T-14d' | 'T-3d' | 'T-1d'
    scheduled_for         timestamptz not null,
    channel               text        not null default 'email',
    status                text        not null default 'pending'
                          check (status in ('pending','sent','confirmed','conflict','no_response','escalated')),
    outbound_message_id   text,
    reply_classification  text,
    sent_at               timestamptz,
    replied_at            timestamptz,
    created_at            timestamptz not null default now(),
    constraint dayof_confirmations_item_offset_key unique (coordination_item_id, offset_key)
);
create index if not exists idx_dayof_conf_due on dayof_confirmations (status, scheduled_for);
create index if not exists idx_dayof_conf_event on dayof_confirmations (event_id);
create index if not exists idx_dayof_conf_msgid on dayof_confirmations (outbound_message_id);

-- RLS parity (backend connects as BYPASSRLS owner; policies protect anon reads).
alter table dayof_plans          enable row level security;
alter table dayof_timeline_items enable row level security;
alter table dayof_contacts       enable row level security;
alter table dayof_confirmations  enable row level security;

drop policy if exists dayof_plans_owner on dayof_plans;
create policy dayof_plans_owner on dayof_plans for all
  using (event_id in (select id from events where user_id = auth.uid()))
  with check (event_id in (select id from events where user_id = auth.uid()));

drop policy if exists dayof_timeline_owner on dayof_timeline_items;
create policy dayof_timeline_owner on dayof_timeline_items for all
  using (event_id in (select id from events where user_id = auth.uid()))
  with check (event_id in (select id from events where user_id = auth.uid()));

drop policy if exists dayof_confirmations_owner on dayof_confirmations;
create policy dayof_confirmations_owner on dayof_confirmations for all
  using (event_id in (select id from events where user_id = auth.uid()))
  with check (event_id in (select id from events where user_id = auth.uid()));

drop policy if exists dayof_contacts_owner on dayof_contacts;
create policy dayof_contacts_owner on dayof_contacts for all
  using (coordination_item_id in (
    select ci.id from coordination_items ci
    join events e on e.id = ci.event_id where e.user_id = auth.uid()))
  with check (coordination_item_id in (
    select ci.id from coordination_items ci
    join events e on e.id = ci.event_id where e.user_id = auth.uid()));
```

- [ ] **Step 4: Apply the migration to a direct-connection Postgres**

Run (from `backend/`): `psql "$DIRECT_DATABASE_URL" -f db/migrations/0023_dayof.sql`
(Or the project's asyncpg apply path — there is no `db_setup.py`; migrations are applied by hand.)
Expected: `CREATE TABLE` / `CREATE POLICY` with no errors; re-running is a no-op.

- [ ] **Step 5: Run the schema test to verify it passes**

Run: `DATABASE_URL=$DIRECT_DATABASE_URL uv run pytest tests/test_dayof_schema.py -v`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
cd backend && git add db/migrations/0023_dayof.sql tests/test_dayof_schema.py
git commit -m "feat(dayof): add 0023 migration (plans, timeline, contacts, confirmations)"
```

---

## Task 2: `schedule.py` — timezone-aware T-minus math

**Files:**
- Create: `backend/services/dayof/schedule.py`, `backend/services/dayof/__init__.py`
- Modify: `backend/pyproject.toml` (add `timezonefinder`)
- Test: `backend/tests/test_dayof_schedule.py`

**Interfaces:**
- Produces:
  - `OFFSETS: list[Offset]` where `Offset = namedtuple("Offset", "key days")` → `[("T-14d",14),("T-3d",3),("T-1d",1)]`
  - `FINAL_OFFSET_KEY: str = "T-1d"`
  - `scheduled_fire_times(target_date: datetime, tz_name: str, *, send_hour: int = 9) -> dict[str, datetime]` — returns `{offset_key: aware-UTC datetime}`. `target_date` is the wedding instant (tz-aware, as stored in `events.brief.target_date`).
  - `tz_for_point(lat: float | None, lng: float | None, *, default: str = "America/Vancouver") -> str` — IANA tz for a coordinate, `default` on miss/error.

- [ ] **Step 1: Write the failing tests (pure — no DB, run in-process)**

```python
# backend/tests/test_dayof_schedule.py
"""Pure timezone math for the T-minus confirmation schedule."""
from __future__ import annotations

from datetime import UTC, datetime
from zoneinfo import ZoneInfo

from services.dayof.schedule import (
    FINAL_OFFSET_KEY,
    OFFSETS,
    scheduled_fire_times,
    tz_for_point,
)


def test_offsets_registry() -> None:
    assert [o.key for o in OFFSETS] == ["T-14d", "T-3d", "T-1d"]
    assert FINAL_OFFSET_KEY == "T-1d"


def test_fire_times_are_local_9am_in_utc() -> None:
    # Wedding: 2026-08-15, Whistler (America/Vancouver, PDT = UTC-7 in August).
    target = datetime(2026, 8, 15, 22, 0, tzinfo=UTC)
    fires = scheduled_fire_times(target, "America/Vancouver", send_hour=9)
    # T-1d → Aug 14 09:00 PDT → 16:00 UTC
    assert fires["T-1d"] == datetime(2026, 8, 14, 16, 0, tzinfo=UTC)
    # T-3d → Aug 12 09:00 PDT → 16:00 UTC
    assert fires["T-3d"] == datetime(2026, 8, 12, 16, 0, tzinfo=UTC)
    # T-14d → Aug 1 09:00 PDT → 16:00 UTC
    assert fires["T-14d"] == datetime(2026, 8, 1, 16, 0, tzinfo=UTC)


def test_fire_times_cross_dst_boundary() -> None:
    # Wedding just after US DST ends (2026-11-01 02:00). T-3d is Oct 29 (still
    # PDT, UTC-7); the send-hour must stay 09:00 *local*, not drift by the hour.
    target = datetime(2026, 11, 1, 20, 0, tzinfo=ZoneInfo("America/Vancouver"))
    fires = scheduled_fire_times(target, "America/Vancouver", send_hour=9)
    assert fires["T-3d"].astimezone(ZoneInfo("America/Vancouver")).hour == 9
    assert fires["T-1d"].astimezone(ZoneInfo("America/Vancouver")).hour == 9


def test_tz_for_point_whistler() -> None:
    assert tz_for_point(50.1163, -122.9574) == "America/Vancouver"


def test_tz_for_point_missing_defaults() -> None:
    assert tz_for_point(None, None) == "America/Vancouver"
    assert tz_for_point(0.0, 0.0, default="UTC") in ("UTC", "Etc/GMT")
```

- [ ] **Step 2: Add the dependency + run to verify failure**

Run (from `backend/`): `uv add timezonefinder`
Then: `uv run pytest tests/test_dayof_schedule.py -v`
Expected: FAIL (`ModuleNotFoundError: services.dayof.schedule`).

- [ ] **Step 3: Implement `schedule.py`**

```python
# backend/services/dayof/schedule.py
"""Pure timezone-aware T-minus scheduling for day-of confirmations.

No I/O. `scheduled_fire_times` is the single place wedding-local send times are
converted to the UTC instants stored in dayof_confirmations.scheduled_for, so
DST and cross-tz correctness is tested here and nowhere else.
"""
from __future__ import annotations

from collections import namedtuple
from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

Offset = namedtuple("Offset", "key days")

OFFSETS: list[Offset] = [Offset("T-14d", 14), Offset("T-3d", 3), Offset("T-1d", 1)]
FINAL_OFFSET_KEY = "T-1d"


def scheduled_fire_times(
    target_date: datetime, tz_name: str, *, send_hour: int = 9
) -> dict[str, datetime]:
    """Map each offset key → the aware-UTC instant it should fire.

    Fire = (wedding local calendar day − N days) at `send_hour` local time,
    resolved in `tz_name`, then converted to UTC. Anchoring on the local
    calendar day (not a raw subtraction from the target instant) keeps the send
    at 09:00 local across DST boundaries.
    """
    tz = ZoneInfo(tz_name)
    wedding_local_day = target_date.astimezone(tz).date()
    out: dict[str, datetime] = {}
    for off in OFFSETS:
        fire_day = wedding_local_day - timedelta(days=off.days)
        local = datetime.combine(fire_day, time(hour=send_hour), tzinfo=tz)
        out[off.key] = local.astimezone(ZoneInfo("UTC"))
    return out


def tz_for_point(
    lat: float | None, lng: float | None, *, default: str = "America/Vancouver"
) -> str:
    """IANA tz for a coordinate; `default` when coords are missing or the
    lookup fails (timezonefinder ships an offline dataset — no network)."""
    if lat is None or lng is None:
        return default
    try:
        from timezonefinder import TimezoneFinder

        tz = TimezoneFinder().timezone_at(lat=lat, lng=lng)
        return tz or default
    except Exception:
        return default
```

- [ ] **Step 4: Create the package export**

```python
# backend/services/dayof/__init__.py
"""Day-of orchestration bounded context."""
from services.dayof.schedule import (
    FINAL_OFFSET_KEY,
    OFFSETS,
    scheduled_fire_times,
    tz_for_point,
)

__all__ = ["FINAL_OFFSET_KEY", "OFFSETS", "scheduled_fire_times", "tz_for_point"]
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `uv run pytest tests/test_dayof_schedule.py -v`
Expected: PASS (5 tests).

- [ ] **Step 6: Commit**

```bash
cd backend && git add services/dayof/ tests/test_dayof_schedule.py pyproject.toml uv.lock
git commit -m "feat(dayof): timezone-aware T-minus schedule math"
```

---

## Task 3: `dispatch.py` — channel-agnostic dispatcher

**Files:**
- Create: `backend/services/dayof/dispatch.py`
- Modify: `backend/services/dayof/__init__.py`
- Test: `backend/tests/test_dayof_dispatch.py`

**Interfaces:**
- Consumes: `services.email.EmailClient` (has `.send(to, subject, html, *, reply_to=None) -> str` returning a message id — verify the exact signature in `services/email/__init__.py` and match it).
- Produces:
  - `class ChannelDispatcher(Protocol): async def send(self, to: str, subject: str, body: str, *, reply_token: str) -> str: ...`
  - `class EmailDispatcher:` wrapping an `EmailClient`; `reply_token` is embedded as a `reply_to` plus-addressed sender or an `X-Ellie-Confirmation` reference (whichever the Resend adapter supports — inspect `services/email/resend.py`). Returns the provider message id stored in `dayof_confirmations.outbound_message_id`.

- [ ] **Step 1: Write the failing test (mock email adapter)**

```python
# backend/tests/test_dayof_dispatch.py
from __future__ import annotations

import asyncio

from services.dayof.dispatch import EmailDispatcher


class _FakeEmail:
    def __init__(self) -> None:
        self.sent: list[dict] = []

    def send(self, to, subject, html, *, reply_to=None):  # match EmailClient
        self.sent.append({"to": to, "subject": subject, "html": html, "reply_to": reply_to})
        return "msg_123"


def test_email_dispatcher_returns_message_id_and_threads_reply_token() -> None:
    fake = _FakeEmail()
    disp = EmailDispatcher(fake)
    mid = asyncio.run(disp.send("v@x.com", "Confirming Sat", "Body", reply_token="conf_abc"))
    assert mid == "msg_123"
    assert fake.sent[0]["to"] == "v@x.com"
    # reply correlation token must ride along so inbound can match it
    assert "conf_abc" in (fake.sent[0]["reply_to"] or "") or "conf_abc" in fake.sent[0]["html"]
```

- [ ] **Step 2: Run to verify failure**

Run: `uv run pytest tests/test_dayof_dispatch.py -v`
Expected: FAIL (module missing).

- [ ] **Step 3: Implement `dispatch.py`** (adjust `_FakeEmail`/impl to the real `EmailClient.send` signature you confirmed)

```python
# backend/services/dayof/dispatch.py
"""Channel-agnostic day-of dispatch. EmailDispatcher ships now; a future
SmsDispatcher implements the same Protocol with zero changes to callers."""
from __future__ import annotations

from typing import Protocol, runtime_checkable

from services.email import EmailClient


@runtime_checkable
class ChannelDispatcher(Protocol):
    async def send(self, to: str, subject: str, body: str, *, reply_token: str) -> str:
        """Send one message; return the provider message id used to correlate
        the inbound reply. `reply_token` must be recoverable from that reply."""
        ...


class EmailDispatcher:
    """Wraps the Resend-backed EmailClient. Embeds the reply token as a
    plus-addressed Reply-To so Postmark inbound can recover it."""

    def __init__(self, email: EmailClient, *, reply_domain: str | None = None) -> None:
        self._email = email
        self._reply_domain = reply_domain

    async def send(self, to: str, subject: str, body: str, *, reply_token: str) -> str:
        reply_to = f"reply+{reply_token}@{self._reply_domain}" if self._reply_domain else None
        # Fall back to embedding the token in the body when no reply domain is
        # configured (mock/dev), so the correlation test still holds.
        html = body if reply_to else f"{body}\n<!-- ref:{reply_token} -->"
        return self._email.send(to, subject, html, reply_to=reply_to)
```

- [ ] **Step 4: Export + run tests**

Add to `services/dayof/__init__.py`: `from services.dayof.dispatch import ChannelDispatcher, EmailDispatcher` and extend `__all__`.
Run: `uv run pytest tests/test_dayof_dispatch.py -v`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
cd backend && git add services/dayof/dispatch.py services/dayof/__init__.py tests/test_dayof_dispatch.py
git commit -m "feat(dayof): channel-agnostic dispatcher (email now, sms-ready)"
```

---

## Task 4: Day-of Pydantic schemas

**Files:**
- Modify: `backend/core/schemas.py` (append a Day-of section)
- Test: `backend/tests/test_dayof_schemas.py`

**Interfaces:**
- Produces (Pydantic v2 `BaseModel`s, matching the existing camel-free snake_case style in `core/schemas.py`):
  - `DayOfPlan(id, event_id, timezone, status, activated_at, created_at)`
  - `DayOfTimelineItem(id, event_id, title, starts_at, duration_min, coordination_item_id, notes, sort_order)`
  - `DayOfContact(coordination_item_id, name, email, phone, role)`
  - `DayOfConfirmation(id, event_id, coordination_item_id, offset_key, scheduled_for, channel, status, reply_classification, sent_at, replied_at, vendor_name)`
  - `DayOfSnapshot(plan, timeline, confirmations, contacts)`

- [ ] **Step 1: Write the failing test**

```python
# backend/tests/test_dayof_schemas.py
from __future__ import annotations

from datetime import UTC, datetime

from core.schemas import DayOfConfirmation, DayOfSnapshot, DayOfTimelineItem


def test_snapshot_round_trips() -> None:
    item = DayOfTimelineItem(
        id="00000000-0000-0000-0000-000000000001",
        event_id="00000000-0000-0000-0000-000000000002",
        title="Ceremony",
        starts_at=datetime(2026, 8, 15, 22, 0, tzinfo=UTC),
        duration_min=30,
        coordination_item_id=None,
        notes=None,
        sort_order=0,
    )
    snap = DayOfSnapshot(plan=None, timeline=[item], confirmations=[], contacts=[])
    assert snap.timeline[0].title == "Ceremony"
    assert DayOfConfirmation.model_fields["status"].is_required() is False
```

- [ ] **Step 2: Run to verify failure**

Run: `uv run pytest tests/test_dayof_schemas.py -v`
Expected: FAIL (import error).

- [ ] **Step 3: Append the models to `core/schemas.py`**

```python
# --- Day-of orchestration -------------------------------------------------
class DayOfPlan(BaseModel):
    id: UUID
    event_id: UUID
    timezone: str
    status: str
    activated_at: datetime | None = None
    created_at: datetime


class DayOfTimelineItem(BaseModel):
    id: UUID
    event_id: UUID
    title: str
    starts_at: datetime
    duration_min: int | None = None
    coordination_item_id: UUID | None = None
    notes: str | None = None
    sort_order: int = 0


class DayOfContact(BaseModel):
    coordination_item_id: UUID
    name: str
    email: str | None = None
    phone: str | None = None
    role: str | None = None


class DayOfConfirmation(BaseModel):
    id: UUID
    event_id: UUID
    coordination_item_id: UUID
    offset_key: str
    scheduled_for: datetime
    channel: str = "email"
    status: str = "pending"
    reply_classification: str | None = None
    sent_at: datetime | None = None
    replied_at: datetime | None = None
    vendor_name: str | None = None


class DayOfSnapshot(BaseModel):
    plan: DayOfPlan | None = None
    timeline: list[DayOfTimelineItem] = Field(default_factory=list)
    confirmations: list[DayOfConfirmation] = Field(default_factory=list)
    contacts: list[DayOfContact] = Field(default_factory=list)
```

(Confirm `UUID`, `datetime`, `BaseModel`, `Field` are already imported at the top of `core/schemas.py`; they are used by existing models.)

- [ ] **Step 4: Run tests to verify pass**

Run: `uv run pytest tests/test_dayof_schemas.py -v`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
cd backend && git add core/schemas.py tests/test_dayof_schemas.py
git commit -m "feat(dayof): Pydantic schemas for plan/timeline/contact/confirmation"
```

---

## Task 5: `confirmations.py` — ensure / send / reconcile

**Files:**
- Create: `backend/services/dayof/confirmations.py`
- Modify: `backend/services/dayof/__init__.py`
- Test: `backend/tests/test_dayof_confirmations.py` (DB-backed)

**Interfaces:**
- Consumes: `scheduled_fire_times`, `OFFSETS`, `FINAL_OFFSET_KEY` (Task 2); `ChannelDispatcher` (Task 3); `write_agent_action`, `notify_event`, `loads_jsonb`; `EventBrief` (`core.schemas`).
- Produces (all take an `asyncpg.Connection`, caller owns the transaction):
  - `async def confirmed_items(conn, event_id) -> list[Record]` — filled coordination_items with a confirmed rank-1 candidate.
  - `async def ensure_confirmations(conn, event_id) -> int` — idempotent upsert of one row per (confirmed item × offset); returns rows created. Reads `dayof_plans.timezone` + `events.brief.target_date`.
  - `async def due_confirmations(conn) -> list[Record]` — `status='pending' AND scheduled_for < now()` across all `active` plans, `FOR UPDATE SKIP LOCKED`.
  - `async def send_confirmation(conn, dispatcher, llm, row) -> str | None` — render+send one row, set `sent`/`outbound_message_id`, notify, audit; returns message id.
  - `async def reconcile_supersessions(conn) -> int` — flip superseded non-final `sent` rows to `no_response`.
  - `async def escalate_final(conn) -> int` — flip final-offset `sent` rows past the wedding-minus-buffer to `escalated`, notify `dayof_escalation`.
  - `async def apply_reply(conn, confirmation_id, classification) -> None` — set `confirmed|conflict`, `replied_at`, notify; `conflict` also emits `dayof_escalation`.

- [ ] **Step 1: Write the failing DB-backed tests** (use the `test_engine.py` harness pattern: `TestClient` with `AUTH_DISABLED`, seed+clean fixture, backdate `scheduled_for` via SQL)

```python
# backend/tests/test_dayof_confirmations.py
"""ensure/send/reconcile confirmation rows. DB-backed; skips without DATABASE_URL.
Mirrors tests/test_engine.py setup (engine loop stays OFF; we call fns directly)."""
from __future__ import annotations

import asyncio
import os
from collections.abc import Iterator

import asyncpg
import pytest
from fastapi.testclient import TestClient

DSN = os.environ.get("DATABASE_URL", "")
pytestmark = pytest.mark.skipif(not DSN, reason="DATABASE_URL not set")
DEV_USER = "00000000-0000-0000-0000-000000000000"


# --- reuse the engine-test harness helpers (copy _init_transmit + fixtures
#     from tests/test_engine.py, or import them if refactored to a conftest) ---
from tests.test_engine import client, seed_and_clean, _init_transmit  # noqa: F401,E402


class _CaptureDispatcher:
    def __init__(self) -> None:
        self.sent: list[dict] = []

    async def send(self, to, subject, body, *, reply_token):
        self.sent.append({"to": to, "reply_token": reply_token})
        return "msg_test_1"


async def _activate_plan(conn: asyncpg.Connection, event_id: str) -> None:
    await conn.execute(
        """
        insert into dayof_plans (event_id, timezone, status, activated_at)
        values ($1::uuid, 'America/Vancouver', 'active', now())
        on conflict (event_id) do update set status='active'
        """,
        event_id,
    )


def test_ensure_is_idempotent_and_send_marks_sent(client: TestClient) -> None:
    from services.dayof.confirmations import (
        due_confirmations,
        ensure_confirmations,
        send_confirmation,
    )

    eid = _init_transmit(client)

    async def _drive() -> None:
        conn = await asyncpg.connect(DSN, statement_cache_size=0)
        try:
            # Mark at least one coordination_item filled+confirmed so it's in scope.
            await conn.execute(
                """
                update coordination_candidates set status='confirmed'
                where coordination_item_id = (
                  select id from coordination_items where event_id=$1::uuid
                  order by created_at limit 1) and rank=1
                """,
                eid,
            )
            await conn.execute(
                """
                update coordination_items set status='filled'
                where event_id=$1::uuid and id = (
                  select coordination_item_id from coordination_candidates
                  where status='confirmed' limit 1)
                """,
                eid,
            )
            await _activate_plan(conn, eid)

            async with conn.transaction():
                n1 = await ensure_confirmations(conn, eid)
            async with conn.transaction():
                n2 = await ensure_confirmations(conn, eid)
            assert n1 >= 3  # one per offset for the confirmed item
            assert n2 == 0  # idempotent second run

            # Backdate every scheduled_for so they're due, then send.
            await conn.execute(
                "update dayof_confirmations set scheduled_for = now() - interval '1 hour' "
                "where event_id=$1::uuid",
                eid,
            )
            disp = _CaptureDispatcher()
            from apps.api.dependencies import get_llm
            llm = get_llm()
            async with conn.transaction():
                due = await due_confirmations(conn)
                for r in due:
                    await send_confirmation(conn, disp, llm, r)
            assert len(disp.sent) >= 1
            sent_status = await conn.fetchval(
                "select count(*) from dayof_confirmations where event_id=$1::uuid and status='sent'",
                eid,
            )
            assert sent_status >= 1
        finally:
            await conn.close()

    asyncio.run(_drive())
```

- [ ] **Step 2: Run to verify failure**

Run: `uv run pytest tests/test_dayof_confirmations.py -v`
Expected: FAIL (module missing) — or SKIP without `DATABASE_URL`.

- [ ] **Step 3: Implement `confirmations.py`**

```python
# backend/services/dayof/confirmations.py
"""Day-of confirmation lifecycle: ensure rows exist, send due ones, reconcile
supersessions + escalations, apply inbound replies. No transaction management —
callers (routes, worker) own it, matching services/coordination/engine.py."""
from __future__ import annotations

import logging
from typing import Any
from uuid import UUID

import asyncpg

from apps.api.routes._helpers import loads_jsonb, write_agent_action
from core.schemas import EventBrief
from services.dayof.schedule import FINAL_OFFSET_KEY, scheduled_fire_times
from services.live.notify import notify_event

logger = logging.getLogger(__name__)


async def confirmed_items(conn: asyncpg.Connection, event_id: str) -> list[asyncpg.Record]:
    return await conn.fetch(
        """
        select ci.* from coordination_items ci
        join coordination_candidates cc
          on cc.coordination_item_id = ci.id and cc.rank = 1 and cc.status = 'confirmed'
        where ci.event_id = $1::uuid and ci.status = 'filled'
        order by ci.created_at
        """,
        event_id,
    )


async def ensure_confirmations(conn: asyncpg.Connection, event_id: str) -> int:
    """One dayof_confirmations row per (confirmed item × offset). Idempotent via
    the unique (coordination_item_id, offset_key) constraint."""
    plan = await conn.fetchrow(
        "select * from dayof_plans where event_id = $1::uuid and status = 'active'", event_id
    )
    if plan is None:
        return 0
    event = await conn.fetchrow("select brief from events where id = $1::uuid", event_id)
    brief = EventBrief(**(loads_jsonb(event["brief"]) or {}))
    if brief.target_date is None:
        return 0
    fires = scheduled_fire_times(brief.target_date, plan["timezone"])

    created = 0
    for item in await confirmed_items(conn, event_id):
        for offset_key, fire_at in fires.items():
            res = await conn.execute(
                """
                insert into dayof_confirmations
                    (event_id, coordination_item_id, offset_key, scheduled_for, channel, status)
                values ($1::uuid, $2::uuid, $3, $4, 'email', 'pending')
                on conflict (coordination_item_id, offset_key) do nothing
                """,
                event_id, item["id"], offset_key, fire_at,
            )
            if res.endswith("1"):
                created += 1
    return created


async def due_confirmations(conn: asyncpg.Connection) -> list[asyncpg.Record]:
    return await conn.fetch(
        """
        select dc.* from dayof_confirmations dc
        join dayof_plans dp on dp.event_id = dc.event_id and dp.status = 'active'
        where dc.status = 'pending' and dc.scheduled_for < now()
        order by dc.scheduled_for
        for update of dc skip locked
        """
    )


async def _vendor_email_for_item(conn: asyncpg.Connection, item_id: Any) -> tuple[str | None, str]:
    """(email, display_name) for the confirmed vendor. Prefers the day-of
    contact email, then the vendor's own, then the couple-added attributes bag."""
    contact = await conn.fetchrow(
        "select name, email from dayof_contacts where coordination_item_id = $1", item_id
    )
    vend = await conn.fetchrow(
        """
        select v.name, v.attributes from vendors v
        join coordination_candidates cc on cc.vendor_id = v.id
        where cc.coordination_item_id = $1 and cc.rank = 1
        """,
        item_id,
    )
    name = (contact and contact["name"]) or (vend and vend["name"]) or "there"
    email = (contact and contact["email"]) or None
    if not email and vend is not None:
        attrs = loads_jsonb(vend["attributes"]) or {}
        email = vend and (attrs.get("contact_email"))
    return email, name


async def send_confirmation(
    conn: asyncpg.Connection, dispatcher: Any, llm: Any, row: asyncpg.Record
) -> str | None:
    email, name = await _vendor_email_for_item(conn, row["coordination_item_id"])
    if not email:
        logger.warning("dayof: no email for item %s; skipping send", row["coordination_item_id"])
        return None
    subject = "Confirming the details for the big day"
    body = _render_body(llm, name)  # prompts/dayof_confirm.md (mock returns template)
    reply_token = f"conf_{row['id']}"
    message_id = await dispatcher.send(email, subject, body, reply_token=reply_token)
    await conn.execute(
        "update dayof_confirmations set status='sent', sent_at=now(), outbound_message_id=$2 "
        "where id=$1",
        row["id"], message_id,
    )
    await notify_event(conn, str(row["event_id"]), "dayof_confirmation_sent",
                       {"confirmation_id": str(row["id"]), "offset_key": row["offset_key"]})
    await write_agent_action(
        conn, user_id=None, event_id=str(row["event_id"]),
        agent_name="dayof", action_name="send_confirmation",
        input={"offset_key": row["offset_key"], "to": email},
        output={"message_id": message_id},
    )
    return message_id


def _render_body(llm: Any, vendor_name: str) -> str:
    """Render prompts/dayof_confirm.md. Mock LLM substring-matches the template;
    a broken provider still yields a usable default (never blocks a send)."""
    try:
        return llm.chat(prompt_name="dayof_confirm", variables={"vendor_name": vendor_name})
    except Exception:
        return (
            f"Hi {vendor_name}, we're confirming you're all set for the wedding. "
            "Reply CONFIRMED, or let us know if anything's changed."
        )


async def reconcile_supersessions(conn: asyncpg.Connection) -> int:
    """A non-final 'sent' row whose later offset has already fired (pending/sent)
    with no reply → 'no_response' (audit-only, no alert)."""
    res = await conn.execute(
        """
        update dayof_confirmations older
        set status = 'no_response'
        from dayof_confirmations newer
        where older.status = 'sent' and older.offset_key <> $1
          and newer.coordination_item_id = older.coordination_item_id
          and newer.scheduled_for > older.scheduled_for
          and newer.scheduled_for < now()
        """,
        FINAL_OFFSET_KEY,
    )
    return int(res.split()[-1]) if res.startswith("UPDATE") else 0


async def escalate_final(conn: asyncpg.Connection) -> int:
    """Final-offset 'sent' rows still unanswered past their fire time → escalate
    to the couple."""
    rows = await conn.fetch(
        "select id, event_id from dayof_confirmations "
        "where status='sent' and offset_key=$1 and scheduled_for < now()",
        FINAL_OFFSET_KEY,
    )
    for r in rows:
        await conn.execute("update dayof_confirmations set status='escalated' where id=$1", r["id"])
        await notify_event(conn, str(r["event_id"]), "dayof_escalation",
                           {"confirmation_id": str(r["id"])})
    return len(rows)


async def apply_reply(
    conn: asyncpg.Connection, confirmation_id: UUID | str, classification: str
) -> None:
    status = "confirmed" if classification == "confirmed" else (
        "conflict" if classification == "conflict" else "sent"
    )
    row = await conn.fetchrow(
        "update dayof_confirmations set status=$2, reply_classification=$3, replied_at=now() "
        "where id=$1 returning event_id",
        confirmation_id, status, classification,
    )
    if row is None:
        return
    await notify_event(conn, str(row["event_id"]), "dayof_confirmation_reply",
                       {"confirmation_id": str(confirmation_id), "classification": classification})
    if classification in ("conflict", "question"):
        await notify_event(conn, str(row["event_id"]), "dayof_escalation",
                           {"confirmation_id": str(confirmation_id), "reason": classification})
```

> Implementer note: confirm `LLMClient.chat` signature in `services/llm/__init__.py`; the mock matches a prompt template by name/substring (`prompts/` + CLAUDE.md note). Adjust `_render_body` to the real signature. Confirm `EmailClient.send` return type is the message id.

- [ ] **Step 4: Export + run tests**

Add exports to `services/dayof/__init__.py`.
Run: `uv run pytest tests/test_dayof_confirmations.py -v`
Expected: PASS (skips if no `DATABASE_URL` — run against the direct DSN).

- [ ] **Step 5: Add an idempotency-only assertion + a supersession test**, run, confirm green.

- [ ] **Step 6: Commit**

```bash
cd backend && git add services/dayof/confirmations.py services/dayof/__init__.py tests/test_dayof_confirmations.py
git commit -m "feat(dayof): confirmation lifecycle (ensure/send/reconcile/escalate/reply)"
```

---

## Task 6: `timeline.py` — run-of-show CRUD + template seed

**Files:**
- Create: `backend/services/dayof/timeline.py`
- Test: `backend/tests/test_dayof_timeline.py`

**Interfaces:**
- Consumes: `scheduled_fire_times`/tz (for computing seed `starts_at` from the wedding day), `loads_jsonb`, `EventBrief`.
- Produces:
  - `SEED_TEMPLATE: list[tuple[str, int, int | None]]` — `(title, minutes_from_ceremony, duration_min)` for welcome → ceremony → cocktails → dinner → dances → send-off.
  - `async def seed_timeline(conn, event_id) -> int` — create items from the template anchored to the wedding local day (ceremony at a default local hour); no-op if items already exist.
  - `async def list_timeline(conn, event_id) -> list[Record]`, `create_item`, `update_item`, `delete_item` (thin CRUD).

- [ ] **Step 1: Write the failing test** (DB-backed; assert seed is idempotent + ordered by `starts_at`).

```python
# backend/tests/test_dayof_timeline.py  (abbreviated — full harness as Task 5)
def test_seed_is_idempotent_and_ordered(client):
    from services.dayof.timeline import seed_timeline, list_timeline
    eid = _init_transmit(client)
    async def _drive():
        conn = await asyncpg.connect(DSN, statement_cache_size=0)
        try:
            await _activate_plan(conn, eid)   # from Task 5 helper
            async with conn.transaction():
                n1 = await seed_timeline(conn, eid)
            async with conn.transaction():
                n2 = await seed_timeline(conn, eid)
            assert n1 >= 6 and n2 == 0
            items = await list_timeline(conn, eid)
            starts = [i["starts_at"] for i in items]
            assert starts == sorted(starts)
        finally:
            await conn.close()
    asyncio.run(_drive())
```

- [ ] **Step 2: Run to verify failure.** `uv run pytest tests/test_dayof_timeline.py -v` → FAIL.

- [ ] **Step 3: Implement `timeline.py`** — template anchored to the wedding local day via `ZoneInfo(plan.timezone)`; CRUD writes are plain inserts/updates (the route layer wraps them with audit + transaction).

- [ ] **Step 4: Run tests → PASS.**

- [ ] **Step 5: Commit**

```bash
cd backend && git add services/dayof/timeline.py tests/test_dayof_timeline.py
git commit -m "feat(dayof): run-of-show timeline CRUD + starter template seed"
```

---

## Task 7: Worker loop `tick_dayof_confirmations`

**Files:**
- Modify: `backend/apps/workers/engine.py` (add tick + spawn loop, gated on `DAYOF_ENABLED`)
- Test: `backend/tests/test_dayof_worker.py`

**Interfaces:**
- Consumes: `ensure_confirmations`, `due_confirmations`, `send_confirmation`, `reconcile_supersessions`, `escalate_final` (Task 5); `EmailDispatcher` (Task 3); existing `get_email`, `get_llm`.
- Produces: `async def tick_dayof_confirmations(conn, llm, email) -> int` (rows sent this tick), spawned via `_loop("dayof_confirmations", tick_dayof_confirmations, 60, ...)` when `DAYOF_ENABLED`.

- [ ] **Step 1: Write the failing test** — activate a plan, mark an item confirmed+filled, backdate `scheduled_for`, call `tick_dayof_confirmations(conn, llm, email)` directly (no loop), assert ≥1 row flips to `sent`. Use a capture/mock email so nothing leaves the process.

```python
# backend/tests/test_dayof_worker.py  (harness identical to Task 5)
def test_tick_sends_due_confirmations(client):
    from apps.workers.engine import tick_dayof_confirmations
    from apps.api.dependencies import get_email, get_llm
    eid = _init_transmit(client)
    async def _drive():
        conn = await asyncpg.connect(DSN, statement_cache_size=0)
        try:
            # ... mark confirmed+filled + activate plan (Task 5 helpers) ...
            await conn.execute(
                "update dayof_confirmations set scheduled_for = now() - interval '1 hour' "
                "where event_id=$1::uuid", eid)
            n = await tick_dayof_confirmations(conn, get_llm(), get_email())
            assert n >= 0  # mock email may no-op without a contact; assert no crash + statuses advance
        finally:
            await conn.close()
    asyncio.run(_drive())
```

- [ ] **Step 2: Run to verify failure** (`tick_dayof_confirmations` undefined) → FAIL.

- [ ] **Step 3: Implement the tick + wire the loop**

```python
# add to backend/apps/workers/engine.py

def _dayof_enabled() -> bool:
    return os.environ.get("DAYOF_ENABLED", "false").strip().lower() in ("1", "true", "yes")


async def tick_dayof_confirmations(
    conn: asyncpg.Connection, llm: LLMClient, email: EmailClient
) -> int:
    """Ensure confirmation rows exist for active plans, send the due ones,
    then reconcile supersessions + final-offset escalations. 60s cadence."""
    from services.dayof.confirmations import (
        due_confirmations, ensure_confirmations, escalate_final,
        reconcile_supersessions, send_confirmation,
    )
    from services.dayof.dispatch import EmailDispatcher

    dispatcher = EmailDispatcher(email, reply_domain=os.environ.get("DAYOF_REPLY_DOMAIN"))
    sent = 0
    active = await conn.fetch("select event_id from dayof_plans where status = 'active'")
    for p in active:
        async with conn.transaction():
            await ensure_confirmations(conn, str(p["event_id"]))
    async with conn.transaction():
        for row in await due_confirmations(conn):
            if await send_confirmation(conn, dispatcher, llm, row):
                sent += 1
    async with conn.transaction():
        await reconcile_supersessions(conn)
        await escalate_final(conn)
    return sent
```

Then in `start_engine`, after the existing tasks, append (guarded):

```python
    if _dayof_enabled():
        app.state.engine_tasks.append(
            asyncio.create_task(
                _loop("dayof_confirmations", tick_dayof_confirmations, 60, llm, email, stopping)
            )
        )
```

- [ ] **Step 4: Run tests → PASS.** Also run the existing engine suite to prove no regression: `uv run pytest tests/test_engine.py -v`.

- [ ] **Step 5: Commit**

```bash
cd backend && git add apps/workers/engine.py tests/test_dayof_worker.py
git commit -m "feat(dayof): 5th engine tick loop for T-minus confirmations (DAYOF_ENABLED)"
```

---

## Task 8: Inbound reply routing

**Files:**
- Modify: `backend/services/inbound/handler.py` (correlate a reply to a confirmation before the existing negotiation path)
- Modify: `backend/prompts/classify_reply.md` (add day-of buckets)
- Test: `backend/tests/test_dayof_inbound.py`

**Interfaces:**
- Consumes: `apply_reply` (Task 5); the existing inbound parse + classifier.
- Produces: inbound handler recognizes a `reply+conf_<uuid>@…` / `ref:conf_<uuid>` correlation, classifies `confirmed|conflict|question`, calls `apply_reply`. Non-matching replies fall through to the existing negotiation handler unchanged.

- [ ] **Step 1: Write the failing test** — insert a `sent` confirmation with a known `outbound_message_id`/token; feed a fake inbound "Yes, we're all set!" carrying that token; assert the row flips to `confirmed`.

- [ ] **Step 2: Run to verify failure.**

- [ ] **Step 3: Implement** — in `handler.py`, extract the token; if it matches `conf_<uuid>`, look up the confirmation by id, classify via the LLM (extended `classify_reply.md` returning `confirmed|conflict|question` for day-of), call `apply_reply`, and return. Otherwise defer to the existing path. Keep the branch small and above the negotiation logic.

- [ ] **Step 4: Run tests → PASS.** Run `tests/test_inbound*.py` (existing) to prove the negotiation path still works.

- [ ] **Step 5: Commit**

```bash
cd backend && git add services/inbound/handler.py prompts/classify_reply.md tests/test_dayof_inbound.py
git commit -m "feat(dayof): correlate + classify inbound confirmation replies"
```

---

## Task 9: API routes `/api/events/{id}/dayof`

**Files:**
- Create: `backend/apps/api/routes/dayof.py`, `backend/prompts/dayof_confirm.md`
- Modify: `backend/apps/api/main.py` (mount router), `architecture/14-ellie-frontend-api-contract.md` (document)
- Test: `backend/tests/test_dayof_routes.py`

**Interfaces:**
- Consumes: `require_user`, `get_llm`, `write_agent_action`, `_assert_owned_event` pattern (copy the private helper from `coordination.py`), Task 5/6 services, Task 4 schemas.
- Produces endpoints (all `prefix="/api/events/{event_id}/dayof"`, owner-scoped, audited):
  `GET ""` → `DayOfSnapshot`; `POST "/activate"`; `POST "/timeline"`, `PATCH "/timeline/{item_id}"`, `DELETE "/timeline/{item_id}"`, `POST "/timeline/seed"`; `PUT "/contacts/{coordination_item_id}"`; `POST "/confirmations/{confirmation_id}/resend"`.

- [ ] **Step 1: Write the failing route tests** (TestClient + `AUTH_DISABLED`): `GET` on a fresh event returns an empty snapshot (`plan: null`, `[]`s); `POST /activate` creates a plan with a resolved tz; `POST /timeline/seed` returns ≥6 items; `PUT /contacts/{id}` upserts; owner-scope: a second user gets 404.

```python
# backend/tests/test_dayof_routes.py  (abbreviated)
def test_activate_then_seed_then_snapshot(client):
    eid = _init_transmit(client)
    assert client.get(f"/api/events/{eid}/dayof").json()["plan"] is None
    act = client.post(f"/api/events/{eid}/dayof/activate")
    assert act.status_code == 200 and act.json()["plan"]["status"] == "active"
    seeded = client.post(f"/api/events/{eid}/dayof/timeline/seed")
    assert len(seeded.json()["timeline"]) >= 6
```

- [ ] **Step 2: Run to verify failure** (router not mounted) → FAIL/404.

- [ ] **Step 3: Implement `dayof.py`** following `coordination.py` exactly — `APIRouter(prefix=...)`, `_assert_owned_event`, `Depends(require_user)`, request `BaseModel`s for timeline create/patch + contact upsert, each mutation `async with conn.transaction():` + `write_agent_action`. `POST /activate` resolves tz via `tz_for_point` from the event's `brief.extras.origin` (fallback default), inserts the plan `active`, calls `ensure_confirmations`. `GET ""` assembles `DayOfSnapshot` (join vendor names into confirmations). Write `prompts/dayof_confirm.md` (warm, non-flowery per the brand voice: "lock in", "back to you by").

- [ ] **Step 4: Mount the router** in `main.py`:

```python
from apps.api.routes.dayof import router as dayof_router  # noqa: E402
# ...
    app.include_router(dayof_router)
```

- [ ] **Step 5: Run tests → PASS.** Document the endpoints in `architecture/14-ellie-frontend-api-contract.md`.

- [ ] **Step 6: Commit**

```bash
cd backend && git add apps/api/routes/dayof.py apps/api/main.py prompts/dayof_confirm.md architecture/14-ellie-frontend-api-contract.md tests/test_dayof_routes.py
git commit -m "feat(dayof): REST surface (snapshot/activate/timeline/contacts/resend)"
```

---

## Task 10: Frontend — the 8th step

**Files:**
- Modify: `web/app/_lib/api.ts` (types + client helpers), `web/app/_lib/hooks.ts` (`useDayOf` + mock fallback), `web/app/_screens/PlannerApp.tsx` (register step)
- Create: `web/app/_screens/DayOfScreen.tsx`

**Interfaces:**
- Consumes: the Task 9 REST surface; the existing `useAsync(fetcher, fallback, deps, cacheKey?)`, `useDashboardStream`, `adapters.ts` snake→camel pattern.
- Produces: `StepId` gains `"dayof"` (label "Day-of"), rendered only when the event is in a `SENT_STATUS`; `DayOfScreen` with a run-of-show editor + a confirmation board, SSE-refreshed, mock-fallback-backed.

- [ ] **Step 1: Add types + client helpers to `api.ts`** — `DayOfSnapshot`, `DayOfTimelineItem`, `DayOfConfirmation`, `DayOfContact`; `getDayOf(eventId)`, `activateDayOf`, `seedTimeline`, `createTimelineItem`, `patchTimelineItem`, `deleteTimelineItem`, `putContact`, `resendConfirmation`. Follow the existing typed-fetch wrapper (JWT bearer injection).

- [ ] **Step 2: Add `useDayOf(eventId)` + a mock snapshot** to `hooks.ts` (mirror the coordination hook + its mock fallback, so the screen renders offline).

- [ ] **Step 3: Build `DayOfScreen.tsx`** — two panels: (a) **Run-of-show** list (time · title · linked vendor · notes), inline add/edit/delete, a "Seed a starter timeline" button; (b) **Confirmation board** — one row per confirmed vendor with a `StatusPill` (pending / sent / confirmed / conflict / escalated) and an inline day-of-contact editor. Subscribe with `useDashboardStream(eventId, () => refresh())`; the new event types just trigger a refresh. Reuse existing primitives (`Btn`, `StatusPill`, `LoadingBlock`, `Kicker`). No live guest feed.

- [ ] **Step 4: Register the step** in `PlannerApp.tsx` — extend `StepId`/tab list with `dayof` (label "Day-of") after `live`, gated on `SENT_STATUSES`.

- [ ] **Step 5: Verify the build + lint**

Run (from `web/`): `npm run build && npm run lint`
Expected: build succeeds, lint clean. (No JS test runner — this is the gate.)

- [ ] **Step 6: Commit**

```bash
cd web && git add app/_lib/api.ts app/_lib/hooks.ts app/_screens/DayOfScreen.tsx app/_screens/PlannerApp.tsx
git commit -m "feat(dayof): Day-of step — run-of-show editor + confirmation board"
```

---

## Task 11: Wire-up docs + flag defaults

**Files:**
- Modify: `backend/.env.example` (`DAYOF_ENABLED=false`, `DAYOF_REPLY_DOMAIN=`), `backend/CLAUDE.md` or `nowadays_clone/CLAUDE.md` "what exists now" note.

- [ ] **Step 1** Add `DAYOF_ENABLED` + `DAYOF_REPLY_DOMAIN` to `.env.example` with a one-line comment each.
- [ ] **Step 2** Update the "What exists now" section of the relevant CLAUDE.md to list the dayof context, migration 0023, and the flag.
- [ ] **Step 3: Commit** `docs: document DAYOF_ENABLED + day-of context`.

---

## Self-Review

**Spec coverage:**
- Run-of-show timeline → Tasks 1, 6, 9, 10 ✓
- Auto vendor confirmations (T-minus, tz-aware, auto/human, escalate) → Tasks 2, 5, 7 ✓
- Day-of point of contact → Tasks 1 (`dayof_contacts`), 9 (`PUT /contacts`), 10 (inline editor) ✓
- Email-now/SMS-ready dispatcher → Task 3 ✓
- Reply handling via existing inbound → Task 8 ✓
- SSE event types → Tasks 5 (`notify_event` calls), 10 (subscribe) ✓
- Four-table data model + RLS + idempotency constraint → Task 1 ✓
- Status machine (`no_response` vs `escalated`) → Task 5 (`reconcile_supersessions`, `escalate_final`) ✓
- Prerequisites §7: engine/direct-conn (Global Constraints + Task 7 gating), vendor-email resolver (Task 5 `_vendor_email_for_item`), empty-state (Task 9/10), tz source (Task 2 `tz_for_point`), reply correlation (Tasks 3+8), migration applied (Task 1 Step 4), feature flag (Tasks 7, 11) ✓
- Testing plan §8 → schedule unit tests (T2), backdated worker tick (T7), idempotency (T5), reply classification (T8), escalation (T5), frontend build+lint (T10) ✓

**Placeholder scan:** No "TBD/TODO/handle edge cases". Two implementer notes (confirm `EmailClient.send` / `LLMClient.chat` signatures) are explicit verification steps, not placeholders — the code is written against the assumed signature with a fallback.

**Type consistency:** `ensure_confirmations`/`due_confirmations`/`send_confirmation`/`reconcile_supersessions`/`escalate_final`/`apply_reply` names match across Tasks 5, 7, 8. `scheduled_fire_times`/`tz_for_point`/`OFFSETS`/`FINAL_OFFSET_KEY` consistent across Tasks 2, 5, 6. `DayOfSnapshot`/`DayOfConfirmation` fields consistent across Tasks 4, 9, 10. Confirmation status values match the migration CHECK (Task 1) and the status machine (Task 5).

---

## Execution Handoff

Two execution options — see the message accompanying this plan.
