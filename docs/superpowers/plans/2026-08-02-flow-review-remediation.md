# Flow review remediation — the price-sensitive couple

**Date:** 2026-08-02
**Source:** end-to-end review of the Ellie couple flow (landing → /pricing → signup → card gate → brief → browse → estimates → consultation → quote → outreach → tracker → day-of), read through a discerning, price-sensitive couple.

---

## The shape of the problem

The billing **engine** is sound and slightly more couple-favorable than advertised. One typed quote, $0 card, non-refundable portion stated with the number before payment, mechanical refund ladder, direct vendor payment, confirm-triggered contact handoff — all implemented correctly and enforced server-side.

Every finding below is about the **telling**, not the mechanics. They cluster into four stories:

1. **A fee that does not exist is still advertised on seven surfaces**, including the legal contract.
2. **All money disappears from the product at the exact moment real prices arrive** (outreach send).
3. **The couple's price lever is dead code**, while marketing sells negotiation.
4. **Mock leftovers sit on money surfaces**, so correct figures read as untrustworthy.

Almost nothing here is backend work. It is copy, docs, frontend wiring, and one or two new UI surfaces.

---

## Do not touch — verified sound

Listed so nobody "fixes" these:

- Card gate: `$0` stated twice with a real reason, never charged off-session — `web/app/_components/CardGate.tsx:105-109,135-137`, `StripeCardForm.tsx:149-153`. The card-OR-settled-quote condition is real on both sides (`services/billing/fees.py:156-178` → `couples.py:84` → `CardGate.tsx:65`), so pre-0031 payers are never re-walled.
- Pre-pay non-refundable disclosure on all four surfaces: approval email (`backend/apps/api/routes/deposit.py:335-348`, including the `$0` "fully refundable" branch), `/pricing`, `/terms` §7–§8, and the pay screen (`DepositAcceptScreen.tsx:115-121`).
- Quote guardrails: ceiling, no floor (deliberate), internal consistency, soft non-refundable threshold, immutability — `backend/core/billing.py:59-106`, `deposit.py:185-197`.
- SealBar: sealed figures genuinely never enter the DOM, title, or aria — `ConfirmScreen.tsx:555-564`. Design intent holds.
- Estimate honesty once unlocked: banded low–high never a scalar, unpriced rows never summed as `$0` into the total, per-row provenance, checkable `×120 guests` arithmetic — `web/app/_lib/derive.ts:165-180,264-277`.
- Figures unlock at *booking a free consultation*, not at payment — `ConfirmScreen.tsx:151`.

---

## Phase 0 — Truth sweep (≈0.5 day, zero risk, do first)

The dead model is: `$900/$1,900/$2,900` package-fee tier ladder, `$75` change fee after 2 free, deposit credit, and contact-unlock keyed to *fee paid*. The live model is: one typed quote, free unlimited brief changes, contact-unlock at *first confirmed vendor*.

**Adjudication (settled):** `PRICING.md` §6 is correct; §9's "Change metering" row is stale. `patch_event` writes no fee rows and says so — `backend/apps/api/routes/events.py:230-235`. Repo-wide, **no production code inserts `billing_fees` rows at all**; `deposit.py:564-568` and `routes/billing.py:120-123` only UPDATE pre-existing rows to paid.

### Couple-facing (highest severity — active misrepresentation)

| Surface | Fix |
|---|---|
| `web/app/terms/page.tsx:141-147` | Delete the metered-change clause. It is the **legal contract**, and it promises a "flat change fee" with **no amount named**. Also drop the "Renaming your event is not a change" fossil. |
| `web/app/terms/page.tsx:13,19` | Replace the literal `[effective date]` placeholder. Unsigned-looking terms beside a live invoice reads as unfinished. |
| `web/app/terms/page.tsx:131-132` | §7 says browsing matches is free; it is card-gated-free. State the $0 card gate. |
| `web/app/pricing/page.tsx:26,300-307,138` | Delete `CHANGE_FEE`, the "two free then $75" block, and the FAQ carve-out. On a page that publishes no price, the only number shown is a phantom fee — directly under a card promising "never another charge" (`:107-111`). |
| `web/app/pricing/page.tsx:60-84` | Add the missing refund stage. The timeline jumps "Before outreach — *nothing is paid*" → "Outreach begun — nothing refundable", omitting **paid, pre-outreach = total − non-refundable back**, which is the only state where a refund exists. The page currently *understates the couple's own protection*. |
| `web/app/pricing/page.tsx:16-19` | Header comment still instructs "the one figure that survives is the change fee… change all three together." Rewrite. |

### Team-facing (they state policy on the call that sets the price)

- `web/app/admin/AdminHelp.tsx:100,103` — remove "$75 each" and "refuses a total under $500". **There is no floor** (`core/billing.py:28-38`; console checks only `< 0 || > 15000` at `admin/(console)/page.tsx:330,340`).

### Recurrence vectors (fix these or the copy fossils regrow)

- **`architecture/14-ellie-frontend-api-contract.md` §14 (lines ~541-614)** — CLAUDE.md names this the *live source of truth*, and it documents the entire dead model: tier ladder with `BILLING_TIER_*_CENTS`, metered changes with `BILLING_CHANGE_FEE_CENTS`, `deposit_credit_cents`, and — worst — **contact-handoff keyed to "until the package fee is `paid`"** (`:599`) instead of first confirmation. Rewrite §14 against `core/billing.py`. Note: the `refund_tier` table at `:591-597` **is correct** and matches `refund_tier()` exactly; keep it.
- **`backend/core/billing.py:16-19`** — the docstring instructing maintainers to keep the change fee in sync across three files is *the instruction that preserved the divergence*. Delete it.
- **`backend/core/billing.py:47-49`** — `CONTACT_KEYS` comment says "until the package fee is paid". Wrong trigger; it is `any_confirmed`.
- `PRICING.md:136` (§9 row) — contradicts its own `:138` and §6.
- `backend/apps/api/routes/billing.py:11-13` — "written as `due` by PATCH /events/{id}": nothing writes them.
- `backend/apps/api/routes/deposit.py:259` — cites `services/billing/fees.py::invoice_package_fee`, a function that no longer exists.
- `CLAUDE.md:9`, `DEPLOYMENT-TODO.md:248`, `backend/.env.example:299-305` — all still publish the tier ladder and `$75` as live constants; a launch checklist that has you "verify" amounts that do not exist.
- Frontend comments: `_lib/hooks.ts:461`, `_lib/adapters.ts:454`, `_lib/api.ts:435`.

**Leave as history:** `docs/superpowers/specs/*` and `architecture/08|09-*` are historical by convention. Optionally add a one-line stale banner to `docs/superpowers/specs/2026-07-16-hotel-accommodations-design.md`, which describes package-fee tier exclusions at length.

---

## Phase 1 — Credibility bugs on money surfaces (≈1–2 days)

Each is small; collectively they make correct figures look fake.

1. **Venue card mislabels money** — `CoordinationScreen.tsx:1520-1526` renders `{k:"All-in", v: pick.fee}` where `fee` is **fee_min only** (a floor sold as all-in), and `{k:"Deposit", v: pick.payout}` where `payout` is the **full pricing band** (`_lib/adapters.ts:530-531`). A $10–15K band renders "DEPOSIT $10,000 – $15,000" — actively false. Relabel to "From" / "Range", or drop both when unpriced.
2. **Hardcoded `Oct 14` availability on every vendor card** — `CoordinationScreen.tsx:1646` renders `{k:"Oct 14", …}` regardless of the couple's date. Bind to the event date.
3. **`—` leaks through StatStrip's own empty-cell rule** — `CoordinationScreen.tsx:1186-1189` drops empty cells, but `"—"` is truthy so dashes render. Make the formatter return `null`, not `"—"` (`adapters.ts:403-406,530`).
4. **Fabricated waterfall countdowns** — `DashboardScreen.tsx:1525-1559` computes "Fires in 23h 59m" as `Date.now() + 24h × index` **at mount**; it resets on every refresh. Meanwhile `GatekeeperScreen.tsx:128` hardcodes "48h" and the couple can configure 6–168h (`CoordinationScreen.tsx:1409-1439`). Three numbers, one mechanism — bind all to the real per-track window.
5. **Unlocked estimate can headline `$0`** — `derive.ts:264-277` + `ConfirmScreen.tsx:718-733`: when nothing is priced (common early in this market, or whenever guest count is unset), `fmtRange(0,0)` → `"$0"` with "~0% of $50K target". Render "Awaiting quotes" instead.
6. **Comma in a money input silently becomes `NaN`** — `CoordinationScreen.tsx:771-774` uses `Number(s)`, so "12,000" → `undefined` → the budget ceiling is dropped from the API call with no validation error (`:296-302`). Strip separators; validate.
7. **`$0K target` for budgets under $1,000** and unformatted `+$1200` vs `$1,200` — `ConfirmScreen.tsx:731,432`, `CoordinationScreen.tsx:1616`. One money formatter, used everywhere.

---

## Phase 2 — Irreversible-action safety (≈2–3 days)

The moments that move money or permanently lock the flow are the least protected.

1. **"Approve all & send the first wave" has no confirmation** — `GatekeeperScreen.tsx:180-219` fires on one click. Nothing says (a) the entire flow locks afterwards (`PlannerApp.tsx:87,437-439` — announced only *after* by the "Sent — locked" pill), or (b) **this is the moment the refund goes to zero** (`refundable_cents` returns 0 once `outreach_sent`). The screen actively reassures the opposite: "Nothing sends until you hit the button" (`:100`). Add a confirm step naming the vendor count, the lock, and the refund consequence.
2. **The wave button is live with zero drafts** — `GatekeeperScreen.tsx:105-162,180-219` renders "0 drafts queued" and a fully enabled send button. Disable on empty.
3. **The quote decision renders inside a scrollable sticky footer** — `DepositGate.tsx:69-77` mounts `DepositAcceptScreen` in `max-h-[60vh] overflow-y-auto` inside the Estimates bottom bar. The non-refundable disclosure can sit below the bar's internal fold. **The full-page variant already exists and is never used** (`DepositAcceptScreen.tsx:213-223`) — route to it.
4. **No decline, question, or counter path on the quote** — `DepositAcceptScreen.tsx:140-203` offers only pay / continue, while a live Stripe invoice with a 7-day due date sits in their inbox (`deposit.py:280`). The decline-capable token route goes to the **team's** inbox, not the couple's (`deposit.py:421-433,657-692`). Add "This isn't what we expected — talk to us" → contact/reply. Also give `DepositGate.tsx:203-214`'s declined card a real `mailto:` (`CONTACT_EMAIL` already exists in `SiteFooter`).
5. **"Book a consultation" claims a booking that may not exist** — `DepositGate.tsx:98-110` opens the scheduler and writes `requestDeposit` unconditionally; status flips to "Consultation booked — talk soon" whether or not a slot was picked. The copy already contradicts itself ("Pick your time below" *after* declaring it booked, `:181`). And if `NEXT_PUBLIC_ELLIE_BOOKING_URL` is unset, `bookingUrl()` silently falls back to `/contact` (`_lib/gate.ts:40-46`) while still claiming booked.
   - **Now:** relabel `requested` to "Consultation requested" with a prominent "pick your time / reschedule" affordance. Popup-first is deliberate and correct (popup blockers — `DepositGate.tsx:90-92`); the lie is the label, not the ordering.
   - **Later:** a scheduler webhook to confirm real bookings.
   - **Also:** if the booking URL is unconfigured, surface that instead of degrading to a mailto page.
6. **The paid unlock CTA swallows failures** — `ConfirmScreen.tsx:519-527` is `try { … } finally { … }` with **no catch**. If engine init fails, the button un-busies and nothing happens. The draft-send path 170 lines above handles `isDepositRequiredError` properly (`:347-356`); mirror it.
7. **Three screens spin forever on a bad deep link** — `/plan/new/estimates|outreach|tracker` parses to a null eventId (`PlannerApp.tsx:129,153-162`) and the hooks reject with banner-exempt `NotReadyError`; Gatekeeper (`:81-87`), Estimates (`ConfirmScreen.tsx:191-197`) and Tracker (`DashboardScreen.tsx:442-448`) have no error branch. `CoordinationScreen.tsx:326-361` already documents and guards this — copy that guard.

---

## Phase 3 — Money visibility (≈2–3 days, **pure frontend, no backend work**)

**The structural failure.** Every cost figure lives on Estimates (`ConfirmScreen.tsx:658-736`), which becomes permanently unreachable once outreach sends (`PlannerApp.tsx:353-357`; `POST_SENT_STEPS` at `:178` whitelists only live/day-of). The tracker shows no money at all — primary vendor cards have no price cell (`DashboardScreen.tsx:1162-1213`); only backups show a rate (`:1544-1546`).

In this market vendors only price via replies, so **real numbers arrive exactly when the couple loses the ability to see any**. Worse: contacts unlock at first confirmation (post-send by definition), but `ConnectedVendorCard` — the card that renders them — is on the frozen screen (`ConfirmScreen.tsx:1044-1074`). A paid couple with a confirmed caterer has no surface showing the caterer's email, and the day-of board then asks *them* to supply it (`DayOfScreen.tsx:671-678`).

This also makes the landing page false on all three of its money promises: "track every quote, deposit, and payment in one place" (`page.tsx:306`), "price negotiation" (`:426`), side-by-side quote comparison (`:301`).

### The reframe — Estimates can never show a real price; the tracker already can

Investigation overturned the obvious fix ("just reopen Estimates read-only"). Three facts:

1. **Real agreed prices live in `outreach_threads.counter_payload.fee_cents`** (`core/schemas.py:428-433`), written by the inbound handler (`services/inbound/handler.py:443,574`). The backend treats it as the terms-of-record, preferring it over list pricing — `services/coordination/engine.py:777-797` (`_settled_cost_cents`).
2. **The coordination list payload does not carry it.** `CoordinationCandidate` (`core/schemas.py:790-802`) exposes only `outreach_thread_id` — no counter, no price. An inbound quote also **never writes back** to `vendors.fee_*` / `fee_source` (no such update exists anywhere in `backend/services/inbound/`), and `Venue.negotiated` — the one branch in `derive.ts:223-226` that would render a `"quoted"` figure — **is never assigned by the adapters**. That branch is dead code.
   → **Estimates shows researched/published bands only, permanently.** Reopening it would ship a total the couple can see is wrong the moment a vendor quotes.
3. **The tracker's live snapshot already carries everything.** `LiveSnapshot.tracks[].primary.vendor` is a full `Vendor` including the computed `pricing` field, and `primary.counter` is the `CounterPayload` (`core/schemas.py:888-895`) — already in `DashboardScreen` state as `counterInfo` (`:183`, populated `:224-230`) and thrown away. Contacts are redacted **identically** to the coordination list, server-side per vendor (`services/live/snapshot.py:175,185-186` calls the same `redact_vendor_contact` against `confirmed_vendor_ids`).

**The tracker is the only surface with access to the real numbers.** Putting money there is not duplicating Estimates — it is the first place an actual quoted price could ever be shown.

### Recommended shape

1. **Contacts (~0.5d).** Extract `ConnectedVendorCard` out of `ConfirmScreen.tsx:1044-1074` into a shared component and render it on the tracker from `snapshot.tracks[].primary.vendor.contactEmail/contactPhone` where `primary.status === "confirmed"`. Zero new fetches — the adapter already lifts those fields (`adapters.ts:550-551,575-576,597-598`), and falsy means "not unlocked" (`:454-456`), so `UnlockPromptCard` (`ConfirmScreen.tsx:1079`) reuses as-is. *Gotcha:* `adaptTrack` overwrites vendor `id` with `candidate_id` (`adapters.ts:750-755`) — key off candidate semantics, not vendor identity.
2. **Running total (~1d).** Derive from the snapshot alone, porting `_settled_cost_cents`'s precedence (`engine.py:786-797`) into `derive.ts`: use `primary.counter.fee_cents` when present (the real agreed figure), else `primary.vendor.pricing` extended by guest count. Guest count via the app-wide-cached `useCouple()`, or carry `event.brief` through `adaptLiveSnapshot` (`adapters.ts:783-796`, one line — it currently drops it).
   **Rejected alternative:** adding `useCoordinationList` to the tracker and reusing `costRowsFromItems` verbatim is faster to write but reproduces the Estimates figure *including its blindness to real quotes* (fact 2 above).
3. **Tracker money panel layout (~0.5–1d)** at the tracker's existing density. Fix the `is_date_shift: false` hardcode at `adapters.ts:765` while in there (the real `counter_is_date_shift` lives on the thread and is absent from `TrackPrimaryState` — a small backend addition if wanted, not required).
4. **Refund position visible.** `refundable_cents` and `refund_tier` are computed, served on `GET /api/events/{id}/billing`, and typed in `_lib/api.ts:445-446` — and the endpoint's only consumer reads just `contact_unlocked` (`ConfirmScreen.tsx:465-473`). Nothing renders the number. `/pricing` promises "refunds follow the work, to the minute" while the couple cannot see the minute.
5. **Billing section in the couple account panel** — `ProfileScreen.tsx` has none: no card status, no quote amount, no invoice link, no refund position.
6. **Keep the non-refundable disclosure visible after payment** (`DepositAcceptScreen.tsx:115` currently hides it behind `&& !paid`), so what was paid and what remains refundable stays on the record.

**Note the useful accident:** `GET /api/events/{id}/coordination` has no status gate and is a plain read, not the billable get-or-create (that is `useCoordinationItem`, which `CardGate` protects at `CoordinationScreen.tsx:157-168`). So a read-only Estimates *is* technically available post-send if ever wanted for history — it just must not be sold as the live total.

---

## Phase 4 — Negotiation (≈0.5–1 day, **wire it up; do not remove**)

**The couple cannot send a counter anywhere in the product** — and the reason is a two-hop prop drill, not a missing feature.

- The "Send counter" button is `onClick={() => setComposing(false)}` — it discards the typed message with a success-looking close, no API call (`CoordinationScreen.tsx:1966-1974`). Accept and Walk on the same panel call real endpoints (`:400-405`). Only the money path is dead.
- Post-send, the tracker's counter panel offers only Accept / Walk (`DashboardScreen.tsx:1268-1291`).

"Accept their price or walk" is the one posture you cannot hand a price-sensitive couple — especially while the landing page sells "price negotiation… all drafted by Ellie, all approved by you."

**Everything the button needs already exists:**

- **Endpoint:** `POST /api/threads/{thread_id}/messages` (`backend/apps/api/routes/threads.py:181-258`), whose docstring literally names this control: *"Manual artist-side reply (the 'Counter back' composer)."* It resolves the vendor address, sends with RFC threading headers, CCs the couple, inserts the `outreach_messages` row, and writes the `agent_actions` audit row (`action_name="thread.reply"`).
- **Client function:** `ThreadsApi.reply` (`web/app/_lib/api.ts:587-591`) — **zero call sites** anywhere in `web/app`.
- **Thread id:** already computed in the component as `topThreadId` (`CoordinationScreen.tsx:212-216`), non-null precisely when `topPickStatus === "counter"` — the exact condition `CounterPanel` renders under (`:1397`). It is simply never passed down.

**The work:** add `threadId` to `PrimaryCard` props (`:1360-1371`) and `CounterPanel` props (`:1868-1882`), thread `topThreadId` through the call sites (`:396-419`, `:1398`), add a `sendThreadReply` wrapper in `hooks.ts` mirroring `patchDraft`/`sendDraft` (`:673-679`), and replace the no-op handler with send → in-flight disable → error surface → `refresh()`.

**Why not remove it:** the intercept path (`DashboardScreen.tsx:868-912`) and this composer are *different mechanisms*, both designed. Per `architecture/05-agent-negotiation.md:21,34,60`, the intercept is reactive and timed — it exists only when the engine has generated a `counter-reply` draft, on the engine's schedule. The composer is the couple-initiated escape hatch on any counter at any moment. Auto-send is off by default precisely so Ellie *holds* drafts (`CoordinationScreen.tsx:199-201`) — a hold is not a substitute for the couple writing their own words. Removing it would delete the only couple-authored negotiation channel and orphan a working, audited backend route.

**Budget the upper end if** you also want the track to stop showing "Counter received" after sending — `POST /threads/{id}/messages` does not touch candidate status, so that needs a follow-up `POST /candidates/{id}/status` (`coordination.py:1006`, already exists).

**Also:** `GatekeeperScreen.tsx:29-30` classifies sequential-vs-parallel pitches by regex on the vendor's *display name* (`/RENTAL|STATIONER|PAPER|INK|PRINT/i`), so "Inkwell Photography" files under the wrong send semantics. Use `vendor_type`.

**Also:** `GatekeeperScreen.tsx:29-30` classifies sequential-vs-parallel pitches by regex on the vendor's *display name* (`/RENTAL|STATIONER|PAPER|INK|PRINT/i`), so "Inkwell Photography" files under the wrong send semantics. Use `vendor_type`.

---

## Phase 5 — Explanation & polish (≈2–3 days)

**Explain the emptiness.** "Rate TBD" at 28px hero type (`CoordinationScreen.tsx:1168`), dash-filled All-in compare rows (`:714-718`), "— / night" hotels — with nothing saying *why*. One sentence on the shortlist ("Sea-to-Sky vendors quote per wedding; real numbers arrive as Ellie's outreach gets replies") converts "broken product" into "honest product". Today that explanation exists only deep inside the unlocked estimate card (`ConfirmScreen.tsx:745-755`).

**Tell the redaction story once.** It is currently told three ways — "unlocks when you book" (`ConfirmScreen.tsx:1086`), "once you lock one in" (`:1087-1090`), package-fee (`derive.ts:57-59`), any-confirmed (`CoordinationScreen.tsx:1446-1449`) — and on the browse steps not at all: contacts are simply absent while the vendor's own website link renders beside them (`CoordinationScreen.tsx:1100-1115`), undercutting the anti-disintermediation premise.

**Stop sealing the couple's own data.** The sealed "By the numbers" row seals **their names, their date, their guest count** (`ConfirmScreen.tsx:398-407`) while a tile on the same page prints the guest count in clear (`derive.ts:503-521`). Seal the aggregate range only.

**Budget guidance.** Budget is required twice (`OnboardingScreen.tsx:75-86`, `IntakeScreen.tsx:324`) and then never guides anything — no per-guest math, no market anchor, nothing catching $10,000 for 300 guests, and no reference at any venue/vendor decision point. The room-block editor shows its arithmetic beautifully (`IntakeScreen.tsx:937-950`); the far bigger number gets a bare input.

**Warn on partial totals.** The estimate says "Covers 4 priced" (`ConfirmScreen.tsx:725-728`) but deliberately never names the unpriced tracks (`derive.ts:36-44`). An optimistic partial that later balloons is worse than no total — name what is missing.

**"Save & exit" signs the couple out** — `IntakeScreen.tsx:709-727` calls `signOut()`, a full Supabase sign-out plus redirect to `/login`. The natural "let me think about it" action ends their session, and the step nav offers no "back to my weddings" (the wordmark goes to the marketing site, `PlannerApp.tsx:824`).

**Quote-wait limbo** — while `requested`, the only evidence is one footer line six steps deep (`DepositGate.tsx:287-290`): no turnaround estimate, no "we'll email you", nothing on the events list or account panel.

**ProfileScreen mock leftovers** — unconditional "Verified by Ellie — Budget & date confirmed" even pre-brief (`:154-163`, rendering "$0 CAD all-in for — guests on Date TBD"); literal "Email: —" (`:141`); DIY items that are `useState`-only yet claim to affect outreach (`:176-189`); fabricated "Defaults Ellie uses" including a hardcoded $48K ceiling (`_lib/hooks.ts:343-352`) and a **"Silently book small rentals" toggle defaulting ON** (`:302-311`).

**Sneer list** — "Conversation settled" (presumably *Consultation*) at the moment of financial commitment (`ConfirmScreen.tsx:507`); `.eml` filenames and "42 words · 260 chars" on "warm letters" (`GatekeeperScreen.tsx:251,292-296`); "If you don't confirm before 0" (`DashboardScreen.tsx:1235-1237`); preview mode inventing "expires in 72h" for a token that doesn't exist and "Asking — all-in." on unpriced venues (`VenuePreviewScreen.tsx:55-58,88-91`) plus leaked jargon "the full booker engine lives on the live board" (`:221-223`); compare-table "Distance" showing a neighborhood name (`CoordinationScreen.tsx:719-723`); tracker marquee permanently "gated on venue lock" with a raw "Elapsed 0:07" stopwatch (`DashboardScreen.tsx:548-565`); "Session player" as fallback role for any non-hotel vendor — a music-industry leftover that can caption a florist (`adapters.ts:563`).

---

## Decisions needed

1. **Currency — blocking, and the worst exposure of the set.** The brief labels budget "All-in budget (CAD)" (`IntakeScreen.tsx:603`), onboarding says "Budget (total $)" (`OnboardingScreen.tsx:208`), the quote renders a bare "$4,500" (`DepositAcceptScreen.tsx:18-20`), and **Stripe defaults to USD** (`STRIPE_CURRENCY`, PRICING.md §11). A Whistler couple quoted "$X" in a CAD-labeled app who opens a USD invoice sees a ~35% surprise. Decide the billing currency, set `STRIPE_CURRENCY` explicitly, and label every money figure.
2. **Does `/pricing` publish an anchor range?** PRICING.md §10 admits no anchor exists. Today the only figure invoked is competitors' "10–20% of your budget" (`pricing/page.tsx:134`), which anchors high without bounding Ellie — and the couple must hand over a card before hearing any number (sequence: account → card → brief → call → price).
3. **Keep gating figures on booking a consultation?** The seal is honest in the DOM but the same names and bands sit one Back-click away on freely navigable steps (and the payload still crosses the wire, `ConfirmScreen.tsx:77-81`). A sharp couple reads it as a dark pattern to force a call. Either accept that, or seal the browse steps too, or drop the gate.
4. **Should an inbound quote write back to `vendors.fee_*`?** Today it does not (Phase 3, fact 2), so the "quoted" provenance tier is unreachable outside the tracker and `Venue.negotiated` is dead code. Either wire the write-back, or delete the dead branch (`derive.ts:223-226`) so the provenance system stops advertising a tier it can never show.
5. **Cosmetic:** `refund_tier` returns `deposit_forfeit` when outreach has begun, but `refundable_cents` returns **0** there — the name implies only a deposit is forfeit. Consider renaming if it ever reaches a couple-facing surface.

**Resolved by investigation (no longer open):**

- *Do couples type counters?* **Yes** — both mechanisms are designed and distinct; wire the button (Phase 4).
- *Reopen Estimates or build on the tracker?* **Tracker** — Estimates structurally cannot show a negotiated price (Phase 3).

---

## Verification

- **Web** (`web/`): `npm run lint`, `npm run typecheck`, `npm run build` — that is the full CI gate; there is no JS test runner.
- **Backend** (`backend/`): ruff + `mypy --strict` + focused pytest. **Do not gate on the full suite** — it runs ~73 min with ~54 pre-existing failures on main. For Phase 0 the relevant file is `tests/test_billing_policy.py`, which pins the guardrail constants.
- Never run DB suites against the live Supabase project; `conftest.py` blanks remote DSNs unless `ALLOW_TESTS_AGAINST_REMOTE=1`, and DB tests are not parallel-safe.
- Phase 0 is copy and comments only — no behavior change, so lint/typecheck/build is sufficient proof.

## Recurrence prevention

The `$75` fee was removed from code and `PRICING.md` §6 but survived on seven surfaces because **the docs told maintainers to keep it in sync rather than telling them it was gone**. Two concrete guards:

1. Fix `core/billing.py:16-19` and `architecture/14` §14 in Phase 0 — these are what future readers (human or agent) treat as truth.
2. Since `PRICING.md`, `/pricing`, and `/terms` live in separate repos and cannot import `core/billing.py`, nothing in CI can catch divergence. Consider a cheap grep check in web CI failing on `$75`/`package fee`/`tier` in couple-facing copy.
