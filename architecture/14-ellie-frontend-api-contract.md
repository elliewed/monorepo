# 14 — Ellie wedding front end: the API contract

This doc enumerates **every backend API the re-themed Ellie front end calls**, what each screen
needs it for, the request/response shapes, and the wedding-niche specifics. It is the companion to
[08-api-contract.md](08-api-contract.md) (the original RIDER surface) and reflects the front end as it
actually ships in `web/` after the warm-editorial re-theme.

> **Status today:** the front end is **fully functional in mock mode**. Every hook in
> `web/app/_lib/hooks.ts` calls the matching endpoint via `web/app/_lib/api.ts`; on any failure
> (endpoint missing / network down) it falls back to the wedding sample data in
> `web/app/_data/mock.ts`. So the UI runs end-to-end with **zero backend**. Shipping an endpoint
> below makes that surface real with **no screen-code change** — the adapter layer
> (`web/app/_lib/adapters.ts`) maps the backend's snake_case/cents shapes into the rich display
> shapes the screens consume. Set `NEXT_PUBLIC_ELLIE_NO_FALLBACK=1` to disable fallbacks and surface
> real wiring errors during integration.
>
> **Backend status (updated):** the three former gaps are now **implemented** — `GET/PUT
> /api/couples/me/preferences`, `PUT /api/couples/me/negotiation-mode`, and `GET /api/catalogs/vendors`
> all exist, and the **`vendor` slot_type is live** (per-vendor coordination items keyed
> `(event_id, "vendor", <kind>)`, matched by `vendor_type = slot_key`, scored by `score_vendor`, with
> wedding vendors seeded). The "recommended"/"missing" notes below predate that and are kept for
> context; the slot model in §0 is now the implemented one. RIDER has been removed from the backend.

---

## 0. Conventions

| Concern | Contract |
|---|---|
| **Base URL** | `NEXT_PUBLIC_API_BASE_URL` (default `http://localhost:8000`). |
| **Auth (app)** | Supabase JWT as `Authorization: Bearer <token>`, injected by `web/lib/api.ts` → `apiFetch`. Every `/api/**` route is couple-scoped to the JWT subject. |
| **Auth (booker portal)** | **No JWT.** `/b/{token}` routes authenticate by the opaque `token` only (a per-thread capability link emailed to a venue/vendor). |
| **Money** | Always integer **cents** on the wire (`budget_cents`, `fee_min_cents`, …). The UI formats. |
| **Dates** | ISO-8601 strings. `target_date`, `wedding_date`, `hold_until`, `expires_at`, `dispatch_deadline`. |
| **Errors** | Non-2xx → body is surfaced as the thrown `Error.message`. Return `{ "detail": "..." }` or plain text. |
| **Status taxonomy** | Candidate/thread status the UI understands: `drafted · sent · hold · counter · talk · confirmed · pass`. The adapter (`adaptStatus`) also accepts backend-native `pending · reaching_out · awaiting · interested · needs_info · estimate_received · confirmed · closed · declined · dropped`. |
| **Audit** | Per project convention every mutating endpoint writes an `agent_actions` row in the same txn (with `latency_ms` + `llm_trace_id` for LLM calls). Not visible to the FE but required. |

### The slot-type model (wedding niche)

The front end coordinates these **vendor tracks** (`web/app/_screens/CoordinationScreen.tsx` `Kind`):

```
venue · catering · photo · florals · music · officiant · cake · beauty · rental · stationery
```

The backend uses `slot_type ∈ {venue, vendor, rental}` — the `vendor` slot_type is **implemented** (no
longer a stop-gap). Each track is keyed `(event_id, slot_type, slot_key)`:

| FE kind | `slot_type` | `slot_key` |
|---|---|---|
| `venue` | `venue` | `main_venue` |
| `catering`/`photo`/`florals`/`music`/`officiant`/`cake`/`beauty`/`stationery` | `vendor` | the kind |
| `hotel` (guest room block — opt-in, **venue-gated** like rentals; fee bands are the *nightly rate*) | `vendor` | `hotel` |
| `rental` | `rental` | `rental` |

The matcher filters candidate `Vendor` rows by `vendor_type = slot_key`, and `score_vendor` ranks them.
The `Vendor.vendor_type` discriminator (`venue|catering|photo|…`) is the filter axis. (The niche-neutral
`musician`/`marketer` scorers from the RIDER era still exist in `scorers.SCORERS` but are unused by the
wedding niche.)

### The brief payload (what intake POSTs)

`IntakeScreen` → `POST /api/events` (or `PATCH`) with:

```jsonc
{
  "name": "Maya & Daniel — Whistler Wedding",
  "brief": {
    "region": "Whistler, BC",
    "target_date": "2026-09-19T12:00:00.000Z",
    "attendee_count": 80,
    "budget_cents": 4800000,
    "notes": "…",
    "availability": "Tuesday and Thursday evenings, and weekends after 10am",   // NEW
    "must_have": [],
    "extras": {
      "origin": { "lat": 50.11, "lng": -122.95, "label": "Whistler, BC" },
      "radius_mi": 40,
      "guest_bucket": "50 – 100",
      "budget_min_cents": 4000000,
      "budget_max_cents": 4800000,
      "preferred_amenities": ["Riverside ceremony", "No hotel ballrooms"],
      "vendor_roster": ["catering", "photo", "florals", "music", "officiant"]   // NEW
    }
  }
}
```

`extras.vendor_roster` is the wedding addition: the list of vendor kinds Ellie should open coordination
threads for. The sourcing/orchestration layer should create one coordination item per roster entry on
`initialize-engine`.

`availability` is free text, in the couple's own words, and is **not** a scheduling primitive — there is
no slot model and no calendar behind it. `services/coordination/drafts.py` states it in the first pitch to
each vendor so a vendor who wants to talk can name a workable time in their *first* reply (which lands in
the booker portal's "Let's talk" panel). Left blank, outreach never raises scheduling at all — deliberately,
because asking a vendor to propose blind is the round-trip this field exists to remove. Like `flow_state`
and `skipped_tracks` it sits top-level rather than under `extras` (the brief PATCH is a shallow `||` merge),
and it is absent from `_SPEC_INPUTS`, so editing it re-derives no track's matching spec.

---

## 1. Couple profile — `/api/couples/*`

Powers: the top-nav identity, the Profile slide-over, intake pre-fill, the locked/`sent` gating.

| Method | Path | When the FE calls it | Notes |
|---|---|---|---|
| `GET` | `/api/couples/me` | `useCouple()` on every app load (gates the whole app until it resolves). | 404 on first sign-in → FE auto-bootstraps (below). |
| `POST` | `/api/couples/me` | Bootstrap on first sign-in. | Body: `{ partner_one_name, partner_two_name?, wedding_date?, guest_count?, budget_cents?, region?, home_lat?, home_lng?, home_label? }`. |
| `PATCH` | `/api/couples/me` | `syncCouple()` on intake continue; Profile edits. | Partial of the same fields. |

**Response (`RawCouple`)** — see `web/app/_lib/adapters.ts`:

```jsonc
{ "id","user_id","partner_one_name","partner_two_name","wedding_date","region",
  "guest_count","budget_cents","home_lat","home_lng","home_label","avatar_initial",
  "deposit_status":"none|requested|approved|accepted|declined",
  "planner_unlocked": false,
  "estimates_cleared_at": null,
  "preferences": { "couple_id","negotiation_mode":"human","auto_decisions":{} } }
```

The couple's `preferences.negotiation_mode` seeds the global Full-auto / Human-confirm toggle.

**`estimates_cleared_at`** (migration 0056) — timestamp or null; null means the Estimates step renders its sealed teaser. Only an admin sets it — directly (`POST /api/admin/couples/{id}/estimates`) or as a side effect of approving the quote from the console (`POST /api/admin/couples/{id}/decide`, decision `approve`, which renders the full estimate on the pricing screen); the couple has no route that opens it. The console reads what the seal is holding back via `GET /api/admin/couples/{id}/estimates` — the couple's events with the same raw `CoordinationItem[]` payload the coordination list returns, which the drawer runs through the same `derive.ts` rollup, so the reviewer vouches for the couple's own arithmetic. `adaptCouple` maps it to the boolean `estimatesCleared` and **fails closed** when the field is absent, so an older backend seals rather than leaks. It replaced `deposit_status !== "none"`, which the couple set themselves by booking a consultation — see PRICING.md §7.1 for why booking a call is not a review.

---

## 2. Events — `/api/events/*`

Powers: the events landing list, the Brief (create/edit), resume, the `sent` lock, engine kickoff.

| Method | Path | When | Notes |
|---|---|---|---|
| `GET` | `/api/events` | `useEvents()` — the landing list. | Returns `BackendEvent[]`. |
| `GET` | `/api/events/{id}` | `getEvent()` — pre-fill the Brief when editing. | |
| `POST` | `/api/events` | Brief "Continue" (new). | Body `{ name, brief }`. Returns the created event (with real `id`). **Strict** — the FE does not fabricate an id; downstream per-event calls depend on it. **409 `active_event_exists: … (event_id=<uuid>)`** when the couple already has an active wedding (see below). |
| `PATCH` | `/api/events/{id}` | Brief "Continue"/"Save & exit" when editing. | Partial `{ name?, brief?, status? }`. |
| `DELETE` | `/api/events/{id}` | (available, not yet wired to UI) | |
| `POST` | `/api/events/{id}/initialize-engine` | (available) seeds coordination items + ranked candidates from the brief. | Returns `{ event_id, gatekeeper_drafts_url, status }`. Should honor `extras.vendor_roster`. |

```jsonc
// BackendEvent
{ "id","name","status","brief":{…},"created_at","updated_at" }
```

`status` drives the `sent` lock: any of `negotiating · live · contracted · completed · cancelled`
means outreach already went out → the wizard opens straight to the locked **Live** board.

**One active wedding per couple.** A couple may hold at most one event whose status is not
`completed`/`cancelled`. `POST /api/events` 409s with `active_event_exists` while one is in flight;
a new POST succeeds only once every prior event is terminal. Enforced by `create_event`'s pre-check
plus the partial unique index `uq_events_one_active_per_user` (migration 0032), so a race loses at
the database rather than slipping through. The 409 detail carries the existing event's id: the FE
matches it with `isActiveEventError()` / `activeEventIdFromError()` (`web/app/_lib/hooks.ts`), and
`EventsListScreen` swaps its "Plan a wedding" CTA for "Continue planning" whenever the list holds an
active event — presentation only; the 409 is the gate.

---

## 3. Coordination items + candidates — `/api/events/{id}/coordination/*`

Powers: the **Venue**, **Vendors**, and **Styling** steps (1st-choice + 3 backups, swap, accept/walk,
mode/timer, the venue inclusions matcher).

| Method | Path | When | Notes |
|---|---|---|---|
| `GET` | `/api/events/{id}/coordination` | `useCoordinationList()` — the Confirm cost table totals real picks. | Returns `RawCoordinationItem[]`. |
| `GET` | `/api/events/{id}/coordination/{itemId}` | (available) | |
| `POST` | `/api/events/{id}/coordination` | `useCoordinationItem()` get-or-create per track. | Body `{ slot_type, slot_key, slot_spec }`. **Idempotent on `(event_id, slot_type, slot_key)`** and must populate ranked candidates on first create. |
| `PATCH` | `/api/events/{id}/coordination/{itemId}` | Mode toggle (sequential/parallel) + the exclusive-window hours stepper. | `{ outreach_mode?, wait_hours? }`. |
| `POST` | `…/coordination/{itemId}/swap` | "Make 1st" on a backup card. | `{ candidate_id }`. |
| `POST` | `…/coordination/{itemId}/candidates/{candidateId}/accept` | Primary "Confirm" / counter "Accept". | `{ resync_target_date? }`. |
| `POST` | `…/coordination/{itemId}/candidates/{candidateId}/walk` | Primary "Walk away" / "Pass". | |
| `POST` | `…/coordination/{itemId}/vendors` | "Add your own" — a vendor the couple already knows, on any track. | `{ name, contact_email, vendor_type, city?, fee_min_cents?, fee_max_cents?, mode }`. See below. |
| `DELETE` | `…/coordination/{itemId}` | (available) | |

**`RawCoordinationItem`** (the per-track payload):

```jsonc
{
  "id","event_id",
  "slot_type":"venue|vendor|rental",
  "slot_key":"main_venue|catering|…",
  "status":"planning|reaching_out|filled|failed",
  "outreach_mode":"sequential|parallel",
  "wait_hours":48,
  "filled_candidate_id":null,
  "candidates":[{
    "id","coordination_item_id","vendor_id","rank","score",
    "breakdown":{ "total":0.0, "components":{ "fit":0.9, … } },
    "why_match_text":"…",            // → Ellie's note
    "status":"pending|…",
    "outreach_thread_id":null,
    "vendor": { /* RawVendor, below */ }
  }],
  "equipment_matcher": {             // venue items only — the "What's included" matcher
    "owned":["Sound system (ceremony)"],
    "in_house":["In-house catering kitchen","Covered rain pavilion"],
    "auto_rented":[{ "item":"Tables & chairs (80)","cost_cents":160000 }]
  }
}
```

**`RawVendor`** — niche-neutral, niche fields in `attributes`:

```jsonc
{ "id","name","vendor_type":"venue|catering|photo|…","city","country","capacity",
  "amenities":["Riverside ceremony"], "description":"…",  // description → Ellie's note
  "attributes":{ "neighborhood":"Cheakamus Valley · 25 min S","image":"https://…",
                 "negotiated":"$35,400","payout":"25% deposit","booker_name":"Tarryn Vance",
                 "credits":["Farm-to-table"],"delivery":"Sep 18, 9am","items":[…] },
  "fee_min_cents","fee_max_cents","lat","lng","listed" }
```

The FE's `evidence` strings come from the scorer breakdown + `why_match_text`
(`adapters.ts` `evidenceFrom`). The **inclusions matcher** + **auto-rental subtotal** on the venue card
read `equipment_matcher`. The contract for the wedding venue card maps cleanly onto the existing RIDER
"equipment matcher" — only the copy differs (owned → "You have", in_house → "Venue covers",
auto_rented → "Auto-rent +$cost").

#### Add your own vendor — `POST …/coordination/{itemId}/vendors`

The "Add your own" affordance on **every** track (venue / any vendor kind / rentals). Lets a couple
bring a vendor they already know into a track. Request body:

```jsonc
{ "name":"Aunt Rosa's Kitchen", "contact_email":"rosa@example.com",
  "vendor_type":"catering",        // == the track's slot_key (or slot_type for venue/rental)
  "city":"Whistler", "fee_min_cents":800000, "fee_max_cents":1200000,
  "mode":"contact" }               // "contact" | "booked"
```

- The vendor lands as a `vendors` row with `source='couple'`, `user_id` set, and **`listed=false`** —
  it is **private to this couple**: never returned to any matcher pool (its own event's or anyone
  else's). It surfaces only as the candidate inserted here, inside an event the couple owns.
- It is pinned at **rank 1** (shifting existing candidates down). If the item already holds 4
  candidates, the lowest-ranked non-confirmed candidate is `status='dropped'` so ranks stay 1..4.
- `mode="contact"` → inserts a rank-1 **`pending`** candidate; Ellie's normal outreach → gatekeeper →
  live pipeline runs on it alongside sourced picks.
- `mode="booked"` → inserts a rank-1 **`confirmed`** candidate, sets the item `status='filled'` +
  `filled_candidate_id`; no outreach, no thread.
- Writes a `user.add_couple_vendor` `agent_actions` row. Returns the refreshed `RawCoordinationItem`
  (the new vendor already at rank 1). `contact_email` is stored in the vendor's `attributes` bag.

---

## 4. Gatekeeper + drafts — `/api/events/{id}/gatekeeper`, `/api/drafts/*`

Powers: the **Review** step (read/rewrite every outbound pitch before transmit) and the **Confirm**
step's drafts/replies tabs.

| Method | Path | When | Notes |
|---|---|---|---|
| `GET` | `/api/events/{id}/gatekeeper` | `useGatekeeper()` (Review) + `useOutboundDrafts()` (Confirm drafts tab). | Returns `RawGatekeeper` (drafts + summary). |
| `POST` | `/api/events/{id}/gatekeeper/transmit` | "Approve all & send the first wave". | Returns `{ event_id, status:"live", dispatched_count, gated_count, dashboard_url }`. Sends sequential 1st-choices now; parks parallel tracks gated on venue lock. |
| `PATCH` | `/api/drafts/{id}` | Edit a single draft body. | `{ body }`. |
| `POST` | `/api/drafts/{id}/send` | "Send as-is" / "Save & send". | Returns `{ draft, message_id }`. |
| `POST` | `/api/drafts/{id}/cancel` | (available) pull a thread before a yes. | |

```jsonc
// RawGatekeeper
{ "drafts":[{
    "id","event_id","outreach_thread_id","coordination_item_id",
    "to_address","to_label","subject","body","original_body",
    "kind":"initial|auto-advance|counter-reply",
    "status":"drafted|sent|cancelled",
    "dispatch_deadline","sent_at","dirty" }],
  "summary":{ "drafts_queued","sequential_count","parallel_count","edits_made","mode" } }
```

The FE groups drafts by sequential (per-track waterfall, backups reserved with a 48h delay) vs.
parallel (rentals + stationery, fired the moment the venue hits hold/confirmed). Backend should tag /
order accordingly; the FE derives parallel from draft ids `d-rentals` / `d-stationery` in the mock,
but should prefer an explicit field (`coordination_item.outreach_mode`).

---

## 5. Live dashboard + realtime — `/api/events/{id}/live`, `/stream`

Powers: the **Live** board (per-track state, hold countdowns, counters, counters, the booker dock,
inbound-reply simulator, auto-routing log, mode indicator, ticker).

| Method | Path | When | Notes |
|---|---|---|---|
| `GET` | `/api/events/{id}/live` | `useLiveSnapshot()` on Live mount. | Returns `RawLiveSnapshot` — the whole board in one shot. |
| `GET (SSE)` | `/api/events/{id}/stream` | `web/app/_lib/sse.ts` `EventSource` for live updates. | See below. |
| `POST` | `/api/events/{id}/dispatch-intercept` | (Human-confirm) send the pending suggested reply. | `{ draft_id }` → `{ draft, message_id }`. |
| `POST` | `/api/events/{id}/parse-inbound` | the inbound-reply simulator / real inbound classification. | `{ preset?:"shift"|"hold"|"pass", text, target_thread_id? }` → `{ classified_intent, applied, side_effects }`. |

```jsonc
// RawLiveSnapshot
{ "event":{ "id","name","status","brief":{…} },
  "target_date":"Sat Sep 19, 2026",
  "negotiation_mode":"human",
  "tracks":[{
    "coordination_item_id","slot_type","slot_key","title","icon",
    "outreach_mode","wait_hours","gated":false,
    "primary":{ "candidate_id","vendor":{…RawVendor},"status",
                "evidence":[…],"hold_until":null,
                "counter":{ "fee_cents","door_split","date","notes" }|null },
    "backups":[{ "candidate_id","vendor","status","fires_in_hours","dropped" }] }],
  "pending_draft": null | {…RawDraft},   // Human-confirm: the suggested reply awaiting you
  "auto_log":[{ "t","line" }],           // Full-auto: Ellie's routing decisions
  "counts":{ "in_flight","confirmed","pass","total" },
  "elapsed_seconds":0 }
```

### SSE event stream

`/api/events/{id}/stream` is the per-event channel (Postgres `LISTEN/NOTIFY` per
[external-integrations](external-integrations.md); note the pooler can't relay NOTIFY — use a direct
connection or local Postgres for the stream). The FE re-fetches the snapshot or applies deltas on each
event. Minimum event types the Live board reacts to (the real wire names, per `web/app/_lib/sse.ts` `SseEvent` and
`services/live/notify.py`):

```
status            { thread_id, item_id, candidate_id, new_status }   // thread status change
counter           { thread_id, candidate_id, counter:{…} }           // inbound counter
hold              { thread_id, candidate_id, hold_until }            // hold placed
hold_expired      { thread_id, candidate_id }                        // hold timer elapsed
waterfall_advance { item_id, new_primary_candidate_id, reason }      // backup promoted
unlock            { item_id }                                        // gated track released
pending_draft     { …draft }                                         // Human-confirm reply to review
auto_dispatch     { draft_id, to_label }                             // Full-auto sent a draft
auto_log          { t, line }                                        // Full-auto routing line
resync            { new_target_date }                                // date-shift cascade
mode_changed      { mode }                                           // auto ↔ human toggle
```

(Plus a periodic `ping` keepalive event so the EventSource doesn't idle out.)

---

## 6. Outreach threads — `/api/events/{id}/threads`, `/api/threads/*`

Powers: the Confirm **Replies** tab (inbound messages) and any thread drill-down.

| Method | Path | When | Notes |
|---|---|---|---|
| `GET` | `/api/events/{id}/threads` | `useThreads()` + `useInboundReplies()`. | Returns `OutreachThreadApi[]`; the FE filters inbound messages into reply cards. |
| `GET` | `/api/threads/{threadId}` | (available) single thread. | |
| `POST` | `/api/threads/{threadId}/messages` | (available) human reply into a thread. | `{ subject?, body }`. |

```jsonc
// OutreachThreadApi
{ "id","event_id","vendor_id","status","hold_until","counter_payload",
  "counter_is_date_shift","escalates_at",
  "messages":[{ "id","outreach_thread_id","direction":"outbound|inbound",
                "channel":"email|booker_portal|sandbox","status_signal","subject","body","created_at" }] }
```

**No `booker_token` on this payload.** It used to carry `booker_token` / `booker_token_expires_at`; both were removed. That token is the *vendor's* credential for `/b/{token}`, where `POST /confirm` books the slot and mails "you've been chosen" to a real vendor — serving it to the couple handed them the ability to forge their own vendor's confirmation. Nothing in `web/` ever read it. Do not add it back.

`channel: "sandbox"` (migration 0055) marks a reply replayed through the dev-only `POST /api/events/{id}/parse-inbound`. It is recorded but never attests anything: `status_source` stays `'engine'`, so it releases no contacts and moves no money.

`status_signal: "unverified_sender"` marks an inbound email whose `From` did not bind to the thread's vendor. The message is stored so it appears in the timeline, but no state was applied.

---

## 7. Booker portal (public) — `/b/{token}/*`

Powers: the public **booker's-eye** page at `web/app/b/[token]/page.tsx` (a venue/vendor responding to
Ellie's inquiry without an account). Token-auth, **no Supabase JWT**.

| Method | Path | When | Notes |
|---|---|---|---|
| `GET` | `/b/{token}` | page load. | Returns `RawOfferPage` (wedding-native, below). |
| `GET` | `/b/{token}/slots` | "Let's talk" availability. | `{ slots:[{ start, end, confidence }] }`. |
| `POST` | `/b/{token}/hold` | "Hold the date". | `{ until }` → `{ hold_until }`. |
| `POST` | `/b/{token}/confirm` | "Confirm as-is". | → `{ thread_id, status:"confirmed" }`. |
| `POST` | `/b/{token}/counter` | "Counter". | `{ all_in_cents, deposit, date?, notes? }` → `{ thread_id, is_date_shift }`. On **hotel** threads: `{ room_block:{ nightly_rate_cents?, room_type?, block_rooms?, block_kind?, attrition_pct?, cutoff_date?, comp_policy?, booking_url?, booking_code?, perks? }, notes? }`. |
| `POST` | `/b/{token}/talk` | book a call. | `{ slot }` → `{ thread_id, calendar_event_id }`. |

**Hotel threads** (spec 2026-07-16): `RawOfferPage` gains top-level `slot:{ slot_type, slot_key }`, and for
`slot_key:"hotel"` the `ask` carries `room_block:{ check_in, check_out, est_rooms, budget_per_night_cents,
block_kind }` instead of the venue-shaped deposit/ceremony/rain-plan/catering fields. Accepted room-block
counters land on `counter_payload.room_block` and flow to the couple's track card.

The offer is now **wedding-native** (a vendor receiving the couple's inquiry — no `artist`/`draw_history`/
`set_length_min`/`door_split`):

```jsonc
// RawOfferPage  (web/app/_lib/adapters.ts)
{
  "vendor": { /* RawVendor — the venue/vendor being asked */ },
  "couple": { "names":"Maya & Daniel","partner_one":"Maya","partner_two":"Daniel",
              "from_city":"Seattle","region":"Whistler, BC","vibe":["Relaxed","Alpine","Golden-hour"],
              "avatar_initial":"M","notes":"…the couple's note…","links":{ "website":"…" } },
  "comparable_events": [{ "date":"Sep 19, 2026","space":"Cheakamus Grove","capacity":90,"booked":80,"pct":89 }],
  "relationship": { "prior_events":0,"holds_honored":0,"holds_cancelled":0,
                    "owed_to_couple":[],"owed_to_vendor":[],"response_hrs":null,"contact_name":"Tarryn Vance" },
  "ask": { "date":"Sat Sep 19, 2026","guest_count":80,"all_in_cents":3540000,"deposit":"25% deposit",
           "ceremony_time":"6:30 PM","rain_plan":"Covered pavilion","catering":"In-house",
           "notes":null,"expires_at":"…iso…" }
}
```

> This surface is secondary — the in-app **VenuePreview** (driven by `/api/events/.../coordination`) is
> the primary "booker's view". Both consumers now read the wedding shape; `useBookerOffer` adapts it
> for the in-app preview and `b/[token]/page.tsx` reads `RawOfferPage` directly.

### Guest stay page (public) — `/api/public/stay/{token}` + mint

Powers the shareable "Where to stay" page at `web/app/stay/[token]/page.tsx` (spec 2026-07-16 §5,
migration 0033 `events.stay_token`). Invitation-level data only — first names, date, region, confirmed
hotel blocks; never contact keys or budgets.

| Method | Path | When | Notes |
|---|---|---|---|
| `POST` | `/api/events/{id}/stay-token` | couple clicks "Share with your guests". | Couple-authed, idempotent mint → `{ stay_token }`. Share URL: `{origin}/stay/{stay_token}`. |
| `GET` | `/api/public/stay/{token}` | guest opens the link. | **No auth.** 404 on unknown token. → `{ couple:{ partner_one, partner_two }, wedding_date, region, blocks:[{ hotel, city, website, image_url, nightly_rate_cents, room_type, block_rooms, block_kind, cutoff_date, booking_url, booking_code, perks }] }`. |

---

## 8. Preferences + negotiation mode — `/api/couples/me/*`

Powers: the Profile → Preferences + Automation tabs, and the global Full-auto / Human-confirm toggle on
the Live board.

| Method | Path | When | Notes |
|---|---|---|---|
| `GET` | `/api/couples/me/preferences` | `usePreferences()` / `usePreferencesRaw()`. | Returns `CouplePreferences`. Auto-creates a default row on first GET. |
| `PUT` | `/api/couples/me/preferences` | save the Preferences form. | Partial; `auto_decisions` is merge-patched. |
| `PUT` | `/api/couples/me/negotiation-mode` | flip Full-auto ↔ Human-confirm. | `{ mode:"auto"|"human" }`. |

```jsonc
// CouplePreferences — the whole shape today
{ "couple_id", "negotiation_mode":"human"|"auto", "auto_decisions":{}, "updated_at" }
```

> **Implemented** at the couple-scoped paths above (the RIDER `/api/artists/me/...` paths are gone).
> Note `couple_preferences` carries **only** `negotiation_mode` + `auto_decisions` today — the numeric
> "tier-2" knobs (fee floor, guest-count min, travel radius, blackout dates) the Preferences form
> implies are **not yet persisted**; add columns + extend `CouplePreferences` before wiring them. See
> [05-agent-negotiation.md](05-agent-negotiation.md).

---

## 9. Catalogs + geocode + coverage — `/api/catalogs/*`, `/api/geocode*`, `/api/coverage*`

| Method | Path | When | Notes |
|---|---|---|---|
| `GET` | `/api/catalogs/coaching` | `useCoaching()` — Confirm screen "Ellie's coaching". | `{ tips:[string] }`. |
| `GET` | `/api/catalogs/vendors` | the Brief roster picker. | **Implemented** — returns `VendorCatalogItem[]` (`{ id, label, sub, icon, track }`), mirroring the FE `VENDOR_CATALOG`. |
| `GET` | `/api/geocode?q=` | MapPicker zip/place search. | → `GeoPoint`. |
| `GET` | `/api/geocode/reverse?lat=&lng=` | MapPicker click → label. | → `{ label }`. |
| `GET` | `/api/coverage?lat=&lng=&radius_mi=` | MapPicker, on every pin/radius change (debounced 400 ms). | → `{ available, count, nearest }`; `nearest` = `{ slug, name, region, lat, lng, distance_mi, inside }` or `null`. |
| `GET` | `/api/coverage/markets` | MapPicker, once per mount — the shaded map blobs. | → `{ markets: [{ slug, name, region, lat, lng, radius_mi, vendor_count }] }`. |

The RIDER `/api/catalogs/instruments` endpoint no longer exists; the wedding roster is server-driven via
`/api/catalogs/vendors`.

### Coverage: the claim vs. the measurement

Two questions that must not be conflated:

- **Where we *say* we plan weddings** — the curated `markets` table (migration 0041). A business claim,
  deliberately not `select distinct city from vendors` (scraped city text has a long junk tail). A
  market's `radius_mi` is its advertised reach, which the frontend draws as a blob.
- **Whether a *specific point* is servable** — a live count of listed vendors within the couple's own
  travel radius: bounding-box prefilter plus a haversine trim (`services/matching/geo.py`).

A market's `radius_mi` and a couple's travel radius are unrelated numbers, so the two answers can
legitimately disagree — a pin inside a shaded blob can still reach no vendor at a tight radius.
`nearest.inside` is the reconciliation: **true** means the point is inside an advertised market and the
couple's radius is what's too tight (the UI offers "widen your radius"); **false** means they're outside
the footprint and are offered the nearest market to move to. `nearest` is `null` only when no markets are
seeded. The backend prefers a *containing* market over a merely *closer* one when choosing `nearest`.

**Bounds.** `lat`/`lng` are validated to ±90/±180 (422 outside). `radius_mi` must be `> 0`, and above
`MAX_COVERAGE_RADIUS_MI` (300) it is **clamped, not rejected** — the FE's "Anywhere" preset sends a
100,000-mi sentinel, so a 422 there would break the one option meaning "I'm flexible".

**The coverage gate is advisory and enforced client-side only.** `PATCH /api/couples/me` and event
create/patch do not re-check coverage, so an uncovered location can still be persisted via a direct API
call. The gate exists to stop a couple walking into an empty Vendors step — it is UX, not an invariant.
Don't write server-side logic that assumes a stored location is covered.

---

## 10. Uploads — `/api/uploads/*` (presigned R2)

Used by the rider/avatar file flow (legacy RIDER; not on the wedding critical path, but the plumbing
stays for couple avatars / inspo uploads).

| Method | Path | Notes |
|---|---|---|
| `POST` | `/api/uploads/sign` | `{ kind, filename, content_type, size_bytes }` → `{ upload_url, key, expires_at, max_size_bytes }`. FE then `PUT`s the bytes straight to the presigned URL. |
| `GET` | `/api/uploads/{key}/url` | resolve a stored key → a temporary GET url. |

---

## 11. Webhooks + engine workers (server-only — not called by the FE, but required for it to be real)

The FE's Live board only animates if the async engine actually runs. From
[06-orchestration.md](06-orchestration.md):

| Surface | Purpose |
|---|---|
| **Resend (outbound email)** | Sends the gatekeeper-approved pitches. |
| **Email inbound webhook** | `POST /webhooks/email/inbound` — parses vendor email replies (Postmark) → classifies intent → updates the thread → emits the matching SSE event (`status` / `counter` / `pending_draft`). |
| **Email delivery webhook** | `POST /webhooks/email/delivery` — Resend/Svix delivery + bounce callbacks. |
| **SMS inbound webhook** | `POST /webhooks/sms/inbound` — Twilio inbound SMS → advances the conversational booking-intake state machine → finalizes into an event + engine kickoff. |
| **Stripe / e-sign webhooks** | *Deferred* — payments + e-signature are not wired in the live wedding niche. |
| **Engine workers** (in-process asyncio, Postgres advisory-lock leader — 5 loops) | `tick_hold_expiries` (hold timer → advance), `tick_sequential_escalations` (exclusive window → advance), `auto_dispatch_drafts` (intercept window → send), `release_gated_sweep` (venue lock → release rental), `tick_intake_nudges` (re-prompt stalled SMS intakes). These drive the timers/counters the FE renders. |

### Audit + approvals (read surfaces the FE can poll)

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/events/{id}/actions` | The `agent_actions` audit log for an event (every mutation, with latency + LLM trace id). |
| `GET` | `/api/events/{id}/approvals` | Open HITL approval gates (e.g. cost-cap-exceeded). |
| `POST` | `/api/approvals/{id}/decide` | Resolve an approval gate (`{ decision }`). |

---

## 12. Build order (what unblocks which screen)

1. **`/api/couples/me` (GET/POST/PATCH)** → unlocks the whole app (it gates on `useCouple`), the top nav, Profile.
2. **`/api/events` (GET/POST/PATCH)** → the landing list + the Brief create/edit + `sent` lock.
3. **`/api/events/{id}/coordination` (POST get-or-create, GET list, PATCH, swap/accept/walk)** + the **`vendor` slot_type** + ranked candidates from the brief → the Venue / Vendors / Styling steps and the venue inclusions matcher.
4. **`/api/events/{id}/gatekeeper` (GET) + `/transmit` + `/api/drafts/{id}` (PATCH/send)** → Confirm + Review.
5. **`/api/events/{id}/live` (GET) + `/stream` (SSE)** + the **engine workers** + **Postmark inbound** → the Live board comes alive.
6. **`/api/couples/me/preferences` + `/negotiation-mode`** → Profile automation + the global mode toggle.
7. **`/b/{token}/*`** → the public booker portal (secondary).
8. **`/api/catalogs/vendors`, `/api/catalogs/coaching`, `/api/geocode*`, `/api/uploads/*`** → roster source, coaching copy, map search, uploads.

Until each lands, the matching screen runs on `web/app/_data/mock.ts` via the fallback layer — so the
front end is demoable today and degrades gracefully per-endpoint as the backend catches up.

---

## 13. Day-of orchestration — `/api/events/{id}/dayof/*`

Powers a post-booking **run-of-show** surface: the day-of timeline, vendor day-of contacts, and
confirmation reminders (T-minus emails to each booked vendor, escalating to final if unreplied).
Owner-scoped like coordination; every mutation writes an `agent_actions` row. Models live in
`core/schemas.py` (`DayOfPlan`, `DayOfTimelineItem`, `DayOfContact`, `DayOfConfirmation`,
`DayOfSnapshot`).

| Method | Path | Purpose | Request → Response |
|---|---|---|---|
| `GET` | `/api/events/{id}/dayof` | Fetch the current snapshot (`plan` is `null` until activated). | → `DayOfSnapshot`. |
| `POST` | `/api/events/{id}/dayof/activate` | Turn on day-of mode: creates/reactivates the `DayOfPlan` (timezone derived from the brief's venue location) and schedules confirmation reminders for every booked vendor. | → `DayOfSnapshot`. |
| `POST` | `/api/events/{id}/dayof/timeline` | Add one run-of-show item. | `TimelineCreate` (`title, starts_at, duration_min?, coordination_item_id?, notes?, sort_order`) → `DayOfTimelineItem`. |
| `PATCH` | `/api/events/{id}/dayof/timeline/{itemId}` | Partial-update a timeline item. | `TimelinePatch` (all fields optional) → `DayOfTimelineItem`. |
| `DELETE` | `/api/events/{id}/dayof/timeline/{itemId}` | Remove a timeline item. | → `204 No Content`. |
| `POST` | `/api/events/{id}/dayof/timeline/seed` | Auto-populate a starter timeline from the booked vendors/brief. | → `DayOfSnapshot`. |
| `PUT` | `/api/events/{id}/dayof/contacts/{coordinationItemId}` | Upsert the day-of contact (name/phone/email/role) for a booked track. | `ContactUpsert` (`name, email?, phone?, role?`) → `DayOfContact`. |
| `POST` | `/api/events/{id}/dayof/confirmations/{confirmationId}/resend` | Re-send a confirmation reminder email to the vendor. | → `DayOfConfirmation`. |

Confirmation scheduling, timezone resolution, and reminder dispatch live in `services/dayof/*`
(`confirmations.py`, `schedule.py`, `dispatch.py`, `timeline.py`) — the routes above are thin
orchestration over those services, mirroring the coordination router's shape (§3).

---

## 14. Billing — `/api/events/{id}/billing`, `/api/billing/pay-mock/{token}`

**There is no package fee and no tier ladder.** The couple pays a single typed quote once, before
outreach begins (§3.2 of PRICING.md, migration `0040`); confirming a vendor never bills them again.
This endpoint is a read-only summary of that quote's state — what's owed, what's still refundable,
and the contact-handoff gate — plus the dev pay-mock endpoint. Policy lives in `core/billing.py`
(pure functions), lifecycle in `services/billing/fees.py`.

| Method | Path | Purpose | Request → Response |
|---|---|---|---|
| `GET` | `/api/events/{id}/billing` | Fetch the billing summary for an event. | → `EventBilling`. |
| `POST` | `/api/billing/pay-mock/{token}` | Dev-only simulated payment for a fee (mock `PAYMENTS_MODE` only; 404 in real mode). The billing twin of `/api/deposit/pay-mock/{token}`. | → `{ paid: true }`. |

```jsonc
// EventBilling
{ "change_fees": [ {…BillingFee} ],   // always [] — historical only, see below
  "quote_cents": 450000,              // the couple's quote, mirrored from `deposits`
  "nonrefundable_cents": 0,
  "refundable_cents": 450000,         // §5's ladder as money, not just a label
  "refund_tier": "full_refund" | "deposit_forfeit" | "non_refundable",
  "contact_unlocked": false }
```

```jsonc
// BillingFee
{ "id","event_id",
  "kind": "package" | "change",       // 'package' is legacy; never created for a new quote
  "amount_cents": 15000,
  "status": "due" | "invoiced" | "paid" | "waived",
  "description": null,
  "invoice_id": null, "invoice_url": null,
  "created_at","paid_at": null }
```

**`change_fees` is a historical field, not a live one.** Before the quote model, a metered
per-change fee (first two free, then a flat amount) wrote `change`-kind `billing_fees` rows. It was
removed — brief edits are free at any point, including after outreach begins (PRICING.md §6) — and
`PATCH /api/events/{id}` writes no `billing_fees` rows at all. `change_fees` still queries the table
for compatibility with any pre-existing rows; on any event created after the removal it is always `[]`.

**Refund tier** — mechanical, derived from pipeline state, no manual judgment call:

| `refund_tier` | Condition | `refundable_cents` |
|---|---|---|
| `full_refund` | No outreach sent yet (no `engine.transmit_initial_wave` audit row). | `quote − nonrefundable` |
| `deposit_forfeit` | Outreach sent, but no candidate confirmed yet. | `0` |
| `non_refundable` | At least one coordination candidate is `confirmed`. | `0` |

**Contact-handoff redaction** — until a vendor is **confirmed** (`contact_unlocked: false` — not a
payment gate; the quote is already paid by the time outreach runs), every `RawVendor.attributes` the
couple can see (via `GET /api/events/{id}/coordination`, §3) has direct-contact keys stripped
server-side: `booker_email`, `contact_email`, `booker_phone`, `phone`, `email`. Display-only keys like
`booker_name` are unaffected. This is a coordination-response concern, not a separate field — the FE
sees the same `RawVendor` shape with those keys simply absent until `contact_unlocked` flips true.

The same gate covers thread messages (§5): until `contact_unlocked`, every `OutreachMessage` in the
threads responses arrives with `body: null` and `payload: {"redacted": true}` — inbound bodies and
`payload.from_address` carry vendor contact details. Timeline metadata (`direction`, `channel`,
`status_signal`, `subject`, `created_at`) is unaffected, so the thread timeline still renders.
