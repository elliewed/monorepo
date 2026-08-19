# Ellie Pricing

*The fee model: how a couple is priced, what is refundable, and the guardrails on a typed number. Rendered for couples at `web/app/pricing/page.tsx` (`/pricing`), which deliberately publishes no price.*

**Scope: what is actually built.** If the code and this file disagree, that is a bug in one of them.

> **Note on a missing document.** Billing module docstrings and migration 0026 used to cite `BILLING-MODEL-PROPOSAL.md` as the strategic source of truth. **That file has never existed anywhere in the repo.** The surviving citations have been repointed here; the closest historical reconstruction is `docs/superpowers/plans/2026-07-12-billing-model.md`. **This file is the billing source of truth.**

> **Where the numbers live.** `core/billing.py` holds the guardrail bounds as plain constants — there are no billing env vars, so a box that was never configured cannot charge the wrong amount. The *price itself* is no longer a constant: it is typed per couple, which is why §3.2 exists.

---

## 1. Summary — what a couple actually pays

| Item | Amount | When due | Refundable? |
|---|---|---|---|
| Card on file | **$0** — nothing is charged | Before the planner opens | n/a — no money moves |
| **The quote** | **typed per couple** | Once, before vendor outreach begins | Partly — see §5 |
| Brief changes | **$0** — free, at any point | — | n/a — no money moves |
| Everything else | $0 | — | — |

There is **one invoice**. Confirming a vendor costs nothing further, and changing the brief costs nothing at all.

Couples always **sign vendor contracts themselves and pay vendors directly**. Ellie is never a party to a vendor agreement and never touches vendor money.

## 2. The card — $0, gates the planner

Migration 0031. Nothing is charged, ever, by this step. Unchanged by the quote model.

- The couple lists a card via a Stripe **SetupIntent** before the planner does any LLM work. The brief (step 01) is free and needs no card; the card gates steps 02–04, where every slot opened spends per-candidate `why_match` calls.
- **What it is for:** cost control, not revenue. It keeps unserious signups out of LLM spend without asking for money. Deliberately soft — a determined abuser can list a virtual card. It stops the casual browser, which is the population that actually exists.
- **Enforced server-side:** `planner_unlocked` (`services/billing/fees.py`), checked in the coordination add-item route, which returns **409 `card_required`**. The React gate is presentation only; the 409 is the gate.
- `card_on_file_at` is stamped **only** by the `setup_intent.succeeded` webhook — never by a browser callback, which can lie or never arrive if the tab closes.
- The gate passes on **card on file OR a settled quote**, so couples who paid before 0031 existed are never locked out of a planner they already paid for.
- **`POST /api/couples/me/card-setup`** returns a client secret; **`POST /api/couples/me/card-mock`** simulates listing in mock mode and 404s in real mode.
- **Toggleable:** `CARD_GATE=off` lifts the wall entirely (`core.config.card_gate_enabled`, read inside `planner_unlocked`). Backend-only switch; default on, fails closed.

## 3. The quote

Ellie quotes **one number per wedding** on the consultation call. The couple pays it **once, before outreach begins**. There is no tier ladder, no package picker, and no second invoice.

- The team types **two** figures on approval: the **total** (`deposits.amount_cents`) and the portion that is **non-refundable from the moment it is paid** (`deposits.nonrefundable_cents`, migration 0040).
- Paying it satisfies the **outreach gate** — `deposit_satisfied` in `services/billing/fees.py`, enforced with **409 `deposit_required`** at six sites: engine kickoff (`events.py`), candidate walks and drafting (`coordination.py`), draft send and dispatch (`drafts.py`), dispatch-intercept (`live.py`), and HITL approve (`observability.py`).
- The table is still named `deposits` (migration 0016 → renamed 0030). The name is historical; it holds the quote.

### 3.1 One active wedding per couple

The unit everything is priced in. A couple may hold **at most one event whose status is not `completed`/`cancelled`**; `POST /api/events` returns **409 `active_event_exists`** while one is in flight. Enforced by `create_event`'s pre-check plus the partial unique index `uq_events_one_active_per_user` (migration 0032) — the index, not the check, is the guarantee.

Why it is a billing rule: **the quote lives on the couple, the wedding is what it prices.** `deposit_satisfied` is a per-*user* query, so without this cap one paid quote would open vendor outreach for every event the couple ever created. With the cap, quote and wedding describe the same engagement.

**Returning couples.** A cancelled or completed wedding frees the slot. Their quote is *not* re-armed automatically: the team relocks via `POST /api/admin/couples/{id}/status` and quotes the new wedding fresh.

### 3.2 Guardrails on a typed price

The old flat $300 was safe because it was pinned in code and the team only ever confirmed it. A per-couple quote is typed by a human by definition, so the pin is replaced by four layers. **All of them are server-side; the console's inline hints are presentation only.**

| Guard | Rule | Failure |
|---|---|---|
| **Price ceiling** | `0` ≤ total ≤ `QUOTE_MAX_CENTS` (`core/billing.py`) — no lower bound; a negative total is refused | 422 |
| **Internal consistency** | `0 ≤ nonrefundable ≤ total` — in the Pydantic validator **and** as a DB `CHECK` (0040) | 422 / constraint violation |
| **Soft ceiling** | non-refundable share > `NONREFUNDABLE_WARN_PCT` (50%) requires a written `nonrefundable_reason` | 422 `nonrefundable_ack_required` |
| **Immutability** | the amounts cannot change once an invoice exists | 409 |

The ceiling catches the slipped digit that actually happens: `$29,000` typed for `$2,900`. There is deliberately no floor — a small total (e.g. a `$9` courtesy quote) is a legal quote, so undertyping is never blocked; only a negative total, which is impossible rather than merely low, is refused.

**Why the soft ceiling is a refusal and not a log line.** A quote of `$6,000` with `$6,000` non-refundable is in-band, self-consistent, and passes every other check — it is indistinguishable from an intentional quote, and only surfaces later as a refund dispute. Crossing the threshold stays *possible*, because bespoke arrangements are real; it just has to be explained. The explanation lands in the `agent_actions` audit row alongside the warnings that fired and `acting_admin_id`, so an unusual split is attributable rather than merely permitted. `validate_quote` (hard) and `quote_warnings` (soft) are deliberately separate functions so the console can render a warning while the route decides whether an acknowledgement is required.

**One surface.** Pricing happens only in the admin console, behind `require_admin`. The emailed token review link (`POST /api/deposit/review/{token}`) is **decline-only** and returns **403** on approve — it is only as private as the inbox it landed in, which was acceptable when approving meant confirming a pinned amount and is not now that it means setting one.

## 4. What the quote covers

Everything. There is no per-tier feature gating: parallel outreach and negotiation across every track, unlimited vendor kinds (`catering` · `photo` · `florals` · `music` · `officiant` · `cake` · `beauty` · `stationery` · `rental` · `hotel`), the live coordination view, day-of run sheet and morning-of confirmations.

Guest-accommodation room blocks are free to the couple **by construction** — nothing is priced by slot count, so there is no exemption list to maintain (the old `FEE_EXEMPT_VENDOR_KINDS` is gone).

## 5. Refund schedule — keyed to pipeline state

Enforced **mechanically**. `agent_actions` timestamps when outreach began and confirmed candidates are recorded, so every refund decision is provable. `refundable_cents()` in `core/billing.py` computes it; `GET /api/events/{id}/billing` reports it as a number.

| Pipeline state | System marker | Money outcome |
|---|---|---|
| Card listed, nothing paid | `card_on_file_at` set, no quote row | Nothing to refund |
| Before vendor outreach begins | No outbound vendor email sent | Refund **total − non-refundable** |
| Outreach begun | First outbound vendor email timestamp exists | **Nothing refundable** — the quote covers work performed |
| Vendor confirmed | Confirmation recorded | **Nothing refundable** |

Notes:

- "Outreach begins" = the first approved outbound email to any vendor (`engine.transmit_initial_wave`). The gatekeeper flow means the couple explicitly approved that send, so the boundary is timestamped *and* consented-to.
- The non-refundable portion is forfeit **on payment**, not on outreach. This must be stated to the couple *with the number*, before they pay — it is in the approval email (`_send_decision_email`), on `/pricing`, and in `/terms` §7–§8.
- Refunds are issued manually from the Stripe dashboard. There is deliberately no refund API.
- No failed-payment fee — junk-fee territory in B2C.

## 6. Brief changes — free

| Phase | Policy |
|---|---|
| Before outreach begins | **Unlimited free edits** to the brief |
| After vendors are engaged | **Unlimited free edits** to the brief |

Changing the brief costs nothing, at any point — date, guest count, location, budget, vendor lineup. The couple is billed **once**, on the quote (§3), and nothing they do afterwards meters.

> **History.** There was a per-change fee here (first two free, then $75 flat, written to `billing_fees` with `kind='change'`). It was removed: nothing ever invoiced those rows, and `PATCH /events/{id}` is now also how the planner persists `brief.flow_state` — the couple's position in the flow — so a metered brief would have billed people for navigating tabs. The `kind` check constraint in migration 0026 still permits `'change'` so historical rows stay readable; nothing writes them.

## 7. The handoff gate — why it survived

Vendor contact details, inbound reply bodies, and the live snapshot are withheld until **that vendor is confirmed by the vendor** (`contact_unlocked` → `confirmed_vendor_ids`, which since migration 0055 requires `status_source = 'vendor'`). Redaction keys are `core/billing.py::CONTACT_KEYS`, applied in `coordination.py`, `threads.py`, and `services/live/snapshot.py`.

This used to be pay-to-unlock, keyed to the package fee. Under one up-front payment that predicate would be open from the first candidate walk, and everything under it would be dead code. **The gate is not about money — it is anti-disintermediation.** Ellie sources the vendor list; releasing every contact before there is a deal lets a couple take that list and book around her, and a couple who has already paid in full has *less* holding them, not more. So the trigger moved to "there is something to hand off", which is what the couple actually bought.

**Who counts as having confirmed (migration 0055).** `status_source` records who attested a candidate's status, and only `'vendor'` releases contacts or moves the refund ladder:

| `status_source` | Set by | Releases contacts? | Moves the refund ladder? |
|---|---|---|---|
| `'vendor'` | the booker portal, or an inbound email whose sender binds to the thread's vendor | **yes** | **yes** |
| `'couple'` | the tracker's relabel menu, `/accept`, a couple-added vendor booked off-platform | only if the couple supplied that vendor themselves | no |
| `'engine'` | nobody attested it | no | no |

Before 0055 both gates keyed on `'engine'` — which is the column's **default**, so every write path that never named it read as "a vendor said yes". A couple who reached the booker portal could release a sourced vendor's details with no vendor having replied. `'engine'` now means "unattested" and fails closed.

### There are two boundaries, not one (decision D10, resolved 2026-08-12)

They get conflated, and conflating them either breaks the product or gives the catalogue away. State both:

| Boundary | What it releases | Where | Why |
|---|---|---|---|
| **Deposit paid** (`deposit_satisfied`) | the recipient address **of an outbound draft the couple is reviewing** | the Gatekeeper only (`GET /api/events/{id}/gatekeeper`, `routes/drafts.py`) | Inherent to the act. You cannot approve a message without seeing who it is addressed to, and the couple approving mail sent in their name is the product. |
| **That vendor confirmed** (`status_source='vendor'`) | that vendor's contact details everywhere else — `vendors.attributes`, inbound reply bodies, meeting `booking_url`/`note`, the live snapshot | `coordination.py`, `threads.py`, `services/live/snapshot.py` | Anti-disintermediation, per the paragraph above. |

**D10 said "deposit is the boundary — fix the docs, not the gate", and that is exactly right for the first row.** The Gatekeeper showing `to_address` after the deposit is correct behaviour the docs failed to describe, not a leak.

It was then read as a mandate to re-point `contact_unlocked` at `deposit_satisfied`. That would apply it to the second row too, and it is wrong for three reasons:

1. **It deletes the gate this section exists to justify.** A couple could pay the deposit, read every sourced vendor's address off their own shortlist, and book around Ellie — with *less* holding them than before, because they have already paid in full.
2. **Taken literally it is nearly a no-op that makes things worse.** `contact_unlocked` is `bool(confirmed_vendor_ids(...))` with a single consumer (the `EventBilling` card). Every real redaction calls `confirmed_vendor_ids` per vendor. Re-pointing only the boolean would make the billing card claim "unlocked" while the tracker still redacts.
3. **Confirmation is per vendor; the deposit is per couple.** Collapsing them re-introduces the defect `contact_unlocked`'s own docstring warns about — one confirmed caterer releasing every venue, photographer and florist at once.

**So: the gate stays keyed to confirmation. Nothing to build; this table is the fix.**

## 7.1 The estimates review gate

The Estimates step (`/plan/<eventId>/estimates`) is sealed until an admin clears the couple: `couples.estimates_cleared_at` (migration 0056), set via `POST /api/admin/couples/{id}/estimates` from the console drawer. Null = sealed. Re-sealing is allowed and expected after a brief change that moves the date, region or guest count, since that re-derives every slot spec.

It replaced `deposit_status != 'none'` — an unlock the **couple** triggers by booking a consultation. That put a dollar-precise headline total in front of them with nobody here having read it, and most of what it sums is not observed pricing (`vendors.fee_source` is largely `'estimated'`; `choose_offering` averages rooms seating 20 against rooms seating 400).

**This is a review gate, not a confidentiality boundary, and nothing in the product may claim otherwise.** The per-vendor bands the total aggregates render one step earlier on the Venues/Vendors ranking cards, which is what those cards are for. What the seal buys is that no *authoritative-looking total* reaches a couple unread. Making it a real confidentiality boundary means gating per-vendor pricing everywhere until cleared — a product decision about the ranking steps, not a change to the Estimates screen.

It is deliberately independent of the deposit ladder: "we have read these numbers" and "they have paid" are different questions, and welding them would mean you could not clear a couple without quoting them, or quote one without vouching for figures you had not checked. One weld exists, in the approve direction only: **quote approval from the console clears the seal automatically** (`POST /api/admin/couples/{id}/decide`, decision `approve`), because the console drawer renders the full estimate — same payload, same rollup code as the couple's screen — directly above the box the price is typed into, so approving there *is* the read. Decline never touches the seal, and the manual clear/re-seal route remains for what the weld can't express: clearing without quoting, and re-sealing after a brief change re-derives the numbers.

## 8. What we deliberately do not charge

Each is a decision, not an omission:

1. **No percentage of contract value.**
2. **No payment-processing layer** — couples pay vendors directly.
3. **No vendor-side fees or referral commissions** — deferred, not rejected. Taking vendor money changes whose planner Ellie is.
4. **No hourly human-support overage.** If human time becomes a margin problem, that is a signal to fix the product, not to meter support.
5. **No failed-payment fee.**
6. **No charge for listing a card.** The SetupIntent is $0 and must never become a "verification charge."
7. **No second invoice at confirmation.**

## 9. Mechanics — model element → implementation

| Model element | Implementation |
|---|---|
| One active wedding per couple | `create_event` pre-check → 409 `active_event_exists`; partial unique index `uq_events_one_active_per_user` (0032) is the race-safe guarantee |
| Card-on-file planner gate | Migration 0031; `planner_unlocked`; `setup_intent.succeeded` webhook; `POST /api/couples/me/card-setup` + dev-only `/card-mock` |
| Typed quote | `deposits.amount_cents` + `nonrefundable_cents` (0040); written by `_decide_quote` (`routes/deposit.py`) via `POST /api/admin/couples/{id}/decide` |
| Quote guardrails | `core/billing.py::validate_quote` (hard, 422) + `quote_warnings` (soft, 422 `nonrefundable_ack_required`) + DB `CHECK` + invoice-exists 409; reason and warnings recorded in `agent_actions` |
| Pricing on one surface | console only; token review link 403s on approve |
| Outreach gate | `deposit_satisfied` → 409 `deposit_required` at six enforcement sites |
| Refund state | `refundable_cents()` from the `agent_actions` outreach timestamp + confirmed candidates; surfaced by `GET /api/events/{id}/billing` |
| Anti-disintermediation handoff | `contact_unlocked` → `confirmed_vendor_ids` (requires `status_source='vendor'`, 0055); `CONTACT_KEYS` redaction in coordination, threads, live snapshot |
| Confirmation provenance | `coordination_candidates.status_source` ∈ (`engine`,`couple`,`vendor`) (0044, widened 0055); stamped by `services/inbound/handler.py`, `accept_candidate`, `insert_couple_vendor`; enumeration test `tests/test_confirm_provenance.py` |
| Estimates review gate | `couples.estimates_cleared_at` (0056); `POST /api/admin/couples/{id}/estimates`; seal rendered by `ConfirmScreen.tsx` (§7.1) |
| Brief changes | `PATCH /events/{id}` writes no `billing_fees` rows, ever — free at any point (§6) |

Deliberately **not built**: payout rails, e-signature, escrow, refund API, percentage-of-contract, vendor-side commissions, charging the saved card off-session (the quote goes out as a hosted invoice), and change-fee invoicing (§6).

## 10. Numbers to revisit before launch

| Number | Current | Decision needed |
|---|---|---|
| Card gate | $0 SetupIntent | Whether a soft gate is enough |
| `QUOTE_MAX_CENTS` (no floor) | $15,000 ceiling, no minimum | Low is unblocked on purpose; the ceiling stays high enough never to block a real quote, low enough to catch a slipped digit. Revisit once real quotes exist |
| `NONREFUNDABLE_WARN_PCT` | 50 | A threshold that fires on ordinary quotes trains the operator to click past the one that matters |
| Typical quote | — | No anchor exists yet. Local planners charge 10–20% of budget; that is the only external reference |

## 11. Production configuration

Stripe (real payments) setup, in order:

1. **Keys**: live-mode secret key → `STRIPE_SECRET_KEY`; set `PAYMENTS_MODE=real`. (`core/safety.py` refuses to boot production with mock payments.)
2. **Webhook**: add endpoint `https://<backend-host>/api/deposit/stripe-webhook`, subscribed to `invoice.paid`, `invoice.payment_succeeded`, and **`setup_intent.succeeded`**. Signing secret → `STRIPE_WEBHOOK_SECRET`. This one endpoint settles everything — `deposits.paid_at`, `billing_fees.paid_at`, and `couples.card_on_file_at`. **Miss `setup_intent.succeeded` and the planner never opens for anyone.**
3. **CSP** — already in `web/next.config.ts`: `js.stripe.com` in `script-src`/`frame-src`, `hooks.stripe.com` in `frame-src`, `api.stripe.com` in `connect-src`.
4. **Publishable key**: `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` in the frontend environment, or Elements cannot mount and the planner never opens.
5. **Amounts**: nothing to set. The guardrail bounds are compiled into `core/billing.py` and pinned by `tests/test_billing_policy.py`. There are no billing env vars — and note that the *price* is now typed per couple, so §3.2's guardrails are the only thing standing between a slipped digit and a live invoice. Do not widen the band casually.
6. **Optional knobs**: `STRIPE_CURRENCY` (default `usd`), `STRIPE_INVOICE_DUE_DAYS` (default `7`).
7. **Database**: apply migrations through **0041** (`uv run python -m scripts.apply_migrations`) **before** deploying — 0040 is the billing prerequisite; 0041 (`markets`) is required for `/api/coverage/markets`.
8. **Verify end-to-end**, in Stripe **test mode**: (a) list a card, confirm `card_on_file_at` lands via webhook and the planner opens; (b) quote a couple from the console, pay the hosted invoice with a test card, confirm `paid_at` lands and outreach unlocks. Rehearse in test mode — the amount is no longer pinned, so this matters more than it did.
