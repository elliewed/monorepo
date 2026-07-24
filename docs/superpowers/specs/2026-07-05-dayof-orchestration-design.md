# Day-of Orchestration — Design Spec

**Date:** 2026-07-05
**Status:** Approved (design); pending implementation plan
**Scope:** New `dayof` bounded context — run-of-show timeline, auto vendor confirmations, day-of point of contact. Spans `backend/` (migration + service + worker + routes) and `web/` (one new step/screen).

---

## 1. Goal & scope

Add the post-booking "day-of" phase to Ellie. Today the product ends at booking: the Live tracker sources, negotiates, and confirms vendors, then locks. Nothing happens as the wedding day approaches. This feature adds an 8th step that operates on the **already-confirmed vendors** for an event.

### In scope (locked with product)

1. **Run-of-show timeline** — a couple-editable schedule of the wedding day; each item optionally linked to a booked vendor.
2. **Auto vendor confirmations** — the engine emails every confirmed vendor on a T-minus schedule ("confirming you're on for Sat 3pm"), tracks replies, and escalates silent vendors to the couple. Email now, behind a channel-agnostic dispatcher so SMS is a one-file add later.
3. **Day-of point of contact** — a per-booking on-site contact so day-of messages route to a human, not the couple's phone.

### Explicitly out of scope (YAGNI)

- **Live guest-facing day-of activity feed** — cut. Can be added later on the same `notify_event` SSE rail.
- **SMS channel** — designed for, not built. `dayof_contacts.phone` and the `ChannelDispatcher` Protocol reserve the seam.
- Payment/deposit tracking on this screen — the feature operates on all confirmed vendors regardless of payment state.

### Decisions captured

| Question | Decision |
|---|---|
| Confirmation channel | Email now (reuse Resend out + Postmark inbound), behind `ChannelDispatcher` Protocol so SMS is additive |
| Trigger / autonomy | Auto, T-minus schedule; reuses the existing `negotiation_mode` (`auto`/`human`) toggle; silent vendors escalate to the couple |
| Vendor set | **All confirmed** coordination items (filled with a confirmed candidate), regardless of payment |
| Default T-minus offsets | `T-14d` (initial), `T-3d` (reminder if no reply), `T-1d` (final + escalate) |

---

## 2. Architecture — Approach A: new bounded context

A dedicated context, sibling to `services/coordination/`, mirroring its structure (pure logic separated from I/O; providers behind Protocols per the provider-isolation convention). Chosen over extending the coordination model (a confirmation is not a candidate; a timeline item is not a slot — overloading `outreach_threads`/waterfall/hold plumbing that day-of doesn't need would blur two distinct phases) and over a thin JSON/frontend-only build (no queryable confirmation state, no audit rows, fights the "every mutation writes an `agent_actions` row" convention).

### Module layout

```
backend/
  services/dayof/
    __init__.py
    schedule.py       # T-minus offset math (tz-aware), pure — no I/O
    confirmations.py  # create/send/reconcile confirmation rows
    timeline.py       # run-of-show CRUD helpers + template seeding
    dispatch.py       # ChannelDispatcher Protocol: EmailDispatcher now, SMS later
  apps/api/routes/dayof.py      # /api/events/{id}/dayof/*
  apps/workers/engine.py        # + tick_dayof_confirmations (5th loop)
  services/inbound/handler.py   # + route replies classified as day-of
  prompts/dayof_confirm.md      # outbound confirmation body template
  prompts/classify_reply.md     # extended to bucket day-of replies
  db/migrations/0023_dayof.sql
web/
  app/_screens/DayOfScreen.tsx  # 8th step: "Day-of"
  app/_lib/hooks.ts             # + useDayOf hooks + mock fallback
  app/_lib/api.ts               # + dayof types + client helpers
```

Each file stays small and independently testable — what does it do, how is it used, what does it depend on — matching the existing coordination module.

---

## 3. Data model — migration `0023_dayof.sql`

Four tables. All timestamps `timestamptz`. All mutations write an `agent_actions` audit row in the same transaction. RLS policies follow `0013_rls_policies.sql` (owner = the event's `user_id`).

### `dayof_plans` — one per event, the activation record

| col | type | notes |
|---|---|---|
| `id` | uuid pk | |
| `event_id` | uuid unique fk→events | one plan per event |
| `timezone` | text | IANA tz (e.g. `America/Vancouver`) — the lynchpin (see §4) |
| `status` | text | `draft` → `active` → `complete` |
| `activated_at` | timestamptz null | when the couple enabled auto-confirmations |
| `created_at` | timestamptz default now() | |

### `dayof_timeline_items` — the run-of-show

| col | type | notes |
|---|---|---|
| `id` | uuid pk | |
| `event_id` | uuid fk | |
| `title` | text | "Ceremony", "First dance" |
| `starts_at` | timestamptz | absolute instant (wedding date + local time, resolved via plan tz) |
| `duration_min` | int null | |
| `coordination_item_id` | uuid null fk→coordination_items | optional link to a booked vendor |
| `notes` | text null | |
| `sort_order` | int | stable ordering for same-`starts_at` items |

### `dayof_contacts` — day-of point of contact, per booked vendor

Grain = `coordination_item_id` (already per-event), so the contact rides with the booking, not the shared `vendors` row.

| col | type | notes |
|---|---|---|
| `coordination_item_id` | uuid pk fk→coordination_items | one contact per booked slot |
| `name` | text | |
| `email` | text null | |
| `phone` | text null | reserved for the SMS-later path |
| `role` | text null | "On-site coordinator", "Lead photographer" |

### `dayof_confirmations` — one row per (booked vendor × scheduled touch)

| col | type | notes |
|---|---|---|
| `id` | uuid pk | |
| `event_id` | uuid fk | |
| `coordination_item_id` | uuid fk→coordination_items | which booked vendor |
| `offset_key` | text | `T-14d` / `T-3d` / `T-1d` |
| `scheduled_for` | timestamptz | absolute fire time (tz-resolved) |
| `channel` | text | `email` (SMS later) |
| `status` | text | see status machine below |
| `outbound_message_id` | text null | correlates the Postmark inbound reply |
| `reply_classification` | text null | from the LLM classifier |
| `sent_at` | timestamptz null | |
| `replied_at` | timestamptz null | |
| | | **UNIQUE (coordination_item_id, offset_key)** |

The unique constraint is the idempotency backbone: a confirmation for a given vendor+offset exists exactly once, making the tick safe to run every interval and safe to retry.

**Status machine.** Each confirmation row moves through:

- `pending` — row exists, `scheduled_for` not yet reached.
- `sent` — dispatched, awaiting a reply.
- `confirmed` / `conflict` — a reply arrived and was classified (a `question` reply keeps the row `sent` but escalates to the couple for a human answer).
- `no_response` — a **non-final** offset that reached the next offset's fire time with no reply. Terminal for that row, audit-only; the next offset's row takes over the outreach. No couple-facing alert.
- `escalated` — the **final** offset (`T-1d`) still `sent` with no reply. Emits `dayof_escalation` so the couple sees the gap. This is the only no-reply state that alerts the couple.

---

## 4. Confirmation engine

### 4.1 Timezone (the production hazard, handled first)

"T-2 days at 9am" is meaningless in UTC — a Whistler wedding and a UTC server disagree by 7–8 hours, which could fire the "day before" touch two days early. Therefore:

- `dayof_plans.timezone` is captured at plan creation, **defaulted from the venue's lat/lng** via a tz lookup, and couple-overridable.
- `schedule.py` computes each `scheduled_for` as *(wedding local midnight in `timezone`) − offset + send-hour*, then stores UTC. Pure function, exhaustively unit-tested across DST boundaries and multiple timezones.

### 4.2 Worker loop — `tick_dayof_confirmations(conn, llm, email)`

Added to the existing loop set in `apps/workers/engine.py` at a **60s** interval (confirmations are day-scale). Runs only under the advisory-lock leader and only when `ENGINE_ENABLED` — inert in tests and on non-leader replicas.

```
1. For each `active` plan, ensure a dayof_confirmations row exists for every
   (confirmed coordination_item × offset in the schedule).   ← idempotent upsert
2. SELECT confirmations WHERE status='pending' AND scheduled_for < now()
   FOR UPDATE SKIP LOCKED.
3. For each: respect the couple's negotiation_mode (reuse the existing
   'auto'|'human' toggle). Render via prompts/dayof_confirm.md, dispatch through
   ChannelDispatcher, store outbound_message_id, set status='sent',
   notify_event 'dayof_confirmation_sent', write agent_actions.
4. Supersede sweep: a 'sent' NON-final offset row whose next offset has now
   fired (and is itself pending/sent) with no reply → status='no_response'
   (audit-only, no alert).
5. Escalation sweep: rows still 'sent' at the FINAL offset with no reply →
   status='escalated', notify_event 'dayof_escalation'
   (couple sees "3 vendors haven't confirmed").
```

### 4.3 Reply handling

Reuses the existing inbound pipeline: Postmark webhook → `services/inbound/handler.py` correlates the reply to a `dayof_confirmations` row by `outbound_message_id` (reply-to token) → the LLM classifier (extended `classify_reply.md`) buckets it `confirmed | conflict | question` → the row updates → `notify_event` pushes it live. A `conflict` reply escalates to the couple immediately.

### 4.4 Dispatch behind a Protocol

```python
class ChannelDispatcher(Protocol):
    async def send(self, to: str, subject: str, body: str, *, reply_token: str) -> str: ...
```

`EmailDispatcher` wraps the existing Resend adapter today; `SmsDispatcher` is a future one-file add. Mock-first like every other adapter.

---

## 5. API surface — `/api/events/{id}/dayof`

All auth-gated to the event owner; all mutations audited. Additive — no existing endpoint changes. Documented in `architecture/14-ellie-frontend-api-contract.md` (the live source of truth) alongside the coordination endpoints.

| method + path | purpose |
|---|---|
| `GET /dayof` | full snapshot: plan, timeline[], confirmations[], contacts[] (the screen's single fetch, mirrors `GET /coordination`) |
| `POST /dayof/activate` | create/activate the plan (sets tz, flips `status='active'`, backfills confirmation rows) |
| `POST /dayof/timeline` | create a run-of-show item |
| `PATCH /dayof/timeline/{id}` | edit an item |
| `DELETE /dayof/timeline/{id}` | remove an item |
| `POST /dayof/timeline/seed` | seed from a default template (§6) |
| `PUT /dayof/contacts/{coordination_item_id}` | upsert a vendor's day-of contact |
| `POST /dayof/confirmations/{id}/resend` | manual re-send |

---

## 6. Frontend — the 8th step

`StepId` gains `"dayof"` (tab label **"Day-of"**), appended after `live`. It's the post-booking phase, so it's only reachable once the event is in a `SENT_STATUS`. `DayOfScreen.tsx`:

- **Run-of-show editor** — vendor-linked timeline rows; a "Seed a starter timeline" button calls `/seed` (destination-wedding template: welcome → ceremony → cocktails → dinner → dances → send-off), fully editable after.
- **Confirmation board** — one row per booked vendor showing confirmation status (pending / sent / ✅ confirmed / ⚠ conflict / escalated), with the day-of contact inline-editable.
- **SSE** — subscribes via the existing `useDashboardStream` pattern; new event types (`dayof_confirmation_sent`, `dayof_confirmation_reply`, `dayof_escalation`, `dayof_timeline_updated`) trigger a snapshot refresh.
- **Mock fallback** in `_lib/hooks.ts` like every other screen — renders offline; each endpoint lights it up with no screen-code change.

---

## 7. Prerequisites — what else must be true to deploy

These separate "designed" from "deployable." Several are latent gaps in the current system, not new work invented here.

1. **The engine must run in prod.** `ENGINE_ENABLED=true` is off by default, and the **Supabase pooler cannot relay `LISTEN/NOTIFY`** — the engine needs a **direct** connection (`DIRECT_DATABASE_URL`). Without this, nothing auto-fires and SSE stays silent. Deploy-infra prerequisite, not code.
2. **Vendor contact emails must resolve.** Sourced vendors have an email; couple-added vendors (`add_couple_vendor`) stash it in an attributes bag. Need a reliable resolver + a UI nudge when a booked vendor has no contact.
3. **A real "booked" set.** The feature reads confirmed `coordination_items`; end-to-end this assumes the negotiation→confirm flow has genuinely filled items. Explicit empty-state required.
4. **Timezone source.** A lat/lng→IANA tz lookup (small static dataset or a `timezonefinder` dep) with the couple override as the safety net.
5. **Inbound reply correlation.** Confirmations send with a per-row reply-to token; Postmark inbound webhook must be wired in prod (adapter exists; webhook/DNS is an ops task).
6. **Migration 0023 applied** to the live Supabase project (applied via asyncpg — no `db_setup.py`).
7. **Feature flag `DAYOF_ENABLED`** so the step + worker can ship dark and be enabled per-environment.
8. **Idempotency + failure semantics** are designed in (unique constraint, `SKIP LOCKED`, status machine) but need the test coverage in §8 before trusting them near a real wedding date.

---

## 8. Testing plan

- **`schedule.py`** — pure unit tests across DST boundaries and multiple timezones (the highest-risk logic).
- **`tick_dayof_confirmations`** — called directly with backdated `scheduled_for`, following the existing `test_engine.py` pattern (no real waiting).
- **Idempotency** — double-tick sends exactly once (unique-constraint + `SKIP LOCKED`).
- **Reply classification** — `confirmed` / `conflict` / `question` bucketing via the mock LLM.
- **Escalation** — a `sent` final-offset row with no reply flips to `escalated` and emits the SSE event.
- **Frontend** — gated on `npm run build` + `npm run lint` (no JS test runner in `web/`).
- Backend gating: run focused new test files, not the full suite (~73min, ~54 pre-existing failures on main); DB-integration tests share one dev user — run single-process.

---

## 9. Non-goals / future seams

- SMS channel (`SmsDispatcher` + `dayof_contacts.phone` reserved).
- Guest-facing live activity feed (same `notify_event` rail).
- Vendor-side confirmation portal (today: plain email reply).
- Deposit/payment surfacing on the day-of screen.
