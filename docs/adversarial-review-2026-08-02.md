# Adversarial review — Ellie, 2026-08-02

14 independent adversarial reviewers, one per persona, read the codebase static (no servers, no live DB, no network). ~110 raw findings, deduped here to 52. Every claim below is anchored to code someone actually read; I re-verified the eight blockers myself and corrected two agent reports in the process (see §5).

Scope: `backend/` @ migrations 0001–0046, `web/`. Note the repo is at **0046**; `CLAUDE.md` still says 0041.

---

## 1. The seven systemic patterns

The individual bugs cluster into seven root causes. Fixing the pattern is worth more than fixing the instances, because in every case the instances outnumber what any one review found.

### A. The invariant is enforced at one call site, not at the layer

This codebase repeatedly finds a bug, fixes it where it was found, and leaves the identical bug live at two to four sibling call sites. Four separate instances:

- **One-confirmed-vendor-per-track.** Guarded in `relabel_candidate` ([coordination.py:1045-1058](backend/apps/api/routes/coordination.py#L1045-L1058)) with a comment spelling out exactly what goes wrong without it — and unguarded in `accept_candidate` ([:693](backend/apps/api/routes/coordination.py#L693)), `add_own_vendor(mode='booked')` ([:490](backend/apps/api/routes/coordination.py#L490)), and `handle_inbound` ([handler.py:581](backend/services/inbound/handler.py#L581)). No DB constraint underneath any of them.
- **Send-inside-transaction.** Migration [0038](backend/db/migrations/0038_outbound_draft_send_states.sql) exists *because* this caused duplicate vendor outreach in production. It was fixed in `dispatch_draft` and left live in `threads.post_message` ([threads.py:217](backend/apps/api/routes/threads.py#L217)), `dayof.resend_confirmation` ([dayof.py:341](backend/apps/api/routes/dayof.py#L341)), and `handoff/emails.send_selected` ([emails.py:129](backend/services/handoff/emails.py#L129)).
- **The `pending → confirmed` fix.** Removed from the state machine with a thorough write-up of the refund abuse it enabled — but `reaching_out → confirmed` and `awaiting → confirmed` are still open on the same route (blocker B4).
- **UI fixed, route not.** `CoordinationScreen.tsx:1452-1461` documents removing the Confirm *button* for precisely the abuse `POST /accept` still permits.

**Fix direction:** DB constraints and shared helpers, not per-site `if` statements. A partial unique index would have closed the first one at all four sites simultaneously.

### B. Redaction applied in JSON while the same data ships by another channel

- The contact gate withholds vendor email from the API; every pitch email is `To: vendor, Cc: couple` ([drafts.py:865](backend/services/coordination/drafts.py#L865), verified). Both parties hold both addresses from the first send.
- The Estimates seal removes figures from the DOM correctly — and the API returns them ([coordination.py:88-116](backend/apps/api/routes/coordination.py#L88-L116), verified: only `vendor.attributes` contact keys are filtered; `fee_min_cents`, `fee_max_cents`, `pricing` pass through untouched).
- `redact_vendor_contact` filters five attribute keys. `website` is not one of them — and the sourcing pipeline scrapes the vendor's email *from* that website ([enrich.py:273](backend/services/sourcing/enrich.py#L273)).
- The booker page redacts nothing at all: `vendor.model_dump()` wholesale, including internal buying notes that name competing vendors and their relative prices.

**Fix direction:** entitlement belongs at the serializer, once, keyed on a predicate — not at the render layer per screen.

### C. Silent degradation, in a system designed for honest errors

The mock-fallback layer was deliberately removed so failures surface. Six ways they don't:

| Failure | What an operator sees |
|---|---|
| Pooled DSN for SSE | `LISTEN` attaches, health probe passes, zero events forever |
| Advisory lock stranded by Supavisor | One INFO line at boot, then silent campaigning forever |
| Engine supervisor raises while holding the lock | No tick runs anywhere in the fleet; no other machine can ever win |
| SSE stream dies | Connection banner is blind to SSE entirely; page looks healthy |
| Stripe invoice creation fails | `except Exception` swallows it; the approval already committed |
| Gated track loses its candidates | `dispatch_draft` returns `None` on every sweep, forever |

`/health` and `/ready` are green in all six. Neither reads any engine state.

### D. Free strings where an enum belongs

`vendor_type`, `slot_type`, `slot_key` are unvalidated text at the Pydantic layer, the route, and the DDL. `core/catalogs.py` holds the real allowlist and **no write path consults it**. A typo or a trailing space creates a second, distinct track that the matcher (`where vendor_type = $1`, case- and whitespace-sensitive) can never fill — and that still draws `DEFAULT_WEIGHT = 2.0` of the couple's budget envelope away from the real tracks. Nothing sweeps for it, nothing alerts.

### E. Check-then-act under READ COMMITTED with no constraint underneath

Systematic across ~40 mutating handlers (full classification table in §4). The money path in `deposit.py` is the conspicuous exception and is genuinely well-built — `FOR UPDATE`, WHERE-guarded invoice-once, a real dedup ledger sharing the settlement's transaction, a Stripe idempotency key. That is proof the team knows the pattern; it just wasn't generalized.

**No endpoint anywhere accepts a client idempotency key.** The only one in the codebase is server-derived and outbound.

### F. Public surfaces authenticate but don't authorize

The booker token is cryptographically sound — HS256, pinned algorithm, per-purpose `typ` claim, dev-default rejected at boot. Then `require_booker_thread` checks only that the thread *row exists*: no status check, no comparison against the stored token, no revocation. A vendor who was walked, declined, or timed out keeps a live credential for the rest of its 72h and can still `/confirm`, `/hold` (which fires the couple's entire gated outreach wave), and `/talk`.

### G. Entitlement, not authorization

Worth stating plainly because it changes the remediation shape: **ownership scoping is sound.** Every authed handler filters on `user_id` and re-verifies nested ids against their verified parent. Reviewers swept all 18 route modules and found no cross-tenant read in any authenticated route. The failures are "the right user gets their own data at the wrong time" and "the counterparty gets data they're entitled to later."

The two exceptions are real cross-tenant holes and both come from RLS, not from route code (B5).

---

## 2. Blockers — do not launch with these open

**B1 · The anti-disintermediation gate is void.** Every vendor pitch is one email addressed `To: vendor, Cc: couple`. The vendor reads the couple's address off the Cc line; the couple reads the vendor's off the To line. From the first send, before anyone types anything. The application then spends considerable code withholding, in JSON, what it already delivered by SMTP. `services/handoff/emails.py` documents the Cc as settled design while the surrounding module works to withhold exactly what it discloses — this is two product decisions that were never reconciled, not a coding slip.
`drafts.py:790,865` · `resend.py:81-88` · `threads.py:215,225`

**B2 · The Estimates seal fails at the API.** The DOM half is genuinely airtight — `SealBar` renders one empty `aria-hidden` span, no title, no data attrs, nothing server-rendered. But `GET /api/events/{id}/coordination` returns `fee_min_cents`, `fee_max_cents` and `pricing` for every candidate to an unpaid couple, and the client-side total is pure math over that payload. Two easier routes need no dev tools at all: the **Tracker** nav tab renders the running total as a `text-3xl` headline with no gate (`live` is absent from `GATED_STEPS`), and the Venues/Vendors browse steps show every vendor's price band. The locked page also fetches its own sealed data on load.
`coordination.py:88-116` (verified) · `PlannerApp.tsx:173` · `DashboardScreen.tsx:632` · `CoordinationScreen.tsx:1091`

**B3 · Two vendors confirmed on one coordination track.** Four unguarded write paths, zero constraints. Sequentially, not just under concurrency: vendor B holding a valid token confirms after vendor A is already booked, and `filled_candidate_id` silently repoints. Both vendors have been told they're booked. Consequences the code itself enumerates: double-counted tracker, day-of confirmations for both, and the contact gate released for a vendor the couple never chose. Also moves the refund tier to non-refundable.
`handler.py:581-590` · `coordination.py:693-702`, `:490-499`, `:1045-1058` (TOCTOU) · no partial unique index in 0001–0046

**B4 · One API call per vendor harvests the entire shortlist's contacts.** `POST .../candidates/{id}/accept` blocks only `pending`. After the couple approves one outreach wave, every rank-1 candidate is at `reaching_out`, which the state machine permits → `confirmed` — and the route never sets `status_source`, so it defaults to `'engine'`, i.e. "the pipeline observed this." `confirmed_vendor_ids` releases full contact details for each. No vendor ever replied. It also silently forfeits the couple's refundable balance.
`coordination.py:684-702` + `state_machine.py:53-60` — **verified myself; contradicts one agent's "verified safe", see §5**

**B5 · RLS is write-open on every couple-owned table, and absent on two.** All **10** policies in `0013_rls_policies.sql` are `FOR ALL`; **zero** are `FOR SELECT` (verified). The backend connects as BYPASSRLS, so RLS is purely the defense against the anon key shipped to every browser. A couple with their own session can therefore, via PostgREST:
- `DELETE FROM agent_actions` → `outreach_begun()` flips false → `refundable_cents` restores the full deposit *after* every vendor was emailed;
- `UPDATE coordination_candidates SET status='confirmed', status_source='engine'` → B4's contact harvest in one statement;
- rewrite `outbound_drafts` bodies before they send.

Separately, `vendor_meetings` (0043) and `vendor_offerings` (0046) were created after the 0036 lockdown and enable RLS **not at all** — a cross-tenant dump of every couple's meeting requests and the full priced vendor catalogue.

**B6 · Four independent paths to free outreach.**
1. A failed Stripe invoice is swallowed by `except Exception` after the approval already committed. `invoice_id IS NULL` is indistinguishable from "custom arrangement", so `accept` skips its pay check and `deposit_satisfied` returns true. Full sourcing, drafting and vendor email for $0. (`deposit.py:262-309`, `:470-473`)
2. `deposit_satisfied` is a **per-user** query with no event binding. `DELETE /api/events/{id}` is an ungated soft-cancel, which frees the one-active-event slot — so cancel → create → unlimited weddings on one paid quote. (`fees.py:181-199`, `events.py:267`)
3. The documented relock (`POST /admin/couples/{id}/status` with `none`) writes `couples.deposit_status` but **skips the mirror to `deposits`**, and only `deposits` gates money. The relock is a no-op against every backend check. (`admin.py:428`)
4. Admin `set_status` bypasses the deposit lifecycle entirely — no transition table exists for deposits — and can set `accepted` with no invoice. (`admin.py:403-465`)

**B7 · Vendor A is emailed vendor B's booker token.** A free brief edit deletes and re-ranks candidates; the frozen draft still holds vendor A as `to_address`, but `dispatch_draft` mints the thread and token against the *current* rank-1, now vendor B. A receives B's credential. Since the booker portal's only credential is that token, A can `/hold`, `/confirm` or `/counter` **as B** — while B, never contacted, is marked `reaching_out`.
`drafts.py:797-820`, `:857` · `engine.py:904`

**B8 · The engine can die silently, fleet-wide, with a green health check.** Two paths:
- `_run_as_leader` is called with **no try/except** (uniquely — every other step in that loop is guarded), and its first act is building provider clients. A rotated `RESEND_API_KEY` or `ANTHROPIC_API_KEY` — neither checked by `assert_production_safety()` — raises, the supervisor task dies, the lock is never released, and **no other machine can ever win the election**.
- The advisory lock is taken on `DIRECT_DATABASE_URL or DATABASE_URL`. `DIRECT_DATABASE_URL` is blank in `.env.example`, absent from `fly.toml`, and unchecked by the safety gate — so the session-scoped lock lands on a Supavisor backend and outlives the process. Recovery logs one INFO line, then campaigns silently forever. No `pg_locks` query exists anywhere in the repo.

Compounding both: `fly.toml` sets no `kill_timeout`, so Fly's 5s default applies against a drain budget of ~22s. **Every normal deploy hard-kills the leader.**
`engine.py:471`, `:526`, `:550-553`, `:513-522` · `fly.toml`

---

## 3. High severity

**Money & billing**
- Re-approving at a corrected price silently bills the old one — the skip-on-same-status branch tests `status` only and discards the new `amount_cents`, returning 200 with the stale figure (`deposit.py:199-206`).
- An `invoice.paid` webhook matching no deposit row consumes the dedup ledger entry, logs success unconditionally, and can never be replayed. The `setup_intent` branch six lines below checks the row count correctly; this one doesn't. (`deposit.py:557-568`)
- Nothing in the codebase ever *reads* Stripe. No `Invoice.retrieve`, no reconciliation sweep. A dropped webhook wedges a paying couple permanently behind a disabled button, with both clients polling our own DB.
- The engine's `auto_dispatch_drafts` is the one send path with no `deposit_satisfied` check.

**Data correctness under edits**
- `slot_spec` is frozen at track creation. Date, city, origin, radius and must-haves are **never** re-derived from an edited brief — the only writer touches `fee_max_cents` and writes the rest back verbatim. A vendor confirmed against a June/Whistler spec is now booked for a September/Tofino wedding with no error anywhere. (`engine.py:154-165`, `:888-898`)
- A *vendor*-driven date change triggers `cascade_resync`; the identical change made by the couple triggers nothing. Already-sent emails literally contain the old date and there is no re-render path. (`engine.py:932-977` vs `events.py:252`)
- Removing a vendor kind from the roster leaves its track live. `ensure_items_for_event` runs once at kickoff and never deletes; `CoordinationApi.remove` exists in the client and is **never called from any screen**. Ellie keeps escalating through florists for a category deleted weeks ago.
- A budget edit after transmit permanently strands the gated tracks (hotel, rentals) — candidates deleted, draft survives with a null thread, `dispatch_draft` no-ops silently on every 300s sweep. The couple's room block is never contacted.
- Brief `PATCH` replaces `extras` wholesale (shallow jsonb merge) with no ETag or version. A stale second tab erases the first's work with no 409 and no warning.

**Concurrency & delivery**
- Inbound-email dedup is check-then-act in a *different* transaction over a **non-unique** index — the comment asserts "provider message ids are unique" but 0024 says `create index`, not `create unique index`. A Postmark retry beating the 20s LLM draft produces two vendor emails. (`webhooks.py:89-101`, `0024_indexes.sql:16`)
- Nested-transaction savepoint collapse: `handle_inbound` requires the caller's transaction, `dispatch_draft` forbids one, and the inbound path calls the second from inside the first. A crash after the gated wave is on the wire rolls every draft back to `drafted` and the sweep re-sends it — the exact bug 0038 was written to kill.
- Day-of confirmation resend: `FOR UPDATE SKIP LOCKED` runs in autocommit so the lock is released before the send, and the send is mark-*after*. Double-click or crash → a vendor gets the "still on?" email twice, days before the wedding.
- `cancel_draft` writes behind the send claim with no status guard — it can mark an already-delivered email `cancelled`, into a state outside the 0038 model that no sweep will ever revisit.
- Concurrent stay-token mint returns the losing token to the couple, who shares a link that 404s forever.

**Auth & config**
- `ADMIN_EMAILS` trusts an **unverified** `email` claim with no `email_verified` check (found independently by three reviewers). `DEPLOY.md` ships this as the production bootstrap. It also **overrides `admins.active = false`** — a soft-disabled admin keeps full access, and there is no revoke tooling.
- Rate limiting is bypassed by a forged `X-Forwarded-For`: Fly *appends* the real IP, and the code takes index `[0]`. Unlimited budget against every bucket including the booker portal.
- The frontend auth gate **fails open** when Supabase env vars are missing — anonymous visitors get the full planner shell. This is the inverse posture of `core/safety.py`, which fails closed on the same class of failure.
- Body-size cap is skipped entirely for `Transfer-Encoding: chunked`, and the unauthenticated Postmark webhook buffers the full body before verifying.

**Engine & realtime**
- SSE has no `Last-Event-ID`, no cursor, no sequence, and `onopen` does nothing but reset the backoff counter. Every event during a disconnect window is lost permanently. There is no polling fallback and no `visibilitychange`/`online` handler anywhere in `web/`. The cheap correct fix is one line: call `refresh()` from `onopen`, since every event already triggers a full refetch.
- The connection banner is fed exclusively by `useAsync`'s catch. `sse.ts` never imports `reportDegraded`. A dead stream renders as a perfectly healthy page — with a pulsing green "Ellie is negotiating" dot.
- SSE auth expiry produces an infinite silent reconnect loop with no login redirect: the session fetch failure is swallowed, the connection retries token-less forever, and `onerror` can't read a 401.
- A cancelled wedding keeps booking vendors — no reader of `events.status` exists in `handle_inbound`, and `auto_dispatch_drafts` selects drafts with no join to `events`.
- Inbound email is not authenticated to the vendor: the thread resolves from the plus-address, and the only `from_address` check is against the couple's. Any forwarded recipient can send a message that classifies as `confirmed`. *(SUSPECTED — depends on how tightly the Postmark address is held.)*

**Audit trail**
- `agent_actions` has **no actor column**. Attribution is an untyped JSON key with two competing conventions: `input.user_id` means *who it was done to*, `input.acting_admin_id` means *who did it* — and only 5 of ~40 call sites write the latter. There is no query, index or endpoint that answers "what did admin X do."
- Nineteen of sixty mutating paths write no audit row at all, including HITL gate approval, **every engine worker** (which sends real vendor email on a 5s timer), and the Stripe webhook that opens the planner gate.
- `POST /admin/couples/{id}/reset` hard-deletes every event, cascading the entire event-scoped audit trail. One row survives, saying a reset happened.
- `transmit_initial_wave` sends every email *before* opening the audit transaction. If that transaction fails, the emails are gone and `outreach_begun()` — the sole input to the refund tier — still reads false.
- `latency_ms` and `llm_trace_id` are populated at exactly **one** of ~40 call sites, despite the convention naming both as required.

**Public surface leaks** (all on the booker page, all unredacted)
- The couple's whole-wedding budget served as "Proposed budget" whenever the vendor has no flat fee band — which is the *designed* state for every per-person caterer and per-night hotel. The function's own docstring forbids exactly this.
- `vendor.model_dump()` wholesale, including seeded internal notes like `"$2,800 over Bearfoot and tight on Sep 19"` — a named competitor and their relative price.
- The couple's private "anything else — accessibility, dietary, family logistics" note, verbatim, to every pitched vendor.
- The room-block nightly-rate floor (in the JSON, not rendered) — telling the hotel exactly how low the couple will go before they quote.
- `/b/{token}/talk` accepts a field literally named `contact` and emails it to the couple verbatim, closing with "or reach out directly."

**Frontend state**
- `stepLocked` gates the nav affordance only; the address bar renders any step. The `sent` lock has a URL-enforcing redirect — `stepLocked` has no equivalent. Deep-linking `/estimates` on a brief-only event mounts `ConfirmScreen`, which get-or-creates a coordination item and spends an LLM fan-out.
- `seedCompleted` fabricates progress from the URL and `persistFlow` writes the fabrication back to the server, permanently unlocking Estimates and Outreach on a wedding where nothing was sourced.
- No backend endpoint enforces event-status preconditions. A stale tab keeps mutating a live or cancelled wedding; `dayof.activate` has no precondition at all and a premature plan row permanently removes that wedding from the automatic day-of sweep.

---

## 4. Medium / UX

The anxious-user persona found things that are not exploits but are abandonment and support-ticket generators. Grouping them because they share a root cause: **the honest-error design depends on error copy being comprehensible, and the copy is developer-facing.**

- Raw error strings render verbatim at the money moments — including `Can't reach the backend at https://ellie-backend.fly.dev. Make sure it's running (make api-run)…` under the "Yes, send the first wave" button, and `API 500: {"detail":"Internal Server Error"}` on the Estimates screen. The friendly fallback strings at every call site are **dead code**: `err` is always an `Error`, so `err.message` always wins.
- The banner says "Retrying…" and nothing retries — `useAsync` fetches once per deps change with no interval, backoff, or `online` listener. `/plan` has no error branch at all: loading, empty, and failed are visually identical, with "Plan a wedding" disabled and no reason given.
- The banner is also `z-[100]` with `pointer-events-auto` over the `z-30` fixed CTA bars — it can eat the tap aimed at "send the first wave."
- **Tracker Accept/Walk are two 50%-wide slabs one pixel apart, with no confirmation and no undo**, and both are fire-and-forget (`void acceptCandidate(...)`, no await, no catch). The UI flips to "Confirmed — locked in" even when the POST never landed. This is the single worst interaction in the product: irreversible, mis-tappable, and it lies about the outcome.
- Back inside Vendors/Styling/Rentals exits the step entirely and loses the track walk (active track is local state, not URL) — returning resets to track 1 of 7. The venue preview isn't a history entry either, so swipe-back silently unwinds the flow *behind* the overlay.
- Post-send, Back visibly does nothing (each press is `replaceState`'d back), and the one piece of copy explaining it — `Sent — locked` — is `hidden sm:inline-flex`, i.e. display:none on every phone. Locked tabs explain themselves only via `title=`, which doesn't exist on touch.
- "Looks good →" is undebounced and renders *through* the CardGate — four taps gets a couple with no card to Estimates with every step ticked green.
- Position pill, step arrows and the `01 / 07` track counter are all hidden below `sm`/`md`. What survives is a scrolling rail of 9.5px labels at ~30px tap height.
- The couple-account slide-over has no `role="dialog"`, no Escape handler, no focus management, an iOS-ineffective scroll lock, and keeps "Log out" keyboard-focusable while off-screen.
- Malformed event id in the URL returns 422 (path param is typed `UUID`), but `isNotFound` tests 404 only — so a typo'd link produces a permanent false "Can't reach the server" banner against a healthy backend.
- Every budget-touching brief edit re-burns the whole board's `why_match` LLM budget (~48 calls). PRICING.md explicitly invites unlimited edits. No dedupe, no cap.
- Documented-idempotent handlers that 500 instead: `bootstrap_couple` and `get_preferences` (a GET that mutates) both do bare INSERTs against unique/PK constraints.
- `delete_item` orphans live outreach threads; the cleanup its comment promises ("cleaned up by the engine") does not exist in any of the six tick loops.
- Day-of timeline seed is `SELECT count(*)` then an insert loop with no unique constraint — concurrent calls produce two complete run-of-show timelines.

---

## 5. Audit notes — conflicts and corrections

Two agent claims were wrong and I corrected them by reading the code:

1. **"`accept_candidate` cannot fabricate a pipeline confirmation" — false.** The reviewer saw that `pending → confirmed` was removed from `CANDIDATE_TRANSITIONS` (with a good write-up) plus the friendly 409 in the route, and generalized. But `reaching_out → confirmed` and `awaiting → confirmed` remain in the table, the route blocks `pending` only, and neither path sets `status_source`. Verified at `state_machine.py:53-60` + `coordination.py:684-702`. This is blocker **B4** and it was nearly dismissed.

2. **The RLS defect is not scoped to `agent_actions`.** One reviewer reported that table specifically. It is all **10** policies in `0013_rls_policies.sql` — `grep -c "for all"` → 10, `grep -c "for select"` → 0. That widens the blast radius from "delete your audit trail" to include rewriting draft bodies and mass-confirming candidates.

Two apparent conflicts that are not conflicts, noted so nobody re-litigates them:

3. **"All six outreach gates are server-side" vs "cancel → new event gets free outreach."** Both true. The per-request gates are correctly enforced; the gap is on a different axis — `deposit_satisfied` is per-*user* with no event binding, so the gates all pass legitimately for wedding #2.

4. **"Venues/Vendors are freely reachable" vs "`planner_unlocked` 409s."** Different gates: `PLANNER_GATE` is a build-time frontend flag defaulting `off`; `planner_unlocked` is the backend card check. Both readings are correct.

Doc drift worth a cleanup pass: `CLAUDE.md` says migrations run 0001–0041; the tree is at 0046. `coordination.py:98` cites `BILLING-MODEL-PROPOSAL.md §3.2` — a document `CLAUDE.md` states never existed. And PRICING.md §6 promises "unlimited free edits after vendors are engaged" while the UI makes the Brief unreachable post-transmit (the *server* still allows it, which is how findings in §3 arise).

---

## 6. What is genuinely solid

Worth recording so remediation doesn't churn code that is already right:

- **Ownership scoping.** All 18 route modules swept; every handler filters on `user_id` and re-verifies nested ids against the verified parent. No cross-tenant read in any authenticated route.
- **`dispatch_draft`'s claim → send → settle protocol** is the reference implementation: commit the `'sending'` claim before the irreversible act, send outside any transaction, settle with a guarded WHERE, and park crashed sends at `send_failed` rather than guessing. Every duplicate-send finding above is a call site that *doesn't* use it.
- **The money path in `deposit.py`** — `FOR UPDATE`, invoice-once WHERE guards, the `stripe_events` claim sharing the settlement's transaction, a Stripe idempotency key, price-band validation that can't be skipped from the console.
- **Prompt injection defense.** `services/llm/spotlight.py` fences untrusted vendor text, escapes the delimiters so the fence can't be closed early, and constrains classification to an enum. Better than most production code.
- **Webhook signature verification** on all three providers: verified before parse, over raw bytes, constant-time, with Stripe replay-deduped in-transaction.
- **`APP_ENV` fails closed.** Unset, misspelled, `Production`, `staging` → all treated as production. `AUTH_DISABLED` is double-gated at boot *and* per-request, with matching truthy sets.
- **CSP is nonce-based and per-request** with `strict-dynamic`, and tightens rather than loosens when env is missing.
- **`core/db.py` connection recycling** — loop-keyed pool with a creation lock, liveness probe with expiry, guarded terminate, detach-before-close. Unusually well-reasoned about Supavisor's behavior.
- **Per-row `try/except` in every tick loop** — one poison row cannot wedge a subsystem. (The supervisor above them is the gap, B8.)
- **Uploads** — server-built keys, no client filename, per-user path enforcement, mock routes mode-gated at request time.
- **The gatekeeper send confirmation** is a genuinely good piece of UX: an explicit second step whose copy states the real consequences with counts, on a disabled-in-flight button with a re-entrancy guard.
- **The SealBar itself** — empty span, no title, no data attrs, no `sr-only` figures, nothing server-rendered. The DOM invariant holds exactly as specified; only the API behind it doesn't.

---

## 7. Suggested order of work

1. **B1** (drop the Cc) and **B2** (gate the coordination serializer on `deposit_satisfied`) — both small, both currently void an entire product mechanism.
2. **B5** — one migration: `FOR ALL` → `FOR SELECT` across 0013, `REVOKE` write grants, enable RLS on 0043/0046, and add the `rowsecurity = false` audit query to CI so the next post-lockdown table can't repeat it.
3. **B3 + B4** — one partial unique index (`coordination_candidates (coordination_item_id) where status = 'confirmed'`) plus a shared `assert_slot_unfilled` helper closes both across all four write paths.
4. **B8** — `try/except` around `_run_as_leader`, construct provider clients before acquiring the lock, add `DIRECT_DATABASE_URL` + provider keys to `assert_production_safety()`, set `kill_timeout` in `fly.toml`.
5. **B6** — bind quote consumption to an event; make the invoice a precondition of `approved` rather than best-effort.
6. **B7** — invalidate `outbound_drafts` whenever `resync_budget_envelopes` deletes that item's candidates.
7. Then the §3 clusters, starting with the ones that send mail to real vendors.
