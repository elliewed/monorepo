# Empty-track gate — plan

**Date:** 2026-08-03 · **Spans:** `backend/` + `web/` · **Status:** implemented (2026-08-03)

**Verified in-tree:** `EmptyTrackGate` (`web/app/_screens/CoordinationScreen.tsx:997`)
supplies the real actions and `TabbedCoordination.tsx:101` sets
`onContinue={activeEmpty ? undefined : handleNext}` — the gate *replaces* the
Continue handler rather than supplementing it. `backend/services/coordination/diagnosis.py`
backs the diagnosis this gate renders.

**Residual gap found in the 2026-08-09 adversarial review:** the *thin* case —
fewer than 2 results, not zero — is still unhandled. `VenueCompareTable`
(`CoordinationScreen.tsx:913`) does `if (shown.length < 2) return null;`, so a
track with exactly one candidate renders no compare table and no message
explaining why one is missing. Not addressed by this plan; not yet assigned to
a work unit.

## The bug this comes from

Couple `test & val` (event `9e1c423b`) reached Estimates with a $725 total and 13
of 16 tracks reading "Nothing in range". Nine tracks — catering, photo, florals,
music, officiant, cake, dessert, beauty, stationery — had **zero**
`coordination_candidates` rows. The couple got there by pressing `Looks good` on
every tab in sequence.

Two independent failures produced that:

1. **The empty screen has no gate.** `CoordinationScreen.tsx:385` renders "No
   {label} matches in range" and the masthead's `Continue` stays live and
   unchanged, so the same click that means *"I approve these four vendors"* also
   means *"I acknowledge there are none."* Nine of those in a row is
   indistinguishable from progress.
2. **The emptiness was stale, not real.** The brief's origin/radius are correct
   (Whistler, 100 mi) and the pool is fine — 16 listed caterers, 16
   photographers, 24 florists all sit **10–12 miles** from the origin. Those
   tracks were first opened before the vendor data landed, the matcher found
   nothing at that instant, and nothing ever re-ran. Sourcing happens once, on
   first open (`match_candidates` returns `None` the moment any candidate row
   exists), and Estimates only *reads* — so the track stays empty forever.

So the honest fix is not one button. A gate offering "Widen my radius" on this
couple's catering track would have been a lie: widening does nothing when the
vendors are already 10 miles away.

## What already works (do not rebuild)

`PATCH /api/events/{id}` → `resync_budget_envelopes` (`events.py:345`)
re-derives the **whole** `slot_spec` from the live brief — including
`radius_mi` — deletes the track's pending candidates, and lets the next
get-or-create re-match (`engine.py:1052-1059`, changed 2026-08-03). Tracks with
a filled pick or any non-`pending` candidate are skipped (`engine.py:1130-1131`).

**"Widen my radius" is therefore a brief PATCH plus a refresh.** No new sourcing
endpoint, no new matcher entry point.

---

## Decisions — settled 2026-08-03

1. **Four empty states, diagnosed server-side.** The button set is a function of
   the data, never a fixed pair. `stale` → *Look again*; `filtered_out` → say so,
   offer the brief; `out_of_range` → *Widen to N mi (finds X)*; `none_anywhere` →
   never offer widen at all. Offering an action that provably cannot work is the
   defect being fixed, so the gate must not reintroduce it.

2. **The diagnosis needs `last_sourced_at`** (migration 0054). Without it,
   "16 caterers are in range but the shortlist is empty" is ambiguous between
   *never searched* (→ re-source, which fixes it) and *searched, all rejected by
   capacity/must-have* (→ re-sourcing loops forever showing the same screen).
   `_geo_gate` is only one of several hard filters, so proximity alone cannot
   distinguish them.

3. **Skips persist as a top-level `EventBrief` field, not in `extras`.** Same
   reasoning as `flow_state` (`web/app/_lib/flow.ts:18-26`): the brief PATCH is a
   shallow merge, so a nested `extras` key forces a read-modify-write of the whole
   extras object — which would race with the `extras.radius_mi` write that
   *Widen* performs. Two of this feature's own buttons would race each other.

4. **`skipped_tracks` must stay out of `_SPEC_EXTRAS`** (`events.py:169-171`).
   Skipping changes no track's spec; listing it there would re-derive twelve
   specs and re-roll every shortlist because someone dismissed one tab.

5. **Radius stays brief-wide, and the confirm names the consequence.** Widening
   re-sources every not-yet-started track and re-rolls their *untouched* pending
   shortlists. Per-track override was rejected: `resync_budget_envelopes`
   deliberately drops per-track `slot_spec` overlays (`engine.py:1061-1065`), so
   an override would have to live on the brief regardless.

6. **The diagnosis does not run on the list endpoint.** `GET /coordination`
   backs Estimates, which needs only the persisted skip state. Running a
   per-item diagnosis there would fire ~9 extra queries on this couple's event
   alone.

7. **One query per diagnosis, not one per probe radius.** Fetch the type's
   listed vendors inside the max-radius bounding box once, sort distances in
   Python, and read every candidate radius off that array.

8. **`Look again` is a couple-pressed button, not an on-open behavior.**
   Auto-re-sourcing every empty track on render spends `limit` concurrent
   why-match LLM calls per visit on tracks that are legitimately empty.

---

## Phase 0 — `last_sourced_at` (≈0.5 day, backend)

Migration **0054** (`0053_dayof_confirmation_send_states.sql` is the current
high-water mark):

```sql
alter table coordination_items add column if not exists last_sourced_at timestamptz;

-- A track holding candidates was definitely sourced. An empty one is left NULL:
-- it reads as "never searched", which routes it to `Look again` — exactly the
-- one-time healing every currently-stuck couple needs.
update coordination_items ci set last_sourced_at = ci.created_at
 where exists (select 1 from coordination_candidates c
                where c.coordination_item_id = ci.id);
```

Stamp it wherever matching actually runs:

- `insert_candidates` (`engine.py:421`) — set `last_sourced_at = now()` after the
  advisory lock, **including when `candidates` is empty**. That empty case is
  precisely the signal being recorded, so an early return on `not candidates`
  would defeat the migration.
- `resync_budget_envelopes` (`engine.py:1160`) — when a moved spec deletes the
  candidates, `set last_sourced_at = null` in the same statement. The track has
  not been searched against the new spec, and leaving the old stamp would make a
  freshly-widened track report "searched, found nothing" before any search ran.

## Phase 1 — The diagnosis (≈1 day, backend)

New `services/coordination/diagnosis.py`:

```python
class EmptyDiagnosis(BaseModel):
    reason: Literal["stale", "filtered_out", "out_of_range", "none_anywhere"]
    in_range: int                      # listed vendors of this type inside the current radius
    total_listed: int                  # of this type, anywhere
    radius_mi: float | None
    suggested_radius_mi: float | None  # None whenever widening cannot help
    at_suggested: int
```

Resolution order — first match wins:

| Condition | `reason` | Offer |
|---|---|---|
| `total_listed == 0` | `none_anywhere` | Add your own · Skip |
| `last_sourced_at is None` | `stale` | **Look again** · Skip |
| `in_range > 0` | `filtered_out` | Adjust the brief · Add your own · Skip |
| else | `out_of_range` | **Widen to N** · Add your own · Skip |

`none_anywhere` is checked first so a category with no rows at all (jewelry, today)
never suggests widening or re-searching.

- Extract `count_vendors_within(conn, lat, lng, radius_mi, vendor_type=None)`
  into `services/matching/availability.py`; `coverage.py:47` drops its private
  copy and imports it. Two copies of the bounding-box + haversine-trim would
  drift, and coverage's existing count is the number the Brief already validates
  against (`IntakeScreen.tsx:317`).
- `suggested_radius_mi` = the smallest 25-mi step yielding **≥3** vendors, capped
  at `MAX_COVERAGE_RADIUS_MI` (300). Three, not one: surfacing a lone marginal
  vendor 180 miles out is not worth re-rolling every other shortlist for.
- No origin on the brief → skip the geo branches entirely and return `stale` /
  `none_anywhere` only. `_geo_gate` falls back to city matching in that case, so
  a radius suggestion would be meaningless.

Surface it as `CoordinationItem.empty_diagnosis: EmptyDiagnosis | None`,
populated **only when `candidates == []`**, and **only** on `GET
/coordination/{item_id}` and `POST /coordination` (decision 6). This mirrors
`equipment_matcher` — an existing read-time computed field on the same model
that is populated for one slot type and null elsewhere.

## Phase 2 — `skipped_tracks` on the brief (≈0.5 day, both)

- `EventBrief` gains `skipped_tracks: list[str] = []` beside `flow_state`
  (`schemas.py:121`). Values are slot keys (`"florals"`, `"jewelry"`).
- Do **not** add it to `_SPEC_EXTRAS` (decision 4). Add a test that asserts a
  skip-only PATCH leaves every `slot_spec` and candidate row untouched — that is
  the regression this decision exists to prevent.
- Writing it rides the ordinary brief PATCH, same as `saveFlowState`
  (`hooks.ts:434`). Unlike `saveFlowState` it is **not** fire-and-forget: this is
  the couple's own decision about their wedding, not UI position, and a silently
  dropped skip re-prompts them forever.
- Un-skip is implicit: opening the track and acting on it clears the entry.

## Phase 3 — The gate (≈1.5 days, web)

Replace the `picks.length === 0` branch (`CoordinationScreen.tsx:385-402`) with
`<EmptyTrackGate diagnosis={...} />` — same centered card, buttons driven by
`reason`, `AddOwnVendor` retained in every case where a couple could plausibly
know a vendor.

Copy per case (each states the measured fact before the action):

- `stale` — *"Ellie hasn't searched this one yet. 16 caterers are within your
  100 mi range."* → **Look again**
- `filtered_out` — *"Ellie checked 16 caterers within 100 mi; none matched your
  must-haves."* → **Adjust the brief**
- `out_of_range` — *"No caterers within 100 mi. There are 8 within 150."* →
  **Widen to 150 mi — finds 8**
- `none_anywhere` — *"No jewelers on Ellie's list yet, in any market. Widening
  won't help."* → (no widen button)

Wiring:

- **Look again** → `refresh()` on `useCoordinationItem`. The hook is a
  get-or-create POST, and `match_candidates` re-matches whenever the candidate
  count is zero — so a refresh *is* a re-source, with no new endpoint. Confirm
  the hook's `refresh` re-fires the POST rather than replaying the cached
  response before building on this.
- **Widen** → `patchEvent(eventId, { brief: { extras: { ...extras, radius_mi: n } } })`,
  then `refresh()`. Read-modify-write of `extras` is required here and is safe
  *because* skips live top-level (decision 3). Behind a confirm that names the
  cost: *"This widens the search for every category you haven't started — your
  Venue shortlist will be re-matched."*
- **Skip for now** → append to `brief.skipped_tracks`, then advance.
- **The masthead `Continue` is replaced, not supplemented,** on an empty track.
  Leaving it beside the new buttons preserves the exact click-through this plan
  exists to stop.

`TabbedCoordination` owns the masthead but emptiness is known inside
`CoordinationBody`. Have `TabbedCoordination` call `useCoordinationItem(eventId,
active)` itself — same `coord:${eventId}:${kind}` cache key, so **verify** this
dedupes to zero extra requests before relying on it; if it does not, pass the
state up from `CoordinationBody` via a callback instead.

## Phase 4 — Estimates tells the truth (≈0.5 day, web)

`UnsourcedTrack.reason` (`ConfirmScreen.tsx:1093`) gains `"skipped"`, resolved
from `brief.skipped_tracks` **before** the existing `unvisited`/`empty` check —
a deliberate skip outranks both.

`UnsourcedTrackCard` copy: *"You skipped florals. Open the Vendors step if you
change your mind."* — with the pill reading `Skipped`, not `Not sourced`.

The roster counter (`ConfirmScreen.tsx:484`, today `3 of 16 sourced`) should not
count skipped tracks as failures: `3 of 14 sourced · 2 skipped`.

---

## Decisions needed before Phase 3

1. **Does `Widen` re-source only this track, or every track it invalidated?**
   The PATCH deletes candidates across all planning tracks, but only the current
   one is on screen to be refreshed. The rest re-source on next open (or on the
   engine tick, if running) — which means a couple who widens on catering and
   then opens florals waits through a fresh sourcing spinner with no explanation.
   Recommend: a one-line notice on those tracks, not eager re-sourcing.
2. **Is `Adjust the brief` a link back to `/plan/<id>/details`, or an inline
   must-have editor?** Recommend the link for v1 — the inline editor is a second
   surface for brief editing and invites drift.
3. **Should `filtered_out` name *which* filter rejected them?** The scorer knows
   (capacity, must-have, date), but `match_candidates` discards the reasons. The
   vendor-pool-browse plan already proposes returning `excluded_reason` per
   vendor; if that ships first, this copy gets much sharper for free.

## Non-goals

- Auto-re-sourcing empty tracks on open (decision 8).
- A backfill script re-sourcing every stuck track across all couples. The
  `last_sourced_at` migration leaves existing empty tracks at NULL, so they route
  to `Look again` and heal on first visit.
- Sourcing jewelry, or any category with no rows. `none_anywhere` reports the
  gap honestly; filling it is a sourcing run, not a UI change.
- Changing the 4-candidate shortlist cap, or anything in
  `2026-08-03-vendor-pool-browse.md`. The two plans touch the same screen and
  should land in either order without conflict — this one owns the
  `picks.length === 0` branch, that one owns the populated branch.

## Verification

- **Backend:** focused files only — `tests/test_coordination.py`,
  `tests/test_events.py`, plus a new `tests/test_diagnosis.py`. Do **not** gate
  on the full suite (~73 min, ~54 pre-existing failures on main). DB tests are
  not parallel-safe: run pytest solo, never against the live Supabase project.
  Cover each of the four `reason` values, plus the decision-4 regression (a
  skip-only PATCH mutates no `slot_spec`).
- **Web:** `npm run build` + `npm run lint` — there is no JS test runner in `web/`.
- **Manual, on event `9e1c423b`:** the nine empty tracks must read `stale` and
  offer *Look again*, and pressing it must populate real candidates — the pool
  is confirmed to hold matches 10–12 mi from that origin. Jewelry must read
  `none_anywhere` and offer no widen button. If jewelry offers a widen, the
  ordering in Phase 1's table is wrong.
