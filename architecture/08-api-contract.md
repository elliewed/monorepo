# RIDER — Frontend → Backend API Contract

> ⚠️ **DEPRECATED — historical only.** The product fully switched from RIDER (music booking) to **Ellie**
> (wedding planning); RIDER has been removed from the codebase. The live contract is
> [14-ellie-frontend-api-contract.md](14-ellie-frontend-api-contract.md) — couples (not artists),
> a `vendor` slot_type (not musician/marketer), and the wedding booker offer shape. This file and
> [09-rider-api-implementation-plan.md](09-rider-api-implementation-plan.md) are kept for history.

> **Status: implemented.** This was written as a forward-looking spec; the surface below is now built and wired (see [09](09-rider-api-implementation-plan.md)). Current totals: **49 REST endpoints + 1 SSE stream + 2 webhooks**, served by 14 route modules in `backend/apps/api/routes/`. Two notes where the text below reads as future tense:
> - The frontend has moved from `web/app/rider/` to `web/app/(main)/` (events-list landing + wizard) — see [10-frontend-flow.md](10-frontend-flow.md). Path references to `web/app/rider/*` are historical.
> - **Geo additions (not in the original 47):** the brief carries `extras.origin {lat,lng,label}` + `extras.radius_mi`; the artist carries `home_lat/home_lng/home_label/home_zip`; and two geocoding endpoints exist — see [§7b](#7b-geocoding-map-picker--radius-origin).

## API surface (by group)

```mermaid
flowchart LR
    subgraph auth["/api/* (Supabase JWT)"]
        A["artists/me · gear · band ·<br/>rider · preferences"]
        Cat["catalogs · geocode"]
        Ev["events · coordination"]
        Th["threads · drafts · gatekeeper"]
        Live["live · stream (SSE) ·<br/>dispatch-intercept · parse-inbound"]
        Obs["actions · approvals · uploads"]
    end
    subgraph pub["public"]
        B["/b/&lcub;token&rcub; (booker JWT)"]
        WH["/webhooks/email/* (signed)"]
    end
    Web([web app]) --> auth
    Web --> B
    Postmark([Postmark/Resend]) --> WH
```

## Context

The RIDER prototype frontend at [web/app/rider/](web/app/rider/) is a complete 8-step interactive flow (Brief → The Room → Instruments → Marketer → Backline → Confirm → Gatekeeper → Live) plus a slide-over Profile and a public booker-side venue preview. All data is currently mocked in [_data/mock.ts](web/app/rider/_data/mock.ts) — no backend calls are wired in yet.

This document is the **complete inventory of API endpoints the frontend needs from the backend** so the prototype can run on real data. It is written to be handed to a separate backend planning session as a self-contained prompt: the backend planner needs nothing else to understand the surface area, the data shapes, and the per-endpoint behavior.

The existing backend ([backend/](backend/)) already has FastAPI + asyncpg + Supabase JWT, the `events` / `vendors` / `outreach_threads` / `agent_actions` / `approvals` / `mock_outbox` / `artists` / `artist_equipment` / `coordination_items` / `coordination_candidates` tables, and 12 service adapters (LLM, email, storage, etc.) behind a Protocol/mock/real pattern. **Reuse those wherever possible** — the new endpoints should be thin layers over the existing schema, not parallel data models. The four route handlers that exist today (`GET /health`, `POST/GET /events`, `GET /events/{id}`) stay; everything below is additive.

**Design decisions locked in for this spec (already chosen by user):**
- Live dashboard uses **SSE** (`text/event-stream`) for real-time updates.
- Booker-view pages use **signed token links**, no Supabase login (`/b/{token}`, JWT-signed, 72h expiry).
- File uploads (tech rider PDF/image) use **presigned R2 PUT URLs** — browser uploads directly to R2.
- API surface includes **both** the in-app simulator endpoints (mirror the dashboard sandboxes) **and** the production webhook endpoints (Postmark inbound, Resend delivery callbacks).

---

## Conventions

- **Base URL:** configured via `NEXT_PUBLIC_API_BASE_URL` on the frontend; FastAPI app on `:8000` in dev.
- **Auth:** all `/api/*` routes require `Authorization: Bearer <supabase-jwt>` via the existing [require_user](backend/apps/api/auth.py) dependency. Public booker routes (`/b/*`) use a different `require_booker_token` dependency.
- **User scoping:** every read/write is implicitly scoped to `request.state.user_id` (from JWT `sub`). Postgres RLS enforces this at the DB layer as a defense in depth.
- **IDs:** UUID v4 across the board, matching existing tables.
- **Money:** cents (int), like the existing `budget_cents` / `fee_min_cents` fields.
- **Time:** ISO-8601 strings with timezone for input/output; TIMESTAMPTZ in Postgres.
- **Errors:** FastAPI default `{"detail": "..."}` with semantic HTTP codes. 401 for missing/invalid JWT, 403 for cross-user access attempts, 404 for missing resources, 409 for state-machine conflicts (e.g. trying to swap a primary that's already confirmed), 422 for validation.
- **Pagination:** `?limit=` + `?cursor=` (opaque created_at-id pair) on list endpoints. Default limit 50.
- **Audit:** every endpoint that mutates state on behalf of an agent writes an `agent_actions` row in the same transaction. Direct user mutations also write one with `agent_name="user"`.

---

## Resource map (frontend concept → backend table)

| Frontend concept | Backend table | Key columns reused |
|---|---|---|
| Artist profile (KAIRO NULL) | `artists` | stage_name, genres, home_city, bio |
| Owned gear (CDJ-3000 ×2, etc.) | `artist_equipment` | kind, notes, owned |
| Band members (you + Eli on bass…) | new — extend `artist_equipment` with `kind='member'` OR add `band_members` table |
| Tech rider text | `artists.bio` is insufficient — add `artists.tech_rider_text` column |
| Tech rider file | new `artist_attachments` table OR `artists.tech_rider_file_key` + R2 |
| Preferences (fee range, blackouts) | new `artist_preferences` table (1:1 with artist) |
| Negotiation mode + tier-2 prefs | `artist_preferences.negotiation_mode`, `tier2_fee_floor_cents`, etc. |
| Event (the show being booked) | `events` + `events.brief` JSONB |
| Coordination slot (venue / drums / bass / marketer / rental) | `coordination_items` (one row per slot) |
| 1st choice + 3 backups | `coordination_candidates` (rank 1..4 per item) |
| Pitch sent / counter received | `outreach_threads` + new `outreach_messages` table |
| Outbound draft (gatekeeper / intercept) | new `outbound_drafts` table OR reuse `mock_outbox` |
| Booker action (hold / counter / confirm) | inbound state change on `outreach_threads` + `outreach_messages` |
| Hold-expiry countdown | `outreach_threads.hold_until` TIMESTAMPTZ |
| Negotiation log | `outreach_messages` + `agent_actions` |
| Coaching tips | static config served from `/api/coaching` — not user-scoped |
| Inbound parser sandbox | endpoint that dispatches to the same handler the real Postmark webhook calls |
| Live dashboard state | derived view of coordination_items + candidates + threads + messages |

**Schema additions implied by this spec** (add as `db/migrations/0004_rider_extensions.sql`):

```sql
-- Artist tech rider + attachments
ALTER TABLE artists
  ADD COLUMN tech_rider_text TEXT,
  ADD COLUMN tech_rider_file_key TEXT,
  ADD COLUMN tech_rider_file_name TEXT,
  ADD COLUMN tech_rider_file_type TEXT,
  ADD COLUMN avatar_initial TEXT DEFAULT 'K',
  ADD COLUMN socials JSONB DEFAULT '{}';

-- Per-artist preferences + automation mode
CREATE TABLE artist_preferences (
  artist_id UUID PRIMARY KEY REFERENCES artists(id) ON DELETE CASCADE,
  fee_min_cents INT, fee_max_cents INT,
  capacity_min INT, capacity_max INT,
  travel_radius_mi INT,
  blackout_dates JSONB DEFAULT '[]',
  negotiation_mode TEXT NOT NULL DEFAULT 'human' CHECK (negotiation_mode IN ('auto','human')),
  tier2_fee_floor_cents INT,
  tier2_door_split_floor TEXT,
  tier2_slot_tolerance_hours INT DEFAULT 1,
  auto_decisions JSONB DEFAULT '{}',
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Band members (vs freelancers coordinated per-event)
CREATE TABLE band_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  artist_id UUID NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  is_self BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Coordination item runtime fields the engine drives
ALTER TABLE coordination_items
  ADD COLUMN outreach_mode TEXT NOT NULL DEFAULT 'sequential' CHECK (outreach_mode IN ('sequential','parallel')),
  ADD COLUMN wait_hours INT NOT NULL DEFAULT 24,
  ADD COLUMN gated_on_item_id UUID REFERENCES coordination_items(id) ON DELETE SET NULL;

-- Outreach thread runtime fields the booker-view + dashboard read/write
ALTER TABLE outreach_threads
  ADD COLUMN booker_token TEXT UNIQUE,
  ADD COLUMN booker_token_expires_at TIMESTAMPTZ,
  ADD COLUMN hold_until TIMESTAMPTZ,
  ADD COLUMN counter_payload JSONB,
  ADD COLUMN counter_is_date_shift BOOLEAN DEFAULT false,
  ADD COLUMN escalates_at TIMESTAMPTZ;

-- Outbound drafts (gatekeeper + intercept hook)
CREATE TABLE outbound_drafts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  outreach_thread_id UUID REFERENCES outreach_threads(id) ON DELETE CASCADE,
  coordination_item_id UUID REFERENCES coordination_items(id) ON DELETE CASCADE,
  to_address TEXT NOT NULL,
  to_label TEXT NOT NULL,            -- "BASEMENT 51 · Aja Mehra"
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  original_body TEXT NOT NULL,        -- to compute "dirty" flag
  kind TEXT NOT NULL,                 -- 'initial' | 'auto-advance' | 'counter-reply'
  status TEXT NOT NULL DEFAULT 'drafted',  -- 'drafted' | 'sent' | 'cancelled'
  dispatch_deadline TIMESTAMPTZ,      -- for intercept window
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Conversation history per thread (replaces ad-hoc negotiation log)
CREATE TABLE outreach_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  outreach_thread_id UUID NOT NULL REFERENCES outreach_threads(id) ON DELETE CASCADE,
  direction TEXT NOT NULL CHECK (direction IN ('outbound','inbound')),
  channel TEXT NOT NULL DEFAULT 'email', -- 'email' | 'booker_portal'
  status_signal TEXT,                    -- inbound classification: 'hold'|'counter'|'pass'|'confirmed'|'talk'
  subject TEXT,
  body TEXT NOT NULL,
  payload JSONB DEFAULT '{}',            -- raw provider payload, counter terms, etc.
  created_at TIMESTAMPTZ DEFAULT now()
);
```

The backend planner can adjust these — the API endpoints below describe the contract; the schema above is one valid way to back it.

---

## 1. AUTH (already exists — reused as-is)

| Method | Path | Auth | Notes |
|---|---|---|---|
| — | — | Supabase JWT in `Authorization: Bearer` header on every `/api/*` call | Validated by [require_user](backend/apps/api/auth.py). Sub claim → `user_id`. `AUTH_DISABLED=true` dev bypass returns sentinel UUID. |

---

## 2. ARTIST PROFILE

Frontend source: [ProfileScreen.tsx](web/app/rider/_screens/ProfileScreen.tsx).
One artist per user (`artists.user_id` is UNIQUE).

### `GET /api/artists/me`
Returns the current user's artist profile.
- **Response:** `Artist` with embedded `equipment[]`, `band_members[]`, `preferences{}`, `tech_rider_text`, `tech_rider_file_url`, `socials{}`, `avatar_initial`, plus computed `stats { shows_booked, followers, on_time_pct, no_shows }`.
- **Backend:** SELECT from `artists` + LEFT JOIN `artist_equipment`, `band_members`, `artist_preferences`. `tech_rider_file_url` is a presigned GET URL minted via the `storage` adapter. Stats are aggregates over `events` (`status='completed'` count) — wire `followers` from the artist's connected social, fall back to a stored cache field.
- **Errors:** 404 if no artist row exists for the user → frontend should call `POST /api/artists/me` to bootstrap.

### `POST /api/artists/me`
Create the artist row on first sign-in.
- **Request:** `{ stage_name, real_name?, genres[], home_city, instruments[] }`.
- **Response:** `Artist` (same shape as GET).
- **Backend:** INSERT into `artists` with `user_id = request.state.user_id`. Idempotent — if a row already exists, return it (200 instead of 201).

### `PATCH /api/artists/me`
Update basic profile fields (the "Basic info" tab).
- **Request:** any subset of `{ stage_name, real_name, genres[], home_city, instruments[], bio, socials{} }`.
- **Response:** updated `Artist`.
- **Backend:** UPDATE `artists`; write `agent_actions` row with `agent_name='user', action_name='profile.update', input=<diff>`.

### `PUT /api/artists/me/avatar`
- **Request:** multipart `image` OR `{ initial: "K" }` for the letter-tile fallback. (Frontend currently only uses the initial — keep multipart for later.)
- **Response:** `{ avatar_url, avatar_initial }`.
- **Backend:** when multipart, push to R2 via `storage.put`, store key on `artists.avatar_file_key`.

---

## 3. OWNED GEAR

Frontend source: ProfileScreen "Owned gear" tab.

### `GET /api/artists/me/gear`
- **Response:** `GearItem[]` — `{ id, name, qty, type, owned }`.
- **Backend:** SELECT from `artist_equipment` WHERE `artist_id = me`.

### `POST /api/artists/me/gear`
- **Request:** `{ name, qty: 1, type?: "Custom" }`.
- **Response:** new `GearItem`.
- **Backend:** INSERT into `artist_equipment`.

### `DELETE /api/artists/me/gear/{gear_id}`
- **Response:** 204.
- **Backend:** DELETE WHERE id AND artist_id = me (enforces ownership).

---

## 4. BAND MEMBERS

Frontend source: ProfileScreen "Basic info" tab — the BandMembers section.

### `GET /api/artists/me/band`
- **Response:** `BandMember[]` — `{ id, name, role, is_self }`. The `is_self` row is auto-created on first POST to `/artists/me`.

### `POST /api/artists/me/band`
- **Request:** `{ name, role }`.
- **Response:** new `BandMember`.
- **Backend:** INSERT into `band_members`. Important downstream: when an event's brief includes an instrument slot that's covered by a band member, the coordination engine should *not* open an instruments coordination_item for that slot (already noted in the ProfileScreen copy).

### `DELETE /api/artists/me/band/{member_id}`
- **Response:** 204. Refuse 409 if `is_self=true`.

---

## 5. TECH RIDER

Frontend source: ProfileScreen "Tech rider" tab. Two storage modes — text and file.

### `PUT /api/artists/me/rider/text`
- **Request:** `{ tech_rider_text: string }`.
- **Response:** `{ tech_rider_text }`.
- **Backend:** UPDATE `artists.tech_rider_text`.

### `POST /api/uploads/sign`
Generic presigned-PUT helper — used by tech rider, avatar, and (later) press shots.
- **Request:** `{ kind: "rider" | "avatar" | "press", filename: string, content_type: string, size_bytes: int }`.
- **Response:** `{ upload_url: string, key: string, expires_at: ISO8601, max_size_bytes: int }`.
- **Backend:** validate kind + content_type (rider: pdf/png/jpeg, ≤10MB). Mint a presigned PUT URL via the `storage` adapter (`StorageClient.presign_put`). Return the opaque `key` the frontend will register in the next call. In `STORAGE_MODE=off` mock mode, return a fake URL that accepts any PUT and stores in a dev-only blob store.

### `PUT /api/artists/me/rider/file`
Called by the frontend AFTER the direct R2 upload completes.
- **Request:** `{ key: string, filename: string, content_type: string, size_bytes: int }`.
- **Response:** `{ tech_rider_file_url: string, tech_rider_file_name, tech_rider_file_type, tech_rider_file_size_bytes }`.
- **Backend:** verify the key exists in R2 (HEAD request), then UPDATE the artist row. Return a fresh presigned GET URL.

### `DELETE /api/artists/me/rider/file`
- **Response:** 204.
- **Backend:** delete the R2 object + NULL the artist columns.

---

## 6. PREFERENCES + NEGOTIATION MODE

Frontend source: ProfileScreen "Preferences" tab + new "Automation" tab.

### `GET /api/artists/me/preferences`
- **Response:** `{ fee_min_cents, fee_max_cents, capacity_min, capacity_max, travel_radius_mi, blackout_dates: ["MM-DD"...], negotiation_mode: "auto"|"human", tier2: { fee_floor_cents, door_split_floor, slot_tolerance_hours }, auto_decisions: {...} }`.
- **Backend:** SELECT FROM `artist_preferences`. Insert defaults on first read if missing.

### `PUT /api/artists/me/preferences`
- **Request:** any subset of the response shape.
- **Response:** updated preferences.
- **Backend:** UPDATE `artist_preferences`. The dashboard subscribes to mode changes via SSE so the indicator chip flips in real time.

### `PUT /api/artists/me/negotiation-mode`
Hot path — toggled inline on the dashboard.
- **Request:** `{ mode: "auto" | "human" }`.
- **Response:** `{ mode }`.
- **Backend:** UPDATE `artist_preferences.negotiation_mode`. Trigger a Postgres NOTIFY on `rider:preferences:{user_id}` so any open SSE stream pushes the new mode immediately. Write `agent_actions` row.

---

## 7. CATALOGS (static — for dropdowns / chips)

### `GET /api/catalogs/instruments`
- **Response:** `InstrumentDef[]` — matches frontend [INSTRUMENT_CATALOG](web/app/rider/_data/mock.ts).
- **Backend:** static array served from code. No DB hit. Cache headers for 1 day.

### `GET /api/catalogs/coaching`
- **Response:** `{ tips: string[] }` (currently 3 hard-coded tips on Confirm screen).
- **Backend:** static — eventually personalized per artist based on `agent_actions` history; for now ship the 3 tips as constants.

---

## 7b. GEOCODING (map picker + radius origin)

Server-side so all geocoding goes through one cacheable place (no browser CORS / Nominatim rate-limit issues). Both routes are `require_user`. Adapter: `services/geocoding/` (`GEOCODING_MODE=mock|real`). See [02 §Travel-radius matching](02-agent-venue-sourcing.md) and [external-integrations.md](external-integrations.md).

### `GET /api/geocode?q=<zip|place>`
- **Response:** `GeoPoint { lat, lng, label?, zip?, source }`. `404` if not found.
- **Use:** the Brief/Profile map picker's search box (type a zip or city → recenter pin).

### `GET /api/geocode/reverse?lat=&lng=`
- **Response:** `{ label: string | null }` (nearest known place, else a coarse coordinate label).
- **Use:** click/drag the pin → resolve a human label for the chosen origin.

The resolved point feeds `events.brief.extras.origin` + `radius_mi` (per-show) or `artists.home_lat/home_lng/home_label/home_zip` (default home base). The matcher reads these for distance-gated candidate selection.

---

## 8. EVENTS (the show being booked)

Existing: `POST /events`, `GET /events`, `GET /events/{id}`. Keep these. The shapes are already in [EventCreate](backend/core/schemas.py) / [EventBrief](backend/core/schemas.py) / [Event](backend/core/schemas.py).

**Extensions needed:**

### `PATCH /api/events/{event_id}`
Update brief fields without re-creating the event (used as the user iterates on the Brief screen).
- **Request:** `{ name?, brief?: Partial<EventBrief>, status? }`.
- **Response:** `Event`.
- **Backend:** UPDATE `events`. Merge into `brief` JSONB rather than overwrite. State transitions allowed: `draft → sourcing → negotiating → contracted → live → completed`; refuse other moves with 409.

### `DELETE /api/events/{event_id}`
Soft-delete (set status='cancelled'). Hard-delete only via admin.

### `POST /api/events/{event_id}/initialize-engine`
Called when the user presses **"Initialize automated engine"** on Confirm (the kickoff button).
- **Request:** `{}`.
- **Response:** `{ event_id, gatekeeper_drafts_url: "/api/events/{id}/gatekeeper", status: "gatekeeper_pending" }`.
- **Backend:**
  1. Move event to `status='sourcing'`.
  2. For each slot type (`venue` + each instrument lineup slot + `marketer` + `rental`), ensure a `coordination_items` row exists.
  3. Run the matcher (`MatchingClient.match`) to populate `coordination_candidates` with rank 1..4 if not already populated.
  4. Generate an initial `outbound_drafts` row for the rank-1 candidate of each track (`kind='initial'`, `status='drafted'`) — these are what the Gatekeeper screen lists.
  5. Do **not** send anything yet — the gatekeeper is the explicit transmit gate.
  6. Write `agent_actions` rows: `engine.initialize`, `engine.draft_initial_pitches` (×5).

---

## 9. COORDINATION ITEMS (slots: venue, instruments, marketer, rental)

Frontend source: [CoordinationScreen.tsx](web/app/rider/_screens/CoordinationScreen.tsx) (per-slot pages) + [InstrumentsScreen.tsx](web/app/rider/_screens/InstrumentsScreen.tsx) (tabbed instruments page).

### `GET /api/events/{event_id}/coordination`
List every slot for the event.
- **Response:** `CoordinationItem[]` — `{ id, slot_type, slot_key, slot_spec, status, outreach_mode, wait_hours, filled_candidate_id, candidates: CoordinationCandidate[] }`. Each candidate includes the full vendor record, evidence stack, status, outreach_thread_id.

### `GET /api/events/{event_id}/coordination/{item_id}`
Detail for one slot — primary + 3 backups.
- **Response:** `CoordinationItem` with `candidates[]` ordered by rank, each candidate fully embedded.
- **Backend:** SELECT coordination_items + JOIN coordination_candidates + JOIN vendors. For venue items, also embed an `equipment_matcher: { owned[], in_house[], auto_rented[{item, cost}] }` computed by cross-referencing `artist_equipment.kind` against `vendors.amenities` against the slot's brief gear needs.

### `POST /api/events/{event_id}/coordination`
Add a slot (e.g., user adds "Keys" in the Instruments tabs "+ Add" dropdown).
- **Request:** `{ slot_type: SlotType, slot_key: string, slot_spec: SlotSpec }`.
- **Response:** new `CoordinationItem` with auto-populated rank-1..4 candidates.
- **Backend:** INSERT into `coordination_items`, then run matcher, then INSERT into `coordination_candidates`. Idempotent on `(event_id, slot_type, slot_key)`.

### `DELETE /api/events/{event_id}/coordination/{item_id}`
Remove an instrument the user no longer wants.
- **Response:** 204. Cascade-deletes candidates and pending outreach_threads.

### `PATCH /api/events/{event_id}/coordination/{item_id}`
Mode toggle + wait-hours editor on the primary card.
- **Request:** `{ outreach_mode?: "sequential"|"parallel", wait_hours?: int (1..168) }`.
- **Response:** updated `CoordinationItem`.
- **Backend:** UPDATE `coordination_items`. If `outreach_mode` changes from sequential → parallel, the dashboard engine should immediately schedule the queued backups for dispatch.

### `POST /api/events/{event_id}/coordination/{item_id}/swap`
"Swap to 1st" button on a backup card.
- **Request:** `{ candidate_id: UUID }` — the backup to promote to rank 1.
- **Response:** updated `CoordinationItem` with re-ranked candidates.
- **Backend:** swap the `rank` values in `coordination_candidates`. Refuse 409 if the current primary is already `status='confirmed'`. Write `agent_actions` row `user.swap_primary`.

### `POST /api/events/{event_id}/coordination/{item_id}/candidates/{candidate_id}/accept`
Counter-acceptance: the venue's counter terms are good, lock it.
- **Request:** `{}` or `{ resync_target_date?: ISO8601 }` when the counter is a date-shift.
- **Response:** updated `CoordinationItem` with `filled_candidate_id` set.
- **Backend:** UPDATE candidate to `status='confirmed'`, item to `status='filled'`. If `resync_target_date` provided (date-shift cascade): also UPDATE `events.brief.target_date`, then re-RANK every other event's coordination_items back to `status='planning'` and create new initial drafts. Write `engine.cascade_resync`.

### `POST /api/events/{event_id}/coordination/{item_id}/candidates/{candidate_id}/walk`
"Walk away" on a counter — drops the candidate.
- **Request:** `{}`.
- **Response:** updated `CoordinationItem`. If the walked candidate was rank 1, the engine auto-promotes rank 2 + generates a new initial draft for it (intercept-banner-eligible).
- **Backend:** UPDATE candidate to `status='declined'`, then `engine.advance_waterfall(item)`.

---

## 10. OUTREACH THREADS (one per pitch sent to a vendor)

### `GET /api/events/{event_id}/threads`
Full back-and-forth log for the event.
- **Response:** `OutreachThread[]` each with `messages: OutreachMessage[]`.
- **Used by:** Confirm screen "Outbound drafts" + "Replies" tabs, dashboard activity ticker.

### `GET /api/threads/{thread_id}`
Single-thread detail with full message history.

### `POST /api/threads/{thread_id}/messages`
Manual artist-side reply (used when the artist composes via "Counter back" on the counter panel).
- **Request:** `{ subject?, body: string }`.
- **Response:** new `OutreachMessage` + the dispatch result.
- **Backend:** INSERT into `outreach_messages` with `direction='outbound'`. Call `EmailClient.send` via the adapter. Append a mock_outbox row when `EMAIL_MODE=mock`.

---

## 11. OUTBOUND DRAFTS (Gatekeeper + intercept hook)

Frontend source: [GatekeeperScreen.tsx](web/app/rider/_screens/GatekeeperScreen.tsx) and the intercept banner inside [DashboardScreen.tsx](web/app/rider/_screens/DashboardScreen.tsx).

### `GET /api/events/{event_id}/gatekeeper`
Returns the full pitch slate for the gatekeeper review screen.
- **Response:** `{ drafts: OutboundDraft[], summary: { drafts_queued, sequential_count, parallel_count, edits_made, mode } }`.
- **Backend:** SELECT FROM `outbound_drafts` WHERE event_id AND status='drafted'. Group by `kind`. Mark `dirty = (body != original_body)`.

### `PATCH /api/drafts/{draft_id}`
Inline edit on a gatekeeper editor OR an intercept-modal edit.
- **Request:** `{ body: string }`.
- **Response:** updated `OutboundDraft`.
- **Backend:** UPDATE `outbound_drafts.body` and `updated_at`. The `original_body` column stays — that's how `dirty` is computed.

### `POST /api/events/{event_id}/gatekeeper/transmit`
"Approve all & transmit initial wave" — the gatekeeper CTA.
- **Request:** `{}`.
- **Response:** `{ event_id, status: "live", dispatched_count, gated_count, dashboard_url }`.
- **Backend:**
  1. For every `outbound_drafts` row with `kind='initial'` AND `status='drafted'`:
     - If the parent coordination_item is in the **non-gated** set (venue, instruments tracks): `EmailClient.send` immediately, set draft `status='sent'`, set thread `status='pending'`, schedule the sequential `escalates_at` timer (`now() + wait_hours * 1h`) if `outreach_mode='sequential'`.
     - If the parent item is **gated** (marketer, rental): leave draft `status='drafted'`, mark thread `status='pending'`. The engine releases them when the venue thread hits `hold` or `confirmed`.
  2. Move event to `status='live'`.
  3. Write `agent_actions`: `engine.transmit_initial_wave`.

### `POST /api/drafts/{draft_id}/send`
Manual "Send now" on the intercept banner OR "Send as-is" in the Confirm screen drafts tab.
- **Request:** `{}` (uses the current body — if user edited via PATCH first, the edited body is sent).
- **Response:** `{ draft, message_id }`.
- **Backend:** call `EmailClient.send`, UPDATE draft `status='sent', sent_at=now()`. INSERT `outreach_messages` row.

### `POST /api/drafts/{draft_id}/cancel`
Discard a draft (used if the user dismisses the intercept).
- **Response:** 204.

---

## 12. LIVE DASHBOARD — SSE STREAM

Frontend source: [DashboardScreen.tsx](web/app/rider/_screens/DashboardScreen.tsx).

### `GET /api/events/{event_id}/live`
Snapshot of the full dashboard state — first call before opening SSE.
- **Response:**
  ```ts
  {
    event: Event,
    target_date: ISO8601,            // mutated by date-shift cascade
    negotiation_mode: "auto"|"human",
    tracks: TrackState[],            // venue + instruments + marketer + rental
    pending_draft: OutboundDraft | null,   // for intercept banner
    auto_log: AutoLogEntry[],
    counts: { in_flight, confirmed, pass, total },
    elapsed_seconds: int,
  }

  TrackState = {
    coordination_item_id, slot_type, slot_key, title, icon,
    outreach_mode, wait_hours, gated: boolean,
    primary: { candidate_id, vendor, status, evidence[], hold_until?, counter? },
    backups: { candidate_id, vendor, status, fires_in_hours?, dropped: boolean }[]
  }
  ```

### `GET /api/events/{event_id}/stream` (text/event-stream)
SSE channel pushing every state mutation as discrete events.
- **Auth:** Bearer token in `Authorization` header (EventSource doesn't support custom headers — use `?token=<jwt>` query param fallback, or proxy via Next.js route that injects the cookie-stored token).
- **Server emits these event types:**
  | event: name | data shape | trigger |
  |---|---|---|
  | `status` | `{ thread_id, item_id, candidate_id, new_status }` | any outreach_thread status change |
  | `counter` | `{ thread_id, candidate_id, counter: { fee_cents, door_split, date, is_date_shift } }` | inbound counter parsed |
  | `hold` | `{ thread_id, candidate_id, hold_until }` | booker placed hold (portal or email) |
  | `hold_expired` | `{ thread_id, candidate_id }` | server-side timer fired |
  | `waterfall_advance` | `{ item_id, new_primary_candidate_id, reason }` | sequential rank-1 dropped, rank-2 promoted |
  | `unlock` | `{ item_id }` | parallel-gated track released by venue lock |
  | `pending_draft` | `OutboundDraft` (with `dispatch_deadline`) | intercept-eligible draft generated |
  | `auto_dispatch` | `{ draft_id, to_label }` | full-auto mode auto-sent a draft |
  | `auto_log` | `{ t, line }` | full-auto routing decision logged |
  | `resync` | `{ new_target_date }` | date-shift cascade fired |
  | `mode_changed` | `{ mode }` | negotiation mode toggled |
  | `ping` | `{ now }` every 30s | keep-alive |
- **Backend:** open a Postgres LISTEN on a per-event channel (`rider:event:{id}`). When any mutating endpoint or the engine workflow finishes, NOTIFY with the event payload. The SSE handler relays NOTIFY payloads to the client.

### `POST /api/events/{event_id}/dispatch-intercept`
Used by the dashboard intercept banner ("Send now" without opening the modal) — same effect as `POST /api/drafts/{draft_id}/send` but takes the draft from `event.pending_draft`.
- **Request:** `{ draft_id }`.
- **Response:** `{ draft, message_id }`.

---

## 13. BOOKER PORTAL (public, token-auth)

Frontend source: [VenuePreviewScreen.tsx](web/app/rider/_screens/VenuePreviewScreen.tsx). On the artist side this is just a preview; **in production these endpoints are hit by the venue booker from an emailed link**.

All routes under `/b/*`. No Supabase JWT — use the `require_booker_token` dependency: decode a JWT signed with `BOOKER_TOKEN_SECRET`, scoped to one `outreach_thread_id`, expires in 72h. Issued by the backend when the initial pitch email is sent (URL embedded in the email body).

### `GET /b/{token}`
Render the booker's offer page payload.
- **Response:**
  ```ts
  {
    venue: Vendor,
    artist: { stage_name, genre, city, instruments[], bio, socials{}, avatar_initial },
    draw_history: { date, venue, capacity, sold, pct }[],   // top 6 from artist's past events
    relationship: { prior_shows, holds_honored, holds_cancelled, owed_to_artist[], owed_to_venue[], booker_response_hrs, booker_name },
    ask: { date, set_length_min, fee_cents, door_split, opener, tech_needs, hospitality, expires_at }
  }
  ```
- **Backend:** decode token → resolve `outreach_thread_id` → JOIN `outreach_threads`, `coordination_candidates`, `vendors`, `events`. Compute `draw_history` from prior `events` rows for the same artist (filter by capacity ±50%). Compute `relationship` from prior `outreach_threads` between same artist + vendor.

### `POST /b/{token}/hold`
"Hold the date" button.
- **Request:** `{ until: ISO8601 }`.
- **Response:** `{ hold_until }`.
- **Backend:** UPDATE `outreach_threads.hold_until` + `status='interested'`. INSERT `outreach_messages` (direction=inbound, channel=booker_portal, status_signal='hold'). NOTIFY `rider:event:{id}` so the artist dashboard's hold-countdown UI lights up.

### `POST /b/{token}/confirm`
"Confirm as-is" button.
- **Request:** `{}`.
- **Response:** `{ thread_id, status: "confirmed" }`.
- **Backend:** UPDATE thread `status='proposal_received'+confirmed`, UPDATE candidate `status='confirmed'`, UPDATE coordination_item `filled_candidate_id`. NOTIFY. This triggers the cascade that unlocks rental/marketer tracks.

### `POST /b/{token}/counter`
"Counter" form submit.
- **Request:** `{ fee_cents, door_split, date?, notes? }`.
- **Response:** `{ thread_id, is_date_shift }`.
- **Backend:** UPDATE thread `status='needs_info'+counter`, set `counter_payload`, set `counter_is_date_shift = (date and date != event.brief.target_date)`. INSERT outreach_messages. NOTIFY — the artist dashboard pops the magenta counter panel.

### `POST /b/{token}/talk`
"Let's talk" — schedule a call.
- **Request:** `{ slot: ISO8601 }`.
- **Response:** `{ thread_id, calendar_event_id }`.
- **Backend:** UPDATE thread `status='needs_info'+talk`. Call `CalendarClient.create_event` to drop the slot on the artist's calendar.

### `GET /b/{token}/slots`
Returns the artist's available 15-min windows for the "Let's talk" picker. Reads from `CalendarClient`.

---

## 14. INBOUND EMAIL (the real production path)

Frontend source: dashboard's "Inbound email parser · simulator" section is a **manual trigger** of the same handler.

### `POST /webhooks/email/inbound` (no auth, Postmark signature required)
Receives real inbound emails from venues that reply by email instead of clicking the portal link.
- **Request:** Postmark inbound webhook payload (full email, From/To/Subject/Body).
- **Response:** 200 always (Postmark retries on non-200).
- **Backend:**
  1. Verify Postmark signature using `POSTMARK_INBOUND_SECRET`.
  2. Resolve the `outreach_thread_id` from the `To` address (use plus-addressing or per-thread reply-to).
  3. Pass body to `EmailInboundParser.classify(body)` → returns `{ intent: "hold"|"counter"|"pass"|"confirmed"|"talk", payload: {...} }`.
  4. INSERT `outreach_messages` row, UPDATE thread + candidate status accordingly, NOTIFY.
  5. If `negotiation_mode='auto'` and intent fits tier-2 prefs: auto-accept. Else generate an `outbound_drafts` row with `kind='counter-reply'` + `dispatch_deadline=now()+5min` (the intercept window).
  6. Write `agent_actions`.

### `POST /api/events/{event_id}/parse-inbound`
Frontend simulator path — same logic, but artist-triggered, used for the dashboard sandbox.
- **Request:** `{ preset?: "shift"|"hold"|"pass", text: string, target_thread_id?: UUID }`.
- **Response:** `{ classified_intent: string, applied: bool, side_effects: { ... } }`.
- **Backend:** same handler as the webhook, but bypasses signature check and lets the user override the target thread. **Should be feature-flagged off in production** — devs only.

### `POST /webhooks/email/delivery` (no auth, Resend/Postmark signature required)
Outbound delivery callbacks (delivered / bounced / complained).
- **Request:** provider-specific JSON.
- **Backend:** UPDATE `outreach_messages.payload` with delivery state. NOTIFY so the dashboard can mark a draft as 'failed' if it bounced.

---

## 15. AUDIT / OBSERVABILITY (read-only)

### `GET /api/events/{event_id}/actions`
Returns the agent_actions log for the event (filtered + paginated). Used by an "Activity" panel in the dashboard (future).
- **Response:** `AgentAction[]` ordered by created_at DESC.

### `GET /api/events/{event_id}/approvals`
Returns pending HITL approval gates. Currently used by: the intercept banner (`gate_type='send_email'`) — this is the durable backing for "intercept window". Useful when the user leaves the page and comes back.

### `POST /api/approvals/{approval_id}/decide`
- **Request:** `{ decision: "approve"|"reject", payload?: any }`.
- **Response:** updated `Approval`.

---

## 16. ENGINE / WORKFLOW INTERNAL ENDPOINTS

These are **server-internal** — not called by the frontend directly, but the backend planner needs to know they exist so the engine logic has somewhere to live. Pick Temporal workflows or Postgres cron + advisory locks; both fit.

| Internal worker | Trigger | Action |
|---|---|---|
| `engine.tick_hold_expiries` | every 10s OR Postgres pg_cron | for any thread with `hold_until < now()` and status='interested', set status='dropped', call `engine.advance_waterfall`, NOTIFY |
| `engine.tick_sequential_escalations` | every 10s | for any item where the rank-1 thread is past `escalates_at` and still pending, call `engine.advance_waterfall` |
| `engine.advance_waterfall(item_id, reason)` | function | swap rank-2 into rank-1 slot, generate new `outbound_drafts` row with `kind='auto-advance'`, set `dispatch_deadline` based on `negotiation_mode` (auto: ~1.5s, human: 5min), NOTIFY |
| `engine.auto_dispatch_drafts` | every 5s | for any `outbound_drafts` with `dispatch_deadline < now()`, send + status='sent' |
| `engine.release_gated_items(event_id)` | called when venue thread hits hold/confirmed | set every gated coordination_item ungated, dispatch their pending initial drafts |

---

## 17. FILE / IMAGE serving

Venue images, artist avatars, tech rider previews — all stored in R2 via the existing `storage` adapter.

### `GET /api/uploads/{key}/url`
- **Response:** `{ url, expires_at }`. Presigned GET URL, 15min validity.
- Used by frontend lazily: pass the key, get back a fresh URL when rendering.
- Alternative: bake URLs into the response of the parent endpoint (artist GET embeds `tech_rider_file_url`) and refresh on 403.

---

## Verification (end-to-end)

After the backend implements this contract, the prototype should run unchanged against real data by replacing the mock imports in [_data/mock.ts](web/app/rider/_data/mock.ts) with `fetch` calls. Concrete walkthrough:

1. **Auth + profile bootstrap.** Log in via Supabase → frontend calls `GET /api/artists/me` → expects 404 first time → calls `POST /api/artists/me` with bootstrap shape → expects 201 + artist record. Open the slide-over Profile, edit stage name → `PATCH /api/artists/me` returns updated record. Confirm header avatar pill reflects the change.

2. **Gear + rider + band.** Add a gear item → `POST /api/artists/me/gear`. Add band member → `POST /api/artists/me/band`. Upload tech rider PDF → `POST /api/uploads/sign` returns presigned URL → browser PUTs directly to R2 → `PUT /api/artists/me/rider/file` registers the key → file preview renders inline.

3. **Brief → Confirm → Gatekeeper.** Create an event via the Brief screen → `POST /api/events` → returns event_id. Navigate through The Room / Instruments / Marketer / Backline → each calls `GET /api/events/{id}/coordination/{item_id}` → returns 4 candidates with evidence stacks + equipment matcher (for venue). On Confirm, press **Initialize automated engine** → `POST /api/events/{id}/initialize-engine` → returns gatekeeper_drafts_url → navigate to Gatekeeper → `GET /api/events/{id}/gatekeeper` returns 5 IDE-styled draft rows.

4. **Gatekeeper transmit.** Edit one draft inline → `PATCH /api/drafts/{id}`. Press "Approve all & transmit initial wave" → `POST /api/events/{id}/gatekeeper/transmit` → returns dispatched_count=3 (venue+drums+bass), gated_count=2 (marketer+rental). Navigate to Live dashboard.

5. **Live + SSE.** `GET /api/events/{id}/live` returns full snapshot — should show venue/drums/bass with `status='sent'`, marketer/rental with `gated=true`. Open `GET /api/events/{id}/stream` — first ping arrives within 30s. From a separate tab, hit `POST /b/{token}/hold` (simulate booker) with `until=now()+1min` → SSE emits `hold` event → dashboard's hold countdown lights up + marketer/rental tracks transition to `sent` (release_gated_items fires) → SSE emits two `unlock` events.

6. **Hold expiry → waterfall.** Wait 60s (or call POST /b/{token}/hold with a short until). Server-side `engine.tick_hold_expiries` flips venue thread to dropped → emits `waterfall_advance` event → rank-2 venue slides into primary slot. With `negotiation_mode='human'`, a `pending_draft` event arrives → intercept banner appears with 5-min countdown. Either `POST /api/drafts/{id}/send` ("Send now") or wait — engine auto-dispatches at deadline.

7. **Counter → cascade.** Hit `POST /b/{token}/counter` with a different date → SSE `counter` event with `is_date_shift=true` → magenta counter panel renders → press "Accept & resync all steps" → `POST /api/events/{id}/coordination/{item_id}/candidates/{cand_id}/accept` with `resync_target_date` → SSE `resync` event → all other tracks reset to drafted → new initial drafts re-dispatched.

8. **Mode swap.** Toggle inline mode chip on dashboard → `PUT /api/artists/me/negotiation-mode` with `mode='auto'` → SSE `mode_changed` event → next time the inbound parser fires a non-date-shift inbound, no intercept banner appears and an `auto_dispatch` event is emitted instead.

9. **Inbound parser sandbox.** From the dashboard "Inbound email parser · simulator", pick "Date shift" preset → `POST /api/events/{id}/parse-inbound` with `{ preset: "shift" }` → server runs the same handler as the Postmark webhook → SSE emits `counter` with `is_date_shift=true` → magenta cascade CTA appears on venue track.

All steps should be reproducible against `MODE=mock` for the matching/email/storage adapters; switching individual `*_MODE` flags to `real` should not require any frontend changes.

---

## Endpoint inventory (single-page reference)

```
# Auth (existing)
GET    /health
# Already implemented (existing)
POST   /events
GET    /events
GET    /events/{event_id}

# Artist profile
GET    /api/artists/me
POST   /api/artists/me
PATCH  /api/artists/me
PUT    /api/artists/me/avatar

# Gear
GET    /api/artists/me/gear
POST   /api/artists/me/gear
DELETE /api/artists/me/gear/{gear_id}

# Band members
GET    /api/artists/me/band
POST   /api/artists/me/band
DELETE /api/artists/me/band/{member_id}

# Tech rider
PUT    /api/artists/me/rider/text
PUT    /api/artists/me/rider/file
DELETE /api/artists/me/rider/file

# Uploads
POST   /api/uploads/sign
GET    /api/uploads/{key}/url

# Preferences + mode
GET    /api/artists/me/preferences
PUT    /api/artists/me/preferences
PUT    /api/artists/me/negotiation-mode

# Catalogs
GET    /api/catalogs/instruments
GET    /api/catalogs/coaching

# Geocoding (map picker + radius origin)
GET    /api/geocode?q=
GET    /api/geocode/reverse?lat=&lng=

# Events (extensions)
PATCH  /api/events/{event_id}
DELETE /api/events/{event_id}
POST   /api/events/{event_id}/initialize-engine

# Coordination
GET    /api/events/{event_id}/coordination
GET    /api/events/{event_id}/coordination/{item_id}
POST   /api/events/{event_id}/coordination
DELETE /api/events/{event_id}/coordination/{item_id}
PATCH  /api/events/{event_id}/coordination/{item_id}
POST   /api/events/{event_id}/coordination/{item_id}/swap
POST   /api/events/{event_id}/coordination/{item_id}/candidates/{candidate_id}/accept
POST   /api/events/{event_id}/coordination/{item_id}/candidates/{candidate_id}/walk

# Threads
GET    /api/events/{event_id}/threads
GET    /api/threads/{thread_id}
POST   /api/threads/{thread_id}/messages

# Gatekeeper + drafts
GET    /api/events/{event_id}/gatekeeper
PATCH  /api/drafts/{draft_id}
POST   /api/events/{event_id}/gatekeeper/transmit
POST   /api/drafts/{draft_id}/send
POST   /api/drafts/{draft_id}/cancel

# Live dashboard
GET    /api/events/{event_id}/live
GET    /api/events/{event_id}/stream                (text/event-stream)
POST   /api/events/{event_id}/dispatch-intercept
POST   /api/events/{event_id}/parse-inbound         (sandbox)

# Booker portal (public, token-auth)
GET    /b/{token}
GET    /b/{token}/slots
POST   /b/{token}/hold
POST   /b/{token}/confirm
POST   /b/{token}/counter
POST   /b/{token}/talk

# Inbound + delivery webhooks (no auth, signed)
POST   /webhooks/email/inbound
POST   /webhooks/email/delivery

# Observability
GET    /api/events/{event_id}/actions
GET    /api/events/{event_id}/approvals
POST   /api/approvals/{approval_id}/decide
```

Total: **49 endpoints** (the original 47 + 2 geocode), 1 SSE stream, 2 webhooks, and 4 internal engine worker loops (+ the shared `advance_waterfall` routine). All implemented.
