# Hotel guest accommodations (room blocks) — Design

**Date:** 2026-07-16
**Status:** Design — for review
**Scope:** `backend/` + `web/`, phased (Phase 1 = hotel vendor track, Phase 2 = guest stay page, Phase 3 = deferred nudges/pick-up)
**Reference model:** Nowadays (nowadays.ai) hotel sourcing + room blocks — see §2

---

## 1. Problem & goal

Weddings routinely need **hotel room blocks** for out-of-town guests (typically
10–30 rooms), and that job sits in exactly the gap Ellie's outreach machinery
was built for: OTAs won't book 10+ rooms — hotels route those requests to their
group-sales team, where they sit as email RFPs, messy PDF proposals, and
un-tracked cutoff dates. Nowadays' entire hotel product is automating that
dance for corporate offsites; Ellie should do the wedding version:

1. Couple toggles "Hotel room block" like any other vendor kind.
2. Ellie RFPs hotels near the (confirmed) venue, normalizes their room-block
   proposals side-by-side (nightly rate, block size, courtesy vs. contracted,
   cutoff date, booking link/code), and the couple confirms one through the
   existing gatekeeper/HITL flow.
3. The couple gets a **shareable guest accommodations page** ("Where to stay")
   with booking links/codes and the cutoff date — the wedding-specific delta
   from Nowadays' corporate model, where the company pays a master bill;
   wedding guests **book individually and self-pay**.

## 2. Reference model — how Nowadays does it (researched 2026-07-16)

What their public site/FAQ, YC profile, and press confirm:

- **Flow:** natural-language intake → AI-structured RFP → **email outreach to
  hotel group-sales teams** (AI phone-call follow-ups) → "proposal translation"
  of PDFs/emails into side-by-side comparisons with taxes/fees computed →
  benchmark-backed negotiation (room rates, F&B minimums, attrition,
  cancellation) → **a human decides and signs** → direct client↔vendor intro
  after contract (nowadays.ai homepage, /faq, ycombinator.com/companies/nowadays,
  TechCrunch 2024-12-06).
- **Room-block product:** attendee dashboard tracking RSVPs + room bookings,
  **cutoff-date deadline alerts** ("avoid penalties"), structured exceptions
  (early check-in / late checkout / accessibility / outside-master-billing
  dates) exported to a spreadsheet (nowadays.ai/hotel-room-blocks). Glossary
  terms = their data model: block, group rate, attrition clause, cut-off date,
  pick-up rate, resell clause (nowadays.ai/glossary).
- **Intent gate:** a $250 refundable Stripe deposit exists explicitly "to avoid
  wasting hotels' time with non-committed inquiries," plus per-tier caps
  ("10 RFPs per city, 5 hotel proposals per city") (nowadays.ai/faq, /pricing).
- **Money:** organizer-side fee (5–10% depending on source/tier) **plus an
  IATA hotel-paid commission** with a contractual clause that the commission
  "can't raise your rate" (nowadays.ai/faq).

**Wedding deltas we adopt deliberately:** courtesy blocks (no attrition) as the
default; guests self-book via link/code and self-pay; cutoff ~30 days out; the
couple pays nothing for the block itself (the commission model funds it —
Kleinfeld Hotel Blocks et al. run exactly this). No F&B minimums, no master
bill, no rooming lists in v1.

**What we already have that Nowadays charges for:** the intent gate (deposit +
consultation-first flow), the gatekeeper HITL send gate, the top-4 candidate
cap per track (outreach volume is naturally bounded), and the post-confirm
contact handoff (spec 2026-07-13).

## 3. Current state (as-built, branch `feat/billing-model`)

`hotel` is a fully-plumbed **sourcing** kind but is absent from every
coordination/frontend path — absent by construction, not by accident:

- **Kinds are open strings** — no enum, no DB CHECK. The canonical allowlist is
  the comment at `backend/core/schemas.py:74` and **already includes `hotel`**.
  New kinds need **no migration** (`vendors.vendor_type` is `text`).
- **Sourcing already maps hotel** in all three providers: OSM
  (`services/sourcing/osm.py:38` — `tourism=hotel|resort|guest_house`), Yelp
  (`services/sourcing/yelp.py:37` — `hotels`), mock (`sourcing/mock.py:16`).
  `scripts/source_vendors.py:16` even includes `hotel` in `DEFAULT_TYPES` —
  rows can land in `vendors` today; nothing consumes them.
- **Track creation:** `ensure_items_for_event`
  (`services/coordination/engine.py:190-205`) opens one `('vendor', <kind>)`
  track per roster entry from an explicit kind tuple — `hotel` is not in it, so
  even a brief with `extras.vendor_roster=['hotel']` opens nothing.
- **Matcher/scorer are generic:** the matcher filters `vendor_type = slot_key`
  (`engine.py:259`) with an origin+radius bounding-box prefilter
  (`engine.py:265-296`); `score_vendor` (`services/matching/scorers.py:246-277`)
  handles any vendor kind. A `vendor/hotel` track scores with zero new code.
- **Venue gating already exists:** `services/coordination/gating.py` holds
  gated tracks' initial drafts in `drafted` until the venue locks;
  `release_gated_items` dispatches on venue hold/confirm (wired at
  `services/inbound/handler.py:161` + the `release_gated_sweep` engine tick).
  It currently keys on `slot_type` only (`GATED_SLOT_TYPES = {"rental"}`,
  `gating.py:21`). The `coordination_items.gated_on_item_id` column exists but
  is **vestigial** — nothing enforces it; the slot-type set is the real gate.
- **Proposal shape:** no proposals table. Vendor terms live on
  `outreach_threads.counter_payload` (JSONB) via `CounterPayload`
  (`core/schemas.py:130-135`: fee_cents/door_split/date/notes) — no room-block
  fields. `SlotSpec.extras{}` (`schemas.py:404`) is the sanctioned home for
  kind-specific ask fields.
- **Booker portal is generic-venue-shaped:** ask fields at
  `web/app/b/[token]/page.tsx:214-219`, counter form at `:320-386`; backend
  `apps/api/routes/booker.py:98-120`. No nightly-rate/cutoff/booking-link
  fields.
- **Frontend kind plumbing (all missing `hotel`):** `web/app/_data/catalog.ts:10-26`
  (mirror of `backend/core/catalogs.py:27-45`), `PlannerApp.tsx:110-117`
  (`CORE_VENDOR_KINDS` / `STYLING_ADDON_KINDS` / `DEFAULT_ROSTER`),
  `CoordinationScreen.tsx:34-52` (`Kind` union), `hooks.ts:336-362` (`SlotKind` +
  `slotMapping` — any non-venue/rental kind already auto-maps to
  `{slot_type:'vendor', slot_key:kind}`).
- **No guest-facing surface exists.** Public pages are the landing, pricing,
  contact, terms, privacy, and the vendor booker portal. A "where to stay" page
  is greenfield.
- **Billing is kind-agnostic:** package fee = flat tier by slot count
  (`core/billing.py:17-49`), created at first Ellie-sourced confirmation
  (`services/billing/fees.py:162-250`); contact keys redacted until paid
  (`core/billing.py:26-32`, applied `routes/coordination.py:85-88`). A hotel
  track would inherit all of it — including counting toward the tier, which §4.6
  deliberately reverses.
- **`services/hotels/` (HotelBeds room-inventory adapter) is disconnected
  corporate-only code** — its own docstring says "Not used by weddings… Don't
  wire it into agents unless the niche commits to corporate." It stays dead.
  Room blocks are negotiated via outreach, which is also how Nowadays actually
  does it (RFP to group sales, not GDS).
- Migrations: `0032_one_active_event_per_user.sql` exists uncommitted in the
  working tree (one-active-wedding cap, separate in-flight feature) → the next
  free number for Phase 2 is **0033**.

## 4. Design — Phase 1: hotel as a venue-gated vendor track

The RFP loop reuses the coordination machinery end-to-end. New code is: one
roster entry, one slot-spec branch, a gating extension, one Pydantic payload,
booker-portal fields, and FE kind wiring.

### 4.1 Catalog + roster + track creation

- `backend/core/catalogs.py`: add `hotel` entry — label **"Hotel room block"**,
  blurb ("a reserved set of discounted rooms your guests book themselves").
- `web/app/_data/catalog.ts`: mirror it (the two lists must stay in sync).
- `engine.py` `ensure_items_for_event`: add `"hotel"` to the roster-gated kind
  tuple (`:197-201`). Roster-gated ⇒ **opt-in**; `hotel` is NOT added to
  `DEFAULT_ROSTER` (`PlannerApp.tsx:110-117`) — couples toggle it in the
  Vendors step. Rationale: not every wedding needs a block, and unneeded RFPs
  burn hotel group-sales goodwill (Nowadays' stated reason for their intent
  gate).
- `_slot_spec_for` (`engine.py:161-168`): when `slot_key == "hotel"`, extend
  `extras` with the **room-block ask**, derived from the brief:

  ```python
  extras={
      "vendor_kind": "hotel",
      "room_block": {
          "check_in": <target_date - 1 day>,      # night before + wedding night
          "check_out": <target_date + 1 day>,
          "est_rooms": <max(10, round(guest_count * 0.2))>,  # editable heuristic
          "budget_per_night_cents": None,          # optional couple input
          "block_kind": "courtesy",                # wedding default; no attrition
      },
  }
  ```

  Frozen at track creation like every SlotSpec; couple edits happen the same
  way other slot edits do (brief change → resync), not a new mechanism.

### 4.2 Venue gating (extend, don't invent)

Hotel outreach must wait for the venue: the RFP needs a city/date that won't
move, and "rooms near the venue" is the whole point. Reuse the rental gate:

- `services/coordination/gating.py`: add `GATED_VENDOR_KINDS = {"hotel"}`;
  change `is_gated(slot_type)` → `is_gated(slot_type, slot_key)` returning
  `slot_type in GATED_SLOT_TYPES or (slot_type == "vendor" and slot_key in
  GATED_VENDOR_KINDS)`. Update the `release_gated_items` SQL (`:56`) to
  `(ci.slot_type = any($2) or (ci.slot_type = 'vendor' and ci.slot_key = any($3)))`.
- Update the `is_gated` call sites (transmit decision in
  `services/coordination/drafts.py` / kickoff), the `GATED_SLOT_TYPES` import
  in `services/handoff/notifications.py:32` (gated-draft exclusion — hotel
  drafts must also never fire `draft_pending`), and the mirrored constant in
  `tests/test_threads.py:34`.
- **Optional polish (recommended):** at release time the venue is known —
  re-render the hotel draft body (`generate_initial_draft`,
  `services/coordination/drafts.py`) with the venue name/address before
  dispatch, so the RFP reads "for a wedding at <venue>, <date>" instead of
  city-only. If skipped, city-level copy is acceptable v1.

Candidate *matching* still happens at kickoff with the brief's origin (same as
rentals today). Proximity-to-venue re-ranking after the venue locks is a
documented v2 improvement, not v1.

### 4.3 The room-block proposal payload

Add to `core/schemas.py` and nest on the existing counter (JSONB column —
**no migration**):

```python
class RoomBlockPayload(BaseModel):
    nightly_rate_cents: int | None = None
    room_type: str | None = None            # "standard king", "run of house"
    block_rooms: int | None = None
    block_kind: str | None = None           # 'courtesy' | 'contracted'
    attrition_pct: float | None = None      # contracted blocks only
    cutoff_date: date | None = None
    comp_policy: str | None = None          # "1 comp per 20 room-nights"
    booking_url: str | None = None          # guest self-booking link
    booking_code: str | None = None         # group code, alternative to URL
    perks: str | None = None                # breakfast/parking/shuttle notes

class CounterPayload(BaseModel):
    ...existing fields...
    room_block: RoomBlockPayload | None = None
```

Field set mirrors Nowadays' glossary vocabulary (group rate, attrition,
cut-off) with wedding defaults flipped: `block_kind='courtesy'` is the norm;
a `contracted` proposal renders with an explicit attrition warning in the UI.

### 4.4 Outreach + booker portal

- **RFP prompt:** extend the initial-outreach prompt (under `backend/prompts/`,
  consumed by `generate_initial_draft`) with a hotel-conditional section: ask
  for nightly rate + room type, N-room **courtesy** block (no attrition),
  cutoff date, comp policy, booking link/group code, and perks; state that
  guests book and pay individually. Include the Nowadays-style trust line worth
  copying verbatim: our referral commission is hotel-paid and **can never raise
  the guests' rate**.
- **Booker ask** (`routes/booker.py` + `web/app/b/[token]/page.tsx:214-219`):
  when the thread's track is `vendor/hotel`, render the room-block ask
  (dates/nights, est. rooms, budget-per-night if set, venue once locked)
  instead of the venue-shaped all-in/deposit/catering fields.
- **Booker counter form** (`page.tsx:320-386` + `routes/booker.py:98-120`):
  hotel tracks submit the `room_block` fields (structured) in place of the
  generic all-in counter. Backend validates and stores it on
  `counter_payload.room_block`.
- **Email replies:** stay freeform in v1 (the inbound handler's
  hold/counter/pass/confirm classification is unchanged). Teaching the inbound
  LLM tool to extract `room_block` fields from reply text is a fast-follow —
  the booker portal is the structured path, exactly like today.

### 4.5 Couple-facing UI (Vendors step)

- `hooks.ts`: add `"hotel"` to `SlotKind` — `slotMapping()` then auto-routes to
  `vendor/hotel` with no other change (`hooks.ts:336-362`).
- `PlannerApp.tsx`: add `hotel` to `CORE_VENDOR_KINDS` (renders in the Vendors
  tab of `TabbedCoordination`), NOT to `DEFAULT_ROSTER`.
- `CoordinationScreen.tsx`: add `"hotel"` to the `Kind` union; hotel candidate
  cards and the `PrimaryCard` render a **hotel variant** (alongside
  `PersonPrimary`/`VenuePrimary`/`ListPrimary`): nightly-rate band (see fee-band
  note below), distance/city, and — once a counter arrives — the normalized
  block row: rate · rooms · courtesy/contracted · cutoff · perks. The
  side-by-side normalization is the feature; keep the field set small and
  comparable (Nowadays' "proposal translation" lesson).
- `CounterPanel`: display `room_block` fields for hotel tracks; the confirm
  action is unchanged (gatekeeper HITL, then handoff per spec 2026-07-13).
- **Fee-band semantics:** for hotel vendors, `fee_min_cents`/`fee_max_cents`
  hold the **nightly-rate band** (document in the seed + render as "$180–240 /
  night"). No schema change; it's what the generic scorer budget-gates on,
  which is also the correct behavior.

### 4.6 Billing posture (decisions, small diffs)

The couple story is **"guest accommodations are included free"** — funded, as
with Nowadays/Kleinfeld, by hotel-side commission (offline/manual in v1; no
code). Three concrete rules:

1. **Hotel tracks don't count toward the package-fee tier** (`core/billing.py`
   slot-count → exclude `slot_key='hotel'`). Adding a free feature must not
   bump a couple from the $2,500 to the $4,000 tier.
2. **A hotel confirmation doesn't trigger `ensure_package_fee`**
   (`services/billing/fees.py:162-250` gains a kind check). A pre-existing due
   fee is unaffected.
3. **Contact redaction stays uniform** — hotel contact keys redact like any
   vendor until the package fee is paid. `booking_url`/`booking_code` are NOT
   added to `CONTACT_KEYS`: they're guest-facing fulfillment, not vendor
   contact, and they only exist after the couple confirms a block (by which
   point the fee is due/paid anyway).

### 4.7 Supply: seeds + sourcing

- `scripts/seed_wedding_venues.py`: add ~5–6 hotel rows in the existing seed
  cities (with `attributes.booker_email`, website, image_url; fee band =
  nightly rate) so the mock stack demos end-to-end.
- Real sourcing already works: `uv run python -m scripts.source_vendors
  --types hotel …` (OSM `tourism=hotel|resort|guest_house` + Yelp `hotels`).
  Known gotchas apply: set `GEOCODING_COUNTRYCODES` for non-US metros; OSM
  alone yields poor contactability — enable Yelp.

## 5. Design — Phase 2: the guest "Where to stay" page

The wedding-specific surface Nowadays doesn't have (their payer is corporate).
Ship after Phase 1 proves the RFP loop.

- **Migration 0033:** `alter table events add column if not exists stay_token
  text unique;` (nullable; generated on demand). (0032 is taken by the
  in-flight one-active-wedding cap.)
- **Backend:** `POST /api/events/{id}/stay-token` (couple-auth, idempotent —
  mints/returns the token) and public `GET /api/public/stay/{token}` returning:
  couple first names, wedding date, and the confirmed hotel block(s) — hotel
  name/city/website + `room_block` fields. 404 on unknown token; no auth; no
  PII beyond what an invitation would carry. Route module: extend the booker
  public surface or a small new `apps/api/routes/stay.py` (+ `agent_actions`
  audit on mint).
- **Frontend:** public `web/app/stay/[token]/page.tsx` in the warm-editorial
  style: "Where to stay for <Names>" — per block: hotel, nightly rate, **book
  by <cutoff_date>**, booking link/code, perks, map link. Couple gets a
  "Share with your guests" copy-link affordance on the hotel track card / Live
  tracker once a block is confirmed.
- One confirmed block in v1 (one track = one filled slot). A second block
  (budget + upscale tier) is a known future ask — see §9.

## 6. Design — Phase 3 (deferred, listed for shape only)

- **Cutoff nudges:** an engine tick (pattern of `apps/workers/engine.py` loops)
  emits T-14/T-7 reminders — couple email via gatekeeper + Live-feed event
  ("Your block at <hotel> releases in 2 weeks; 12 of 20 rooms booked").
  Nowadays' highest-value room-block feature; cheap once Phase 1 lands.
- **Pick-up tracking:** manual "rooms booked so far" counter on the tracker
  card first (couple/admin enters the hotel's weekly pick-up email); parsing
  pick-up reports arrives with the structured-proposal agent, not before.
- **Rooming lists / guest RSVP integration:** out of scope until guests are an
  entity in the system at all.

## 7. Decisions locked by this design (flag before deviating)

| Decision | Choice |
|---|---|
| Sourcing mechanism | Email RFP to group sales via existing outreach — **not** the `services/hotels/` HotelBeds adapter (stays dead per its docstring) |
| Track shape | `('vendor', 'hotel')` — no new slot_type, generic scorer |
| Roster default | **Opt-in** (not in `DEFAULT_ROSTER`); protects hotel goodwill |
| Outreach timing | Venue-gated via the extended `gating.py` mechanism (like rentals); `gated_on_item_id` stays vestigial |
| Proposal storage | `counter_payload.room_block` JSONB — **no migration in Phase 1** |
| Block default | `courtesy` (no attrition); `contracted` renders a warning |
| Couple price | $0 — hotel excluded from package-fee tier count and fee trigger; commission handled offline in v1 |
| Guest page token | Per-event `stay_token` column (migration 0033, Phase 2) |
| Day-of confirmations | Exclude `hotel` from the `ensure_confirmations` sweep (`services/dayof/confirmations.py`) — group sales doesn't need a day-before "still on?" email |

## 8. Files touched

**Phase 1 — backend** (`backend/`, branch `feat/billing-model` or its successor)
- `core/catalogs.py` — hotel catalog entry
- `core/schemas.py` — `RoomBlockPayload`, `CounterPayload.room_block`; extend the `VendorType` comment's "exposed" list
- `services/coordination/engine.py` — roster tuple + `_slot_spec_for` hotel extras
- `services/coordination/gating.py` — `GATED_VENDOR_KINDS`, `is_gated(slot_type, slot_key)`, release SQL
- `services/coordination/drafts.py` — `is_gated` call site(s); optional venue-context re-render at release
- `services/handoff/notifications.py` — gated-draft exclusion covers hotel
- `backend/prompts/<initial-outreach>.md` — hotel RFP section
- `apps/api/routes/booker.py` — hotel ask + `room_block` counter intake
- `core/billing.py` + `services/billing/fees.py` — tier-count and fee-trigger exclusions
- `services/dayof/confirmations.py` — hotel exclusion
- `scripts/seed_wedding_venues.py` — seed hotels
- `tests/` — `test_threads.py` gated-set mirror; new focused tests (gate on focused files only, never the full suite)

**Phase 1 — web** (`web/`)
- `app/_data/catalog.ts`, `app/_lib/hooks.ts` (`SlotKind`), `app/_screens/PlannerApp.tsx` (`CORE_VENDOR_KINDS`), `app/_screens/CoordinationScreen.tsx` (Kind union, hotel primary card, counter display), `app/b/[token]/page.tsx` (hotel ask + counter form)

**Phase 2**
- `backend/db/migrations/0033_stay_token.sql`, stay route (new/extended), `web/app/stay/[token]/page.tsx`, share affordance on the hotel track card
- `architecture/14-ellie-frontend-api-contract.md` — add hotel to the kind mapping table + stay endpoints (contract doc is the source of truth and must move with the code)

## 9. Explicitly untouched / out of scope

- `services/hotels/` + `services/flights/` adapters (corporate-only, stay
  disconnected; `HOTELS_MODE` remains `mock`/unused)
- Guest payments, guest identity, RSVPs, rooming lists
- Phone/voice follow-ups (telephony deferred indefinitely)
- Commission automation (IATA/agency status, invoicing hotels) — offline v1
- Multiple simultaneous blocks per wedding (second track = future)
- Proximity re-ranking after venue lock; structured parsing of emailed PDFs
  (waits for the proposal-normalization agent, `architecture/04`)
- The consultation-first gate (2026-07-15 spec), deposit machinery, admin
  console, engine leader election — all untouched

## 10. Verification

- **Offline pytest (focused files only):** schema round-trip for
  `RoomBlockPayload`; catalog includes hotel; `is_gated("vendor","hotel")`;
  billing tier count excludes hotel slots.
- **DB-gated pytest (local Postgres only, solo run):** roster `['hotel']`
  creates the `vendor/hotel` item with room-block extras; candidates filter
  `vendor_type='hotel'`; hotel drafts sit `drafted` until venue confirm, then
  `release_gated_items` dispatches; booker `room_block` counter persists;
  hotel-only confirmation creates **no** package fee.
- **web:** `npm run build` + `npm run lint`; manual walk — toggle hotel in
  Vendors, confirm venue, watch hotel outreach release, submit a booker
  room-block counter, confirm the block, (Phase 2) open the stay page
  logged-out.
- Mock-first: entire flow must run with `MODE=mock` and seeds, no keys.
