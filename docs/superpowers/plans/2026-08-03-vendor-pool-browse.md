# Browse the full vendor pool — plan

**Date:** 2026-08-03 · **Spans:** `backend/` + `web/` · **Status:** planned, not started

Every coordination track shows the couple exactly 4 candidates — `limit: int = 4`
in `backend/services/matching/protocol.py:22`, trimmed by `diversify`
(`backend/services/matching/scorers.py:368`). There is no way to see the 5th.
The only escape hatch is `AddOwnVendor`
(`web/app/_screens/CoordinationScreen.tsx:904` → `POST .../vendors`,
`backend/apps/api/routes/coordination.py:474`), which requires the couple to
already know the vendor's name *and* email. So "here is a vendor you have never
heard of that we already have" is currently unreachable, and the ~287 vendors
carrying `vendor_offerings` rows are only ever seen through whichever single
offering the matcher costed against.

## The framing this depends on

This is **not** a directory. A directory competes with Ellie's curation and
invites the couple to route around her. The same screen framed as *"your 4 rose
to the top out of 36 — here are all 36, and why"* strengthens curation, because
the first anxiety with an AI picking your vendors is "what is it hiding."

One rule follows, and it settles most of the sub-decisions below: **the browse
list is the same ranking, unclipped.** Same scorer, same order, no `diversify`,
no `[:4]`. Contact details stay redacted throughout via the existing gate
(`redact_vendor_contact`, `backend/apps/api/routes/coordination.py:102-105`) —
couples see who exists, they cannot email around Ellie.

---

## Decisions — settled 2026-08-03

1. **Out-of-area vendors are dimmed and sectioned, never blurred.** Blur is the
   paywall idiom; out-of-area is not a lock, it is a fact ("travel fees
   likely"). It also repeats the defect already rejected on the Estimates seal —
   CSS-blurred real text stays readable in the DOM. Section header:
   `Outside the Sea-to-Sky corridor (14) · travel fees likely`.

2. **The grouping key is `_geo_gate`, not `markets`.** `_geo_gate`
   (`backend/services/matching/scorers.py:29`) is the per-event distance gate and
   can fail for a vendor *inside* a market. `markets` (migration 0041) is a
   curated business claim for the coverage map — a marketing surface, not a
   matching input. It plays no part in this drawer.

3. **Unpriced vendors are grouped, not hidden.** Considered and rejected:
   hiding empties the feature. Per `backend/data/OFFERINGS_REPORT.md` (researched
   against a read-only dump of the live `vendors` table, 2026-08-01) roughly 6 of
   36 venues and 3 of 69 caterers carry a real figure, and **0 of 77 hotels** do —
   structurally, since Whistler hotels sell through dynamic booking engines and
   "recording one would be fiction with a timestamp." Hiding unpriced rows would
   hide Fairmont, Four Seasons, Nita Lake and Whistler Blackcomb — the venues
   couples open the drawer to look for — and leave the hotel track permanently
   empty. Instead: a dimmed `Price on request (30)` group, sorted last, warning
   on the row. Same mechanism as decision 1, second grouping key.

4. **The shortlist stays at 4.** Not a product choice — `rank int not null check
   (rank between 1 and 4)`, `backend/db/migrations/0003_coordination.sql:109`.
   Every add is therefore an eviction; there is no "add as 5th."

5. **The couple chooses the rank, and rank is presented as outreach order.**
   Rank 1 is who Ellie emails first, and on a `sequential` track the low ranks
   may never be contacted. The control is labelled as sequencing, never as
   sorting.

6. **Couple-picked vendors get no LLM why-line** — Ellie does not
   post-rationalize a choice she did not make. They get a replacement line in a
   different register plus the score breakdown, which is the honest substitute.

7. **Browse-add does not skip the gatekeeper**, and is always `mode: "contact"` —
   you do not browse for a vendor you have already booked.

8. **The drawer goes read-only once a track has live threads.** With the
   shortlist pinned at 4, every add evicts someone; evicting a vendor who has
   already been emailed is not a thing to offer. Full pool stays visible,
   mutating actions are disabled. This one rule resolves three separate hazards
   (see Phase 3).

---

## Phase 0 — Pre-flight corrections (≈0.5 day, independent of the feature)

Both are pre-existing, both get worse under a browse drawer, both are testable
on their own. Land them first.

- **`why_match_text` is doing two jobs.** It is the couple-facing card copy *and*
  the pitch line in the email Ellie sends the vendor
  (`backend/services/coordination/drafts.py:381` →
  `why this vendor fits (weave in naturally): {pitch_line}`). Today
  `add_couple_vendor` writes the literal string `"Added by you"` into it
  (`backend/services/coordination/engine.py:666`), so vendor outreach emails for
  couple-added vendors are being personalized with a UI label. Split the two:
  keep `why_match_text` couple-facing, and have the draft prompt read null
  (→ `'n/a'`) for couple-sourced rows. Decision 6 depends on this split existing.
- **Verify the eviction DELETE against live threads.** The eviction in
  `add_couple_vendor` (`engine.py:636-654`) is a hard `DELETE` guarded only by
  `status != 'confirmed'`, so a candidate in `reaching_out` with a live
  `outreach_thread_id` is droppable. Establish whether that orphans or FK-fails
  before Phase 3 makes eviction a routine act.

## Phase 1 — The pool endpoint (≈1–2 days, backend)

`GET /api/events/{event_id}/coordination/{item_id}/pool`

Event-scoped, not a global `GET /api/vendors?type=photo`: match %, price fit and
distance are all functions of *this* brief, auth is just `_assert_owned_event`,
and the pool never becomes an unauthenticated scrape target.

```
{ total, facets, groups: { fits[], out_of_area[], unpriced[] },
  items: [{ vendor(redacted), score, breakdown, offerings[],
            on_shortlist, shortlist_rank, excluded_reason }] }
```

- Reuse `SCORERS[slot_type]` over the filtered pool. **Skip `diversify`** — and
  return its reason as `excluded_reason` so a vendor scoring above the couple's
  3rd pick can say *"too similar to Nita Lake."* That converts the most
  suspicious thing on the screen into the strongest evidence the ranking is
  honest.
- Keyset-paginate on `(score desc, id)`.
- Filter `listed = true and user_id is null` — `add_own_vendor` writes private
  `listed=false` rows, and leaking one couple's vendor into another couple's
  drawer is the failure mode to design against from the first query. Exclude
  `verification_status = 'rejected'`.
- Redact through the existing gate. No new contact path.
- Facets (cities, amenity chips, price buckets, `fee_source`) in one grouped
  query.
- **No LLM calls.** `why` text is per-candidate and generated
  (`backend/services/matching/why.py`); it cannot be minted for a whole pool on
  drawer open. Group 1 rows carry the deterministic breakdown instead.

## Phase 2 — The drawer, read-only (≈2–3 days, web)

Shippable and demoable on its own, with zero mutation risk.

- **Entry point** under the shortlist, beside `Add your own …`, carrying the
  count: `Browse all 36 venues in the Sea-to-Sky corridor →`. The number is the
  hook — it proves the pool is real and finite, and pre-empts "is this all
  you've got?" It counts **everything**, including both dimmed groups, or it
  contradicts the coverage map (`backend/apps/api/routes/coverage.py`).
- **Surface:** full-height slide-over over the current step, not a route change —
  the shortlist stays visible behind it and PlannerApp keeps its cross-step
  state (`history.pushState` design, `web/app/_screens/PlannerApp.tsx`). One
  component for venues and vendors; venues additionally get the existing
  `web/app/_components/VenueMap.tsx` toggle.
- **Three sections**, in order: fits → `Outside the Sea-to-Sky corridor (n)` →
  `Price on request (n)`. Latter two dimmed, collapsed by default, never blurred.
- **Rows** reuse `VenueOptionCard`'s discipline — the same three facts in the
  same three slots (`web/app/_screens/CoordinationScreen.tsx:1087`) — because the
  job is scanning a column, not admiring cards. Shortlisted rows badged
  *On your shortlist*.
- **Detail expand** → the vendor's `vendor_offerings`: every space, package and
  add-on with its own capacity and price provenance. This is the difference
  between "Fairmont, $$$" and "the Grand Ballroom seats 220 at $180/head."

## Phase 3 — Ranked add (≈2–3 days, both)

The mutating half. Everything hazardous lives here.

- **`add_couple_vendor` gains a rank parameter** — it currently hardcodes rank 1
  and renumbers survivors to 2..N, so reused as-is *every browsed vendor becomes
  the top pick*, which is the highest-commitment write in the track produced by
  its lowest-commitment gesture. Mid-transaction renumbering already works: the
  unique constraint was made deferrable exactly for this
  (`backend/db/migrations/0005_deferrable_rank.sql`).
- **`POST .../pool/{vendor_id}`** → `{ rank, offering_id? }`, always
  `mode: "contact"`, writes the same `agent_actions` audit row everything else
  does.
- **Eviction must revoke pending drafts in the same transaction.** Otherwise the
  couple approves a gatekeeper draft for a vendor they dropped minutes earlier.
  `walk_candidate` has a related path; the eviction path has no draft cleanup at
  all.
- **Refuse mutation when the track has live threads** (decision 8). This is also
  what keeps browse-add from becoming a free route around the deposit gate on
  `walk_candidate` (`backend/apps/api/routes/coordination.py:862`) — pre-outreach
  browsing stays free, consistent with `PlannerApp.tsx:586`; post-outreach
  churn is simply not offered.
- **Frontend, two affordances, one call.** Vendor tracks get drag-into-position
  — it answers *where does it go* and *who falls off* in one gesture, and the
  ledger is already a drag list. Venues get explicit `Make top pick` /
  `Replace 2nd` buttons, because a venue's top pick is lifted out into the fact
  panel above and there is no single list to drag within
  (`web/app/_screens/CoordinationScreen.tsx:1032-1036`).
- **Confirm step naming the victim.** Every add is destructive; the couple sees
  who leaves before it happens.
- On return, `ReorderNotice` (`CoordinationScreen.tsx:635`) states the
  consequence in outreach terms.

## Phase 4 — Provenance and copy (≈1 day, web)

- Per-row provenance markers: `published` (linked to `proof_url`) reads
  differently from `estimated` (we guessed) and `unknown`. 45 of 81 researched
  rows are `unknown`, so the honest label on most of the pool is "price on
  request," not a number. A card reading "$8,000–12,000" with no marker misleads
  more than one reading "price on request."
- **Couple picks need a replacement line, not an absence.** `VenueOptionCard`
  renders `v.why` conditionally (`CoordinationScreen.tsx:1067`), so a mixed
  shortlist would show two cards with italic serif why-lines and two with a
  blank gap — that reads as a loading failure, not a decision. Mono, muted:
  `Your pick — from the full list`.
- Audit `HerOneLine` (`CoordinationScreen.tsx:653`) so Ellie does not claim
  credit for picks that are not hers.

---

## Decisions needed before Phase 3

1. **Is `Save for later` in scope?** Browsing without committing is the whole
   point of browsing, and with the shortlist pinned at 4 it is the only
   non-destructive action available — which also makes it the only thing the
   read-only drawer can offer post-outreach. It needs a table. Recommend: yes,
   but as Phase 5.
2. **Default-on `published pricing only` filter?** Same first render as hiding,
   but the count stays truthful and the couple can turn it off. Recommend: no —
   decision 3's grouping already does this work without a hidden default.
3. **Do we ever generate a `why` for a browse-picked vendor?** Recommend no
   (decision 6), which also removes the lazy-generation complexity.

## Non-goals

- A public or SEO vendor directory. The redacted pool could seed one later; it
  is not this change.
- Revealing contact details anywhere, at any tier.
- Growing the shortlist past 4 (would need a migration; see decision 4).
- Hotel pricing. It needs a live-rate integration or a quote flow, not a
  research pass (`OFFERINGS_REPORT.md`, "The hotel result").
- Rendering `EstimateTotal.unpriced`. Worth doing — the couple gets a loud
  unpriced warning while browsing and none at all in Estimates, where the spec
  deliberately omits them "with no row, no count, no placeholder"
  (`backend/docs/superpowers/specs/2026-07-25-variable-pricing-design.md:95-107`) —
  but it is a separate change to that surface, not this one.

## Verification

- **Backend:** focused test files only — `tests/test_coordination.py`,
  `tests/test_sourcing.py`, plus new `tests/test_pool.py`. Do **not** gate on the
  full suite (~73 min, ~54 pre-existing failures on main). DB-integration tests
  are not parallel-safe: run pytest solo, and never against the live Supabase
  project.
- **Web:** `npm run build` + `npm run lint` — there is no JS test runner in
  `web/`.
- **Manual:** open the drawer on a hotel track. Decision 3 is correct only if
  that drawer is full; if it is empty, the grouping is not working.
