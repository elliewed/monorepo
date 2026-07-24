# Core Stack

## Frontend

- **Framework**: Next.js 16 (App Router), React 19, Tailwind v4. Single web app under `web/`.
- **Shape**: an events-list landing → a 7-step planner (Brief · Venue · Vendors · Styling · Confirm · Review · Live) → a live dashboard, all under `/` as one client-driven step machine. Public booker portal at `/b/{token}`. See [10-frontend-flow.md](10-frontend-flow.md).
- **Auth**: Supabase Auth via `@supabase/ssr`; session cookies on the server, JWT on the API. `proxy.ts` (Next 16's renamed middleware) gates `/` for anonymous users.
- **Data**: a typed fetch client (`app/_lib/api.ts`) + a `useAsync` hook (`app/_lib/hooks.ts`) with a process-wide cache, a `ready` flag, and mock fallback only on error; an adapter layer (`app/_lib/adapters.ts`) maps snake_case backend shapes → the camelCase shapes screens consume.
- **Map**: Leaflet + react-leaflet (`MapPicker`, loaded `ssr:false`) with CARTO dark tiles for the location/radius picker.

## Backend API

- **Language**: Python (FastAPI). The frontend is a separate Next.js app — not a monorepo.
- **Pattern**: thin REST over async business logic. Anything multi-step, human-gated, or long-lived runs in the in-process engine workers (see [06-orchestration.md](06-orchestration.md)).
- **Auth**: Supabase JWTs validated in the API (`apps/api/auth.py`; HS256 + JWKS paths); `AUTH_DISABLED=true` dev bypass collapses every request to a sentinel user.
- **Layout**: `apps/api/routes/*.py` (13 route modules), `apps/api/dependencies.py` (factory deps), `apps/workers/engine.py` (worker loops), `core/` (pure logic + schemas + config + state machine), `services/<capability>/` (adapters + internal services).

## Data layer

| Store | Purpose |
|---|---|
| Postgres (Supabase) | All structured data: events, vendors, couples, coordination, threads, drafts, audit |
| pgvector (inside Postgres) | Reserved for semantic vendor search (embeddings adapter present) |
| Redis (Upstash) | Short-lived cache + per-provider rate-limit token buckets. **Not a queue broker.** |
| Object storage (Cloudflare R2) | Vendor documents/PDFs, avatars, press media — via presigned PUT/GET URLs |

> **Pooler caveat:** Postgres `LISTEN/NOTIFY` does **not** relay through the Supabase transaction pooler (6543). The SSE relay opens a direct connection (`DIRECT_DATABASE_URL`, 5432). See [06-orchestration.md](06-orchestration.md).

## Schema (Postgres)

Ten migrations applied (`db/migrations/0001..0010`). Migrations `0003`/`0004`/`0006` introduced the RIDER `artists` / `artist_equipment` / `band_members` / `artist_preferences` tables; **`0010` drops all of them** — the couple profile now lives in `couples` + `couple_preferences` (`0008`).

| Migration | Adds / changes |
|---|---|
| `0001_init` | `events`, `vendors`, `outreach_threads`, `agent_actions`, `approvals`, `mock_outbox`; `touch_updated_at()` trigger |
| `0002_rename_venues_to_vendors` | `venues` → `vendors` + `vendor_type` discriminator (default `'venue'`) |
| `0003_coordination` | `artists`*, `artist_equipment`*, `coordination_items`, `coordination_candidates`; `vendors.lat/lng` |
| `0004_rider_extensions` | `artist_preferences`*, `band_members`*, `outbound_drafts`, `outreach_messages`; tech-rider/avatar/socials cols on `artists`*; `outreach_mode`/`wait_hours`/`gated_on_item_id` on `coordination_items`; booker token + hold/counter/escalation cols on `outreach_threads` |
| `0005_deferrable_rank` | `(coordination_item_id, rank)` unique constraint made `DEFERRABLE INITIALLY IMMEDIATE` (lets the waterfall reorder ranks inside one transaction) |
| `0006_geo` | `artists.home_lat/home_lng/home_label/home_zip`*; `idx_vendors_geo` partial index on `(lat, lng) where listed` |
| `0007_drop_mock_outbox` | drops `mock_outbox` (mock email now in-memory) |
| `0008_couples` | `couples`, `couple_preferences` (the wedding couple profile + negotiation prefs) |
| `0009_sms_intake` | `sms_intake_sessions` / SMS-intake state for the SMS booking flow |
| `0010_drop_rider_tables` | **drops** `artists`, `artist_equipment`, `artist_preferences`, `band_members` (RIDER-only) |

\* Tables/columns marked with an asterisk were dropped by `0010`.

```mermaid
erDiagram
    users ||--|| couples : "user_id (unique)"
    users ||--o{ events : owns
    couples ||--|| couple_preferences : has
    events ||--o{ coordination_items : "1 per track"
    events ||--o{ outreach_threads : has
    events ||--o{ outbound_drafts : has
    events ||--o{ agent_actions : audits
    events ||--o{ approvals : "HITL gates"
    coordination_items ||--o{ coordination_candidates : "rank 1..4"
    coordination_candidates }o--|| vendors : ranks
    outreach_threads }o--|| vendors : pitches
    outreach_threads ||--o{ outreach_messages : "in/out"
    outbound_drafts }o--|| outreach_threads : "for"

    events {
        uuid id PK
        uuid user_id FK
        text name
        text status
        jsonb brief "region, target_date, extras.origin, extras.radius_mi, vendor_roster"
    }
    vendors {
        uuid id PK
        text vendor_type "venue|catering|photo|florals|music|officiant|cake|beauty|stationery|rental"
        text city
        float lat
        float lng
        jsonb attributes
        bool listed
    }
    couples {
        uuid id PK
        uuid user_id "unique"
        float home_lat
        float home_lng
        text home_label
    }
    couple_preferences {
        uuid couple_id PK_FK
        text negotiation_mode "auto|human"
        jsonb auto_decisions
    }
    coordination_items {
        uuid id PK
        text slot_type
        text slot_key
        jsonb slot_spec "origin_lat/lng, radius_mi, city, fee_max"
        text outreach_mode "sequential|parallel"
        int wait_hours
        uuid gated_on_item_id FK
    }
    coordination_candidates {
        uuid id PK
        int rank "1..4"
        float score
        jsonb breakdown "distance_fit, price_fit, …"
        text status
    }
    outreach_threads {
        uuid id PK
        text status
        text booker_token
        timestamptz hold_until
        timestamptz escalates_at
        jsonb counter_payload
    }
    outbound_drafts {
        uuid id PK
        text kind "initial|auto-advance|counter-reply"
        text status "drafted|sent|cancelled"
        timestamptz dispatch_deadline
    }
```

## Provider adapters (13)

Every external capability is a `services/<capability>/` module: **Protocol + mock + real**. `MODE=mock` (or a per-cap override like `LLM_MODE`, `GEOCODING_MODE`) selects the implementation via `core/config.py:resolve_mode()`.

```
llm · email · email_inbound · embeddings · storage · matching ·
calendar · payments · esign · flights · hotels · doc_parse · geocoding
```

`geocoding` (newest) resolves a zip/place → `GeoPoint` and reverse-geocodes a point → label: mock (offline built-in table) or real (OSM Nominatim). It powers the map picker and back-fills the radius-matching origin. Internal (non-provider) service modules: `coordination`, `inbound`, `live`, `booker`.

## Deployment

- v0: single FastAPI container; the engine worker loops run in the same process as asyncio tasks spawned in `lifespan` (single-leader via a Postgres advisory lock). See [06-orchestration.md](06-orchestration.md).
- Postgres on Supabase (pooler 6543 for queries; direct 5432 for SSE NOTIFY); Redis on Upstash.
- Object storage: Cloudflare R2 (egress-free) via presigned URLs.
- Web on Vercel. See [07-compute-infrastructure.md](07-compute-infrastructure.md) for full topology and per-tier sizing.

## What goes where

- **Pure logic** (scoring candidates with `services/matching/`, haversine geo math in `services/matching/geo.py`, building briefs, equipment matchers) → `backend/core/` + `backend/services/<capability>/`.
- **Async, time-driven, human-gated** → engine worker loops in `backend/apps/workers/engine.py`.
- **External provider calls** → adapter modules under `backend/services/<capability>/` (Protocol + mock + real). See [external-integrations.md](external-integrations.md).
