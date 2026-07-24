# Sourcing & Coordination Engine

## Purpose

Given an event brief, generate a **coordinated booking plan** — for the live wedding niche that means one venue + one vendor track per picked roster entry (catering, photo, florals, music, officiant, cake, beauty, stationery) + one rental fulfillment slot. For each slot, find ranked candidates, draft an initial pitch, and run outreach until the slot is filled or the couple walks away.

This subsystem is the heart of the product. See [02 ↔ 04 ↔ 05] for the read order: this doc covers outbound sourcing + ranking + initial drafts; [04](04-agent-estimate-normalization.md) covers inbound reply classification; [05](05-agent-negotiation.md) covers counter-replies.

## Inputs

- Event brief (`events.brief` JSONB): target date, region, guest-count range, budget range, vendor roster, rental needs, must-haves.
- Couple record (`couples` + `couple_preferences`).
- Negotiation mode (`couple_preferences.negotiation_mode ∈ {auto, human}`) and the free-form `couple_preferences.auto_decisions` JSONB.

## Outputs

- `coordination_items` rows — one per slot (`slot_type ∈ {venue, vendor, rental}`; a `vendor` item's `slot_key` is the vendor kind: catering, photo, florals, music, officiant, cake, beauty, stationery).
- `coordination_candidates` rows — top 4 per item (rank 1..4) with score breakdown and "why match" prose.
- `outbound_drafts` rows — initial pitch per rank-1 candidate, surfaced on the **Gatekeeper** review screen.
- `outreach_threads` rows — created at transmit time, one per active pitch.

## Coordination model

The engine treats every slot as an independent track with its own waterfall:

```
Track (coordination_item)
  ├── rank 1 candidate  ─── outbound_draft(kind=initial) ─→ outreach_thread
  ├── rank 2 candidate  ─── (queued / parallel-dispatched per outreach_mode)
  ├── rank 3 candidate
  └── rank 4 candidate
```

```mermaid
flowchart TD
    Brief["Event brief<br/>(origin + radius, vendor roster, budget)"] --> Items
    subgraph Items["coordination_items (one per track)"]
        V["venue<br/>(local · radius-gated)"]
        I["vendors × roster<br/>(local · radius-gated)"]
        R["rental<br/>(local · radius-gated)"]
    end
    V --> VW["waterfall<br/>rank 1 → 2 → 3 → 4"]
    I --> IW["waterfall per vendor kind"]
    R -. "gated_on venue lock" .-> RW["parallel queue"]
    VW -->|hold/confirmed| Release["release_gated_items →<br/>rental fires"]
```

Per-track config:
- `outreach_mode` — `sequential` (wait then escalate) or `parallel` (fire all at once).
- `wait_hours` — escalation timeout for sequential mode.
- `gated_on_item_id` — the rental track is gated on the venue thread reaching `hold` or `confirmed` (no point ordering rentals before the venue + date are secured). `GATED_SLOT_TYPES = {"rental"}` in `services/coordination/gating.py`.

## Engine functions (server-internal)

These live in `backend/services/coordination/engine.py`:

```
ensure_items_for_event(conn, event_row, artist_row)
    → upserts one coordination_item per slot: the venue anchor, one
      vendor track per picked roster entry, the always-on stationery
      track, and the rental track. (`artist_row` is the per-user profile
      row — a `couples` row for weddings.)

populate_candidates(conn, item, brief, matcher)
    → calls services/matching.match(slot_spec), inserts top-4 candidates

generate_initial_draft(conn, llm, item, candidate, couple)
    → renders the draft_email.md prompt template, INSERTs outbound_drafts row
      with kind='initial', status='drafted'

swap_primary(conn, item_id, new_candidate_id)
    → swaps rank values; refuses if current primary is status='confirmed'

advance_waterfall(conn, item_id, reason)
    → promotes rank 2 → 1 when rank-1 thread is dropped/expired/walked;
      generates new outbound_draft with kind='auto-advance' and a
      dispatch_deadline (auto mode: now()+1.5s, human mode: now()+5min)

compute_equipment_matcher(owned_gear, vendor, gear_needs, rental_costs)
    → diffs the rental/gear needs against what the vendor provides
      in-house; returns {owned[], in_house[], auto_rented[]} (used by the
      rental track)

cascade_resync(conn, event_id, new_date)
    → on date-shift acceptance, updates events.brief.target_date and
      resets every other track to planning + regenerates initial drafts
```

## Matching

The matcher lives in `backend/services/matching/`. It is **rule-based, not LLM-based**:

- Per-`slot_type` scorer in `scorers.SCORERS` dict. The wedding niche uses **venue**, **vendor** (every wedding vendor kind), and **rental**; the `musician`/`marketer` scorers are RIDER-era leftovers.
- Hard filters first (guest-count, date availability, rental/gear match, **geo**).
- Score breakdown is a generic `components{}` dict: capacity fit, price fit, amenity/genre overlap, **distance fit**.
- `diversify()` pass post-sort (greedy MMR-lite) so backups aren't trivially similar to the primary.

LLM rerank is a future option — current shape is deterministic and cheap.

### Travel-radius (geo) matching

`venue`, `vendor`, and `rental` are all **local** slots: candidates are gated by real distance from an origin.

- **Origin + radius** come from `brief.extras.origin` (`{lat, lng, label}`) + `brief.extras.radius_mi`, set on the Brief screen's map picker. When the brief has no origin, `_slot_spec_for` falls back to the couple's saved **home base** (`couples.home_lat/home_lng`).
- **Distance math** (`services/matching/geo.py`): `haversine_miles(...)` is the precise gate; `bounding_box(...)` produces a cheap lat/lng range for a SQL prefilter before scoring (no PostGIS — a btree index on `(lat, lng)` serves it, see `0006_geo`).
- **The gate** (`scorers._geo_gate`): with an origin + radius and vendor coords → reject beyond the radius, and contribute `distance_fit = 1 − min(dist/radius, 1)` (closer = higher). Otherwise fall back to a lenient **city** match (handles vendors with NULL coords and legacy briefs; tolerant of `"Brooklyn"` vs the geocoded label `"Brooklyn, NY"`).
- "Anywhere" is modeled as a very large radius so the distance check always passes while the origin is still recorded.

```mermaid
flowchart TD
    S{"slot has origin + radius<br/>AND vendor has lat/lng?"}
    S -->|yes| D["dist = haversine(origin, vendor)"]
    D --> R{"dist ≤ radius?"}
    R -->|no| X[reject]
    R -->|yes| F["pass · distance_fit = 1 − dist/radius"]
    S -->|no| C{"vendor.city ⊆ slot.city<br/>(either direction)?"}
    C -->|no| X
    C -->|yes| N["pass · distance_fit = 0.5 (neutral)"]
```

The bounding-box prefilter only runs for local slot types with an origin+radius; origin-less briefs use the plain `vendor_type` query. Coordinates ship in the seed (`scripts/seed_wedding_venues.py`), including out-of-area vendors so radius filtering is observable. Geocoding for the picker/search is a server-side adapter — see [external-integrations.md](external-integrations.md).

## Initial-pitch generation

Each draft is a single LLM call against [`backend/prompts/draft_email.md`](../backend/prompts/draft_email.md). The template receives the couple record, candidate vendor, slot spec, and any score-breakdown evidence. Output is `{ subject, body }`; both `body` and `original_body` are stored on `outbound_drafts` so the Gatekeeper screen can compute a `dirty` flag for edits.

The booker token (`/b/{token}` URL) is minted at transmit time, not draft time — so editing the draft never invalidates the link.

## Gatekeeper transmit gate

`POST /api/events/{id}/gatekeeper/transmit` is the HITL boundary. The user reviews the slate, edits anything they want, then approves the wave. The engine then:

1. Splits drafts into gated (rental) and ungated (venue + vendors).
2. Mints a booker_token per ungated thread, substitutes the URL into the body, calls `email_client.send`.
3. Leaves gated drafts in `drafted` status; releases them when the venue thread hits `hold`/`confirmed` (via `services/coordination/gating.py:release_gated_items`).
4. Schedules `escalates_at` on sequential threads.
5. Moves the event to `status='live'`.

## Implementation status — built

- `services/matching/` — rule-based scorers for the **venue, vendor, and rental** slot types, with the geo gate + `distance_fit` and `diversify()`. `services/matching/geo.py` adds haversine + bounding box. Covered by `tests/test_geo.py`.
- `coordination_items` + `coordination_candidates` — present (`0003`); `outreach_mode` / `wait_hours` / `gated_on_item_id` added in `0004`; deferrable rank constraint in `0005`; vendor geo index in `0006`.
- `services/coordination/engine.py` (`ensure_items_for_event`, `populate_candidates`, `swap_primary`, `advance_waterfall`, `compute_equipment_matcher`, `cascade_resync`, `_slot_spec_for`) + `drafts.py` + `gating.py` — built.
- `outbound_drafts` table + the Gatekeeper transmit gate (`apps/api/routes/drafts.py`) — built; transmit sets `events.status='live'`.
- Coordination API (`apps/api/routes/coordination.py`, 8 endpoints) — built, with idempotent get-or-create on `(event_id, slot_type, slot_key)`.

## Evaluation

- Track per slot type: response rate by template, time-to-first-reply, holds-honored rate.
- A/B test the `draft_email.md` template against held-out cohorts.
- Score-breakdown explanations are persisted on `coordination_candidates.why_match_text` — these can be eval'd separately against a golden set.
