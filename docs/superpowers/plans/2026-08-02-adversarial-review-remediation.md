# Adversarial review remediation — security, correctness, infra

Companion to [`../../adversarial-review-2026-08-02.md`](../../adversarial-review-2026-08-02.md) (what is broken) and to [`2026-08-02-flow-review-remediation.md`](2026-08-02-flow-review-remediation.md) (the product/UX axis, in flight in a **concurrent session**).

13 work units, PR-sized, in dependency order.

> **Revision 2 — 2026-08-03.** Six units done and verified. The reframe in §1 has been *executed*, not just decided.
>
> **Revision 3 — 2026-08-03 (same day).** N2 and W7 done and verified — N4's decision (map relock `none` → `declined`) implemented as recommended. That leaves the last **blocker** closed; everything remaining is high-severity or lower. Six new items surfaced during implementation, now seven total in §8 (N6 is new — a pre-existing, unrelated test-suite bug found while regression-testing W7). Read §0.1 and §8 before picking anything up.
>
> **Revision 4 — 2026-08-03 (same day, continued).** W10 done and verified (email_verified gate, tri-state `_is_db_admin`, `agent_actions.actor_id`/`actor_role` via migration 0050, new audit writes on `dispatch_draft` + both Stripe webhook branches). W9 **partially** done: `threads.py::post_message` and `services/handoff/emails.py::send_selected` converted to claim/send/settle (migration for the inbound dedup index — 0051 — applied, zero pre-existing violations); `cancel_draft` WHERE-guarded; B7 (dispatch_draft stale-addressee) closed. **NOT done in W9**: `dayof.py`/`services/dayof/confirmations.py`'s send-inside-transaction and `FOR UPDATE SKIP LOCKED` scoping, and the `handle_inbound`/`dispatch_draft` nested-transaction savepoint collapse. W8's other items (full `SlotSpec` re-derivation on brief edit, couple-initiated `cascade_resync` routing, track closure on roster shrink) and **all of W13 are NOT started** — ran out of budget in this session. A parallel session was delegated W2 (couple thread view), W12's hard half, N1, N5 (frontend) — see its own completion report before assuming those are done. An Opus-level adversarial review of everything in this revision is queued next; treat this revision's "done" claims as provisional until that review reports back clean.
>
> **Revision 5 — 2026-08-03 (that adversarial review, done).** It did **not** report back clean. Twelve defects found and fixed; full detail in §9. The two that mattered most are both silent-data-loss shapes: `handle_inbound`'s new slot guard caught `UniqueViolationError` **without a savepoint**, so a vendor confirming into an already-taken slot poisoned the caller's open transaction and discarded the entire inbound message (and every Postmark retry of it); and W5's "wired into all four confirm paths" missed a **fifth** — `handle_inbound`'s tier-2 auto-accept — which after 0048 hit the same unique index completely unguarded. Also fixed: the B7 stale-addressee check compared across two functions that disagree by design, so it **refused every couple-added vendor's first pitch** (false positive) while skipping the check entirely for an emailless vendor (false negative, i.e. the case B7 exists for); and W7's `consumed_event_id` was never cleared on a genuine re-quote, permanently bricking any repeat customer with an error telling them to do the thing they just did. The webhooks regression flagged in Revision 4 is **resolved and closed** — pre-existing and environment-driven, now fixed (§9.1); `test_webhooks.py` is 8/8. Root-caused a larger one alongside it: the suite inherited `LLM_MODE=cli` from the dev `.env` because `conftest.py` pins EMAIL/ENGINE/STORAGE but not LLM, so every local DB-gated run burned a real CLI timeout per `why_match` and per draft, produced results **nondeterministic against CI**, and hung outright mid-run. Now pinned to mock: `test_gatekeeper.py` went from hanging to 9/9 in 2m23s. **W10 is not fully done** despite Revision 4's claim — see §9.3.

> **Revision 6 — 2026-08-03 (W8 + W9 remainder, done).** All 6 remaining W8 items and both remaining W9 items shipped; migration **0053** (0052 was claimed by the concurrent W13 agent two minutes earlier — `apply_migrations` does not error on a duplicate/out-of-order prefix, contrary to this doc's own §5 warning; renumbered and re-verified live). Detail in §10. Full `SlotSpec` re-derivation on brief edit (`_budget_relevant` renamed `_spec_relevant`, scope broadened from budget-only to date/city/origin/radius/must-haves — this incidentally also closed N6's first bullet, the `SlotSpec` `ValidationError`s in `test_billing.py`), couple-typed date/region now cascades same as a vendor-typed one, and a coordination track actually closes (409 if already confirmed) when its vendor kind leaves the roster. Day-of confirmation resend converted to claim/send/settle, same shape as this session's earlier `send_selected` fix. One thing surfaced worth reading: `cascade_resync` still deliberately skips the venue track even on a couple-typed **region** change (the case where the venue is the most wrong thing on the board) — reopening a booked venue on a brief edit is a deposit/hold/contract decision, not a review-pass edit, so this was left as-is rather than guessed at. See §10.6.
>
> **Revision 8 — 2026-08-03 (consolidation pass, done).** Two parallel agents (W8/W9, W13) got interrupted mid-run by a process restart, were resumed from their saved transcripts, and both finished — but landed three real collisions/regressions that only surfaced once both sets of changes met: (1) both agents independently wrote a "## 10." section and both labeled their top note "Revision 6" — renumbered W13's to §11/Revision 7, W8/W9's restored above as the real Revision 6. (2) W8's `_budget_relevant`→`_spec_relevant` rename (broadened scope, see Revision 6) broke `tests/test_budget_resync.py`'s import, which aborted test *collection* for the whole file and silently took three unrelated `test_booker.py` pipeline tests down with it — fixed the import and the one assertion whose expected value the broadened scope legitimately changed (`preferred_amenities` is now spec-relevant). (3) **A real bug in this session's own earlier W3 work**: `services/live/snapshot.py`'s `counter` (the vendor's live negotiation offer — fee/date/notes) had been gated on `contact_unlocked` (vendor already confirmed), which `test_booker.py::test_counter_date_shift` caught breaking the core negotiation flow — the couple couldn't see a vendor's counter-offer in order to decide whether to Accept it. Reverted that one gate (a `counter_payload` can only exist once a real outreach thread does, which itself required `deposit_satisfied` at transmit, so this was never the B2 leak the original gating was chasing); `meeting.booking_url`/`note` stay correctly gated, since those are genuinely contact-adjacent rather than negotiation content. All four affected tests re-verified passing after the fix.

> **Revision 7 — 2026-08-03 (W13, done).** All seven W13 items shipped; migration **0052** (`vendors.vendor_type` CHECK) applied. Detail in §11. Three things worth reading even if you skip the rest: (1) the "typo makes an unfillable track" defect is **not hypothetical** — the live DB carries a stray `('venue','venue')` coordination_item from 2026-07-17, four candidates, `status='planning'`, sitting next to that event's real `('venue','main_venue')` anchor; the CHECK constraint was therefore scoped to `vendors.vendor_type` only, and ingress for slot pairs is closed at the Pydantic layer instead (a composite `(slot_type, slot_key)` CHECK would fail to build against that row, and deleting a real couple's data is not a migration's call). (2) `AbuseGuardMiddleware` was converted from `BaseHTTPMiddleware` to **pure ASGI** — capping a chunked body requires the raw `receive` callable, which `BaseHTTPMiddleware` does not surrender. Full offline suite re-run after the conversion: **641 passed, 0 failed**. (3) `require_booker_thread` now compares against the **stored** token, which makes link re-issue an actual revocation for the first time — every dispatch already overwrites `booker_token`, so previously every token ever minted for a thread stayed live for its full 72h. The `POST /api/events`/`_budget_relevant` issue flagged here as "another session's in-flight work" is now resolved — see the note at the end of §11.3.

---

## 0. Current state — verified 2026-08-03

Status established by reading the actual `git diff` of both repos plus running the named test files against the DB. Not inferred from the previous revision of this document.

> **⚠ STALE — this table is a Revision-3 snapshot.** Three rows below are
> superseded by later revisions in this same document: **W8** and **W9** are
> now **DONE** — see §10 (Revision 6). **W13** is now **DONE** — see §11
> (Revision 7), *not* §10 (a mislabeling this doc itself corrects in
> Revision 8). Read §10/§11 before treating any row below as current.

| Unit | Status | Evidence |
|---|---|---|
| **W1** Contact leak | **DONE** | Cc removed from all vendor-facing sends; Decision-A digest shipped (`drafts.py` Phase 4); unsubscribe JWT re-keyed to thread id. `test_gatekeeper.py` 9/9, `test_threads.py` 5/5, `test_unsubscribe.py` 6/6, `test_link_tokens.py` 6/6. |
| **W2** Couple thread view | **NOT STARTED** | `grep` for `useThreads`/`useThread` across `web/app/_screens/` + `_components/` still returns nothing. |
| **W3** Entitlement at serializer | **DONE (backend)** · frontend items open | Items 1, 2, 5 shipped + tested (`test_estimates_seal.py`, 3/3). Items 3 & 4-frontend open — see W3 below. |
| **W4** RLS lockdown | **DONE** | Migration 0047 applied; `test_rls.py` 4/4 against a real non-BYPASSRLS role. |
| **W5** Slot confirmation | **DONE** | Migration 0048 applied; guard wired into all four confirm paths; `status_source='couple'` stamped (closes B4). |
| **W6** Engine survivability | **DONE** | `test_safety.py` + `test_engine.py` + `test_engine_drain.py` → 48 passed, 5 skipped. `/health/engine`, `kill_timeout`, `pg_locks` diagnostics all present. |
| **W7** Quote consumption | **DONE** | Migration 0049 applied (`deposits.consumed_event_id`). All 6 items shipped, N4 resolved via Option A. `test_billing.py` — 5 new tests, all passing individually against the DB (see §0.2 for a pre-existing, unrelated failure found alongside them). |
| **W8** Draft/candidate coherence | **NOT STARTED** | — |
| **W9** Send-path discipline | **NOT STARTED** | — |
| **W10** Admin auth + audit | **NOT STARTED** | — |
| **W11** Realtime honesty | **DONE** | `sse.ts` reconnect-replay, `reportDegraded` wiring, 401 probe → redirect, jittered backoff. Banner consumes it end-to-end. |
| **W12** UX safety | **PARTIAL** | Error branches/copy merged from flow-review. **The two hard asks are open:** fire-and-forget accept/walk with no rollback, and dialog a11y. |
| **W13** Input validation | **DONE** | All 7 items + migration 0052 applied. See §11 (Revision 7) — not §10, which is W8/W9's Revision 6. |
| **N2** Stale Cc copy | **DONE** | `ConnectedVendorCard`'s footer now points at the contact details it already renders, not a Cc thread that no longer exists. |

**Remaining: W2, W8, W9, W10, W12 (hard half), plus §8's other new items (N1, N5, N6).** W13 closed in Revision 7 (§11), not Revision 6.

> **Superseded for W8/W9 — see §10 (Revision 6).** This table is a Revision-3
> snapshot. W8 is now **DONE** (all six items, `tests/test_track_coherence.py`
> 11/11) and W9 is **DONE** (its day-of half converted to claim/send/settle,
> migration 0053, `tests/test_dayof_claim.py` 10/10; the rest landed in
> Revisions 4/5). N6's first bullet is closed too. The other rows still stand.

### 0.2 A pre-existing, unrelated test bug found while regression-testing W7

Running `test_billing.py` + `test_admin.py` in full surfaced 3 failures in `resync_budget_envelopes` (`SlotSpec` validation error: `slot_type`/`slot_key` missing) triggered via `_add_slots`'s fixture, plus 1 stale assertion in `test_quote_outside_band_rejected` (asserts a lower price bound that `core/billing.py`'s own `validate_quote` deliberately removed — contradicted by `test_billing_policy.py`'s own comment), plus 1 DB-permissions error in `test_add_admin_skips_unknown_email` unrelated to any application code. **None of these touch any file in this session's diff.** Confirmed via full tracebacks — see N6 in §8. Not fixed here (out of scope for W7); flagged so nobody attributes them to this work.

### 0.1 Concurrent-session hazard — read before touching anything

A second session is executing [`2026-08-02-flow-review-remediation.md`](2026-08-02-flow-review-remediation.md) in the **same working tree**. As of this revision, `backend/` has 27 modified + 8 untracked files and `web/` has ~20 modified files, **none of it committed**, from both plans interleaved.

- `git -C backend status --short` and `git -C web status --short` are ground truth. This document is a snapshot.
- Re-check `git status` immediately **before and after** editing any file you did not create. Last write silently wins; there is no merge.
- Before creating a migration, run `ls backend/db/migrations | sort | tail -5`. Do not assume a number from §5.
- **Recommended before any further work: a checkpoint commit.** Two plans' worth of security fixes sitting uncommitted in one tree is the single largest process risk right now — a stray `git checkout` costs both sessions their work. Splitting by plan is doable (the two plans touch mostly-disjoint files), but even one combined checkpoint commit is a large improvement over the status quo.

---

## 1. The reframe — executed

The original reframe stands and has now been implemented, so it is recorded here as history rather than as a pending decision.

The finding was that the Estimates seal guards **public** data (scraped price bands the couple can Google) while the **proprietary** figure — the negotiated `outreach_threads.counter_payload.fee_cents` — sat completely ungated one nav tab away on the live tracker.

What made this urgent: the concurrent flow-review session shipped the tracker money panel (`liveCostRowsFromTracks` in `derive.ts`, running-total UI in `DashboardScreen.tsx`) **while this plan was being executed**, reading directly from that ungated snapshot. The plan's own warning — *"retrofitting a gate onto a shipped money panel is strictly harder than designing it in"* — came true inside 24 hours.

**Resolution (shipped):** `services/live/snapshot.py` now gates `counter_payload`, `MeetingState.note` and `booking_url` on the same `contact_unlocked` predicate that already redacted `vendor.attributes`. The money panel falls back to the public pricing band until that specific vendor is confirmed. No frontend change was required to close the hole — but see **N5**, the frontend fallback rendering is unverified.

The Estimates seal itself was **not** hardened, deliberately. It cannot protect anything worth protecting. Its fate stays a product question for flow-review Phase 5.

---

## 2. Decisions

### Decision A — what replaces the Cc? **RESOLVED → A, shipped**

Shipped as Option A: Cc dropped from every vendor-facing send, replaced by a best-effort redacted digest to the couple (`drafts.py` Phase 4). The digest carries the vendor's name and the pitch body; never the vendor's address, and never the live booker link (forwarding that would hand the couple a working credential scoped to the vendor's own portal session — `require_booker_thread` checks only that the token is valid, not who holds it).

**Option B (the couple thread view) remains the right end state** and is W2. It retires the digest.

One asymmetry was kept deliberately and is documented in `services/handoff/emails.py`'s own docstring: the **hold-confirmation** send still Cc's the couple, because by then that specific vendor is already confirmed — which is precisely the moment the anti-disintermediation gate is *supposed* to hand over contact. Do not "finish" the removal there without reading that reasoning.

### Decision B — currency **RESOLVED, shipped in W7**

`STRIPE_CURRENCY=cad` now set in `.env.example`; code fallback changed from `"usd"` to `"cad"`.

---

## 3. Sequencing — revised

Phase 1 and most of Phase 2 are complete. What remains, reordered by what the completed work changed:

| Phase | Units | Theme | Notes |
|---|---|---|---|
| ~~1~~ | ~~W4, W6, W11, W1~~ | ~~Blockers, small blast radius~~ | **Complete** |
| ~~2~~ | ~~W3, W5, W7~~ · **W2** | Blockers needing a decision or migration | **All blockers now closed.** W2 (frontend-only) is what's left here. |
| 3 | **W8, W9, W10** | Correctness sweeps across sibling call sites | Unchanged — next-highest-severity tier |
| 4 | **W12, W13** | UX safety and input validation | W12's easy half already merged |
| **5** | ~~N2~~, **N1, N5** | **New — fallout from shipped work** | N2 done; N1/N5 small |

**All blockers are now closed (W1, W3-backend, W4, W5, W6, W7).** Suggested next: **W2** (couple thread view — retires the W1 digest, the intended end state) or **W10** (admin auth + audit — the remaining high-severity item with the most straightforward scope, no product decisions needed). W8/W9 are larger (L/M) correctness sweeps across several call sites each; good candidates for a dedicated session rather than being folded into whatever's next.

---

## 4. Work units

Completed units are collapsed to their outcome. Open units carry full detail.

### ~~W1 — Close the contact leak~~ · **B1** · **DONE**

Cc removed from `drafts.py`, `threads.py`, and pre-confirmation sends in `handoff/emails.py`. Decision-A digest added. Unsubscribe JWT re-keyed from `{"eml": <plaintext email>}` to `{"trd": <thread id>}` — a JWT payload is base64url, not encrypted, so the old token disclosed the vendor's address to anyone holding the link. The route now resolves the address server-side at click time (`routes/unsubscribe.py::_thread_email`).

**Regression guard in place:** `test_gatekeeper.py::test_transmit_does_not_cc_couple_on_initial_pitches` asserts no outbound payload contains a `cc` key. `test_unsubscribe.py::test_token_payload_never_carries_an_email` decodes the payload segment *without* the secret and asserts no address. Both are one keyword argument away from regressing; keep them.

### W2 — Couple thread view · P2 · M

Frontend only, unchanged from revision 1. `GET /api/events/{id}/threads` and `GET /api/threads/{id}` already return what's needed and already redact inbound bodies per-vendor pre-unlock (`threads.py:33,64`); `useThreads`/`useThread` exist (`hooks.ts:637,652`) and are still consumed by nothing.

Build the screen; retire the W1 digest when it lands. **Fold in N2** — the stale "you're copied on Ellie's email thread" copy is describing exactly the mechanism this screen replaces, so fixing both together keeps the story coherent.

**Gate:** `npm run lint && npm run typecheck && npm run build`.

### W3 — Entitlement at the serializer · **B2** · **DONE (backend)** · frontend items open

**Shipped:**
1. ✅ `GET /gatekeeper` gated on `deposit_satisfied`. Returns `drafts: []`, `locked: true`, counts preserved. Defense-in-depth: `initialize-engine` already gates at write time, but a read path must not trust that its write path was gated correctly — a stale `drafted` row would otherwise leak vendor addresses and full pitch bodies forever after a relock.
2. ✅ `counter_payload` / `MeetingState.note` / `booking_url` gated on `contact_unlocked` in `snapshot.py`.
5. ✅ `contact_unlocked` and `unlocked` are now **required** keyword arguments in `coordination.py::_candidate_from_row` and `threads.py::_build_message`/`_thread_from_rows`. The defaulted-permissive signature meant a forgotten keyword silently served unredacted data; the one call site relying on the default (`threads.py`'s outbound-reply echo) is now explicit.

**Still open:**
3. ⬜ **`ConfirmScreen` still fetches sealed data on mount** regardless of lock state. Pass `null` to the hooks while locked. Low severity now that the API gates it — this is about not fetching what you may not render, not about the payload itself.
4. ⬜ **Frontend consumption of the new `locked` flag — see N1.**

**Tests:** `tests/test_estimates_seal.py` (new, DB-gated, 3/3). Previously `grep -rl "seal" backend/tests/` returned nothing, so this regressed silently by construction.

### ~~W4 — RLS lockdown~~ · **B5** · **DONE** · migration 0047

All 10 policies `FOR ALL` → `FOR SELECT`; write grants revoked from `anon`/`authenticated`; RLS enabled on `vendor_meetings` (0043) and `vendor_offerings` (0046); `agent_actions` made append-only by trigger.

One non-obvious finding worth preserving: the FK from `agent_actions.event_id` had to be re-pointed to `ON DELETE SET NULL`, because a cascade delete fires the same trigger path as an UPDATE and broke `admin.reset_couple`. **W10 plans to touch this same FK — it is already done; do not redo it.**

RLS coverage check added to CI (fails on any public-schema table with `rowsecurity = false`) — the gap that let 0043 and 0046 ship.

### ~~W5 — Slot confirmation integrity~~ · **B3 + B4** · **DONE** · migration 0048

Partial unique index on `coordination_candidates (coordination_item_id) where status = 'confirmed'` (zero pre-existing violations confirmed before building). Shared `assert_slot_unfilled()` / `SlotAlreadyFilledError` wired into all four confirm paths. Fills are conditional (`where filled_candidate_id is null`) and `UniqueViolationError` maps to 409. `accept_candidate` stamps `status_source='couple'`, closing B4's contact-harvest.

**Known-unrelated failures:** `test_swap_409_when_primary_confirmed`, `test_accept_fills_item`, `test_accept_with_resync_reopens_other_tracks` fail in `test_coordination.py`. Confirmed **pre-existing on main** by stash-and-compare — part of the ~54 known failures. Do not attribute them to W5 or try to fix them here.

### ~~W6 — Engine survivability~~ · **B8** · **DONE**

`_run_as_leader` wrapped in `try/except` that releases the lock and re-campaigns. Provider clients constructed *before* lock acquisition so a rotated key fails the campaign rather than killing a lock-holding supervisor. `assert_production_safety()` extended (`DIRECT_DATABASE_URL` required under `ENGINE_ENABLED`, pooler-port rejected, provider keys required when mode is real). `pg_locks`/`pg_stat_activity` holder diagnostics after 3 failed elections. `kill_timeout = '30s'` in `fly.toml`. Per-tick heartbeat + `/health/engine`.

### ~~W7 — Quote consumption binding~~ · **B6** · **DONE** · migration 0049

**Was the last untouched blocker.** Closed all four independent paths to free vendor outreach.

**Files touched** `apps/api/routes/events.py` (`initialize_engine`) · `apps/api/routes/deposit.py` (`accept_quote`, `_decide_quote`) · `apps/api/routes/admin.py` (`set_status`) · `core/state_machine.py` · `.env.example`

1. ✅ `deposits.consumed_event_id` added (migration 0049). `initialize_engine` binds it atomically right after the `deposit_satisfied` check — a single guarded `UPDATE ... WHERE consumed_event_id IS NULL OR = $event_id`, 409 `quote_already_consumed` on a mismatch. Cancel is a soft-delete, so the binding survives it; a second event genuinely cannot rebind. Chose to bind at `initialize_engine` specifically (not thread `event_id` through `deposit_satisfied`'s other 6 call sites) since nothing downstream of a blocked kickoff ever has data to act on anyway.
2. ✅ `accept_quote`'s payment guard changed from `invoice_id IS NOT NULL AND paid_at IS NULL` to `amount_cents AND paid_at IS NULL` — closes the exact B6.1 gap (a swallowed Stripe failure left `invoice_id NULL`, which used to read identically to "no invoice needed"). The deliberate `comp()` free-unlock path (which stamps `paid_at` directly) is untouched.
3. ✅ **N4 resolved: Option A shipped.** `admin.set_status` maps `deposit_status='none'` → `deposits.status='declined'` when mirroring, guarded through the new `DEPOSIT_TRANSITIONS` table. The mirrored value is recorded in the `agent_actions` audit row (`mirrored_deposits_status`).
4. ✅ `DEPOSIT_TRANSITIONS` added to `core/state_machine.py`. `admin.set_status` now refuses `deposit_status='accepted'` outright (422) — that transition is reachable only through the couple's own `accept_quote`, which is the only place the payment guard from item 2 applies. `comp()` + the couple's own click is the sanctioned "unlock without charge" path.
5. ✅ Same-status skip now also requires the price to match (`amount_cents`/`nonrefundable_cents`) before treating a repeat `approve` as a no-op — a genuine re-price (reachable only when not yet invoiced; the existing "already invoiced" 409 still covers the invoiced case) now performs the UPDATE instead of silently keeping the stale figure.
6. ✅ `STRIPE_CURRENCY=cad` set in `.env.example` (with rationale — `GEOCODING_COUNTRYCODES=ca`, every couple-facing budget figure labeled CAD) and the code fallback changed from `"usd"` to `"cad"`.

**Tests** 5 new tests in `test_billing.py`: `test_reapproval_before_invoice_updates_the_price`, `test_accept_blocked_when_priced_but_never_invoiced_or_paid`, `test_deposit_binds_to_one_event_and_relock_actually_gates` (covers B6.2 + B6.3 together — cancel→create refusal AND relock actually flipping `deposits.status`, not just the display field), `test_admin_set_status_refuses_to_force_accepted`. All pass individually against the DB; ruff + `mypy --strict` clean. See §0.2 for an unrelated pre-existing failure found while running the surrounding suite.

### W8 — Draft/candidate coherence · **B7 + stranded tracks** · P3 · L

**Files** `services/coordination/drafts.py:797-820,857,802-805` · `services/coordination/engine.py:154-165,881-909,932-977` · `events.py:163-174,252`

`dispatch_draft` must refuse when the draft's addressee is no longer the item's rank-1 vendor (**B7**: vendor A is emailed vendor B's booker token and can act *as* B). Its no-candidate branch must mark `send_failed` and alert rather than returning `None` on every 300s sweep forever. `resync_budget_envelopes` must invalidate drafts for items whose candidates it deletes. Re-derive the **full** `SlotSpec` on brief edit, not just `fee_max_cents` — a vendor confirmed against a June/Whistler spec is currently booked for a September/Tofino wedding with no error anywhere. Route couple-initiated date/region changes through `cascade_resync` (a *vendor*-driven change already triggers it; the identical couple-driven one triggers nothing). Close the track on a roster shrink (409 if already confirmed). Scope `cascade_resync`'s candidate reset to `reaching_out`/`awaiting` so it stops resurrecting declined vendors.

### W9 — Send-path discipline sweep · P3 · M · **migration 0050**

**Files** `threads.py:217-245` · `dayof.py:333-345` · `services/dayof/confirmations.py:142-153,211-216` · `services/handoff/emails.py:129-154` · `webhooks.py:89-101` · `drafts.py:288-293` · `services/inbound/handler.py:434,601`

Convert all three send-inside-transaction sites to `dispatch_draft`'s claim/send/settle shape — migration 0038 exists *because* this caused duplicate vendor outreach in production, and it was fixed in one place and left live in three. Make `idx_outreach_messages_message_id` **unique** (0024 says `create index`, not `create unique index`, while the code comment asserts uniqueness) and move the dedup claim inside the handling transaction, mirroring `stripe_events`. Fix the savepoint collapse — collect gated draft ids inside the inbound transaction, dispatch after commit, as `observability.py:145-155` already does correctly. Status guard on `cancel_draft`. Move `due_confirmations`' `FOR UPDATE SKIP LOCKED` inside the per-row transaction.

### W10 — Admin auth + audit trail · P3 · M · **migration 0051**

Require `email_verified` before honoring `ADMIN_EMAILS` (found independently by three reviewers; `DEPLOY.md` ships this as the production bootstrap). Make `_is_db_admin` tri-state so `active = false` short-circuits the env fallback — a soft-disabled admin currently keeps full access with no revoke tooling. Add `actor_id`/`actor_email`/`actor_role` to `agent_actions` with an index, as **required** arguments to `write_agent_action`. Add the missing audit writes: HITL approve, `dispatch_draft` (covers every engine send at once), Stripe webhook branches. Write `transmit.begun` *before* the first dispatch and key `outreach_begun()` on it.

**Scope reduction:** the `reset_couple` cascade fix (`agent_actions.event_id` → `ON DELETE SET NULL`) **is already done** — W4 had to do it to make the append-only trigger work. Verify, don't redo.

### ~~W11 — Realtime honesty~~ · **DONE**

`onopen` fires a synthetic `reconnected` event (skipped on first open) that triggers each consumer's full refetch — since every event already causes a full refetch, a reconnect-refetch is a complete replay of the disconnect window, which is why no cursor/`Last-Event-ID` is needed. SSE state reported into the shared connection store so a dead stream shows in the banner instead of rendering as a healthy page. 4-consecutive-error probe distinguishes a dead session (401 → redirect) from a blip. Jittered exponential backoff.

### W12 — UX safety · P4 · L · **merge with flow-review Phase 2 + 5**

**The easy half is merged** (error branches, "lost event" states, retry affordances, copy) via the concurrent flow-review session. **The two hard asks are open, and one is the review's single worst finding:**

1. ⬜ **Fire-and-forget mutations.** `DashboardScreen.tsx:359,381` still call `void acceptCandidate(...)` / `void walkCandidate(...)` — no await, no catch, no rollback, with a local optimistic status flip. The UI renders "Confirmed — locked in" when the POST never landed. Await, roll back on failure, surface the error.
2. ⬜ **Accept/Walk are two 50%-wide slabs one pixel apart**, no confirmation, no undo, both irreversible. Separate them; confirm the destructive one.
3. ⬜ **Dialog a11y.** No `role="dialog"`, Escape handler, or focus management anywhere in `app/` (`grep` returns nothing); `PlannerApp.tsx` — home of the couple-account slide-over — has zero diff. Add `role="dialog"`, Escape, focus management, `inert` when closed, and stop keeping "Log out" keyboard-focusable while off-screen.
4. ⬜ Venue preview gets its own history entry; active vendor track goes in the URL. Unhide position/track counters below `md`; 44px tap targets.
5. ⬜ Stop rendering `ApiError.message` at money moments — the friendly fallbacks at every call site are dead code, since `err` is always an `Error` so `err.message` always wins.

### ~~W13 — Input validation and hardening~~ · **D + F** · **DONE** · migration 0052

**Outcome in §10.** All seven items shipped. Kept below for the original framing; where §10 and this paragraph disagree, §10 is what was built.

Validate `slot_key`/`vendor_type` against `core/catalogs.VENDOR_CATALOG` in a `field_validator` (strip + casefold) plus a DB CHECK on `vendors.vendor_type` — today a typo creates a second, permanently unfillable track that still draws `DEFAULT_WEIGHT = 2.0` of the couple's budget envelope, and nothing sweeps for it. Use `Fly-Client-IP` (or rightmost XFF) for rate limiting — Fly *appends* the real IP and the code takes index `[0]`, so a forged header buys unlimited budget against every bucket including the booker portal. Cap chunked bodies. `proxy.ts` fails closed in production when Supabase env is absent (it currently fails *open* — the inverse posture of `core/safety.py`). `html.escape` the unsubscribe page. `require_booker_thread` compares against the stored token and 410s on terminal thread states (**F**: a walked/declined/timed-out vendor keeps a live credential for its full 72h). Replace the booker page's `vendor.model_dump()` with an explicit allowlist mirroring `routes/stay.py:114-133`, dropping `notes`, `budget_per_night_min_cents`, and the whole-wedding-budget fallback.

---

## 5. Migration ledger

| # | Unit | Contents | State |
|---|---|---|---|
| 0047 | W4 | RLS `FOR SELECT`, revokes, enable on 0043/0046, `agent_actions` append-only trigger + FK → `SET NULL` | ✅ **applied** |
| 0048 | W5 | Partial unique index on confirmed candidates | ✅ **applied** |
| 0049 | W7 | `deposits.consumed_event_id` | ✅ **applied** |
| 0050 | W9 | `idx_outreach_messages_message_id` → unique | pending |
| 0051 | W10 | `agent_actions` actor columns *(FK change already done in 0047)* | pending |
| 0052 | W13 | `vendors.vendor_type` CHECK | ✅ **applied** |
| 0053 | *(other session)* | day-of confirmation send states | ✅ applied — **not this plan's**; claimed while W13 held 0052 |

Apply with `uv run python -m scripts.apply_migrations` (does **not** auto-load `.env` — export `DATABASE_URL` first).

**Numbers 0050+ are provisional.** The concurrent session may claim one. Always `ls backend/db/migrations | sort | tail -5` immediately before creating a file. If `apply_migrations.py` errors on a duplicate or out-of-order filename, that is this happening — renumber yours, do not overwrite theirs.

**0050 builds a unique index over existing data — query for violating rows first.** It will fail to build otherwise, and that failure is itself a signal about duplicate inbound handling. (0048 was handled this way; zero violations found.)

---

## 6. Verification

- **Web:** `npm run lint && npm run typecheck && npm run build` — the full gate; there is no JS test runner.
- **Backend:** ruff + `mypy --strict` + focused pytest. **Do not gate on the full suite** — ~73 min, ~54 pre-existing failures on main. Gate each unit on its named test files.
- DB-integration tests share one `DEV_USER` and are **not parallel-safe** — run pytest solo. This matters more than usual with a second session active.
- **DB-gated runs take 5–15 minutes** even for a handful of tests (mock LLM/matching sleeps dominate). Run them in the background; do not assume a hang.

### 6.1 Running against the DB — corrected

Revision 1 said *"never run DB suites against the live Supabase project."* That is **superseded**: the DSN in `backend/.env` is a **throwaway project (ref `fdzovkeghzfyrmdmvplh`) explicitly authorized by the user** for direct migration and test use. Set `ALLOW_TESTS_AGAINST_REMOTE=1` to reach it. The original warning still applies to any *real* project.

Practical gotchas, all hit and confirmed:

- `backend/.env` has a UTF-8 BOM and unescaped `<`/`>` — naive `source .env` breaks. Extract with Python (`encoding='utf-8-sig'`), filter to the `DATABASE_URL=` lines, then `set -a && source`.
- Both DSNs point at the **session-mode** pooler (`:5432`, not `:6543`), which is safe for advisory locks and `LISTEN`.
- **Piping pytest through `| tail` swallows the real exit code.** Read the printed pass/fail summary line, never the shell status.
- A role created to test as a non-BYPASSRLS identity needs its username formatted `<role>.<tenant_id>`, or Supavisor refuses with "no tenant identifier provided." Use a **unique role name per run** — rapid create/drop cycles through the pooler hit a stale role→OID cache.

### 6.2 Test hygiene — new, learned the hard way (N3)

**Some tables are global, not scoped to the test's event or couple.** `email_suppressions` is the one that bit: a DB-gated test exercised the real unsubscribe route, permanently suppressed a *seeded* vendor's address, and the suppression then silently changed which vendors dispatched in a **different** test file — producing a failure that looked like a product bug and was not.

- Any DB-gated test that writes to a global table must clean up in a `finally`.
- Prefer "any row matching the shape" over a hardcoded `slot_key`/vendor when selecting fixtures — shared-DB state makes specific picks non-deterministic.
- The `DEV_USER` all-zero sentinel is freely wiped by convention; that is not the hazard. Global tables are.

### 6.3 CI additions — one done, one pending

1. ✅ **RLS coverage check** (W4) — shipped. Fails on any public-schema table with `rowsecurity = false`.
2. ⬜ **Production-semantics boot check** (W6) — CI boots only with `APP_ENV=test`, so a regression making `assert_production_safety()` unreachable from `create_app()` would ship green. Add a positive boot with `APP_ENV=production` + dummy secrets, and a negative asserting non-zero exit under `AUTH_DISABLED=true`. **Verify whether the W6 CI diff already covers this before writing it.**

### 6.4 Known-failing, do not chase

- `test_coordination.py`: `test_swap_409_when_primary_confirmed`, `test_accept_fills_item`, `test_accept_with_resync_reopens_other_tracks` — pre-existing on main, confirmed by stash-and-compare.
- `mypy --strict` reports pre-existing errors in `scripts/seed_wedding_venues.py:54` and `tests/test_gatekeeper.py:120`. Outside every current diff. Their survival implies CI's mypy step does not cover these paths — worth confirming, since the convention claims `--strict` is enforced.

---

## 7. Explicitly deferred

- **Refund endpoint.** There isn't one — refunds happen out-of-band in Stripe and leave no row here. New capability, not remediation; needs its own design (step-up auth, amount cap, idempotency key).
- **Free-text contact scrubbing.** None exists. W1 closed the envelope leak and W3 gated the remaining free-text fields, so residual risk is narrow. Note in PRICING.md §7 that structured redaction alone does not stop free text, so the doc stops over-claiming.
- **Sourced-vendor list gating.** Vendor *names* are never gated. That is a product question — the gate protects contact channels, not the shortlist. Accept it and correct PRICING.md §7 to claim only what the code does, or scope it separately. Do not fold it into W3.
- **Stripe reconciliation.** Nothing in the codebase ever *reads* Stripe — no `Invoice.retrieve`, no sweep. A dropped webhook wedges a paying couple permanently behind a disabled button. Real, but a new subsystem rather than a fix; W7 narrows the blast radius without closing it.
- **Temporal migration.** `apps/workers/main.py` is a `NotImplementedError` stub with no safety gate. Harmless today; add `assert_production_safety()` the moment it becomes real.

---

## 8. New items — surfaced during implementation, not in the original review

These came out of executing the plan against a real database and a moving tree. None appear in `adversarial-review-2026-08-02.md`.

### ~~N2~~ — stale Cc copy · **DONE**

`ConnectedVendorCard`'s footer no longer claims the couple is copied on an email thread — it now points at the contact details the same card already renders above it, which is accurate regardless of whether W1's digest or W2's eventual thread view is what actually informed the couple.

### N6 — Pre-existing, unrelated test-suite bugs found via W7 regression testing · documented in §0.2

Not caused by, or fixed as part of, this session's work — recorded so nobody spends time re-diagnosing them from scratch or wrongly attributes them to W7:

- `resync_budget_envelopes` (`services/coordination/engine.py:869`) raises a `pydantic.ValidationError` (`SlotSpec` requires `slot_type`/`slot_key`) whenever it runs against a `coordination_items` row created without a `slot_spec` — which is exactly what `test_billing.py`'s own `_add_slots` fixture does. Any test exercising `accept_candidate` (which calls `resync_budget_envelopes`) against `_add_slots`-created rows fails. Either `_add_slots` needs to populate `slot_spec`, or `resync_budget_envelopes` needs to tolerate a missing one.
- `test_quote_outside_band_rejected` asserts `amount_cents=2_900` is rejected as "out of band," but `core/billing.py`'s `validate_quote` has no lower bound by design — `test_billing_policy.py::test_quote_within_band_is_valid` says so explicitly ("there is no lower bound any more"). The two tests actively disagree; one of them is stale.
- `test_add_admin_skips_unknown_email` fails with `InsufficientPrivilegeError: permission denied for schema auth` against the throwaway DB — a DB-role permissions gap, not an application bug.

### N1 — `GET /gatekeeper`'s new `locked` flag has no frontend consumer · S · *fold into W3 or W2*

W3 changed the response contract: when the deposit is unsatisfied the endpoint returns `drafts: []`, `locked: true`, with counts preserved. `GatekeeperScreen.tsx` does not read `locked`, so it falls through to the concurrent session's new empty-state copy: **"Nothing drafted yet — come back once Ellie has pitches ready."**

That is factually wrong in the locked case — the drafts exist, the couple just hasn't paid. Not a security issue (the gate holds), but it misdirects a couple whose actual next step is settling the quote. Add a `locked` branch pointing at Estimates. `summary.drafts_queued` is still populated, so the copy can honestly say how many are waiting.

### N2 — `ConnectedVendorCard` tells couples to reply-all to a thread they are no longer on · S · **user-visibly wrong today**

`web/app/_components/primitives.tsx`'s shared `ConnectedVendorCard` (used by both `ConfirmScreen` and the Tracker) still reads:

> *"You're copied on Ellie's email thread with them — reply-all there to talk directly."*

W1 removed that Cc. The copy is now false for every thread going forward, and it instructs an action that cannot work. Replace with a pointer to the digest (today) or the thread view (after W2). **This is the cheapest real fix on the board and should probably go first.**

### N3 — Global-table test pollution · documented in §6.2

Not a product defect; a testing-convention gap that produced a convincing false failure. Recorded so the next session does not spend the same hour on it.

### N4 — ⚠️ `deposits.status` cannot be set to `'none'` — **RESOLVED, Option A shipped in W7**

Verified live: `quotes_status_check` (migration `0017_quote_accept.sql:22`) constrains `deposits.status` to `('requested', 'approved', 'accepted', 'declined')`. **`'none'` is not a member.**

The review's B6.3 says the documented relock (`POST /admin/couples/{id}/status` with `none`) writes `couples.deposit_status` but *"skips the mirror to `deposits`"*, and prescribes adding the mirror. **That mirror cannot be written** — the INSERT/UPDATE would raise `CheckViolationError`. `couples.deposit_status` has its own separate constraint (`couples_quote_status_check`) that *does* include `'none'`, which is why the two drifted apart in the first place and why nobody noticed.

So W7 step 3 needs a decision before it can be implemented:

| Option | Shape | Trade-off |
|---|---|---|
| **A.** Map relock `none` → `deposits.status = 'declined'` | No migration | Reuses an existing state; loses the distinction between "the couple declined" and "an admin relocked." Audit trail can carry the difference. |
| **B.** Add `'none'` to `quotes_status_check` in 0049 | One migration, aligns the two tables' vocabularies | Introduces a state no existing code reads; every `deposits.status` consumer needs an audit for the new value. |
| **C.** Add an explicit `deposits.relocked_at` and gate `deposit_satisfied` on it | Cleanest semantically — relock is not a quote status | Widest change; touches the money-gate query every path depends on. |

**Recommendation: A**, with the reason recorded in `agent_actions`. It ships inside W7 with no extra migration surface, and the "who relocked and why" question is an audit-trail question (W10), not a status-enum question. B looks tidier and quietly doubles the state space of the money gate.

*This is exactly the class of error the plan's own §5 note anticipates — "query for violating rows first." The same discipline applies to CHECK constraints, not just unique indexes.*

### N5 — Money-panel fallback rendering is unverified · S

`snapshot.py` now returns `counter: null` for unconfirmed vendors, so `liveCostRowsFromTracks` (`web/app/_lib/derive.ts`) takes its pricing-band fallback path on the tracker's running total. **That path has not been exercised against a real payload.** Confirm it renders a sensible band rather than `$0`, `NaN`, or an empty row — and that the running total reads honestly when *no* vendor is confirmed yet.

`web/` has no test runner, so this is `npm run build` plus a manual look at the tracker with an event that has drafts sent and nothing confirmed.

---

## 9. Revision 5 — adversarial review of Revision 4 (2026-08-03)

Every file in both repos' working trees was diff-read against its own claims. What follows is what was **wrong**, not what was checked.

### 9.1 The Revision-4 webhooks regression — RESOLVED, pre-existing

Reproduced in isolation: **5 failed, 3 passed**, all five `postmark webhook: missing/!Basic Authorization header`. Not caused by anything in this plan — `git log` puts the last change to `services/inbound/signature.py` and `tests/test_webhooks.py` in earlier commits, and neither appears in either session's `git status`.

Two stacked causes, both now fixed in `tests/test_webhooks.py`'s `client` fixture:

1. `verify_postmark` gives **Basic auth precedence** over the HMAC secret. The dev `.env` carries real `POSTMARK_INBOUND_USER`/`PASSWORD`, `conftest.py` loads `.env`, and the fixture only cleared `POSTMARK_INBOUND_SECRET`/`RESEND_WEBHOOK_SECRET` — so every inbound test 401'd, including `test_inbound_good_signature_processed`, which sets its own secret and never reaches it.
2. Clearing them with `delenv` fixed only 4 of 5. `apps.api.main` calls `load_dotenv(override=False)` at import, which **re-populates a missing key** but skips a present-but-empty one — so the first test in the file (the one that triggers the import) silently got its credentials back. Switched to `setenv("")`, the pattern `conftest.py` already documents for `DATABASE_URL`.

**Now 8 passed, 0 failed.**

### 9.2 Defects found and fixed

| # | Where | Defect | Severity |
|---|---|---|---|
| 1 | `services/inbound/handler.py` (confirm branch) | Caught `asyncpg.UniqueViolationError` with **no savepoint**, inside the transaction `routes/webhooks.py` opens around the whole handler. Postgres aborts the transaction on the violation, so every statement after the `except` — thread status, notify, audit — raises `InFailedSQLTransactionError` and the **entire inbound message is rolled back and lost**, on every retry. Wrapped in a nested `conn.transaction()` (savepoint). | High |
| 2 | `services/inbound/handler.py` (tier-2 auto-accept) | W5's "wired into all four confirm paths" missed a **fifth**, hidden inside the *counter* branch. Unguarded against 0048's unique index → uncaught violation → same transaction poisoning as #1. Given the same guard + savepoint + log-and-skip shape. | High |
| 3 | `services/coordination/drafts.py::dispatch_draft` (B7) | Compared the current rank-1 vendor's address via `core.billing.vendor_contact_email` against a `to_address` produced by `_vendor_contact`. **The two disagree by design**: `_vendor_contact` reads only `booker_email` and *synthesizes* `booking@<slug>.example.com` otherwise; `vendor_contact_email` also honors `contact_email` and returns `None` otherwise. Net effect: (a) every **couple-added vendor** (`insert_couple_vendor` writes `contact_email`, never `booker_email`) mismatched → first pitch refused and marked `send_failed`; (b) an emailless vendor returned `None` → check skipped entirely, which *is* the B7 case. Now compares like-for-like via `_vendor_contact` and fails closed. | High |
| 4 | `apps/api/routes/deposit.py::request_quote` | W7's `consumed_event_id` is permanent by design, but `request_quote` resets the (one-per-couple) deposit row for a **new** quote without clearing it — so a repeat customer pays again and `initialize_engine` still 409s `quote_already_consumed: … request a new one`, which is exactly what they did. Cleared, together with `invoice_id`/`invoice_url`/`paid_at`: clearing the binding alone would let a stale `paid_at` satisfy `accept_quote`'s payment guard against the new amount. Safe against B6.2 — status is back to `requested`, so `deposit_satisfied` is false until re-approval *and* payment. | High |
| 5 | `conftest.py` | Pins `ENGINE_ENABLED`/`EMAIL_MODE`/`STORAGE_MODE`/`RATE_LIMIT_ENABLED`/`APP_ENV` but **not `LLM_MODE`**. The dev `.env` carries `LLM_MODE=cli`, which shells out per `why_match` (x4/track) and per draft. CI has no `.env` and has always run mock — so local and CI exercised **different code paths**, local DB runs took ~10 min/file burning full timeouts, and a run wedged at zero CPU with an idle DB for 20 minutes. Pinned to mock. `test_gatekeeper.py`: hang → **9/9 in 2m23s**. | High (harness) |
| 6 | `services/handoff/scan.py::_claim_thread` | A `selected_sending` claim row that outlives its send blocks that thread's hold-confirmation **permanently and silently** — nothing reaps it (unlike `dispatch_draft`'s `'sending'`, which `auto_dispatch_drafts` retires) and each tick just `continue`d. Auto-reclaiming would risk double-mailing a confirmed vendor, so the claim stays; it now logs a warning naming the row and the remedy. | Medium |
| 7 | `apps/api/routes/drafts.py::cancel_draft` | The new WHERE-guard turned a double-clicked Cancel into a 409 reading *"draft changed status concurrently"*, which is untrue. Added `'cancelled'` to the allowed set: idempotent again, race guard intact. | Low |
| 8 | `tests/test_threads.py` | `test_post_message_ccs_couple_and_replies_to_vendor_not_couple` had its assertions inverted by W1 but kept its name — a W1 regression guard whose name claims the opposite of what it guards. Renamed with the reason recorded. | Low |
| 9 | `web/app/admin/(console)/page.tsx` | W7 made `POST /admin/couples/{id}/status` 422 on `'accepted'`, but the relock dropdown still offered it — and **preselected** it for any accepted couple, so the default action always failed. Split `SETTABLE_STATUS_KEYS` out of the display list and fixed the preselect. | Medium |
| 10 | `web/app/_lib/api.ts` | `ThreadsApi.reply` typed as returning `OutreachMessageApi`; the route returns `{message, message_id}`. Harmless until W2 gave it a real consumer. Corrected. | Low |
| 11 | `web/app/_components/ThreadsPanel.tsx` | A sent reply showed "Sent." but never appeared — `useOutreachThread` caches under `thread:<id>`, so it stayed missing across close/reopen too. Added `refreshThread()`. | Medium |
| 12 | `tests/test_webhooks.py` | See §9.1. | High (masked 5 tests) |

### 9.3 Found, deliberately NOT fixed

- **W10 is not fully done.** Revision 4 marks it complete, but two of its listed items were never implemented: the **HITL-approve audit write**, and *"write `transmit.begun` before the first dispatch and key `outreach_begun()` on it."* `outreach_begun()` still keys on `engine.transmit_initial_wave`, which `routes/drafts.py` writes **after** the dispatch loop — so a crash mid-wave leaves vendors emailed while the refund ladder still reports the full refundable balance. Not fixed here because the prescribed fix (write the marker first) forfeits a couple's refundable balance even when **zero** emails went out; keying it on proof that at least one message left is the honest shape, and that is a money decision, not a review-pass edit.
- **§6.3.2 (production-semantics boot check) is still open.** The Revision-4 CI diff adds the RLS coverage audit only; it does not add the `APP_ENV=production` positive/negative boot check. Revision 4 asked for this to be verified — it is not covered.
- **`test_reset_wipes_planner_state`** fails only when `test_billing.py` runs first, with `active_event_exists` — `test_admin.py` has no event-wiping fixture, so it inherits DEV_USER's leftover event. Passes alone in 5.09s. The §6.2/N3 class, unrelated to any diff; added to the ledger so nobody re-diagnoses it.
- **`apps/api/routes/couples.py.tmp.21452.b00b665cd4d5`** — a 0-byte stray from 2026-06-28 sitting in the routes package. Left alone per §0.1 (do not touch another session's files); safe to delete.

### 9.4 Verified correct as claimed

Read adversarially and found sound: `auth.py`'s tri-state `_is_db_admin` (only caller is `is_admin`; `request.state.user_email_verified` read via `getattr` with a fail-closed default; `mypy --strict` proves no stale call sites) · `admin.set_status`'s `DEPOSIT_TRANSITIONS` mirror (`assert_transition` no-ops on `from == to`, so a repeated relock doesn't 409; the couple's own accept path is untouched) · `_decide_quote`'s ordering (the invoice-issued 409 does fire before the same-status skip) · `initialize_engine`'s binding UPDATE (exclusive under concurrency without `FOR UPDATE` — READ COMMITTED re-checks the WHERE after the row lock; and it cannot 409 a legitimate caller, since `deposit_satisfied` already proved an `accepted` row exists) · migrations 0049–0051 (all `if not exists`, all applied, all objects verified present on the live DB) · `_CLAIM_MARKER` identical in both files · the claim row is invisible to `thread_reply_headers` (filtered by `payload->>'message_id' is not null`) · `post_message`'s reordering (no use-before-assign, response shape unchanged) · `useDialogA11y` (ref-not-dependency for `onClose` is correct; `inert` is cleared before the focus effect runs) · `coordination.py`'s three `UniqueViolationError` catches (all raise, aborting the request transaction — no savepoint needed, unlike #1/#2) · `events.py::create_event`'s catch (autocommit, not in a transaction).

### 9.5 Gates

- **Backend** `ruff check` clean on all 39 changed Python files. `mypy --strict apps core services` — **161 files, 0 issues** (the CI-enforced scope; the residual `tests/`+`scripts/` strict errors noted in §6.4 are outside `ci.yml`'s `mypy apps core services`, and were confirmed pre-existing against `HEAD`).
- **Backend tests**, all DB-gated against the throwaway project, `-p no:randomly`: `test_webhooks.py` **8/8** · `test_gatekeeper.py` **9/9** · `test_handoff.py`+`test_dispatch_claim.py`+`test_threads.py` **25/25** · `test_admin.py` alone **22 passed, 1 failed** (`test_add_admin_skips_unknown_email`, §0.2) · `test_billing`+`test_admin`+`test_estimates_seal`+`test_unsubscribe`+`test_link_tokens`+`test_safety`+`test_rls` **105 passed, 6 failed** — all six pre-existing and accounted for (3x `resync_budget_envelopes` SlotSpec, `test_quote_outside_band_rejected`, `test_add_admin_skips_unknown_email`, `test_reset_wipes_planner_state`).
- **Web** `npm run lint` OK · `npm run typecheck` OK · `npm run build` OK. **No browser/visual check was performed** — the frontend fixes above are logic-level only, and N5 (money-panel fallback rendering) remains unverified exactly as Revision 4 left it.

---

## 10. Revision 6 — W8 and W9 remainders (2026-08-03, later same day)

Picks up exactly what Revision 5 left open in W8 and W9. Everything Revision 4/5
claimed done in those two units was read as it currently stands before being
touched; none of it was redone.

### 10.1 W8 — draft/candidate coherence · **all six remaining items done**

**Files** `services/coordination/engine.py` · `services/coordination/drafts.py` ·
`services/coordination/__init__.py` · `apps/api/routes/events.py` ·
`apps/api/routes/coordination.py`

1. ✅ **`dispatch_draft`'s no-candidate branch marks `send_failed` and warns.** It
   returned `None` with the row still `'drafted'`, so the 300s sweep re-picked it
   on the very next pass and every pass after that, forever, logging nothing —
   a track the couple can see queued in their tracker, structurally guaranteed
   never to send. `'send_failed'` is the bucket 0038 already created for exactly
   this; `send_attempts` is deliberately untouched (no provider was involved).
   No dedicated alerting exists in this codebase, so the alert is a
   `logger.warning` naming the draft and the item — the same level the
   stuck-`'sending'` reaper and `scan.py`'s claim-block use for the same class.
2. ✅ **`resync_budget_envelopes` cancels the drafts of tracks it re-candidates.**
   Gated tracks sit at `'drafted'` for days after transmit
   (`services/coordination/gating.py`), so a budget edit in that window deleted
   the rank-1 candidate and stranded the draft — which then hit item 1's forever
   loop. Only `'drafted'` rows are cancelled: `'sending'` is a live claim
   somebody else owns, and `'sent'` already left the building. Reported as
   `drafts_cancelled` in the summary bag.
3. ✅ **The FULL `SlotSpec` is re-derived on a brief edit, not just
   `fee_max_cents`.** `resync_budget_envelopes` now re-runs `_slot_spec_for` —
   the same function kickoff uses — and compares the whole model, so date, city,
   origin, radius, must-haves and the room-block ask all move with the brief. A
   couple who moved June/Whistler → September/Tofino previously kept every track
   matching on the old date and the old city, and a vendor confirmed against
   that stale spec was booked for a wedding that no longer existed on that date,
   in that place, with no error anywhere. **Deliberate consequence:** an explicit
   `slot_spec` overlay posted to `POST /coordination` is dropped the next time
   the brief moves — the live brief is the couple's own statement of intent, and
   a stale overlay outranking it is the bug, not the feature.
4. ✅ **Couple-typed date/region changes route through `cascade_resync`.**
   `cascade_resync`'s `new_target_date` is now optional: the vendor-driven caller
   still passes the date (and this still writes it onto the brief), while
   `patch_event` passes none because the PATCH already wrote it, and calls it
   purely to reopen the tracks. Fires only when `target_date` or `region`
   actually moved — the two facts every pitch email states outright.
5. ✅ **Track closure on roster shrink, 409 when booked.** New
   `close_coordination_item` (it closes the **outreach threads**, which the FK
   cascade leaves orphaned but live, then deletes the item; drafts and candidates
   cascade on their own) and `close_removed_roster_tracks`, driven from
   `patch_event` when the roster set changes. `wanted_slots(brief)` was extracted
   out of `ensure_items_for_event` so the closing side decides what is unwanted
   with the exact rule that decided what to open. `TrackConfirmedError` → 409
   `track_confirmed` from both the PATCH and the pre-existing
   `DELETE /coordination/{item_id}`, which until now deleted a booked track
   unconditionally.
6. ✅ **`cascade_resync`'s candidate reset scoped to `reaching_out`/`awaiting`.**
   `status <> 'confirmed'` also swept up `'declined'` and `'dropped'`, so every
   cascade resurrected vendors the couple had explicitly passed on. A date change
   invalidates a conversation in progress; it does not un-make a decline.

**Also, while in there:** `_spec_of()` defaults `slot_type`/`slot_key` from the
item row's own (authoritative) columns before validating the stored spec — the
same defaulting the read path in `_build_item` already does. That closes **N6's
first bullet**: the three `test_billing.py` failures caused by
`resync_budget_envelopes` raising `pydantic.ValidationError` against rows created
without a `slot_spec`. The other two N6 items are untouched and still open.

`_budget_relevant` widened to `_spec_relevant` (adds `target_date`, `region`,
`must_have`, and the extras keys `_slot_spec_for` reads). `flow_state` is
deliberately still outside the gate, so the planner's every-step navigation PATCH
short-circuits exactly as before — covered by a test.

### 10.2 W9 — send-path discipline, day-of half · **both items done** · migration **0053**

**Files** `services/dayof/confirmations.py` · `apps/api/routes/dayof.py` ·
`apps/workers/engine.py` · `services/dayof/__init__.py`

1. ✅ **`send_confirmation` converted to claim/send/settle.** Same shape as
   `dispatch_draft` and `handoff/{scan,emails}.py`: claim commits
   `'pending' → 'sending'`, the provider call runs with no transaction open,
   settle commits `'sending' → 'sent'` plus the message id, notify and audit. On
   a clean provider failure the row reverts to **whatever it was before the
   claim** (not unconditionally to `'pending'` — a failed manual resend of an
   already-`'sent'` row must not re-arm the sweep), or to `'send_failed'` once
   `MAX_SEND_ATTEMPTS` is reached. `reap_stuck_sends` parks rows a crash left
   claimed, mirroring `auto_dispatch_drafts`' reaper; a stuck `'sending'` row
   would otherwise be invisible to `due_confirmations` forever with nothing ever
   saying so.
2. ✅ **`due_confirmations`' `FOR UPDATE SKIP LOCKED` removed.** It read like the
   double-send guard and was not one: every caller runs it in autocommit, so the
   locks were released the instant the SELECT returned, well before any send. It
   is now an honest snapshot, matching `scan.py`'s `due_selected`; the claim is
   the guard.
3. ✅ **`dayof.py::resend_confirmation` no longer sends inside a transaction**
   (the plan's `dayof.py:333-345`). The handler brackets `send_confirmation` with
   two short transactions instead of wrapping it in one, and passes
   `allow_resend=True` — the sweep may only claim `'pending'`, but re-sending an
   already-sent confirmation is what the button is *for*. `'sending'` stays
   unclaimable either way, so the second of two rapid clicks 409s instead of
   mailing the vendor twice. **Behaviour change worth knowing:** the endpoint now
   409s (`resend_unavailable`) where it used to return 200 having silently sent
   nothing — e.g. a vendor with no email on file.
4. ✅ The engine tick and `tests/test_dayof_confirmations.py` had their wrapping
   `conn.transaction()` removed — asyncpg nests that as a savepoint, which
   silently reinstates the exact bug.

**Migration 0053, not 0052.** The concurrent session created
`0052_vendor_type_check.sql` (W13) two minutes before this one; `apply_migrations`
does *not* error on a duplicate numeric prefix, so §5's "it will error on a
duplicate" is wrong — **check `ls db/migrations | tail` yourself, the runner will
not tell you.** Mine was renumbered to 0053, its stale `schema_migrations` row
deleted, and re-applied. 0053 adds `'sending'`/`'send_failed'` to
`dayof_confirmations_status_check`, plus `send_attempts` and `claimed_at`.

### 10.3 Tests

Two new DB-gated files, both passing in full:

- `tests/test_dayof_claim.py` — **10 passed, 0 failed** (26.8s). Proves the
  double-send is closed (`test_a_second_send_of_the_same_row_is_a_noop`), that a
  claimed row is invisible to the sweep, that a clean failure is retryable, that
  a *failed resend* does not re-arm the sweep, that the reaper parks a crash but
  spares a fresh claim, and that the settled state is visible to a second
  connection (the contract-inversion guard).
- `tests/test_track_coherence.py` — **11 passed, 0 failed** (32.1s). One test per
  W8 item, each written to fail against the old code: the forever-retried draft,
  the stranded gated draft, date+city re-derivation, the no-churn case, the
  couple-typed cascade (which also asserts a `'declined'` candidate survives it),
  the `flow_state` no-op, roster-shrink closure, the two 409s, and the
  orphaned-thread close.

### 10.4 A test-isolation hazard worth adding to §6.2

DB-gated tests are documented as not parallel-safe, and this session proved how
sharp that is: the concurrent session ran pytest repeatedly during this work, and
each overlap produced a different, entirely plausible-looking set of failures in
files this work had touched — 5, then 11, then 7 failures across three runs of
the *same batch against the same code*. All of it came from the `DEV_USER`
sentinel: a dozen files delete `where user_id = DEV_USER` in an autouse fixture,
so two runs delete each other's rows mid-test.

**The four signatures, all seen here.** Learn them; each one looks exactly like a
product bug the first time:

| Symptom | What actually happened |
|---|---|
| `POST /api/events` → 409 `active_event_exists` | the other run created DEV_USER's one allowed active event |
| `ForeignKeyViolationError: Key (event_id)=… is not present in table "events"` | the other run's cleanup fixture deleted your event mid-test |
| `UniqueViolationError: uq_events_one_active_per_user` | the other run inserted between your delete and your insert |
| `QueryCanceledError: canceling statement due to statement timeout` **in a fixture** | the other run holds row locks on DEV_USER's rows; your `delete from events` blocks until Supabase's `statement_timeout` fires |

The last one is the nastiest: it fails in *setup*, so the reported failure names a
test whose body never ran. The general tell is that the failure **set changes
between identical runs** — treat that as contamination, not a regression, and
re-run in a quiet window. Sampling `tasklist /FI "IMAGENAME eq pytest.exe"` for
the duration of a run and asserting it never exceeds 1 is a cheap way to know
which kind of result you are looking at.

`events.user_id` carries **no FK** (0001), so any test that does not go through
the HTTP API can simply own a `uuid4()` user and be completely immune.
`test_track_coherence.py`'s `owner` fixture does this and is the pattern to
copy. Only tests driving `TestClient` are stuck with the sentinel, because
`AUTH_DISABLED` pins them to it.

### 10.4b A date-dependent time bomb in `test_dayof_confirmations.py` — found and fixed

The one failure that survived a *verified-clean* batch run (max concurrent pytest
= 1) was `test_ensure_idempotent_then_send_marks_sent`, and it was **not**
contamination and **not** caused by this work — it was a literal date going stale.

`_init_transmit` (`tests/test_engine.py`) hardcodes a `2026-08-15` wedding.
`ensure_confirmations` deliberately only schedules offsets **still in the
future**, so once real time crossed inside 14 days of that literal — on
**2026-08-02** — the `T-14d` row stopped being created and the count fell from 3
to 2, against an `assert n1 >= 3`. Proved with no database at all:

```
now 2026-08-04 · target 2026-08-15
  T-14d 2026-08-01  future=False   <-- silently dropped
  T-3d  2026-08-12  future=True
  T-1d  2026-08-14  future=True
```

Fixed locally in `test_dayof_confirmations.py` via `_push_wedding_out()`, which
re-anchors the brief's `target_date` on `now() + 90d` before the ensure pass, so
the assertion holds for the right reason permanently. Fixed here rather than
left as "pre-existing" only because this session had already edited that file —
leaving it red would make it look like this work's fault.

**`_init_transmit`'s literal is shared by several test files and is still a live
time bomb for all of them** (`test_escalate_final_marks_escalated` passes today
but has the same dependency). Anchoring it on `now()` in `tests/test_engine.py`
is the real fix; it was left alone here because that file is inside the
concurrent session's blast radius (§0.1).

### 10.5 Gates

- `ruff check services/ apps/ tests/ core/` — clean.
- `mypy --strict apps core services` — **161 files, 0 issues** (the CI-enforced scope).
- **Full regression batch, verified-clean window (concurrency sampled at 1 for the
  whole run): `test_track_coherence` + `test_dayof_claim` +
  `test_dayof_confirmations` + `test_dayof_worker` + `test_dispatch_claim` +
  `test_events_extensions` → 38 passed, 0 failed** (3m19s).

  It took three attempts to get that window. Attempts 1 and 2 sampled 2
  concurrent pytest processes and reported 1 and 2 failures respectively, in
  *different files each time* — the §10.4 signature. Only the sampled-clean
  attempt is reported above. Sampling concurrency alongside the run is what made
  the difference between "there is a regression somewhere" and a green result;
  without it, the two contaminated attempts would have sent this work chasing
  three separate phantom bugs.

### 10.6 Left open, deliberately

- **`cascade_resync` still skips the venue track**, including on a couple-typed
  *region* change — where the venue is arguably the most wrong thing on the
  board. The plan asked for "an equivalent call", so the semantics were kept
  identical to the vendor-driven caller rather than widened. Reopening a booked
  venue on a brief edit is a money decision (deposits, holds, a signed contract),
  not a review-pass edit. **Flagged for a product call.**
- **`close_removed_roster_tracks` raises rather than partially closing.** If any
  removed category is booked the whole PATCH 409s and rolls back, so the couple's
  roster is never half-applied. The alternative — close what you can, skip the
  booked one — leaves the couple believing the edit landed.
- **`CoordinationApi.remove` still has no frontend caller.** The backend close
  path is now correct and reachable; wiring a button to it is a frontend gap and
  was out of scope here.
- Everything else in W9 (`threads.py`, `handoff`, the inbound dedup index,
  `cancel_draft`) was already done in Revisions 4/5 and was not re-touched.

---

## 11. Revision 7 — W13 (input validation and hardening), 2026-08-03

> **Renumbered from a "## 10." collision**: this section and §10 (W8/W9) were written concurrently by two parallel agents that both landed on the same free section number and both labeled their top-of-file note "Revision 6" — the top blurb below was rewritten as "Revision 7" and this section as "§11" so the two coexist instead of one silently overwriting the other. Content is otherwise exactly as the W13 agent wrote it.

All seven items implemented and tested. Migration **0052** applied to the throwaway project.

### 11.1 What shipped

| # | Item | Where | Outcome |
|---|---|---|---|
| 1 | `slot_key`/`vendor_type` allowlist | `core/catalogs.py` · `apps/api/routes/coordination.py` · `db/migrations/0052_vendor_type_check.sql` · `core/schemas.py` | `VENDOR_CATALOG_IDS` / `VENDOR_TYPES` / `SLOT_KEYS_BY_TYPE` derived **from** `VENDOR_CATALOG` (no second list), plus `normalize_catalog_key` (strip + casefold), `validate_vendor_type`, `validate_slot`. Wired into `SlotCreate` (a `model_validator`, not two `field_validator`s — see below) and `CoupleVendorCreate.vendor_type`. CHECK constraint on `vendors.vendor_type` built **without** `NOT VALID`, so all 513 live rows were verified as it was created. |
| 2 | Rate-limit IP spoofing | `apps/api/middleware.py::_client_ip` | `Fly-Client-IP` first (Fly sets it and strips any inbound copy), else the **rightmost** `X-Forwarded-For` hop. Both only under `TRUST_PROXY`. |
| 3 | Chunked body cap | `apps/api/middleware.py` | Guard converted `BaseHTTPMiddleware` → **pure ASGI**; `_capped_receive` counts bytes as they arrive and raises `_BodyTooLarge`, answered as 413 if the response has not started. |
| 4 | Frontend fail-closed | `web/proxy.ts` | Production + missing Supabase env now redirects **every** gated route to `/login` (`/admin/login` under `/admin`), not just `/admin`. Dev still fails open, loudly. |
| 5 | Unsubscribe HTML escaping | `apps/api/routes/unsubscribe.py` | **Was not already done.** `html.escape` on the rendered address. |
| 6 | Booker token terminal state | `apps/api/booker_auth.py` | `secrets.compare_digest` against the stored `booker_token` (401 `link superseded`), and 410 on a terminal thread **or** candidate status. |
| 7 | Booker page allowlist | `services/booker/page.py` | `vendor.model_dump()` → `_public_vendor()` (10 keys); `ask.room_block` → `_ROOM_BLOCK_FIELDS`; whole-wedding-budget fallback deleted from `candidate_fee`. |

### 11.2 Decisions worth preserving

- **The CHECK is on `vendors.vendor_type` only.** A composite `(slot_type, slot_key)` constraint on `coordination_items` **cannot build**: the live DB holds a stray `('venue','venue')` item (2026-07-17, 4 candidates, `status='planning'`, never fillable) beside that event's real `('venue','main_venue')` anchor. That row is a real couple's data; sweeping it is a separate, data-touching decision. Ingress is closed at the Pydantic layer instead, so no new stray can be created. **This is pattern D caught in the wild, not in theory.**
- **`SlotCreate` validates the pair, not two fields.** `('venue','photo')` and `('vendor','main_venue')` are each built from two individually-legal halves and are each an unfillable track.
- **Normalize rather than reject on whitespace/case.** The couple never types these — the frontend posts catalog ids — so a stray space is a client bug, and silently opening a duplicate track is far worse than accepting the obvious intent.
- **Pure ASGI was required, not preferred.** `BaseHTTPMiddleware` owns the request's receive channel to implement its own body caching and never hands the raw callable over; a chunked body cannot be counted without it. `test_catalogs.py::test_every_slot_the_planner_can_post_is_accepted` guards the *other* half of the allowlist — that it does not 422 legitimate planner traffic (all 17 `SlotKind` values verified against `slotMapping()`).
- **Token comparison makes re-issue a real revocation.** `dispatch_draft` already overwrites `booker_token` on every send, and `idx_outreach_threads_booker_token` has implied uniqueness since 0004 — nothing enforced it. Also observed: `mint_booker_token` carries only `exp` at one-second resolution and no `jti`, so two mints in the same second are byte-identical. Harmless (the token is still the current one), but it means the claim set is fully deterministic given `(thread_id, exp-second, secret)`.
- **`estimate_received` is deliberately not terminal.** `handle_inbound`'s confirm branch leaves the thread there with the candidate at `confirmed` — locking the winning vendor out of their own portal would have been the obvious way to get item 6 wrong. Covered by `test_confirming_vendor_keeps_their_portal`.
- **Candidate status is checked alongside thread status.** `walk_candidate` declines the *candidate* and leaves `outreach_threads.status` untouched, so a thread-only check would have missed exactly the walked vendor finding F names.

### 11.3 Test results

- **Offline, W13-specific: 49 passed, 1 skipped.** `test_catalogs.py` 9/9 (5 new) · `test_middleware.py` 14/14 (9 new: 4 chunked-cap, 5 client-IP) · `test_booker_auth.py` **13/13, new file** · `test_booker_offer_page.py` 8/8 (5 new) · `test_unsubscribe.py` 6 passed + 1 DB-skipped (1 new).
- **Full offline suite after the ASGI conversion: 641 passed, 209 skipped, 0 failed** (excluding `test_llm_cli.py` and `test_budget_resync.py` — the latter cannot import, see below).
- **DB-gated: 5 passed** — `test_migrations.py::test_0052_rejects_an_out_of_catalog_vendor_type` (new; probes `photoo`/`Photo`/`photo `/`bar`, rolled back) plus `test_booker.py`'s `test_live_thread_serves_its_offer_page` / `test_walked_vendor_loses_the_portal` / `test_superseded_token_stops_working` (all new) and `test_invalid_token_401`.
- **Gates:** `ruff check apps core services tests db` clean · `mypy --strict apps core services` — **161 files, 0 issues** · `web`: `npm run lint`, `npm run typecheck`, `npm run build` all clean.

**Was known-failing at the time this was written — now resolved.** `test_booker.py`'s three pipeline tests (`test_hold_sets_until_and_releases_gated`, `test_confirm_locks_candidate`, `test_counter_date_shift`) briefly failed at `_init_transmit`'s `POST /api/events` while W8/W9 (§10) was still mid-refactor in the same file. Once that work finished, `_budget_relevant` turned out to have been deliberately renamed to `_spec_relevant` (its scope broadened from budget-only to full SlotSpec re-derivation — see §10.1 item 3) — `tests/test_budget_resync.py`'s import wasn't updated for the rename, which blocked test *collection* entirely (an `ImportError`, not a real failure), silently taking these three unrelated booker tests down with it since pytest aborts the whole collection on one bad import. Fixed by updating the import and the one assertion whose expected value the broadened scope legitimately changed (`preferred_amenities` is now spec-relevant, correctly — see the updated test file). The W13 booker tests were still worth rewriting to build their own event/vendor/thread rows rather than drive the sourcing pipeline, independent of this — both because the pipeline adds two minutes to a dependency-level assertion and because DEV_USER's coordination rows are shared and get wiped mid-run by parallel sessions (§6.2/N3).

### 11.4 Deliberately not done

- **No sweep of the stray `('venue','venue')` item.** Ingress is closed; removing existing data is a separate call with a real couple's event attached to it.
- **No validator on `EventBrief.extras['vendor_roster']`.** A typo there is already inert — `ensure_items_for_event` filters the roster against a fixed tuple, so an unknown entry opens no track rather than a phantom one. Worth noting that tuple is a *third* copy of the category list (`core/catalogs.py`, migration 0052, `services/coordination/engine.py:240-255`); folding it into `VENDOR_CATALOG_IDS` is a small, separate cleanup.
- **`Fly-Client-IP` is trusted without an allowlist of proxy IPs.** Correct on Fly (it strips inbound copies), and `TRUST_PROXY` is opt-in — but it would be wrong behind a proxy that does not. Documented in `_client_ip`'s docstring rather than solved.
