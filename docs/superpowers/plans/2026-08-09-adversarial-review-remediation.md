# Adversarial review remediation — 2026-08-09

Companion to [`../../adversarial-review-2026-08-09.md`](../../adversarial-review-2026-08-09.md) (what is broken).

Predecessor: [`2026-08-02-adversarial-review-remediation.md`](2026-08-02-adversarial-review-remediation.md) — 13 units, 8 revisions, most DONE. **Read its §0 table and the 08-09 review's §8 before starting anything here.** Three units below are unfinished business inside units that table marks DONE (V1 inside W5, V3 inside W1, V2 overlapping W12's open "hard half"). That is the most important fact about this plan: the 08-09 review's most severe findings are not new territory, they are *missed call sites in closed work*.

9 work units, PR-sized, in dependency order. Ten open decisions block six of them — marked ⛔ and tabled in §10.

**Status — updated 2026-08-11.**

| Unit | Status | Evidence |
|---|---|---|
| **V9** doc rot | **DONE** | committed + pushed to `main` in both repos |
| **V2** approval surfaces carry the edit | **DONE** | committed + pushed |
| **V7** keyboard/AT parity | **DONE** | committed + pushed |
| **V1** confirmation provenance | **DONE** | migration 0055 (applied to the dev project *and* the throwaway test DB); `handle_inbound` stamps every status write; `any_engine_confirmed` → `any_vendor_confirmed` on `'vendor'` (D2); `confirmed_vendor_ids` likewise; `booker_token` off `OutreachThread`; `tests/test_confirm_provenance.py` |
| **V8.2** signed thread ref + sender bind | **DONE** | landed with V1 as required. HMAC on `core/threadref.py`; the raw-UUID sub-address route closed; sender bound to the thread's vendor with a consumer-domain carve-out |
| **V4** `confirmed` honours negotiation mode | **DONE** | `handoff_selected` approvals gate (no migration — `gate_type` is free text); `due_selected` holds while a gate is not `'approved'`; `mode` hoisted to function scope so both branches read one value. 4 tests incl. the rejected-gate polarity. CI green. |
| **V6** budget leaks | **DONE** | counter-reply names no number (D7); `prompts/negotiate.md` in step + a drift test; the initial pitch's whole-budget fallback removed (found while sweeping, not in the plan); `candidate_fee` returns `None`. CI green. |
| **V3** CASL footer | **BLOCKED** | D14 — no mailing address exists, and no code closes that. See §12.1. |
| **V5** provenance-weighted ranking | not started | largest unit; needs the live `fee_source` distribution first |
| **V8.1, V8.3–5** | not started | |

**D10 — RESOLVED 2026-08-12: keep the gate, fix the docs. No code change.** Full reasoning in PRICING.md §7 ("There are two boundaries, not one"). Short version: D10's own words are *"fix the docs, not the gate"*, and that is correct for the thing it was actually about — the Gatekeeper showing an outbound draft's `to_address` after the deposit, which is inherent to reviewing a message and is now documented rather than treated as a leak. V1 item 3 over-read it into re-pointing `contact_unlocked` at `deposit_satisfied`, which would delete the anti-disintermediation gate, would be nearly a no-op taken literally (one consumer; the real redactions call `confirmed_vendor_ids` per vendor), and would collapse a per-vendor boundary into a per-couple one. **Item 3's remaining half shipped in V1:** `confirmed_vendor_ids` survives and requires `'vendor'`.

**Original note, kept for the reasoning.** D10's re-point of `contact_unlocked` at `deposit_satisfied` (V1 item 3) was left out. Every other change in V1 *narrows* access; that one *widens* it, and it contradicts things still in the tree that would have to change with it — `PRICING.md` §7's *"the gate is not about money — it is anti-disintermediation"* and `web/app/privacy/page.tsx:193`. It is a product decision, not a security fix, and folding it into a PR that closes a forgery hole is the wrong pairing. Raised with the owner; awaiting a call.

Note also that the literal reading of that item is nearly a no-op: `contact_unlocked` is `bool(confirmed_vendor_ids(...))` with **one** consumer (the `EventBilling` card). Every actual redaction calls `confirmed_vendor_ids` per vendor in `coordination.py`, `threads.py` and `snapshot.py`. Honouring D10's *intent* means re-pointing those three, which deletes the anti-disintermediation gate.

**Landed alongside, not from this plan:** an Estimates review gate (`couples.estimates_cleared_at`, migration 0056). The Estimates seal used to lift on `deposit_status != 'none'` — a *couple*-triggered unlock — so a dollar-precise total assembled from mostly-`'estimated'` bands reached them unreviewed. This is the cheap mitigation for V5's findings while V5 itself is unbuilt. See PRICING.md §7.1.

---

## 0. The one structural lesson

The 08-02 review named the root pattern in its §1.A:

> *"This codebase repeatedly finds a bug, fixes it where it was found, and leaves the identical bug live at two to four sibling call sites."*

Every BLOCKER in the 08-09 review is an instance of it — including one *inside the unit written to fix it*:

| 08-09 finding | Sibling call site missed | Unit that closed the original |
|---|---|---|
| Booker `/confirm` leaves `status_source` at default | `handle_inbound` — a **sixth** path | W5 ("wired into all four confirm paths"; Rev 5 found a fifth) |
| `is_suppressed` guards 1 of 9 vendor sends | `threads.post_message`, `handoff.send_selected`, meeting emails, 5 more | W1 (removed the Cc, re-keyed the unsubscribe JWT) |
| Counter-reply states whole-wedding budget | `render_counter_reply` — the initial pitch was fixed 2026-08-01 | (uncatalogued) |
| Booker portal's `all_in_cents` | `candidate_fee` — the *whole-budget* half was fixed | 08-02 §3 |
| Promote button exists only on the venue track | `VendorRankRow`, for 6 other tracks | (never had one) |

**Therefore: every unit below closes its invariant at the layer, or states why it cannot.** Where a unit adds a guard it also adds the enumeration test that fails when a new call site appears unguarded. V1 and V3 are shaped as "make the wrong thing unrepresentable" rather than "add an `if`".

---

## 0.5 Decisions taken — 2026-08-09

Four of the ten decisions in §10 are answered. Two of them change units materially; read this before V1 or V5.

| # | Answer | Consequence |
|---|---|---|
| **D5** | **Honour the existing mode toggle.** Route `confirmed` through `dispatch_window_seconds` exactly as the `counter` branch already does. | V4 shrinks to "make the two branches consistent". No new concept, no new UI. In `human` mode a confirmation becomes a reviewable draft; in `auto` it keeps today's speed. |
| **D6** | **Provenance-weighted ranking.** The score carries its own confidence; estimated bands render as a range with a source chip, never a dollar-precise verdict; the composite states what it is built from. | V5 unblocks but **grows** — it is no longer a labelling pass. See the revised V5. |
| **D7** | **No number in the counter-reply at all.** Ask for the vendor's best number for the scope. | V6.1 simplifies: delete the target clause rather than re-point it at the envelope. Accepts Marta's cost — she loses the sizing signal. See the open follow-up in §10.1. |
| **D9/D10** | **Deposit is the boundary. Fix the docs, not the gate.** | **Reframes V1** (below), closes the adversary's `to_address` MAJOR as a docs bug, and makes `website` in the pool a non-issue *after* deposit — but see the unresolved half in §10.1. |

### What D10 does to V1

`contact_unlocked` currently means "first confirmed vendor". Under D10 it means `deposit_satisfied`, and the `confirmed_vendor_ids` → `redact_vendor_contact` path stops being the contact gate at all.

**V1 does not go away — it changes character.** The booker-token → `/confirm` chain no longer leaks contact details, because the deposit already released them. But it still:

- fabricates a booking the couple never made;
- fires `send_selected` at a real vendor within ~10s — *"{couple} have chosen you… please hold the date"* — unretractable, with the couple no longer Cc'd (review §7.2);
- fills the slot, so no other vendor on that track can be confirmed (migration 0048's unique index);
- moves the refund tier toward non-refundable.

So V1 drops from **data breach** to **integrity + money + unreviewable outbound**. It stays in the top three, but V2 ("Send edited note" discards the edit) is now the more clearly severe of the two, and the ordering in §11 is revised accordingly.

---

## V1 — Confirmation provenance: a status nobody stamped is not a confirmation ⛔ D1, D2

**Closes:** adversary BLOCKER 1 (hand-verified, review §7.1). Reopens and finishes W5.
**Re-scoped by D10** — see §0.5. This is now about booking integrity and the refund ladder, not the contact gate.

**Defect in one line:** three write paths set `status = 'confirmed'` without ever writing `status_source`, so the column's `'engine'` default — which every downstream consumer reads as "the pipeline observed this" — actually means "nobody stamped this."

1. **Migration `0055_status_source_vendor.sql`** — widen the CHECK on `coordination_candidates.status_source` from `('engine','couple')` to `('engine','couple','vendor')`. No backfill here; that is ⛔ **D1**, a data decision.

2. **`services/inbound/handler.py`** — stamp provenance on every status write. `grep -n status_source services/inbound/handler.py` returns **zero hits** today; after this unit it must return one per `update coordination_candidates set status`. Vendor-attested channels (`booker_portal`; verified inbound email once V8.2 lands) write `'vendor'`. Anything a worker decides writes `'engine'` *explicitly*, never by omission.

3. **`services/billing/fees.py`** — two functions read the column, and D10 changes what each is for:
   - `contact_unlocked` / `confirmed_vendor_ids` (`:100-130`) → **under D10 this stops being the contact gate.** Re-point `contact_unlocked` at `deposit_satisfied`. `confirmed_vendor_ids` survives only if something else needs "which vendors are really booked" (the day-of sweep and the tracker do) — in which case it requires `'vendor'`. Delete it if nothing else reads it; do not leave a security-shaped function that no longer guards anything.
   - the refund-ladder query (`:64`) → ⛔ **D2**, still open and now the *only* place `status_source` moves money. Its docstring says it deliberately excludes `'couple'`, i.e. "not couple", which under the new vocabulary is `in ('engine','vendor')` and preserves today's behaviour. If the intent was always "a vendor actually said yes", it should be `'vendor'` only — and that changes when a couple forfeits their refundable balance. **Do not guess.**
   - ⚠️ **Sequencing hazard:** re-pointing `contact_unlocked` at the deposit *widens* access (contacts release earlier than today for couples with no confirmed vendor). Land it with V9's doc corrections in the same PR so the promise and the code never disagree in a deployed state.

4. **`core/schemas.py:454-455` + `apps/api/routes/threads.py:72-73`** — drop `booker_token`/`booker_token_expires_at` from `OutreachThread`. Verified safe: `grep -rn "booker_token\|bookerToken" web/app/ web/lib/` returns **zero hits**.

5. **`tests/test_confirm_provenance.py`** — the enumeration test this pattern has needed for three reviews:
   - source-level assertion: every SQL string touching `coordination_candidates` that sets `status = 'confirmed'` must also set `status_source`. Crude, but it fails loudly when a seventh path appears.
   - behavioural: booker confirm → in `confirmed_vendor_ids`; couple relabel → not; matcher-written `'engine'` → not.
   - `GET /api/events/{id}/threads` contains no `booker_token` key at any unlock state.

**Ordering:** first. Only finding that is simultaneously a data breach and (with V4) an unretractable outbound act. Items 1–4 are independent of every other unit.
**Risk:** item 3 moves money if D2 is "vendor only". Run `test_billing.py` + `test_deposit.py` either way.

---

## V2 — The approval surfaces must carry the edit

**Closes:** Priya BLOCKER 1, BLOCKER 2, and the "nothing can stop a queued draft" MAJOR. Finishes W12's open hard half and extends it — W12 describes the tracker's fire-and-forget accept/walk; this is the same disease where the payload is an email body.

**Defect in one line:** the couple edits a draft, the UI reports success, the server sends the unedited original.

1. **`apps/api/routes/live.py:91-93`** — add `body: str | None = None` to `InterceptBody`. When present, write it *inside* `dispatch_draft`'s existing claim transaction (not before — the claim is what makes the send idempotent), and fail loudly if the draft already left `drafted`.
2. **`DashboardScreen.tsx:795-799`** — pass `body` through `dispatchIntercept`. **Prefer this over a separate PATCH**: one request, one transaction, no window where the save lands and the dispatch doesn't.
3. **`GatekeeperScreen.tsx:83-86`** — replace `void patchDraft(id, body)` with debounced, awaited, error-surfacing saves. Block `send()` while any save is in flight or failed. Render the "edited" badge and "Edits made" counter from the server's `dirty`, not local diffing — today both signals agree with the user while the server disagrees.
4. **Wire `DraftsApi.cancel`** (`web/app/_lib/api.ts:675-676`, **zero callers**; the endpoint at `routes/drafts.py:329-368` is already race-guarded and correct). Add "Don't send" to the intercept banner (`DashboardScreen.tsx:1075-1088`) and to the full-auto banner (`:572`), which today offers no controls at all.
5. **`DashboardScreen.tsx:326-347`** — the auto-dispatch effect keys on `[pendingDraft, negotiationMode]` and opening the editor never clears `pendingDraft`, so the countdown runs while the couple types and fires the *unedited* body at the deadline. Treat "editor open" as cancel-and-hold.
6. Tests: a draft edited via intercept and via gatekeeper leaves with the edited body; a save that 500s blocks the send; cancel moves it to `cancelled` and no mail is sent.

**Ordering:** second. Small, self-contained, no counter-argument.

---

## V3 — CASL: one vendor-facing send path, footer and suppression inside it ⛔ D3, D4

**Closes:** Marta BLOCKER 1, BLOCKER 2, and the meeting-email `reply_to` MINOR. Finishes W1.

**Defect in one line:** no footer builder exists anywhere in the backend, and `is_suppressed` has exactly one call site out of nine vendor-facing sends.

**Design fact that shapes the unit:** `asend()` (`services/email/__init__.py:23`) already accepts `list_unsubscribe`, `reply_to`, `in_reply_to`, `references`, `thread_id`, `cc` — **no signature changes needed anywhere**. But of its 12 call sites, **3 are couple-facing** (`deposit.py:379`, `:468`, the couple digest at `drafts.py:1079`) and must not receive CASL vendor boilerplate. So this is a new wrapper, not a change to `asend`.

1. **New `services/email/vendor.py::vendor_send()`** — the single door for every commercial message to a vendor:
   - calls `is_suppressed(to)` and returns without sending (moving the check out of `drafts.py:790`'s function-local import);
   - appends the footer **in code, never via the prompt** — a legal requirement must not be delegated to a model;
   - requires `thread_id`, derives `reply_to=reply_to_address(thread_id)` and `list_unsubscribe=unsubscribe_link(thread_id)`, and **raises** if either is unavailable rather than silently sending without.
2. **Footer content** — ⛔ **D3** (legal entity + mailing address are facts I don't have) and ⛔ **D4** (AI-disclosure sentence?). Structure regardless: sender legal name, physical mailing address, one contact route, plain-text unsubscribe URL.
3. **Convert the 9 vendor-facing sites**: `drafts.py:954`, `threads.py:230`, `handoff/emails.py:143`, `handoff/notifications.py:81`, `coordination.py:1278`, `coordination.py:1299`, `booker.py:277`, `dayof/activation.py:219`, and the auto-advance path. Leave the 3 couple-facing sites on `asend()`.
4. **`coordination.py:1295-1315`** — meeting emails call `asend` positionally, so `thread_id`/`reply_to`/`list_unsubscribe` are all `None` while the body says *"Reply here to reschedule."* Item 1's required-`thread_id` rule turns this from a silent failure into a loud one.
5. **`core/safety.py`** — add `PUBLIC_API_BASE_URL` to `assert_production_safety()`. Without it `unsubscribe_link()` returns `None` (`apps/api/unsubscribe_tokens.py:69-75`) and every message ships with no opt-out, nothing failing loudly. Item 1 covers it at runtime; this covers it at boot.
6. **`web/app/privacy/page.tsx:133-136`** already promises suppression works. After this unit it is true — verify, don't edit.
7. **`tests/test_vendor_send.py`** — enumeration test: every vendor-facing send goes through `vendor_send`; a suppressed address is never sent to from any of the nine; every body contains the footer markers; missing `thread_id` raises.

**Ordering:** third. Legal exposure, free to fix now, expensive once real mail flows.

---

## V4 — `confirmed` must honour negotiation mode ⛔ D5

**Closes:** Priya BLOCKER 3.

**Defect in one line:** `handle_inbound`'s `confirmed` branch (`handler.py:592-650`) has no `negotiation_mode` check — unlike the `counter` branch at `:552` — and `tick_handoff` mails *"{couple} have chosen {vendor} … please hold the date"* with an agreed price within ~10s, from a path that is not a draft row, never reaches the Gatekeeper, and cannot be cancelled.

**Compounding:** the couple is no longer Cc'd (review §7.2), so they may not learn it happened. `handler.py:327`'s comment asserting the Cc is stale — V9.2.

1. Route `intent == 'confirmed'` through the same `dispatch_window_seconds(mode, auto_send)` the counter branch uses.
2. Render `send_selected` as a reviewable draft when the window blocks, so it inherits the Gatekeeper, the deadline, and V2's cancel button — rather than remaining a second outbound channel with none of them.
3. ⛔ **D5** — should a booking confirmation be *blockable* by the couple, or only *announced*? Blocking means a vendor who said yes waits on the couple; announcing means the couple learns after the fact. A product call about who owns the latency.
4. Test: under `mode='human'`, an inbound `confirmed` produces a draft and sends no mail until approval.

**Ordering:** fourth, and **it composes with V1** — together they are the review's top finding. V1 stops the fake confirmation; V4 stops the real one from being unreviewable.

---

## V5 — Provenance-weighted ranking ✅ D6 answered — **unblocked, and the largest unit here**

**Closes:** emptiness auditor BLOCKER 1 and 2, its `choose_offering` / "published" / 0.5-as-50% MAJORs; economist MAJOR 3.

**D6 = provenance-weighted.** The score carries its own confidence. This is more than labelling and it is the one unit that needs a design pass before code.

### The model

Every scored component resolves to one of three states, and the state is carried on the wire, not inferred:

| State | Meaning | Card treatment | Weight |
|---|---|---|---|
| `confirmed` | quoted by the vendor, or published with a `proof_url` | exact figure, full weight | 1.0 |
| `researched` | an estimate we generated (`fee_source='estimated'`) | **range**, source chip, never a dollar-precise verdict | reduced — ⛔ **D11** |
| `unknown` | no data at all | *"Ellie asks on outreach"*, no bar, no percentage | excluded from the denominator |

The composite states what it is built from — *"71% on 2 of 4 confirmed measures"* — rather than silently averaging a constant into itself. This is `AvailabilityRow`'s existing pattern (`CoordinationScreen.tsx:1754-1769`, *"A percentage reads like a fuzzy match for something that's really a yes/no"*) generalised to Budget, Distance and Amenities.

⛔ **D11 (new, arising from D6):** what weight does `researched` carry? `1.0` is today's behaviour and treats a guess as a fact. `0.0` collapses to "stop ranking", which D6 rejected. Something between (0.3–0.5) ranks on it while letting confirmed data dominate — but the exact number is a product judgement, and it determines whether a venue with a real quote ever loses to one with a flattering guess. **Recommend 0.5 and a test that a `confirmed` row always outranks a `researched` row of equal nominal fit.**

### Items

1. **`ScoreBreakdown` carries `price_source`** (`core/schemas.py:782-816` has no provenance field, so provenance cannot cross the wire even if the UI wanted it). Populate from `pricing.source` in `_price_fit`; thread through `adaptCandidate` — the data is *already* client-side at `vendor.pricing.source` (`web/app/_lib/adapters.ts:792-800`, `_data/types.ts:59`).
2. **`_price_fit` returns a confidence alongside the fit**, and `score_venue` weights by it. This is the substantive change and it will move shortlist order — snapshot the current top-3 for a few seeded briefs before and after so the delta is inspectable rather than surprising.
3. **`BudgetRow`** renders a range + chip for `researched`, an exact figure for `confirmed`, and the `AvailabilityRow` treatment for `unknown`. Reuse `ConfirmScreen`'s existing vocabulary (`:820`, `:842-851`) rather than inventing a second one — the product already has this language one step later in the flow.
4. **The composite** (`adapters.ts:799`) reports its denominator.

### No-regret slice — ship first, independent of D11

- **`ScoreBreakdown` carries `price_source`** (`core/schemas.py:782-816` has no provenance field, so provenance cannot cross the wire even if the UI wanted it). Populate from `pricing.source` in `_price_fit`; thread through `adaptCandidate` — the data is *already* client-side at `vendor.pricing.source` (`web/app/_lib/adapters.ts:792-800`, `_data/types.ts:59`).
- **`notes.py:228-235`** — gate the word "published". ⚠️ **Coordinate with [`2026-08-09-deterministic-match-notes.md`](2026-08-09-deterministic-match-notes.md), implemented today.** That plan specs claim 4's gate as **"≥2 published prices"** (its line 221) and states outright *"Nobody published a price. The Whistler reality"* (line 248) — but the shipped code gates on `≥2 non-null price_estimate_cents`, which is mostly LLM-invented. **The word was right for the spec'd gate and wrong for the implemented one.** Note also that the plan narrowed `Pick` to `(breakdown, capacity)` *deliberately*, to document the real input surface — adding `price_source` widens something that was tightened hours ago, so make it a considered change, not a drive-by. Add the inverse test: a note over an `estimated` band must not contain "published".
- **`scripts/rollup_vendor_offerings.py:164`** — write `fee_source` from `_best_evidence`. Today a roll-up derived from *cited* offerings still leaves the vendor row reading `'estimated'` forever.
- **`pool.py:38-44`** — the docstring asserts `_price_fit` "already treats 'estimated' no better than absent". It does not. Either make it true (that is D6) or delete the claim. A false comment is how the next reviewer gets misled.
- **`choose_offering`** (`core/pricing.py:277`) has **no caller** outside tests. Either wire it into candidate creation as its own comment specifies ("phase 4"), or render the rollup as the band it is (`$X–$Y`) and never its midpoint. Today "$2,250" is the arithmetic mean across rooms that seat 20 and rooms that seat 400.

**What D6 decides:** whether `_price_fit` returns `PriceFit(0.5)` for `source in {'estimated','unknown'}` — and therefore whether the venue step ranks at all.

---

## V6 — Close the two remaining budget leaks ✅ D7 answered

**Closes:** economist BLOCKER 1, MAJOR 4.

1. **`drafts.py:660`** — **D7 = name no number at all.** `render_counter_reply` passes `brief.get("budget_cents")` (the whole wedding) into `_counter_clauses`, rendering *"our budget of $45,000 … ready to move quickly"*. Delete `target_clause` (`:604-605`) and its prompt injection point (`:669`) and its fallback-body use (`:584`) outright, replacing the ask with "what's your best number for this scope?". This is simpler than re-pointing at `slot_spec.fee_max_cents` — there is no number to get right, and no fallback that can leak when the LLM times out.
   - **The cost, stated because it is real:** Marta's finding was that an unlabelled figure is *worse than none* for her, but she still needs to size the job. Without a budget she may quote high, or disqualify herself, or not reply at all in a market where an unpriced inquiry reads as unserious (`OFFERINGS_REPORT.md`: every venue routes F&B through a sales consultation). See §10.1 — the scope-block follow-up is the mitigation and should probably ship with this, not after.
   - Also drop *"ready to move quickly"*. It signals urgency, which is the other half of what the economist objected to in that sentence, and it costs nothing to remove.
2. **`services/booker/page.py:167`** — `candidate_fee` returns `vendor.fee_min_cents` as `all_in_cents`, rendered to the vendor as an accented **"Proposed budget"** above a blank counter input. Eleven lines above, `_public_vendor` deliberately strips that same field because it is *"our estimate of what they charge, which is the number we are about to negotiate against."* Return `None`; the function's own docstring at `:218-219` says an open ask is the honest answer.
3. Tests: no rendered counter-reply contains `brief.budget_cents`; the booker payload contains no `fee_min_cents`-derived figure.

**Note:** the 08-02 review found the *whole-budget* half of item 2 and it was fixed. This is the residual.

---

## V7 — Keyboard and AT parity on the venue/vendor step ⛔ D8

**Closes:** input-modality auditor BLOCKER + 5 MAJORs. Overlaps W12's dialog-a11y item.

1. **The BLOCKER is one line of JSX:** render the existing promote button in `VendorRankRow` (`CoordinationScreen.tsx:844-888`) for every non-top row, wired to the same `commitOrder([pick, ...rest])` the venue card already uses at `:1507-1513`. The code's own comment at `:628` says this button *is* the pointerless path; it was only built for venues. framer-motion's `Reorder` ships no keyboard sensor, and there are **zero** `onKeyDown` handlers in 2725 lines — so six of seven tracks have no non-pointer path to their primary action.
2. **`commitOrder:310` bails on any non-top change**, so dragging ranks 2↔3 renders as success and never persists — for *every* user, not just keyboard users. ⛔ **D8**: is runner-up order meant to persist? If no, delete the drag affordance and the "Drag to reorder" copy (`:673`) and 2.5.7 resolves by deletion. If yes, persist it and add Move up/down buttons.
3. **One `aria-live="polite"` region** in `CoordinationBodyInner` announcing the new #1 and mirroring `reorderError`; `role="status"` on `ReorderNotice` (`:892-899`), whose 409 message is never spoken today while the action silently reverts.
4. **Focus on step change** — `PlannerApp` uses `pushState` deliberately so it does not remount, and has no `focus()` call anywhere. Give `StepMasthead`'s `<h1>` (`_components/primitives.tsx:205`) `tabIndex={-1}` and focus it. Solves announcement and focus order together.
5. **Compare table → real `<table>`** with `<th scope="col">` carrying the **full** venue name (truncate in CSS, not via `name.split(/\s+/)[0]`). Three files here already do this correctly, including `web/app/b/[token]/page.tsx:164-165`.
6. **Silence the Leaflet pins** — `keyboard: false`, `alt: ""`, `aria-hidden` on the wrapper. The map is fed the same array the ranked list renders, so it is redundant, not load-bearing.
7. **`inert` on main content while any dialog is open.** `useDialogA11y` documents itself as "deliberately NOT a full focus trap" while four call sites assert `aria-modal="true"`, which tells screen readers the background does not exist. React 19's `inert` prop is already used in this codebase.
8. Labels on the exclusive-window steppers and input; `py-2` on the four 9px text buttons to clear 24×24.

---

## V8 — Enumeration and inbound-authenticity hardening ⛔ D9, D10

**Closes:** adversary MAJORs 2, 3, 4 and the rate-limit MINOR. Confirms and closes the 08-02 review's SUSPECTED inbound-authentication item.

1. **Sign the thread reference.** `core/threadref.py:19-43` is plain reversible base62 of the thread UUID with no HMAC — and the couple can read `outreach_thread_id` straight off their own `CoordinationCandidate` payload (`coordination.py:125`). The reply address does not need to leak; it can be *computed*. HMAC with `BOOKER_TOKEN_SECRET`, same pattern as the booker token.
2. **Bind the inbound sender.** `webhooks.py:49-59` performs no check that `from_address` belongs to the thread's vendor; the only sender check anywhere (`handler.py:333-338`) compares against the *couple's* address. Require a match before any state-mutating intent applies; store non-matching mail unclassified with `applied: False`, as the couple-reply guard already does. **This is the second door to V1's unlock and must land with it.**
3. **Page the pool endpoint and clamp `slot_spec`.** `pool.py:78-83` has no `LIMIT`; `coordination.py:437` merges caller-supplied `slot_spec` over the derived one, so `{"radius_mi":100000,"capacity_min":0}` disables filtering. Clamp to `MAX_COVERAGE_RADIUS_MI` (already in `services/matching/availability.py`) and reject caller keys whose only effect is to widen.
4. **`CONTACT_KEYS` → allowlist.** `core/billing.py:49-55` is a five-item denylist omitting `website`, which the sourcing pipeline writes into the same `attributes` bag it redacts from. **D10 resolves the post-deposit case** (a paid couple is entitled to it) but **not the pre-deposit one** — see ⛔ **D12** in §10.1. Invert the shape regardless: any new key the pipeline adds later currently leaks by default, and that is the actual defect.
5. Per-`user_id` quota on the pool and threads endpoints; make a configured Redis URL a `problems` entry rather than a silent fail-open (`middleware.py:147-149`).

**Closed by D10, no work needed:** the Gatekeeper releasing `to_address` at deposit. That is now the *stated* boundary, so it is correct behaviour and the adversary's MAJOR 5 becomes a V9 docs item rather than a code change.

---

## V9 — Doc rot (do this first; it is 20 minutes)

Every item below misled a reviewer in this pass; two misled *two*.

1. **`CLAUDE.md`** says migrations run 0001–0041. The tree is at **0054**. The 08-02 review flagged this at 0046 — the drift widened. It means nobody can currently answer "does `status_source` exist in production", which V1 depends on.
2. **`services/inbound/handler.py:327`** asserts the couple is Cc'd on vendor mail. W1 removed the Cc; `grep -n "cc=" services/coordination/drafts.py services/email/resend.py` returns nothing.
3. **`plans/2026-08-03-empty-track-gate.md`** header says "planned, not started". It is implemented, verified in-tree, and correct — `TabbedCoordination.tsx:101` *replaces* the Continue handler rather than supplementing it.
4. **`DashboardScreen.tsx:1770-1773`** says *"waitHours … is local UI state, never persisted"*. It is persisted (`CoordinationScreen.tsx:544-547`) and `escalates_at` is already on the thread API (`threads.py:77`).
5. **`pool.py:38-44`** docstring — see V5.
6. **The 08-02 plan's §0 table** is a Revision-3 snapshot superseded in three places by its own later revisions. It says so, but the table is what gets read — put the note *in* the table.

---

## 10. Decisions

### Answered 2026-08-09 — all thirteen

| # | Unit | Answer | Consequence |
|---|---|---|---|
| **D1** | V1 | **Backfill from evidence only.** Set `'vendor'` where an `outreach_messages` inbound row or a booker action exists on that thread; leave everything else `'engine'`. | Ambiguous rows read as "no vendor said yes", so under D2 the couple stays refundable. Erring toward the customer's money on a backfill nobody can fully verify. |
| **D2** | V1 | **`'vendor'` only.** A couple's balance stays refundable until a vendor actually says yes. | Widens refundability vs today. `outreach_begun()` still independently forfeits on send, so this is not a free-outreach hole — verify that in `test_billing.py`. |
| **D3** | V3 | **No premises yet — see §12.1.** | Blocking for the footer's address line. §12.1 also raises a CASL exemption that may reduce the whole unit's urgency. |
| **D4** | V3 | **Yes — AI-disclosure sentence in the vendor footer.** | Also forces `SiteFooter.tsx:26`'s *"you approve — every message, every time"* to change while `AUTO_MODE_WINDOW_S = 1.5` exists. Same PR. |
| **D5** | V4 | Honour the existing mode toggle. | V4 shrinks to a two-branch consistency fix. |
| **D6** | V5 | Provenance-weighted ranking. | V5 becomes the largest unit. |
| **D7** | V6 | No number in the counter-reply at all. | Pair with D13's scope block. |
| **D8** | V7 | **Persist runner-up order.** | `commitOrder`'s `!topChanged` early-return (`:310`) is deleted; the reorder endpoint must accept a full ordering, not just a promote. Adds Move up/down buttons for 2.5.7. **Bigger than the promote-button fix** — check whether `swapCandidate` can express an arbitrary permutation or only a swap. |
| **D9/D10** | V8 | Deposit is the boundary. Fix the docs, not the gate. | Adversary MAJOR 5 becomes a V9 docs item. |
| **D11** | V5 | **0.5** for `researched`. | Plus the test that `confirmed` outranks `researched` at equal nominal fit. |
| **D12** | V8 | **Browsing needs no card.** Public web presence is never gated; the $0 SetupIntent should not block looking. | ⚠️ **Scope change.** See §10.1 — this relaxes `CARD_GATE` on browse surfaces and makes V8.3 the only remaining enumeration control. |
| **D13** | V6 | **Brainstorm — see §12.2.** Ship with the removal. | The scope block replaces the sizing signal the budget was doing. |

### 10.0 Second round — D14–D17

| # | Unit | Answer | Consequence |
|---|---|---|---|
| **D14** | V3 | **Not incorporated.** | The CASL "sender" is an individual, so a **personal legal name** goes in every vendor footer until that changes. Virtual mailbox (~$20–80/mo, Vancouver or Squamish) as the address. **This is a real-world blocker on V3 that no code closes** — see §12.1. Incorporating before launch converts the footer to a company name and unlocks a registered-office address in one step. The s.6(6)(b) exemption (§12.1) matters more in the interim: it plausibly covers the *first pitch* while incorporation is sorted, though not the rest of the lifecycle. |
| **D15** | V8 | **Card at planner-write, deposit at send.** | Browse and compare are ungated. `CARD_GATE` moves from "open the planner" to "write to the planner" — creating a coordination item, sourcing, drafting. See §10.1. |
| **D16** | V4 | **Drop account-level auto mode.** Keep the per-track intercept **for follow-ups only**. | **This closes findings rather than adding work — see §10.2.** |
| **D17** | V6 | **Disclose multi-send in `parallel` mode only.** | True where stated, silent where it would be false. The mode is already on the item, so this is a conditional line in the scope block. |

### 10.2 What D16 closes

Deleting `AUTO_MODE_WINDOW_S = 1.5` and narrowing `auto_send` to genuine follow-ups resolves or shrinks five separate findings:

| Finding | Effect |
|---|---|
| economist **BLOCKER 2** — counter-reply self-sends with the budget in it | **Closed.** No path sends a negotiation reply without review. (V6 removes the number anyway, so this is belt and braces.) |
| Priya **MAJOR** — "auto-send follow-ups" authorizes first-contact pitches and LLM negotiations | **Closed by construction.** The toggle finally means what its label says. `dispatch_window_seconds` stops being reachable from `advance_and_schedule` and from the counter path. |
| Marta **MAJOR** — "in auto mode no human sees it before it reaches me" | **Half closed.** The disclosure half remains and V3's footer handles it. |
| `SiteFooter.tsx:26` — *"you approve — every message, every time"* | **Becomes true.** No copy change needed. Do not edit it; verify it. |
| Priya **BLOCKER 3** — inbound `confirmed` fires `send_selected` unreviewed | **Unaffected** — that path never consulted the mode at all. V4 still required. |

**Implementation notes.** Check whether `negotiation_mode` is a DB column with an enum/CHECK — if `'auto'` is a permitted value, dropping it needs a migration and a backfill of any account currently set to it (route them to `'human'` and tell them). Then `dispatch_window_seconds` (`engine.py:915-928`) loses one of its two constants and both of its non-follow-up callers, which is a genuine simplification rather than a new branch.

### 10.1 Consequence of D12/D15 — read before V8

D12 removes the card gate from browsing. Today the $0 SetupIntent is the only thing between a stranger and the pool; `CLAUDE.md` describes it as the gate that "opens the planner at all". After D12 it is not.

That is a defensible product call — a couple should be able to see what Ellie found before committing anything, and the vendors are in public sources anyway. But it means:

1. **V8.3 becomes load-bearing, not hygiene.** `pool.py:78-83` has no `LIMIT` and `coordination.py:437` lets the caller widen `slot_spec` until nothing filters. With the card gate relaxed, that is the *entire* remaining control over a full-catalogue dump. Promote it to land alongside V2.
2. **Rate limiting must actually work.** `middleware.py` is per-IP, per-worker in-memory by default, and fails open on Redis error. A per-account quota is meaningless if accounts are free; the meaningful control is per-IP plus a hard server-side page cap.
3. **`CARD_GATE` semantics need restating** in `core/safety.py` and `CLAUDE.md` — right now `CARD_GATE=off` is a boot *warning* implying it should normally be on.
4. **Answered by D15: browse freely → card at planner-write → deposit at send.** The gate moves rather than disappearing, so it needs a routing split that does not exist today: read endpoints (`GET .../pool`, `GET .../coordination`, coverage, catalogs) become ungated, while write endpoints (`POST .../coordination`, sourcing, draft generation) keep the card check. Audit every route for which side it lands on — the current gate is coarse and a mechanical move will either over- or under-gate. In particular `POST /api/events/{id}/coordination` currently *creates* the track that the pool endpoint then reads, so "browse before card" needs a read path that does not require an item to exist. That may be the real work in this item.

---

## 11. Suggested order

Revised after D10 — V1 dropped from data-breach to integrity, so V2 now leads.

1. **V9** — 20 minutes, and V1 depends on knowing the live migration state. Under D10 it also carries the promise rewrite, so it is a prerequisite for V1.3 rather than just hygiene.
2. **V2** — small, no counter-argument, closes the product's central claim. The one finding in this review nobody can argue with.
3. **V1 + V8.2** — booking integrity and the inbound door. Both land together or the fix is half a fix. V1.3's `contact_unlocked` change must ship in the same PR as V9's doc correction.
4. **V3** — legal, free now, expensive later. Blocked on D3.
5. **V4** — composes with V1; D5 makes it a two-branch consistency fix.
6. **V6 (+ D13's scope block)** — small diff, but pair it with the mitigation.
7. **V7** — the BLOCKER is one line of JSX; the rest is about a day.
8. **V5** — now the largest unit. Needs D11 and a before/after shortlist snapshot.
9. **V8.3-5** — hardening.

**Before any of it:** query the live DB for the actual `fee_source` distribution across the 103 listed vendors. Every provenance finding rests on `SOURCING.md`'s 2026-07-25 snapshot, because `conftest.py` blanks Supabase DSNs and no reviewer overrode it. Under D6 this is no longer optional — the confidence weights in V5 are meaningless without knowing what fraction of the catalogue is actually `researched` vs `confirmed`.

---

## 12. Brainstorms

### 12.1 D3 — CASL identification with no fixed premises

**I am not a lawyer and this is not legal advice.** It is an engineering read of the statute, and the exemption below is load-bearing enough that it should be confirmed with counsel before launch rather than after.

#### Start here: the first pitch may be exempt

CASL **s.6(6)(b)** disapplies s.6(1) for a message *"sent to a person who is engaged in a commercial activity and consists solely of an inquiry or application related to that activity."*

A couple emailing a wedding venue's published booking address to ask about booking that venue is close to the paradigm case. And because s.6(1) is the provision requiring *both* consent *and* s.6(2) compliance, disapplying it plausibly takes the identification and unsubscribe requirements with it — not just the consent requirement Marta assumed was the issue.

**This materially reduces the urgency of Marta's BLOCKER 1 for the first message.** It does not eliminate the unit, for three reasons:

1. **"Solely an inquiry" is narrow.** The current pitch carries a `{booker_link}` to Ellie's portal and is signed by a service the vendor did not contact. An inquiry that also promotes the intermediary is arguably not *solely* an inquiry.
2. **The rest of the lifecycle is not an inquiry at all.** Negotiation replies, auto-advance follow-ups, `send_selected` ("you've been chosen"), meeting scheduling, and day-of confirmations are ordinary CEMs. The exemption does not reach them, and today none of them carry a footer *or* a suppression check.
3. **Marta's actual complaint survives the exemption.** She could not determine who was writing to her. That is a trust problem before it is a compliance problem, and the fix is the same.

**Engineering conclusion: build the footer anyway.** It costs one function, it removes a per-message-type legal question, and it is the difference between "we think we're exempt" and "it doesn't matter whether we're exempt."

#### The "on whose behalf" wrinkle

s.6(2)(a) requires identifying *"the person who sent the message and the person — if different — on whose behalf the message is sent."* Ellie composes and sends; the couple is the party on whose behalf. **Both** likely need naming. The body already says *"planning the wedding of {couple_names}"* but not in the required form, and the sender identity — the operating entity — appears nowhere at all.

So the footer needs: operator legal name + address, and an explicit statement that the message is sent on the named couple's behalf. That second half is free.

#### Address options, cheapest first

| Option | Cost | Notes |
|---|---|---|
| **Registered office of the corporation** | $0 if incorporated | Already public record on BC Registries. Often the lawyer's or accountant's address. **Best answer if incorporated** — no new spend, no new disclosure. |
| **Virtual mailbox / office** | ~$20–80/mo | Anytime Mailbox, Regus, Intelligent Office. A real street address that receives mail, which is what the regs contemplate. Clean, professional to a vendor, walk-back-able. **Recommended if not incorporated or the registered office isn't usable.** |
| **Canada Post PO Box** | ~$200/yr | Generally accepted as a mailing address. Reads less established to an events manager deciding whether you're real — which is precisely Marta's question. |
| **Founder's home address** | $0 | Legal and immediate. **Strongly discouraged:** it publishes a residence to every vendor contacted, permanently, in archived inboxes. Effectively irreversible. |

#### Prerequisite nobody has raised yet

**Are you incorporated?** If Ellie operates as a sole proprietorship, the "sender" for CASL purposes is an individual, and that individual's legal name goes in the footer of every vendor email. Incorporating before launch converts that to a company name and unlocks the registered-office address in one step. Worth doing for reasons well beyond this footer, but this is a concrete forcing function.

#### Proposed footer, structurally

```
—
Sent by <Operating Entity Legal Name> on behalf of <Couple Names>,
who are planning a wedding in <region>.
This message was drafted by Ellie, an automated assistant, and sent
under the couple's name.

<Street address, City, BC, Postal Code>
<contact email or phone>

Not interested in wedding inquiries from us? Unsubscribe: <url>
```

Every line is deterministic. None of it goes through the model — D4's disclosure sentence included.

---

### 12.2 D13 — the scope block that replaces the budget

**The premise:** the budget number was doing two jobs — *sizing* ("can I serve this?") and *qualification* ("is this couple real?"). D7 removes it. The scope block has to do both jobs without a wallet figure, or vendor response rate drops and the whole product suffers.

**Design rule: deterministic, not LLM-written.** Same reasoning as the footer. The model writes the connective prose; the scope block is rendered from the brief. That makes it testable, makes it impossible for the model to invent a detail, and means a timeout can't drop it.

#### What every vendor type gets

| Field | Source | Why the vendor needs it |
|---|---|---|
| **Date + flexibility** | `brief.event_date` | The single biggest determinant of whether a reply is even possible. "Fixed" vs "flexible" changes the conversation entirely. |
| **Guest count** | `brief.attendee_count` | Room fit, minimums, staffing, portions. Replaces most of what the budget implied. |
| **Event shape** | `brief.extras` | Ceremony + reception? Reception only? Rehearsal dinner? Wildly different jobs. |
| **Timing / duration** | `brief.extras` | Overtime, staffing, second shift. |
| **What's already confirmed** | `coordination_items` | **The strongest signal in the block.** A caterer quoting into a confirmed venue is quoting a real job. Also proves the couple is executing, not shopping. |
| **Must-haves that cost money** | `slot_spec.must_have` | Bar service, dietary counts, accessibility, tenting, AV. These move a quote more than a budget ceiling does. |
| **Decision timeline** | `brief.extras` or derived | "Deciding by 30 August" tells Marta whether the afternoon is worth spending. |

#### Seriousness signals that are not a number

Worth stating explicitly because they replace what the budget was really communicating:

- **"They have engaged a planner"** — true, and a strong filter. A couple who paid for coordination is not tyre-kicking.
- **"Their date is fixed."**
- **"Their venue is confirmed at X."**
- **"They are deciding by <date>."**
- **⚠️ "This inquiry is going to N venues."** Marta explicitly asked for this. The economist explicitly objects. **This one is still contested — see the open question below.**

#### What stays out, per the economist

Budget, the per-track envelope, priority ranking, what any other vendor quoted, and urgency language like *"ready to move quickly."*

#### Proposed shape

```
The details:
  Date          Saturday 19 September 2026 — fixed
  Guests        120
  Event         Ceremony + reception, 4pm–11pm
  Venue         Confirmed — Nita Lake Lodge
  Needs         Bar service · 20 vegetarian · step-free access
  Deciding by   30 August
```

Six deterministic lines. To an events manager this is a more useful email than one naming a budget, because it describes the job rather than the wallet — and it is exactly the information Marta said she needed to decide whether to block a Saturday working up a proposal.

#### Still open inside D13

**Does the block disclose that the inquiry went to multiple venues?** Marta wants it (she is deciding whether to spend an afternoon against N-way odds). The economist opposes any disclosure that weakens the couple's position — though note it cuts the other way here: telling a vendor they have competition is the *one* disclosure that helps the couple, and `_has_competing_estimate` currently forbids claiming it because under sequential mode it would be a lie. Under **parallel** mode it is simply true and free to say.

Suggested resolution: disclose it when `outreach_mode = 'parallel'` (where it is true and helps), stay silent under `sequential` (where saying it would be false). That is honest in both modes and costs nothing to implement — the mode is already on the item.

