# 15 · Expanded vendor categories — frontend handoff

**Status:** backend landed (2026-06-28). Frontend changes pending.
**Supersedes nothing.** Extends the roster defined in
[14-ellie-frontend-api-contract.md](14-ellie-frontend-api-contract.md); no contract
shape changed — six new `vendor_type` values now flow through the existing
endpoints.

---

## 1. What shipped on the backend

Six new wedding vendor categories are now first-class in the backend
**catalog → sourcing → matching → coordination** path:

| `vendor_type` / catalog `id` | Label | Sub | Track | Icon (lucide) |
|---|---|---|---|---|
| `coordinator`    | Coordinator    | Day-of planning    | `sequential` | `clipboard-list` |
| `transportation` | Transportation | Shuttles + getaway | `parallel`   | `car` |
| `lighting_av`    | Lighting & A/V | Lighting + staging | `parallel`   | `lightbulb` |
| `attire`         | Attire         | Dress + suits      | `parallel`   | `shirt` |
| `jewelry`        | Jewelry        | Bands + day-of     | `parallel`   | `gem` |
| `photobooth`     | Photo booth    | Guest fun          | `parallel`   | `aperture` |

Backend touchpoints (for reference — **no frontend action needed on these**):

- `core/catalogs.py` → `VENDOR_CATALOG` gained the six rows above. Served at
  `GET /api/catalogs/vendors`.
- `services/sourcing/osm.py`, `yelp.py`, `mock.py` → discovery for the new types
  (see [backend/scripts/SOURCING.md](../backend/scripts/SOURCING.md)).
- `services/matching/scorers.py` → no new code: any `slot_type="vendor"` track
  (regardless of kind) is scored by the generic `score_vendor`.
- `services/coordination/engine.py` → `ensure_items_for_event` opens a
  `vendor/<kind>` track for each new kind **when the couple picks it** (roster-gated,
  exactly like `cake`/`beauty`).

**Persistence:** rows land in `vendors.vendor_type` (plain `text` column — no
enum/CHECK, no migration). A coordination track for, e.g., transportation is
`coordination_items` with `slot_type='vendor'`, `slot_key='transportation'`.

---

## 2. What the frontend gets for free

The data path is unchanged, so most of the app already works once the catalog
carries the new rows:

- **`useVendorCatalog()`** ([web/app/_lib/hooks.ts](../web/app/_lib/hooks.ts)) already
  fetches `GET /api/catalogs/vendors` with the `mock.ts` `VENDOR_CATALOG` as the
  offline fallback. **When the API is live, the six new rows appear automatically.**
- **`slotMapping()`** already routes any non-`venue`/`rental` kind to
  `{ slot_type: "vendor", slot_key: kind }` via its default branch — no edit needed
  for the mapping logic itself.
- Outreach/gatekeeper/live screens render per coordination item generically; a
  `vendor/transportation` track behaves like any other vendor track.

---

## 3. Frontend changes required

Three small, mechanical edits. Items A and B are **required** for type-safety and
correct icons; C is only needed for the **offline mock fallback** to match the API.

### A. Add the six kinds to the `SlotKind` union — *required*

[web/app/_lib/hooks.ts](../web/app/_lib/hooks.ts) (~line 403). Without this, calling
`useCoordinationItem(eventId, "transportation")` is a TS error and the kind can't be
passed through `slotMapping`.

```ts
export type SlotKind =
  | "venue"
  | "catering"
  | "photo"
  | "florals"
  | "music"
  | "officiant"
  | "cake"
  | "beauty"
  | "rental"
  | "stationery"
  // expanded categories — slotMapping() already routes these to vendor/<kind>
  | "coordinator"
  | "transportation"
  | "lighting_av"
  | "attire"
  | "jewelry"
  | "photobooth";
```

No change to `slotMapping()` is needed — its default branch already returns
`{ slot_type: "vendor", slot_key: kind }`.

### B. Register the six icons — *required for correct display*

[web/app/_components/Icon.tsx](../web/app/_components/Icon.tsx) uses an explicit
allowlist `ICONS` map and falls back to `HelpCircle` for unknown names. The six
chosen icon names are **not yet in the map**, so without this they render as a
help-circle. All six are valid `lucide-react` exports.

Add the imports:

```ts
import {
  // ...existing...
  Aperture,
  Car,
  ClipboardList,
  Gem,
  Lightbulb,
  Shirt,
} from "lucide-react";
```

And the map entries:

```ts
const ICONS: Record<string, LucideIcon> = {
  // ...existing...
  aperture: Aperture,
  car: Car,
  "clipboard-list": ClipboardList,
  gem: Gem,
  lightbulb: Lightbulb,
  shirt: Shirt,
};
```

> Prefer different icons? They're cosmetic — change the `icon` field in
> `core/catalogs.py` **and** this map together (keep the kebab-case name in sync).

### C. Mirror the catalog in the offline mock — *optional but recommended*

[web/app/_data/mock.ts](../web/app/_data/mock.ts) `VENDOR_CATALOG` (~line 163) is the
**offline fallback only** — the live API already returns the six rows. Mirror it so
the app looks identical with the backend down (and so `mock.ts` stays the documented
twin of `core/catalogs.py`):

```ts
// append to VENDOR_CATALOG
{ id: "coordinator",    label: "Coordinator",    sub: "Day-of planning",    icon: "clipboard-list", track: "sequential" },
{ id: "transportation", label: "Transportation", sub: "Shuttles + getaway", icon: "car",            track: "parallel" },
{ id: "lighting_av",    label: "Lighting & A/V", sub: "Lighting + staging", icon: "lightbulb",      track: "parallel" },
{ id: "attire",         label: "Attire",         sub: "Dress + suits",      icon: "shirt",          track: "parallel" },
{ id: "jewelry",        label: "Jewelry",        sub: "Bands + day-of",     icon: "gem",            track: "parallel" },
{ id: "photobooth",     label: "Photo booth",    sub: "Guest fun",          icon: "aperture",       track: "parallel" },
```

If `fallbackDashboard()` / `useAllCoordinationItems()` in `hooks.ts` (~lines 516, 736)
hardcode a default track list for the offline Live screen, add the new kinds there too
if you want them visible offline. Online, the dashboard is driven by real coordination
items, so no change is needed.

---

## 4. API surface (unchanged — examples for reference)

No new endpoints. The new types travel through the existing contract.

### 4.1 Catalog — `GET /api/catalogs/vendors`

The roster the Brief renders. New rows are included automatically.

```jsonc
// 200 OK  (Cache-Control: public, max-age=86400, immutable) — new rows appended
[
  { "id": "catering",       "label": "Catering",       "sub": "Dinner + bar",      "icon": "utensils-crossed", "track": "sequential" },
  // ...existing...
  { "id": "coordinator",    "label": "Coordinator",    "sub": "Day-of planning",   "icon": "clipboard-list",   "track": "sequential" },
  { "id": "transportation", "label": "Transportation", "sub": "Shuttles + getaway","icon": "car",              "track": "parallel" },
  { "id": "lighting_av",    "label": "Lighting & A/V", "sub": "Lighting + staging","icon": "lightbulb",        "track": "parallel" },
  { "id": "attire",         "label": "Attire",         "sub": "Dress + suits",     "icon": "shirt",            "track": "parallel" },
  { "id": "jewelry",        "label": "Jewelry",        "sub": "Bands + day-of",    "icon": "gem",              "track": "parallel" },
  { "id": "photobooth",     "label": "Photo booth",    "sub": "Guest fun",         "icon": "aperture",         "track": "parallel" }
]
```

### 4.2 Picking the categories — the Brief

A picked category is just an `id` added to `brief.extras.vendor_roster`. The engine
opens a `vendor/<id>` track for each.

```jsonc
// POST /api/events  (or the brief PATCH) — request body excerpt
{
  "brief": {
    "region": "Whistler, BC",
    "target_date": "2026-09-12",
    "budget_cents": 4500000,
    "extras": {
      "vendor_roster": ["catering", "photo", "transportation", "coordinator", "jewelry"],
      "origin": { "lat": 50.1163, "lng": -122.9574, "label": "Whistler, BC" },
      "radius_mi": 40
    }
  }
}
```

### 4.3 The resulting coordination track

```jsonc
// GET /api/events/{id}/coordination — one item per opened track
{
  "id": "8f3c…",
  "slot_type": "vendor",
  "slot_key": "transportation",   // == vendor_type the matcher filters on
  "status": "planning",
  "candidates": [
    {
      "rank": 1,
      "vendor": { "id": "…", "name": "Sea-to-Sky Shuttle Co.", "vendor_type": "transportation",
                  "city": "Whistler", "listed": true },
      "score": 0.78,
      "score_breakdown": {
        "total": 0.78,
        "components": { "price_fit": 0.74, "preferred_overlap": 0.5,
                        "date_availability": 0.6, "distance_fit": 0.92 }
      },
      "why_match_text": "Local to Whistler and within budget…"
    }
    // …up to rank 4
  ]
}
```

> A track only returns candidates once vendors of that `vendor_type` exist in the
> `vendors` table **and** are `listed=true` (email-contactable). Until sourcing has
> populated, e.g., `lighting_av`, the track opens empty — same behavior as any
> under-sourced category today.

---

## 5. Track semantics

`track` from the catalog drives the frontend's outreach presentation only
(`sequential` = waterfall, one backup at a time; `parallel` = first-yes, fan out).
Chosen defaults: **`coordinator` is `sequential`** (a core early hire, like
catering/photo); the other five are **`parallel`** add-ons (like cake/beauty/
stationery). Adjust in `core/catalogs.py` if product disagrees — it's a one-field
change mirrored in `mock.ts`.

---

## 6. Verification checklist (frontend)

- [ ] `SlotKind` union updated → `npm run build` type-checks with the new kinds.
- [ ] Six icons import + map entries added → categories render their icon (not the
      help-circle fallback) in the Vendors step.
- [ ] With the backend live, the Vendors step lists all 14 categories (pull from
      `GET /api/catalogs/vendors`).
- [ ] Picking a new category and advancing creates a `vendor/<kind>` coordination
      item (visible on the Live screen).
- [ ] `mock.ts VENDOR_CATALOG` mirrors `core/catalogs.py` (offline parity).
- [ ] `npm run lint` clean.

## 7. Notes / open product questions

- **Sourcing coverage varies by type.** `lighting_av` is OSM-only (no Yelp alias);
  `coordinator` is sparse in OSM and leans on Yelp (`weddingplanning`). Expect thinner
  candidate pools for those until enrichment runs. See
  [backend/scripts/SOURCING.md](../backend/scripts/SOURCING.md).
- **Backend test status:** `test_sourcing` (33) and `test_catalogs` (2) pass. The
  DB-backed engine/coordination suites could not be exercised in the dev environment
  (live Supabase pooler hits a statement-timeout applying migrations in conftest —
  infra, unrelated to this change); the engine edit is an additive tuple extension
  routing through the already-tested generic vendor path.
- **Icons are placeholders for product/design.** Swap freely; keep the kebab name in
  `catalogs.py`, `mock.ts`, and `Icon.tsx` aligned.
