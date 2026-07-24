# RIDER API Implementation Plan

> ⚠️ **DEPRECATED — historical only.** This is the original **RIDER** (music-booking) build plan. The product fully switched to **Ellie** (wedding planning) and RIDER was removed from the codebase. The live contract is [14-ellie-frontend-api-contract.md](14-ellie-frontend-api-contract.md); this file is kept only as build history. The counts below describe the RIDER-era build and are **not** the current state (today: 10 migrations `0001`–`0010`, 13 route modules, 5 engine worker loops — see [00-overview.md](00-overview.md) / [01-core-stack.md](01-core-stack.md)).

> **Status: delivered.** All 8 phases below shipped, plus a **Phase 9 — travel-radius matching** addendum (see end). This doc is retained as the build history; per-phase "to build / pending" wording is historical.

## Phase dependency graph

```mermaid
flowchart LR
    P1["P1 Foundation<br/>(migration, schemas, deps)"]
    P2["P2 Profile / gear /<br/>catalogs / uploads"]
    P3["P3 Events +<br/>Coordination"]
    P4["P4 Threads / drafts /<br/>gatekeeper transmit"]
    P5["P5 Live snapshot +<br/>SSE + parse-inbound"]
    P6["P6 Booker portal /b/*"]
    P7["P7 Webhooks +<br/>observability"]
    P8["P8 Engine workers"]
    P9["P9 Geo / radius<br/>matching + map"]
    P1 --> P2
    P1 --> P3 --> P4 --> P5 --> P6
    P5 --> P7
    P6 --> P7 --> P8
    P3 --> P9
```

## Context

[`architecture/08-api-contract.md`](c:\Users\karst\Documents\Cortyze\nowadays_clone\architecture\08-api-contract.md) defines the full surface the RIDER prototype frontend needs from the backend: **47 endpoints, 1 SSE stream, 2 signed webhooks, 5 internal engine workers**. The frontend at `web/app/rider/` runs entirely on mocks today — this plan replaces those mocks with real API calls.

The backend ([backend/](c:\Users\karst\Documents\Cortyze\nowadays_clone\backend)) has the foundations in place: FastAPI + asyncpg + Supabase JWT, 10 tables across 3 migrations, 12 service adapters (mock+real-stub pattern), and 3 existing event routes. **This plan is additive** — every new endpoint mirrors the pattern at [backend/apps/api/routes/events.py](c:\Users\karst\Documents\Cortyze\nowadays_clone\backend\apps\api\routes\events.py).

Goal: ship the frontend prototype on real data, in 8 sequenced phases. Each phase produces something demoable on its own.

## Decisions locked

| Decision | Choice | Rationale |
|---|---|---|
| Plan depth | Phased high-level | 47 endpoints is too many for bite-sized TDD. Per-task file paths + reuse notes + verification only. |
| Engine workers | In-process asyncio loop | FastAPI lifespan task; Postgres advisory lock for single-leader. No Temporal infra. |
| SSE transport | Postgres `LISTEN/NOTIFY` | Dedicated asyncpg connection per subscriber. NOTIFY payload kept ≤7KB (pointers + DB fetch). |
| New URL prefix | `/api/*` | New endpoints under `/api/`. Existing `/events` → `/api/events`. `/health` stays. |
| Booker tokens | HS256 JWT via PyJWT | `BOOKER_TOKEN_SECRET`, scoped `{trd, exp}`, 72h. Issued at initial-pitch transmit. |
| Mock storage upload | Server-side accept route | `PUT/GET /api/uploads/mock-{put,get}/{key}` so end-to-end works in mock mode. |
| Catalogs | Hard-coded constants | `core/catalogs.py`. Cache-Control: 1d. |
| Cross-user isolation | JOIN `events.user_id` in every query | RLS is defense-in-depth. No new RLS policies required for prototype. |

---

## Phase 1 — Foundation

**Goal:** migration 0004 applied; new Pydantic models exist; storage adapter has `presign_put`/`presign_get`/`head`; existing events router moved under `/api/`.

**Verify:** `make db-migrate && pytest backend/tests/test_migrations.py && curl :8000/api/events -H "Authorization: Bearer …"` returns the same shape as before.

### Files

| Action | Path | Responsibility |
|---|---|---|
| Create | [backend/db/migrations/0004_rider_extensions.sql](c:\Users\karst\Documents\Cortyze\nowadays_clone\backend\db\migrations\0004_rider_extensions.sql) | Schema additions from spec §"Schema additions" verbatim, idempotent via `add column if not exists` + `create table if not exists` (mirror 0003). |
| Modify | [backend/core/schemas.py](c:\Users\karst\Documents\Cortyze\nowadays_clone\backend\core\schemas.py) | Add `BandMember`, `ArtistPreferences`, `OutboundDraft`, `OutreachMessage`, `TrackState`, `LiveSnapshot`, `AutoLogEntry`, `EquipmentMatcher`, `PresignResult`, `StorageObjectMeta`. Extend `Artist` with `band_members`, `preferences`, `tech_rider_*`, `socials`, `avatar_initial`, `stats`. Extend `OutreachThread` with `booker_token`, `hold_until`, `counter_payload`, `messages`. Extend `CoordinationItem` with `outreach_mode`, `wait_hours`, `gated_on_item_id`. |
| Modify | [backend/services/storage/protocol.py](c:\Users\karst\Documents\Cortyze\nowadays_clone\backend\services\storage\protocol.py) | Add `presign_put(key, content_type, max_size, expires_s) -> PresignResult`, `presign_get(key, expires_s) -> str`, `head(key) -> StorageObjectMeta | None`, `delete(key) -> None`. |
| Modify | [backend/services/storage/mock.py](c:\Users\karst\Documents\Cortyze\nowadays_clone\backend\services\storage\mock.py) | Implement the four; mock presigners produce `http://localhost:8000/api/uploads/mock-{put,get}/{key}?sig=<hmac>&exp=<ts>` URLs. |
| Modify | [backend/services/storage/r2.py](c:\Users\karst\Documents\Cortyze\nowadays_clone\backend\services\storage\r2.py) | Stubs become real boto3 `generate_presigned_url`/`head_object` calls. |
| Modify | [backend/apps/api/main.py](c:\Users\karst\Documents\Cortyze\nowadays_clone\backend\apps\api\main.py) | Change events router include to use `/api/events` prefix (drop legacy `/events` — no frontend ships against it yet). |
| Create | `backend/apps/api/dependencies.py` | Central factory deps: `get_storage()`, `get_email()`, `get_matcher()`, `get_calendar()`, `get_llm()`, `get_inbound_parser()`. Cache instances on `app.state`. Drives [`resolve_mode()`](c:\Users\karst\Documents\Cortyze\nowadays_clone\backend\core\config.py). |
| Create | `backend/tests/test_migrations.py` | Apply 0001..0004 twice; assert no errors (idempotency). |
| Modify | [backend/tests/test_schemas.py](c:\Users\karst\Documents\Cortyze\nowadays_clone\backend\tests\test_schemas.py) | Round-trip the new models. |

### Reuse

- Migration file pattern: copy structure from [`backend/db/migrations/0003_coordination.sql`](c:\Users\karst\Documents\Cortyze\nowadays_clone\backend\db\migrations\0003_coordination.sql) (uses `do $$ ... end $$` for idempotent DDL).
- `touch_updated_at()` trigger already exists in 0001 — re-attach to `artist_preferences`, `outbound_drafts`, `outreach_messages`.

---

## Phase 2 — Artist profile / gear / band / preferences / catalogs / uploads (15 endpoints)

**Goal:** the entire [ProfileScreen.tsx](c:\Users\karst\Documents\Cortyze\nowadays_clone\web\app\rider\_screens\ProfileScreen.tsx) works against the API including tech-rider PDF upload in mock mode.

**Verify:** create artist → upload rider PDF via presigned URL → GET artist returns `tech_rider_file_url` that resolves to the bytes.

### Files

| Action | Path | Responsibility |
|---|---|---|
| Create | `backend/apps/api/routes/artists.py` | All 12 artist endpoints under prefix `/api/artists/me`. |
| Create | `backend/apps/api/routes/uploads.py` | `POST /api/uploads/sign`, `GET /api/uploads/{key}/url`, plus mock-only `PUT/GET /api/uploads/mock-{put,get}/{key}` (gated on `STORAGE_MODE=mock`). |
| Create | `backend/apps/api/routes/catalogs.py` | `GET /api/catalogs/instruments`, `GET /api/catalogs/coaching`. Sets `Cache-Control: public, max-age=86400`. |
| Create | `backend/core/catalogs.py` | `INSTRUMENTS: list[InstrumentDef]` mirroring the frontend [INSTRUMENT_CATALOG](c:\Users\karst\Documents\Cortyze\nowadays_clone\web\app\rider\_data\mock.ts); `COACHING_TIPS: list[str]`. |
| Create | `backend/apps/api/routes/_helpers.py` | `write_agent_action(conn, *, user_id, event_id, agent_name, action_name, input, output=None)`; `ensure_artist(conn, user_id) -> artist_id`; `presign_get_safe(storage, key) -> str | None`. |
| Modify | [backend/apps/api/main.py](c:\Users\karst\Documents\Cortyze\nowadays_clone\backend\apps\api\main.py) | Register the new routers. |
| Create | `backend/tests/test_artists.py`, `test_uploads.py`, `test_catalogs.py` | pytest+httpx ASGI client with `AUTH_DISABLED=true`. |

### Tasks

1. `routes/artists.py` `GET/POST/PATCH /` — INSERT idempotent on `user_id`; `_row_to_artist` helper with embedded selects (LEFT JOIN `artist_equipment`, `band_members`, `artist_preferences`).
2. `PUT /avatar` — multipart upload via `storage.put` → update `avatar_file_key`; if JSON body with `initial`, just update `avatar_initial`.
3. Gear CRUD (`GET/POST /gear`, `DELETE /gear/{id}`) — INSERT + agent_action; DELETE enforces ownership via `artist_id = me`.
4. Band CRUD — `is_self=true` row auto-inserted in `POST /` (artist create); DELETE refuses 409 on `is_self=true`.
5. `PUT /rider/text` — simple UPDATE on `artists.tech_rider_text`.
6. `POST /api/uploads/sign` — validate `kind ∈ {rider, avatar, press}` + content_type allowlist (rider: pdf/png/jpeg) + size ≤10MB; mint key `<kind>/{user_id}/{uuid}.<ext>`; call `storage.presign_put`.
7. `PUT /rider/file` — `storage.head(key)` must return non-None (returns 422 if not uploaded); UPDATE artist columns; return fresh `presign_get`.
8. `DELETE /rider/file` — `storage.delete(key)` + NULL the 4 columns.
9. `GET/PUT /preferences` — JSONB merge for `auto_decisions`/`blackout_dates`; insert defaults on first GET (avoids 404).
10. `PUT /negotiation-mode` — UPDATE + `pg_notify('rider:preferences:{user_id}', json)`; agent_action row.
11. Catalogs — return constants. No DB.
12. Mock storage PUT/GET routes — verify HMAC sig + exp, accept body to `.cache/storage/{key}`, return 200/200 with `Content-Type`.

### Reuse

- `_row_to_event` helper in [events.py:21-33](c:\Users\karst\Documents\Cortyze\nowadays_clone\backend\apps\api\routes\events.py) is the template for `_row_to_artist`.
- `agent_actions` table already exists and is what `events.create_event` writes to.

### Sequencing

Depends on Phase 1. Independent of Phases 3-8.

---

## Phase 3 — Events extensions + Coordination (11 endpoints)

**Goal:** user walks Brief → Room → Instruments → Marketer → Backline → Confirm and clicks **Initialize automated engine**. Coordination state transitions (swap/accept/walk) work without yet sending email.

**Verify:** after `POST /api/events/{id}/initialize-engine`, `GET /api/events/{id}/coordination` shows 5 items with 4 candidates each, ranked 1-4, with vendor + evidence stack + (for venue items) `equipment_matcher`.

### Files

| Action | Path | Responsibility |
|---|---|---|
| Modify | [backend/apps/api/routes/events.py](c:\Users\karst\Documents\Cortyze\nowadays_clone\backend\apps\api\routes\events.py) | Add `PATCH /{id}` (brief JSONB merge + state-machine guard), `DELETE /{id}` (soft-delete), `POST /{id}/initialize-engine`. |
| Create | `backend/apps/api/routes/coordination.py` | All 8 endpoints under prefix `/api/events/{event_id}/coordination`. |
| Create | `backend/services/coordination/engine.py` | Pure functions, no FastAPI: `ensure_items_for_event`, `populate_candidates`, `swap_primary`, `advance_waterfall`, `compute_equipment_matcher`, `cascade_resync`. |
| Create | `backend/services/coordination/drafts.py` | `generate_initial_draft(conn, llm, item, candidate, artist) -> draft_id`. Uses [`backend/prompts/draft_email.md`](c:\Users\karst\Documents\Cortyze\nowadays_clone\backend\prompts\draft_email.md). |
| Create | `backend/core/state_machine.py` | `EVENT_TRANSITIONS: dict[str, set[str]]`, `CANDIDATE_TRANSITIONS`, `THREAD_TRANSITIONS`. Helper `assert_transition(table, from_, to_)` raises 409 on illegal. |
| Create | `backend/tests/test_coordination.py`, `test_events_extensions.py` | |

### Tasks

1. `events.py PATCH` — load row, merge brief, `assert_transition('event', old_status, new_status)`, save.
2. `events.py DELETE` — UPDATE `status='cancelled'`.
3. `events.py POST /{id}/initialize-engine` — single transaction:
   - move event → `sourcing`
   - `engine.ensure_items_for_event(conn, event, artist)`
   - `engine.populate_candidates` for each item via `MatchingClient.match`
   - `drafts.generate_initial_draft` for rank-1 of each track → INSERT `outbound_drafts` with `kind='initial', status='drafted'`
   - write `agent_actions`: `engine.initialize`, `engine.draft_initial_pitches` × N
   - return `{event_id, gatekeeper_drafts_url, status:"gatekeeper_pending"}`
4. `engine.ensure_items_for_event` — for each lineup slot in `event.brief` + venue + marketer + rental, upsert a `coordination_items` row. **Skip** instruments covered by `band_members` (per ProfileScreen.tsx note).
5. `engine.populate_candidates` — `matcher.match(slot_spec)` → INSERT top-4 as `coordination_candidates` (rank 1..4).
6. `engine.compute_equipment_matcher(artist, vendor, slot_spec)` — diff `artist_equipment.kind` against `slot_spec.extras.gear_needs` against `vendor.amenities`; return `{owned[], in_house[], auto_rented:[{item, cost_cents}]}`.
7. Coordination `GET /` (list) — SELECT items + LEFT JOIN candidates + vendors; group.
8. Coordination `GET /{item_id}` — single item with embedded `equipment_matcher` for venue slots.
9. Coordination `POST /` — INSERT item + run matcher + INSERT candidates; idempotent on `(event_id, slot_type, slot_key)`.
10. Coordination `DELETE /{item_id}` — cascade-delete candidates + pending threads.
11. Coordination `PATCH /{item_id}` — update `outreach_mode`/`wait_hours`; on sequential→parallel, NOTIFY so engine releases queued.
12. Coordination `POST /{item_id}/swap` — call `engine.swap_primary`; 409 if current primary `status='confirmed'`.
13. Coordination accept/walk — UPDATE statuses; on accept-with-`resync_target_date` call `engine.cascade_resync`; on walk + rank-1 dropped, call `engine.advance_waterfall(reason='user_walk')`.

### Reuse

- [`backend/services/matching/`](c:\Users\karst\Documents\Cortyze\nowadays_clone\backend\services\matching) — `MatchingClient.match` already returns ranked candidates with score breakdown.
- [`backend/prompts/draft_email.md`](c:\Users\karst\Documents\Cortyze\nowadays_clone\backend\prompts\draft_email.md) — template for draft generation.
- `coordination_candidates.rank` already has CHECK (1..4) — no extra validation needed.

### Sequencing

Depends on Phase 1. Independent of Phase 2.

---

## Phase 4 — Threads, drafts, gatekeeper transmit (8 endpoints)

**Goal:** Gatekeeper screen shows the slate; "Approve all & transmit initial wave" actually sends emails (`mock_outbox` in dev), event moves to `live`, sequential escalation timers scheduled.

**Verify:** after `POST /api/events/{id}/gatekeeper/transmit`, `mock_outbox` has the venue + instruments rows; marketer + rental drafts remain `status='drafted'`; event `status='live'`; booker token in the email body is decodable.

### Files

| Action | Path | Responsibility |
|---|---|---|
| Create | `backend/apps/api/routes/threads.py` | `GET /api/events/{id}/threads`, `GET /api/threads/{id}`, `POST /api/threads/{id}/messages`. |
| Create | `backend/apps/api/routes/drafts.py` | `GET /api/events/{id}/gatekeeper`, `PATCH /api/drafts/{id}`, `POST /api/events/{id}/gatekeeper/transmit`, `POST /api/drafts/{id}/send`, `POST /api/drafts/{id}/cancel`. |
| Modify | `backend/services/coordination/drafts.py` | Add `dispatch_draft(conn, email_client, draft_id) -> message_id` — INSERTs `outreach_messages`, sets draft `status='sent'`, sets thread state, schedules `escalates_at` for sequential mode. |
| Create | `backend/services/coordination/gating.py` | `is_gated(item) -> bool` (marketer + rental gated until venue locks); `release_gated_items(conn, event_id)`. |
| Create | `backend/apps/api/booker_tokens.py` | `mint_booker_token(thread_id) -> str`, `decode_booker_token(token) -> thread_id`. PyJWT HS256 with `BOOKER_TOKEN_SECRET`, 72h `exp`. |
| Create | `backend/tests/test_gatekeeper.py`, `test_threads.py` | |

### Tasks

1. `GET /gatekeeper` — SELECT drafts WHERE `status='drafted'`, annotate `dirty = body != original_body`, group by `kind`, compute summary `{drafts_queued, sequential_count, parallel_count, edits_made, mode}`.
2. `PATCH /drafts/{id}` — UPDATE `body` + `updated_at`; `original_body` untouched.
3. `POST /gatekeeper/transmit` — loop drafts where `kind='initial'` AND `status='drafted'`:
   - gated (marketer/rental) → leave `drafted`; thread `status='pending'`
   - ungated (venue/instruments) → mint booker_token, substitute placeholder in body, `dispatch_draft`
   - event → `live`
   - write `agent_actions: engine.transmit_initial_wave`
4. `POST /drafts/{id}/send` — single dispatch (manual or intercept).
5. `POST /drafts/{id}/cancel` — UPDATE `status='cancelled'`.
6. `GET /events/{id}/threads` — SELECT threads + embedded `outreach_messages` array.
7. `GET /threads/{id}` — single thread detail.
8. `POST /threads/{id}/messages` — INSERT outbound message + call `email_client.send`.
9. `booker_tokens.py` — mint/decode helpers; constant-time signature check via PyJWT defaults.

### Reuse

- [`backend/services/email/mock.py`](c:\Users\karst\Documents\Cortyze\nowadays_clone\backend\services\email\mock.py) writes to `mock_outbox` — repurpose for the "sent log" in the Confirm screen drafts tab. Don't create a parallel sent-log table.

### Sequencing

Depends on Phase 3. Blocks Phases 5-7.

---

## Phase 5 — Live snapshot + SSE stream + parse-inbound sandbox (3 endpoints + 1 stream)

**Goal:** Dashboard renders from a real snapshot; SSE pings every 30s; `POST /parse-inbound` triggers the same handler the Postmark webhook will.

**Verify:** open `GET /api/events/{id}/stream?token=…`; from another shell `POST /api/events/{id}/parse-inbound {"preset":"shift", "target_thread_id":"…"}`; the SSE stream emits a `counter` event with `is_date_shift=true`.

### Files

| Action | Path | Responsibility |
|---|---|---|
| Create | `backend/apps/api/routes/live.py` | `GET /api/events/{id}/live`, `GET /api/events/{id}/stream`, `POST /api/events/{id}/dispatch-intercept`, `POST /api/events/{id}/parse-inbound`. |
| Create | `backend/services/live/snapshot.py` | `build_snapshot(conn, event_id) -> LiveSnapshot`. One big query (events + coordination_items + candidates + vendors + threads + drafts). |
| Create | `backend/services/live/sse.py` | `async def stream_event_channel(event_id, user_id) -> AsyncIterator[str]`: dedicated `asyncpg.connect()` (NOT from pool), `add_listener("rider:event:{id}")`, queue + 30s ping, SSE-formatted frames. |
| Create | `backend/services/live/notify.py` | `async def notify_event(conn, event_id, event_type, data)` — `pg_notify` channel + JSON payload. **Pointer-only**: send `{event_type, ids, dispatch_deadline?}`; SSE handler fetches the full row before yielding. |
| Create | `backend/services/inbound/handler.py` | `async def handle_inbound(conn, llm, parser, thread_id, body) -> result` — used by both `/parse-inbound` (Phase 5) and `/webhooks/email/inbound` (Phase 7). |
| Create | `backend/apps/api/auth.py` (extend) | `require_user_from_query_or_header` — falls back to `?token=` for EventSource. |
| Create | `backend/tests/test_live.py`, `test_sse.py`, `test_inbound_handler.py` | |

### Tasks

1. `build_snapshot` — single join query → assemble `TrackState[]` per coordination_item, attach `pending_draft` (most recent draft where `kind != 'initial'` AND `status='drafted'` AND `dispatch_deadline > now()`), compute `counts`.
2. `GET /live` — call snapshot, return.
3. SSE handler:
   - `await asyncpg.connect(DATABASE_URL)` (dedicated, not pool)
   - `await conn.add_listener("rider:event:{id}", cb)`
   - keep-alive task: yield `event: ping\ndata: {"now":...}\n\n` every 30s
   - listener task: on NOTIFY, fetch full row from DB by id, yield SSE frame
   - on disconnect: `remove_listener` + `conn.close()`
   - subscriber cap per event_id (5) to bound connections.
4. `notify_event` helper — call from **every** mutating endpoint already built (Phases 3-4) for: `status`, `counter`, `hold`, `hold_expired`, `waterfall_advance`, `unlock`, `pending_draft`, `auto_dispatch`, `auto_log`, `resync`, `mode_changed`.
5. `POST /dispatch-intercept` — thin wrapper around `dispatch_draft`. Body: `{draft_id}`.
6. `services/inbound/handler.py`:
   - classify intent via `LLMClient.chat` with [`classify_reply.md`](c:\Users\karst\Documents\Cortyze\nowadays_clone\backend\prompts\classify_reply.md) template
   - switch on intent (`hold|counter|pass|confirmed|talk`)
   - INSERT `outreach_messages` row (direction=inbound, channel=email or booker_portal)
   - UPDATE thread + candidate state
   - if counter: generate `outbound_drafts` row `kind='counter-reply'` with `dispatch_deadline = now() + (1.5s if auto else 5min)`
   - NOTIFY event channel
   - `agent_actions: agent.classify_reply`
7. `POST /parse-inbound` — wrap `handle_inbound`. Preset map: `shift|hold|pass` → canned body strings; honor `target_thread_id` override. Feature-flag off in prod via `PARSE_INBOUND_SANDBOX=true`.
8. `require_user_from_query_or_header` — for EventSource which can't send headers.
9. Tests for SSE via `httpx.AsyncClient.stream()`.

### Reuse

- LLM mock already loads [`backend/prompts/classify_reply.md`](c:\Users\karst\Documents\Cortyze\nowadays_clone\backend\prompts\classify_reply.md) — `handle_inbound` is a 1-LLM-call function.
- `email_inbound` adapter already exists with `parse(payload) -> InboundEmail` Protocol — webhook (Phase 7) goes through it.

### Gotcha

`pg_notify` payload limit ≈8KB. The `pending_draft` event carries an `OutboundDraft` — body can grow past 7KB. **Send only `{draft_id, kind, dispatch_deadline}` over NOTIFY; the SSE handler does a DB fetch** before yielding the full frame.

### Sequencing

Depends on Phase 4. Blocks Phases 6-7.

---

## Phase 6 — Booker portal `/b/*` (6 endpoints)

**Goal:** booker hits emailed link, sees offer page, clicks Hold/Confirm/Counter/Talk. Dashboard updates via SSE.

**Verify:** mint a booker token for a thread; `GET /b/{token}` returns offer page; `POST /b/{token}/hold` with `until=now()+60s` → dashboard SSE emits `hold` + `unlock×2` (marketer + rental released).

### Files

| Action | Path | Responsibility |
|---|---|---|
| Create | `backend/apps/api/routes/booker.py` | All 6 endpoints under prefix `/b/{token}`. |
| Create | `backend/apps/api/booker_auth.py` | `require_booker_thread(token: str) -> thread_id` dependency. Decode JWT, fetch thread, 401 on bad/expired. |
| Create | `backend/services/booker/page.py` | `build_offer_page(conn, thread_id) -> dict` — joins thread + candidate + vendor + event + artist; computes `draw_history` (artist's past events, capacity ±50%, top 6) + `relationship` (prior threads same artist+vendor). |
| Create | `backend/tests/test_booker.py` | |

### Tasks

1. `booker_auth.py` — `decode_booker_token(token)` (from Phase 4) → fetch thread → verify not expired → return `thread_id`. No user_id scoping.
2. `GET /b/{token}` — `build_offer_page`.
3. `POST /b/{token}/hold` — UPDATE thread `hold_until` + `status='interested'`; INSERT inbound message (channel=booker_portal, status_signal='hold'); if this is the venue thread, call `release_gated_items`; NOTIFY `hold` event + N `unlock` events.
4. `POST /b/{token}/confirm` — UPDATE thread + candidate + coordination_item.filled_candidate_id; `release_gated_items`; NOTIFY `status`.
5. `POST /b/{token}/counter` — set `counter_payload`, compute `counter_is_date_shift = (date AND date != event.brief.target_date)`; NOTIFY `counter`.
6. `POST /b/{token}/talk` — call `CalendarClient.create_event` (existing adapter).
7. `GET /b/{token}/slots` — call `CalendarClient.suggest_time`.

### Reuse

- [`backend/services/calendar/mock.py`](c:\Users\karst\Documents\Cortyze\nowadays_clone\backend\services\calendar\mock.py) — `suggest_time` already returns 15-min windows in business hours.
- `services/coordination/gating.py:release_gated_items` from Phase 4 — directly called.

### Gotcha

Booker tokens leak event scope. **Filter `draw_history` to public-safe fields only** — no per-show fee_cents from past events. Capacity/sold/date OK; fee redacted.

### Sequencing

Depends on Phase 5 (NOTIFY helpers).

---

## Phase 7 — Webhooks + Observability (5 endpoints)

**Goal:** real Postmark/Resend hooks land at the production paths. Activity panel + approvals queries work.

**Verify:** replay a captured Postmark inbound payload locally → SSE emits the same events as `/parse-inbound`. `GET /api/events/{id}/actions` returns the audit log.

### Files

| Action | Path | Responsibility |
|---|---|---|
| Create | `backend/apps/api/routes/webhooks.py` | `POST /webhooks/email/inbound`, `POST /webhooks/email/delivery`. No auth dep. |
| Create | `backend/apps/api/routes/observability.py` | `GET /api/events/{id}/actions`, `GET /api/events/{id}/approvals`, `POST /api/approvals/{id}/decide`. |
| Create | `backend/services/inbound/signature.py` | `verify_postmark(body, header) -> bool` (HMAC w/ `POSTMARK_INBOUND_SECRET`); `verify_resend(body, header) -> bool` (HMAC w/ `RESEND_WEBHOOK_SECRET`). |
| Modify | [backend/services/email_inbound/postmark.py](c:\Users\karst\Documents\Cortyze\nowadays_clone\backend\services\email_inbound\postmark.py) | Implement `parse(payload) -> InboundEmail` (currently stub). |
| Create | `backend/tests/test_webhooks.py`, `test_observability.py` | |

### Tasks

1. `POST /webhooks/email/inbound`:
   - verify Postmark sig
   - `EmailInboundParser.parse(payload)` → `InboundEmail`
   - resolve `thread_id` from `To` header — plus-addressing `reply+{thread_id}@…` OR `In-Reply-To` lookup against `outreach_messages.payload.message_id`
   - call `handle_inbound` from Phase 5 (shared with sandbox)
   - return 200 always
2. `POST /webhooks/email/delivery`:
   - verify Resend sig
   - UPDATE `outreach_messages.payload` with `delivery_state` (`delivered|bounced|complained`)
   - NOTIFY `status` if bounced (dashboard marks draft 'failed')
   - return 200
3. `GET /api/events/{id}/actions` — paginated SELECT from `agent_actions` (ordered DESC, cursor pagination).
4. `GET /api/events/{id}/approvals` — SELECT pending approvals.
5. `POST /api/approvals/{id}/decide` — UPDATE; if `approve` AND `gate_type='send_email'`, look up `payload.draft_id` and `dispatch_draft`.

### Reuse

- `agent_actions` already populated by every endpoint built in Phases 2-6 — `GET /actions` is just a SELECT.
- `approvals` table already exists from 0001; only the API surface is new.

### Sequencing

Depends on Phase 5 (`handle_inbound`) + Phase 6 (`release_gated_items`).

---

## Phase 8 — Engine workers (5 background tasks)

**Goal:** hold expiries auto-fire; sequential escalations auto-advance; auto-dispatch deadlines fire; gated items released programmatically. Dashboard "just works" with no manual pokes.

**Verify:** spec §"Verification" steps 5-8 reproduce end-to-end without manual nudges. Add `make e2e-engine`.

### Files

| Action | Path | Responsibility |
|---|---|---|
| Create | `backend/apps/workers/engine.py` | spawns 4 asyncio worker loops (hold-expiry, sequential-escalation, auto-dispatch, gated-release sweep); single-leader via `pg_try_advisory_lock(8765432)`. |
| Modify | `backend/services/coordination/engine.py` | Add `expire_hold(conn, thread_id)`; `auto_dispatch_due_drafts(conn, email_client)`; enhance `advance_waterfall` to set `dispatch_deadline` based on `negotiation_mode`. |
| Modify | [backend/apps/api/main.py](c:\Users\karst\Documents\Cortyze\nowadays_clone\backend\apps\api\main.py) | Lifespan startup: `app.state.engine_task = asyncio.create_task(run_engine(app))`; cancel on shutdown. |
| Create | `backend/tests/test_engine.py` | Fast-forward via `time-machine`; use small `wait_hours`. |

### Tasks

1. `tick_hold_expiries` — every 10s, SELECT threads WHERE `hold_until < now()` AND `status='interested'` → `expire_hold` → `advance_waterfall(reason='hold_expired')` → NOTIFY.
2. `tick_sequential_escalations` — every 10s, SELECT items with rank-1 thread past `escalates_at` AND still pending → `advance_waterfall(reason='timeout')`.
3. `auto_dispatch_drafts` — every 5s, SELECT drafts WHERE `dispatch_deadline < now()` AND `status='drafted'` → `dispatch_draft` → NOTIFY `auto_dispatch`.
4. `release_gated_items` — already in `gating.py` (Phase 4); invoked from booker hold/confirm. Add periodic safety sweep here in case NOTIFY missed.
5. `advance_waterfall` enhancement — read artist's `negotiation_mode`; auto: `dispatch_deadline=now()+1.5s`; human: `now()+5min` + NOTIFY `pending_draft`.
6. `run_engine`:
   - `pg_try_advisory_lock(8765432)` — if False, return immediately (multi-worker safe)
   - spawn 4 ticker tasks (+ release_gated sweep)
   - on app shutdown, cancel + `pg_advisory_unlock`

### Reuse

- `services/coordination/engine.py:advance_waterfall` already exists from Phase 3 — just extend.
- `coordination_items.outreach_mode` + `escalates_at` (added in 0004) drive sequential logic.

### Gotcha

Multi-worker uvicorn (`--workers 4`) — all 4 try to run engine loops. `pg_try_advisory_lock` handles it: only one wins, others no-op. **Make sure the lock attempt happens BEFORE spawning tasks**, not after.

### Sequencing

Depends on Phases 4-7.

---

## Critical files (single-page reference)

```
backend/db/migrations/0004_rider_extensions.sql                     # Phase 1
backend/core/schemas.py                                              # Phase 1
backend/core/catalogs.py                                             # Phase 2
backend/core/state_machine.py                                        # Phase 3
backend/services/storage/{protocol,mock,r2}.py                       # Phase 1
backend/services/coordination/{engine,drafts,gating}.py              # Phase 3-4
backend/services/live/{snapshot,sse,notify}.py                       # Phase 5
backend/services/inbound/{handler,signature}.py                      # Phase 5,7
backend/services/booker/page.py                                      # Phase 6
backend/services/email_inbound/postmark.py                           # Phase 7
backend/apps/api/dependencies.py                                     # Phase 1
backend/apps/api/booker_tokens.py + booker_auth.py                   # Phase 4,6
backend/apps/api/routes/{artists,uploads,catalogs}.py                # Phase 2
backend/apps/api/routes/{coordination,events.py extends}             # Phase 3
backend/apps/api/routes/{threads,drafts}.py                          # Phase 4
backend/apps/api/routes/{live,booker,webhooks,observability}.py      # Phase 5-7
backend/apps/workers/engine.py                                       # Phase 8
backend/apps/api/main.py                                             # extended each phase
```

## Cross-cutting reuse

- **`mock_outbox`** already exists from 0001 — email mock writes there; sent log uses the same.
- **`agent_actions.latency_ms` + `llm_trace_id`** — wire via a `with_timing()` context manager around every LLM call.
- **`backend/services/matching/why.py`** produces "why match" prose — reuse for both gatekeeper drafts AND booker portal copy.
- **`vendors.attributes` JSONB + GIN index** already exists — store equipment matcher inputs there.
- **`backend/prompts/*.md`** — mock LLM substring-matches user message to template name. Templates already exist: `classify_reply.md`, `draft_email.md`, `negotiate.md`, `rank_vendors.md`, `why_match.md`.

## Gotchas (in priority order)

1. **Mock presigned PUT needs a server-side accept route.** Without `PUT /api/uploads/mock-put/{key}`, frontend uploads fail in mock mode. Build it in Phase 1 alongside `presign_put`.
2. **SSE + asyncpg pool incompatibility.** `pool.acquire()` connections can't hold long-lived LISTENs cleanly. Use a dedicated `asyncpg.connect()` per SSE subscriber. Cap subscribers per event_id at 5.
3. **`pg_notify` 8KB payload limit.** Send pointers only; SSE handler fetches full row.
4. **State-machine 409s scattered.** Centralize in `core/state_machine.py` (a `dict[str, set[str]]`) and call from every PATCH/swap/accept/walk.
5. **Booker token leaks event scope.** Filter `draw_history` — capacity/sold/date OK; fee_cents redacted.
6. **`AUTH_DISABLED=true` + multi-user testing.** All dev calls collapse to one sentinel user. Add `X-Test-User-Id` override header honored ONLY when `AUTH_DISABLED=true`.
7. **Multi-worker uvicorn.** `pg_try_advisory_lock` BEFORE spawning engine tasks, not after.
8. **`cascade_resync` is a big-bang transaction.** One event with 10+ tracks → many rows locked. Acceptable for prototype; chunk if growth requires.

## Verification (end-to-end, after Phase 8)

Mirrors spec §"Verification" (steps 1-9). Run against `MODE=mock` for all adapters:

1. Auth + profile bootstrap → `GET/POST/PATCH /api/artists/me`
2. Gear + rider + band → `POST /gear`, `POST /uploads/sign` → mock PUT → `PUT /rider/file`
3. Brief → Confirm → Gatekeeper → `POST /events`, `POST /events/{id}/initialize-engine`, `GET /events/{id}/gatekeeper`
4. Gatekeeper transmit → `PATCH /drafts/{id}`, `POST /events/{id}/gatekeeper/transmit`
5. Live + SSE → `GET /live`, `GET /stream`, `POST /b/{token}/hold` → SSE `hold` + `unlock×2`
6. Hold expiry → waterfall → wait → `waterfall_advance` + `pending_draft` events
7. Counter → cascade → `POST /b/{token}/counter` with future date → `counter` + `resync` events
8. Mode swap → `PUT /negotiation-mode` → `mode_changed` event → next inbound auto-dispatches
9. Inbound parser sandbox → `POST /parse-inbound` → same events as Postmark webhook

Total surface delivered: **47 endpoints + 1 SSE + 2 webhooks + 4 worker loops** across 8 sequential phases, ~6-8 weeks of one-engineer work — plus the Phase 9 geo addendum below.

---

## Phase 9 — Travel-radius (geo) matching + map picker (delivered)

**Goal:** match venues / musicians / rentals by real distance from an artist-picked origin (marketers stay national); pick the origin on an interactive map. See [02 §Travel-radius matching](02-agent-venue-sourcing.md).

### Backend
| Action | Path | Responsibility |
|---|---|---|
| Create | `db/migrations/0006_geo.sql` | `artists.home_lat/home_lng/home_label/home_zip`; `idx_vendors_geo` partial index on `(lat,lng) where listed`. |
| Create | `services/matching/geo.py` | `haversine_miles(...)`, `bounding_box(...)`. |
| Modify | `services/matching/scorers.py` | `_geo_gate` (distance gate + `distance_fit`, lenient city fallback); folded into venue/musician/rental; marketer unchanged. |
| Modify | `services/coordination/engine.py` | `_slot_spec_for` reads `brief.extras.origin` + `radius_mi`, falls back to artist home; `populate_candidates` adds the bounding-box prefilter. |
| Modify | `core/schemas.py` | `SlotSpec.origin_lat/lng/radius_mi`; `Artist.home_*`; new `GeoPoint`. |
| Create | `services/geocoding/{protocol,mock,nominatim,__init__}.py` | zip/place → `GeoPoint`; reverse → label. `GEOCODING_MODE=mock|real`. |
| Create | `apps/api/routes/geocode.py` | `GET /api/geocode`, `GET /api/geocode/reverse` (mounted in `main.py`). |
| Modify | `apps/api/routes/artists.py` | home fields in build + patch. |
| Modify | `scripts/seed_venues.py` | lat/lng on every vendor + out-of-area (LA) vendors. |
| Create | `tests/test_geo.py` | haversine, bounding box, `_geo_gate`, scorer radius behavior, mock geocoder (18 tests). |

### Frontend
| Action | Path | Responsibility |
|---|---|---|
| Create | `app/_components/MapPicker.tsx` + `MapPickerInner.tsx` | Leaflet (CARTO dark tiles) loaded `ssr:false`; search, draggable pin, radius ring. |
| Modify | `app/_screens/IntakeScreen.tsx` | Brief location+radius via the map (defaults to home base). |
| Modify | `app/_screens/ProfileScreen.tsx` | "Home base" picker → `PATCH /api/artists/me`. |
| Modify | `app/_lib/{api,adapters,hooks}.ts` | `GeocodeApi`, `GeoPoint`, artist `home_*`. |

### Verify
`haversine_miles(Brooklyn, LA) ≈ 2449 mi`; a Brooklyn brief + 25 mi → NYC vendors only; widen to 3000 mi → the LA vendor appears; marketers identical. Frontend `tsc`/`eslint`/`build` clean.
