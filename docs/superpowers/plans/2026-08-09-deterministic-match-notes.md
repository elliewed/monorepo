# Deterministic match notes — plan

**Date:** 2026-08-09 · **Spans:** `backend/` only · **Status:** **implemented 2026-08-09**

## As built — where it differed from this plan

1. **A `Pick` value object was needed.** Three shapes feed the notes (in-memory
   `Candidate` at insert, `CoordinationCandidate` on the GET, raw asyncpg rows
   in the snapshot). Rather than make the claim set polymorphic, each caller
   narrows to `Pick(breakdown, capacity)` — which also documents the real input
   surface. Vendor *name* is deliberately absent: a note that names its vendor
   repeats the heading directly above it.

2. **The wire field keeps its name; the DB column changes meaning.** Discovered
   mid-build: `adaptPoolItem`/`adaptCandidate` derive `pickedByCouple` from
   `why_match_text` being **null** (`web/app/_lib/adapters.ts:809-813`). So the
   API field `why_match_text` now carries the *couple* note (derived,
   null for couple-added picks — the flag still works), while the DB column
   holds the *vendor* hook that only `drafts.py:381` reads. The frontend needed
   no changes, as planned, but for a subtler reason than the plan assumed.

3. **The route's three-phase split was NOT collapsed.** Phase 2 is now pure and
   instant, so the connection-release choreography is no longer load-bearing —
   but collapsing it moves the advisory-lock re-check in `insert_candidates` for
   no gain. Left in place with a comment saying why. Available as a follow-up.

4. **`render_alt`.** Strict strike-once starved rank 3 of a true unique fact
   ("the only one on the lake"), while allowing reuse made two cards open with
   the same five words. Claims now carry a second phrasing used on reuse, so
   both hold.

5. **Test damage was smaller than feared, and landed elsewhere.**
   `test_perf_async.py` and `test_pool.py` needed **no** changes (the plan
   expected `test_perf_async` to need rewriting — it exercises the draft path,
   not the note fan-out). `test_spotlight.py` did need one, unforeseen: it used
   `"why match"` as its mock-routing example, so it now mirrors the live
   `classify reply` call site instead.

**Verification:** `ruff check .` clean · `mypy apps core services` clean except
one pre-existing error (`pool.py:99` unpacks the 4-field `GeoFit` into 2 names —
present at HEAD, unrelated) · `pytest -q` offline: 685 passed, 225 skipped, 0
failed.

Replace the per-candidate `why_match` LLM call with two deterministic notes: a
**comparative** couple-facing note derived at read time, and an **absolute**
vendor-safe pitch line persisted at insert.

## Why this comes up

The venue ranking screen shows four cards each reading *"<Name> matched your
brief on price, location and fit."* That is `_fallback_why` verbatim
(`engine.py:48-52`), not model output. It fires whenever the call exceeds
`WHY_MATCH_TIMEOUT_S = 4.0` (`engine.py:405-416`), and the live `.env` runs
`LLM_MODE=cli` — a `claude` subprocess that rarely returns inside 4s. **The
feature has been off in practice and the screen reads fine without it.**

Four findings, in ascending order of importance:

1. **The ranking never used the LLM.** `scorers.py` does all of it in rules.
   "Couples rerank anyway" is not an argument against a model that was never
   ranking.
2. **The note restates what the bars already say, worse.** The Budget /
   Capacity / Distance / Amenities bars render `$2,250 of your $1,263 budget —
   $987 over`, `40 in a room for 140 — room to spare`, `16 mi away — within your
   100 mi radius`. Prose-ifying `candidate.breakdown` re-encodes rendered data.
3. **The model cannot say the useful thing.** `generate_why_match`
   (`services/matching/why.py:64`) takes a **single** `candidate`, and
   `generate_whys` fans out per candidate independently. It has never seen the
   shortlist, so "the only one of your four under budget" is structurally
   unavailable to it — and that is the one class of statement the bars can't
   make.
4. **One string serves two audiences with opposite requirements.**
   `why_match_text` is not couple-facing only. `drafts.py:381` reads it as
   `pitch_line` and feeds the outreach prompt as *"why this vendor fits (weave
   in naturally)"*. A comparative note woven into an email tells a vendor their
   price position against a shortlist we are about to negotiate with — the exact
   class of leak `drafts.py:368` already guards for the budget figure (*"a
   negotiating-position leak, not a rounding error"*). It is latent today only
   because finding 3 makes comparison impossible. **Making the note comparative
   is what opens it.**

Finding 4 is why this is a field *split*, not a like-for-like swap.

## What this buys beyond token savings

- **The couple's search path becomes 100% deterministic.** `why_match` is its
  only LLM call — matching has one implementation (`matching/mock.py` applying
  `SCORERS`) and `rank_vendors` is reserved and unwired (`routing.py:38-39`).
  `enrich_vendor` runs in the offline sourcing pipeline behind a human verify
  gate (`SOURCING.md:13`); `draft_email` / `classify_reply` / `negotiate` run
  after the couple sends. All unaffected.
- **Injection surface in that path drops to zero.** Today scraped vendor text
  enters a prompt whose output renders verbatim on the couple's card — the
  reason `sanitize_why` exists. After this, every model-written string a couple
  can see has passed the sourcing human-verify gate.
- **It becomes testable.** Golden tests over a fixed brief + shortlist assert
  exact sentences. No such test is writable against today's copy, which is
  precisely why the silent fallback went unnoticed.
- **Sourcing loses a ~4s phase** per track, plus the connection-release
  choreography built around it (`coordination.py:380-390`, `:472`).

## What already works (do not rebuild)

- **`ScoreBreakdown` already carries every raw figure the claims need**
  (`schemas.py:809-816`): `price_estimate_cents` / `price_envelope_cents`,
  `distance_miles` / `radius_miles`, `preferred_matched` / `preferred_missed`.
  No scorer changes.
- **The frontend needs no changes at all.** `v.why` keeps arriving on the same
  field; `adapters.ts:746-751` already adapts every raw figure onto vendor
  objects independently.
- **`_evidence` already takes the note for rank 1 only** (`snapshot.py:77`,
  called at `:240`), and `cands_by_item` (`snapshot.py:150-152`) already holds
  the full per-item candidate list — so the comparative note is computable there
  without a new query.
- **Couple-added picks already store NULL** (`engine.py:725`, `:809` — *"Ellie
  does not retroactively narrate a pick she didn't make"*), and
  `CoordinationScreen.tsx:1437` renders "Your pick — added from the full list"
  in its place.

## Decisions

1. **Two fields, two lifecycles.**

   | | `why_couple` | `why_vendor` |
   |---|---|---|
   | Content | comparative, across the shortlist | the `preferred_matched` amenity hook, this candidate only |
   | Consumer | the card + live evidence stack | `draft_email`'s `pitch_line` |
   | Lifecycle | **derived at read time, never stored** | **persisted at insert** |

2. **Comparative text is never persisted.** It is a function of a set that
   changes: a stored *"the only one under budget"* becomes a lie the moment the
   pool drawer adds a fifth venue. The absolute one is per-candidate and stable,
   so persisting it is correct.

3. **Reuse the `why_match_text` column for `why_vendor`. No migration.** The
   name goes slightly stale; a rename is not worth a lock on
   `coordination_candidates` for a comment-level improvement.

4. **One implementation, in Python.** Rejected: deriving `why_couple` in the
   frontend, *even though `adapters.ts` already has every input.* The live
   tracker builds its evidence server-side, so a TS-only claim set means two
   copies drifting — the exact failure `scores.ts:1-15` exists to prevent
   ("two copies of the same 0.9/0.45 thresholds is exactly the kind of drift
   that produced the stale Budget score bug").

5. **Reranking does not invalidate a note.** Claims are about the *set*, not the
   order, so the drag-to-rank added 2026-08-09 needs no invalidation hook. Only
   add / remove / walk changes the set, and those already refetch.

6. **No `why_couple` for couple-added vendors.** Preserves the `engine.py:725`
   decision.

7. **Claim priority is a fixed order, not couple-weighted.** `EventBrief`
   (`schemas.py:100-131`) has no priority ranking — `must_have` and
   `slot.preferred` are unordered lists. Must-haves are hard filters, so every
   survivor has them and they cannot differentiate; only `preferred` carries
   soft signal, unordered. Couple-weighted priority needs a new brief field and
   is a separate change.

### Settled 2026-08-09

8. **Outreach emails stay LLM-drafted.** `draft_email` keeps running on Sonnet,
   prompt and all. `why_vendor` is an **input** to that draft, not a replacement
   for it — this plan changes what gets handed to the model, never whether a
   model writes the email. Same for `classify_reply` and `negotiate`. The only
   LLM call this plan removes is `why_match`.

9. **`why_vendor` is the amenity hook specifically**, not a restatement of the
   brief. `draft_email`'s prompt already carries guests, budget, date, city,
   slot label, vendor and contact (`drafts.py:382-388`), so an absolute note
   repeating those adds nothing to weave in. What it does not carry is *which of
   the couple's asks this vendor actually meets* — so `vendor_note` renders
   `preferred_matched` and stops: "they include tables, chairs and linens, which
   the couple asked for." Vendor-safe by construction (their own offering vs.
   the couple's ask; no shortlist, no ranking, no budget figure).

10. **Trade-off clause on every card, including rank 1.** The Budget bar already
    shows 178% directly beneath the note, so a purely positive sentence above a
    contradicting bar reads as concealment. This is also the difference between
    Ellie having a view and a slot machine.

11. **All four cards get a full sentence.** Matches today's shape, so nothing on
    screen moves. The strike-once rule is what stops four sentences reading
    alike, and it is required for the design to work regardless.

12. **Golden fixtures are synthetic**, shaped like the Whistler shortlist
    (capacity/price/distance spreads, one unpriced vendor, one tie) but carrying
    no researched vendor contact data — that is deliberately kept out of git.

---

## Phase 0 — the claim engine, standalone (≈1 day, backend)

**Nothing is wired in this phase.** It exists so the actual sentences can be
read and judged before any deletion happens.

New `services/matching/notes.py`:

```python
@dataclass(frozen=True)
class Claim:
    key: str                                # struck once used, so no two cards lead alike
    applies: Callable[[Ctx], bool]
    render: Callable[[Ctx], str]

def couple_notes(brief, slot, candidates) -> list[str | None]: ...
def vendor_note(brief, slot, candidate) -> str: ...
```

`couple_notes` is pure, order-independent, and returns one entry per candidate
positionally (`None` for couple-added picks).

**Leads**, descending priority — first available wins, then the claim is struck
so no candidate below can reuse it:

| Priority | Claim | Guard |
|---|---|---|
| 1 | only one under its envelope | `price_estimate_cents` present on ≥2 candidates |
| 2 | only one with `<tag>` (a `preferred_matched` tag no other candidate has) | non-empty `preferred_matched` |
| 3 | most of the couple's preferred tags | ≥2 distinct counts in the set |
| 4 | cheapest published (or *ties for* the lowest) | ≥2 published prices |
| 5 | closest | `distance_miles` present |
| 6 | largest room | `capacity` present |
| 7 | *fallback:* clears every must-have | always true for a survivor |

**Trade-offs**, descending — highest-priority true negative whose dimension is
not the lead's; omitted entirely when none is true, so some sentences are one
clause:

over its envelope by `$X` → no published price → missing `<tag>` → tightest room
→ farthest.

Against the four venues on the live Whistler event, that yields:

| # | Note |
|---|---|
| 1 | Closest of the four and the only one including tables, chairs and linens — though at ~$2,250 it's $987 over what you set for the venue. |
| 2 | The largest room on your list at 150 — but it hasn't published a price, so the real number lands when Ellie hears back. |
| 3 | Your most expensive option at $5,000, and the only one on the lake. |
| 4 | Ties for the lowest published price at $1,500, but the smallest room you're considering — 80 seats for your 40. |

The shapes differ, not just the blanks. That is the bar this phase has to clear.

### Edge cases the claim set must handle

- **Shortlist of one.** No comparison exists; fall through to the absolute
  generator, differently voiced.
- **Nobody published a price.** The Whistler reality — no Sea-to-Sky venue
  publishes an F&B minimum. Every price claim gates on
  `price_estimate_cents is not None`, and the set-level claim becomes *"None of
  your four publish a number — Ellie's outreach is what fills these in."*
- **Neutral `0.5`s are "unknown", not "average".** Claims must read the raw
  figure, never the normalised component, or "closest to you" gets asserted
  about a vendor with no coordinates (`_geo_gate`'s city-fallback path).
- **Ties.** Two at $1,500 → *"ties for the lowest published price"*.
- **Which budget.** The slot envelope, never `brief.budget_cents`. The
  whole-wedding figure must not be reachable from a generator sharing code with
  the vendor-facing note — the trap `drafts.py:368` documents.

New `tests/test_match_notes.py` — golden assertions on exact sentences, every
edge case above, and the invariant that **no `vendor_note` output contains a
comparative token** (`only`, `cheapest`, `closest`, `most`, `ties`, or a
shortlist count).

## Phase 1 — persist `why_vendor` at insert (≈0.5 day, backend)

- `engine.py`: replace `generate_whys` (`:392-418`) with a synchronous
  `vendor_note` map. Delete `_fallback_why` (`:48-52`), `WHY_MATCH_TIMEOUT_S`
  (`:45`), and the `generate_why_match` import (`:37`). Pure and instant, so no
  `to_thread`, no `wait_for`, no fallback branch.
- `coordination.py`: collapse the three-phase split (`:380-390`, `:472`). The
  connection-release dance exists solely because phase 2 held a pooled
  connection across `limit` concurrent ~4s LLM calls.
- `drafts.py:381` **unchanged** — same column, same `pitch_line`, same Sonnet
  call, better content going in. Assert this: a test that `draft_email` still
  fires and still receives a non-empty hook is the guard against this phase
  quietly degrading outreach while cleaning up sourcing.

## Phase 2 — derive `why_couple` at read (≈0.5 day, backend)

- `coordination.py:122`: after loading a track's candidates, one `couple_notes`
  call over the list; assign positionally onto the response objects.
- `snapshot.py:240`: same, over `cands_by_item[item["id"]]`, rank 1 only.
  Confirm the brief and parsed `slot_spec` are in scope — `item_rows` is
  `select *` so the spec is present; the brief may need loading.

## Phase 3 — demolition (≈0.5 day, backend)

Delete: `services/matching/why.py`, its `__init__.py` exports (`:13`, `:19`),
`prompts/why_match.md`, the `why_match` row in `routing.py:42`,
`tests/test_why_match.py`.

Update: `tests/test_pool.py`, `test_smoke.py`, `test_llm_routing.py`, and
**`test_perf_async.py`** — the last likely asserts on the fan-out's concurrency
and needs rewriting, not deleting.

**Keep `services/llm/spotlight.py`.** It is shared with `classify_reply`
(`inbound/handler.py:242`) and `enrich_vendor` (`sourcing/enrich.py:240`).

Stale comments to fix, all justifying something by "per-slot `why_match` spend":
`safety.py:174`, `services/billing/fees.py:140`, `core/config.py:36`,
`conftest.py:81`, `events.py:403`, `.env.example:41` and `:176`. The $0
card-on-file gate still earns its keep on `draft_email` spend — only its stated
rationale changes.

## Risks

- **Voice flattening.** Four templated sentences can read as a slot machine.
  Mitigated by claim variety plus the strike-once rule, but this is the risk
  that justifies Phase 0 shipping nothing: judge the sentences first.
- **`test_perf_async` is load-bearing on the deleted shape** and needs real
  rewriting.
- **Pre-existing rows keep their old `why_match_text`** as `why_vendor` until
  re-sourced. It is anodyne fallback copy today — harmless but off-voice. One
  `UPDATE ... SET why_match_text = NULL` forces regeneration on next touch;
  letting it age out is also defensible.
