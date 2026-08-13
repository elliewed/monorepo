# Adversarial design review — Ellie, 2026-08-09

Six independent adversarial reviewers, one per persona, read the codebase static (no servers, no live DB, no network, no real LLM generation). 44 findings — 11 BLOCKER, 26 MAJOR, 7 MINOR.

**Scope:** the flow signup → brief → planner gate → venue selection → send outreach. `backend/` @ migrations 0001–0054, `web/`. `web_2/` audited by one reviewer only.

**Read this first:** this is the *second* adversarial pass. [`adversarial-review-2026-08-02.md`](adversarial-review-2026-08-02.md) (14 reviewers, 52 findings, security/correctness axis) and its companion [`plans/2026-08-02-adversarial-review-remediation.md`](superpowers/plans/2026-08-02-adversarial-review-remediation.md) (13 work units, 8 revisions, most units DONE) cover part of this ground already. The six reviewers here were *not* given those documents — they read only code, deliberately, so their agreement with the earlier pass is independent confirmation rather than an echo. §8 cross-references every overlap. Do not treat this file as 44 new defects; treat §8 as the map.

Three chains were re-verified by hand after the reviewers reported. Those are marked ✅ in §7 and are the only claims here that did not come from an agent.

---

## 1. Marta — events manager, Squamish golf club

*Receives Ellie's email cold. Wants to not waste an afternoon on a lead that isn't real.*

**[BLOCKER] The email carries no sender identification, no mailing address, and no visible unsubscribe — it fails CASL on its face**

- **What:** The entire sent body is what the LLM produced plus a booker link. `backend/prompts/draft_email.md:1-14` and its deterministic twin `_FALLBACK_DRAFT_TEMPLATE` (`backend/services/coordination/drafts.py:54-66`) end at "Ellie" — no legal entity, no postal address, no phone, no opt-out sentence. The system prompt that governs the real model (`drafts.py:236-246`) demands a subject line, plain text, under 180 words, and a `{booker_link}` — it never mentions sender identity or unsubscribe. `dispatch_draft` sends `body` verbatim (`drafts.py:954-964`); the only opt-out anywhere is a `List-Unsubscribe` *header* stamped in `backend/services/email/resend.py:67-69`. I grepped the whole backend for a footer builder — there is none. CASL s.6(2)(b)-(c) and SOR/2013-221 require the sender's name, a mailing address, and a phone/email/web contact *in the message*, plus an unsubscribe mechanism "set out clearly and prominently" in the message itself. Worse: `unsubscribe_link()` returns `None` when `PUBLIC_API_BASE_URL` is unset (`backend/apps/api/unsubscribe_tokens.py:69-75`), and `assert_production_safety()` in `backend/core/safety.py` checks `RESEND_API_KEY`, `EMAIL_FROM`, `BOOKER_TOKEN_SECRET`, `DATABASE_URL`, every `*_MODE` — but never `PUBLIC_API_BASE_URL`. One missing env var on the Fly deploy and every commercial email ships with zero opt-out mechanism, and nothing fails loudly.
- **Why it matters:** I get a cold commercial email from a company whose legal name I cannot determine, at an address I never gave anyone, with nothing in it telling me how to stop. I have no idea who to send a CASL complaint to, and neither does the CRTC. If I forward this to our GM he will ask who "Ellie" is and I will not be able to tell him.
- **Fix:** Build the footer in `dispatch_draft` (not in the prompt — the model must not be trusted with a legal requirement): operating entity name, physical mailing address, a contact route, and the plain-text unsubscribe URL that already exists in `unsubscribe_link()`. Add `PUBLIC_API_BASE_URL` to the production safety gate so a missing base URL refuses to boot rather than silently stripping the header.

**[BLOCKER] Unsubscribing only stops the first pitch — three other vendor-facing send paths ignore the suppression list entirely**

- **What:** `is_suppressed` has exactly one call site in the codebase: `drafts.py:805`, inside `dispatch_draft`'s claim phase. Every other path that emails a vendor skips it and passes no `list_unsubscribe`: the couple's manual reply composer (`backend/apps/api/routes/threads.py:230`), the "chosen you" handoff email (`backend/services/handoff/emails.py:143`), and the meeting-scheduling emails (`backend/apps/api/routes/coordination.py:1299`). Meanwhile `web/app/privacy/page.tsx:133-136` states in writing: *"Every message includes an unsubscribe link; vendors who unsubscribe are suppressed from future sends."* Neither half of that sentence is true of three of the four vendor send paths.
- **Why it matters:** I click unsubscribe, I get the "You're unsubscribed" page (`backend/apps/api/routes/unsubscribe.py:24-30`), and then the mail keeps coming on the same thread. CASL gives you ten business days to honour it and it applies to every commercial message you send me, not just the first one. And you have published a promise you don't keep.
- **Fix:** Move the suppression check into `services/email/asend` (or a thin wrapper every vendor-facing send must use) rather than leaving it in one caller, and pass `list_unsubscribe` from every one of those four sites. Then make the privacy copy match.

**[MAJOR] No AI disclosure anywhere in the message, and in auto mode no human sees it before it reaches me**

- **What:** `_DRAFT_SYSTEM` opens *"You are Ellie, a wedding planner writing a first outreach email to a vendor on behalf of a couple"* and closes with *"sign off as Ellie"* (`drafts.py:236-246`). The body says *"I'm Ellie, planning the wedding of {couple_names}"* (`prompts/draft_email.md:5`). `EMAIL_FROM` defaults to `Ellie <onboarding@resend.dev>` (`backend/.env.example:227`). There is no disclosure string in the prompt, the fallback template, the negotiate prompt (`prompts/negotiate.md`), or the dispatch path. And `AUTO_MODE_WINDOW_S: float = 1.5` (`backend/services/coordination/engine.py:911`) — under account-level auto mode the draft self-sends 1.5 seconds after generation, so nobody read it. The public site footer simultaneously claims *"Ellie drafts, you approve — every message, every time"* (`web/app/_components/SiteFooter.tsx:26`).
- **Why it matters:** This is the only question I actually care about. The email reads like a named human planner I could call. It isn't. I will write a considered reply about our shoulder-season minimums, our ceremony lawn, and our rain plan, and it will be fed to a classifier (`prompts/classify_reply.md`). If I'd known that I'd have written three lines instead of thirty — or asked for the couple's phone number first.
- **Fix:** One sentence in the footer, generated in code not by the model: that the message was drafted by an automated assistant acting for the named couple, plus the operator's name. If you're going to keep the auto-send path, stop advertising "you approve — every message, every time."

**[MAJOR] The pitch quotes a budget number and gives me no way to know it's an estimate, an exclusivity signal it doesn't have, or that three competitors got the identical email**

- **What:** The budget in the pitch comes from `slot_spec.fee_max_cents`, falling back to `brief.budget_cents` (`drafts.py:374-377`), rendered as *"budget near $X"*. Under `outreach_mode = 'parallel'` (`coordination.py:868`) every ranked candidate is drafted and dispatched together — and the initial pitch contains no disclosure that it is one of several. The competitive-tender line exists only on the *counter-reply* path and only fires when a rival estimate is genuinely in hand (`drafts.py:606-611`, `_has_competing_estimate` at 620-635) — a genuinely honest guardrail, which makes the silence on the first touch look deliberate rather than accidental.
- **Why it matters:** "Budget near $18,000" tells me exactly one thing: what to quote. It doesn't tell me whether that number came from the couple or from your own scrape of my competitors' websites — and in this corridor nobody publishes an F&B minimum, so any figure you generated is a guess. If I price against a hallucinated ceiling and it's wrong, I've either left money on the table or disqualified myself. And I need to know I'm in a four-way with a 48-hour clock before I block a Saturday in September to work up a proposal.
- **Fix:** Say plainly in the pitch whether this is a simultaneous inquiry to multiple venues, and label a budget figure as the couple's stated ceiling rather than presenting a bare number.

**[MAJOR] The "exclusive window" expires and drops me with no notice whatsoever**

- **What:** `tick_sequential_escalations` (`backend/apps/workers/engine.py:186-215`) selects threads past `escalates_at` and executes `update outreach_threads set status = 'dropped', escalates_at = null` (line 205), then advances the waterfall. `wait_hours` is settable from 1 to 168 (`coordination.py:853`) and is stamped onto the thread at send time (`drafts.py:1029-1038`). Nothing in that tick sends me an email. The deadline is never stated in the pitch body either.
- **Why it matters:** A one-hour window is a legal setting in your product. I could reply at 9am Monday to something sent Friday afternoon and be talking to a thread that was closed and reassigned to the club down the road on Saturday, with nobody ever telling me. That's worse than no lead — it's an afternoon spent on a proposal for a couple who already moved on.
- **Fix:** Either state the response window in the email ("we'll move to other options after X hours") or send a courtesy note when the thread escalates past me. Both, ideally.

**[MAJOR] Ellie treats my conspicuously published business address as its own asset while relying on that same publication as its consent basis**

- **What:** Vendor contact details are stripped from the couple's view until first confirmation — `redact_vendor_contact` in `backend/services/live/snapshot.py:219-221`, gated by `contact_unlocked` (`backend/services/billing/fees.py:109-130`), whose docstring says the point is that "Ellie sources the vendor list; releasing every [contact] hands the sourcing work over for free." Yet the address itself was scraped off my own homepage: `scrape_contact_email` regexes the first email out of the page (`backend/services/sourcing/enrich.py:179-194`) and `backend/services/sourcing/pipeline.py:135` writes it straight to `booker_email`. Worth flagging alongside: the human research-import path *does* require provenance — `found_email` without `email_source_url` is rejected (`backend/scripts/apply_research_csv.py:224-247`) — but the automated scraper path records nothing, and neither path checks for a "we do not accept unsolicited commercial email" notice. `grep -i solicit` across `services/`, `apps/`, `scripts/` returns nothing.
- **Why it matters:** You can't have this both ways. Either my address is a conspicuously published business address — which is the *only* thing making it lawful to email me under CASL's implied-consent branch, and which also means the couple can find it in ten seconds — or it isn't, in which case you had no consent basis to email me at all. Withholding it from the couple is a commercial choice you're making with my contact information, and the couple is going to assume I'm the one hiding.
- **Fix:** Record the source URL and fetch date for scraped addresses the way the CSV path already forces, and check the page for an unsolicited-email notice before treating publication as consent. Separately: the contact gate is a business decision, but it should not be described in a way that implies the vendor asked for it.

**[MINOR] "Reply here to reschedule" — the reply goes nowhere**

- **What:** The vendor meeting emails call `asend(email_client, vendor_email, subject, body)` positionally (`coordination.py:1295-1315`), so `thread_id`, `reply_to`, and `list_unsubscribe` are all `None`. With no `reply_to` in the Resend payload (`resend.py:85-86`), my reply goes to whatever `EMAIL_FROM` is — not to the `reply+{thread}@{domain}` plus-address the Postmark inbound webhook knows how to resolve (`drafts.py:183-199`, `webhooks.py:118-135`). The bodies say *"Reply here to reschedule"* and *"Reply here to confirm or offer another time."*
- **Why it matters:** The one thing I most want to know about a cold email is whether replying reaches anyone. On the initial pitch it does. On the scheduling emails — the ones where I most need to say "actually Saturday won't work" — it doesn't, and I get no bounce.
- **Fix:** Pass `thread_id=` and `reply_to=reply_to_address(thread_id)` at that call site like every other vendor-facing send does.

**Blind spot:** Marta reads every one of these as a cold B2B solicitation and cannot see that a real couple typed the brief, paid a deposit, and probably approved the send — `human` negotiation mode is the default (`engine.py:944`) and blocks on explicit approval, so the auto-send case I hammered on is opt-in, not the norm. I am over-indexed on CASL: a first inquiry from a named couple to a venue's published booking address about that venue's actual business is close to the paradigm case for implied consent, and the defects I found are largely about *form* (missing footer, address, opt-out) rather than whether the outreach should exist at all. I also treat any withheld contact detail as adversarial, when the anti-disintermediation gate is a normal marketplace mechanic most vendors live with on Wedding Wire and The Knot without complaint. And I have said nothing about whether any of this is good for the couple, because I genuinely do not care.

**Unverified:**
- The actual bytes of a real sent message. I read the assembly path but never saw a live Resend payload or a delivered email.
- Whether the production Fly deploy sets `PUBLIC_API_BASE_URL`, `EMAIL_FROM`, `EMAIL_REPLY_DOMAIN`, `EMAIL_REPLY_ADDRESS`. `DEPLOY.md:42-45` shows placeholders and nothing has been deployed.
- What the *real* LLM writes. `LLM_MODE=mock` returns `prompts/draft_email.md` verbatim; I could not run a real generation to see whether the model volunteers an AI disclosure or company name unprompted (it is not instructed to, so I would expect not).
- Whether a reply arriving on an already-`dropped` thread is processed, discarded, or surfaced. I found no `dropped` guard in `services/inbound/handler.py` but did not trace the full state machine.
- Whether `EMAIL_FROM`'s inbox is monitored by a human — an ops fact, not a code fact.
- The `/b/{token}` booker portal beyond its payload builder and page chrome.

---

## 2. Priya — third planner, trusts nothing with her name on it

*Wants to see exactly what goes out before it goes out, and to be able to stop it.*

**[BLOCKER] "Send edited note" sends the unedited note**

- **What:** The intercept banner's edit modal builds the edited body and hands it to `dispatchDraft` — `web/app/_screens/DashboardScreen.tsx:795-799` `const sent = pendingDraft ? { ...pendingDraft, body: editingDraft.body } : editingDraft; ... dispatchDraft(sent)`. But `dispatchDraft` (`DashboardScreen.tsx:355-359`) forwards only an id: `dispatchIntercept(eventId, d.pickId)`. That posts `{draft_id}` and nothing else (`web/app/_lib/api.ts:686-690`), and the backend body model is literally `class InterceptBody: draft_id: UUID` (`backend/apps/api/routes/live.py:91-93`). No `patchDraft` is called anywhere on this path. The server sends `draft["body"]` as stored — the LLM's original (`drafts.py:930, 954-964`).
- **Why it matters:** I opened the note, struck out the sentence about our budget, clicked "Send edited note", and the version I deleted went to the venue under my name. The screen told me it sent what I wrote. That is the single thing I bought this product to prevent.
- **Fix:** `await patchDraft(d.id, body)` before dispatch and only dispatch on success, or add `body` to `InterceptBody` and have the endpoint write it inside `dispatch_draft`'s claim transaction. Either way the send must fail loudly if the edit didn't persist.

**[BLOCKER] Gatekeeper edits are fire-and-forget, so "Approve all & send" can transmit the text I removed**

- **What:** Every keystroke in the pitch editor calls `void patchDraft(id, body)` — unawaited, uncaught, undebounced (`web/app/_screens/GatekeeperScreen.tsx:83-86`). `send()` (`:91-111`) calls `transmitGatekeeper` immediately with no flush and no check that the last PATCH landed; the backend then reads whatever `outbound_drafts.body` currently holds (`backend/apps/api/routes/drafts.py:189-226`). A dropped request leaves the server on the pre-edit text; concurrent unordered PATCHes can leave it on an intermediate prefix. The screen meanwhile promises "Read it before / Ellie sends it" (`:160-167`) and displays an "Edits made" counter and per-card "edited" badges (`:178, 353-357`) computed from *local* state, not the server's `dirty` flag.
- **Why it matters:** The whole screen is the promise. If the save silently loses, every signal on it — the body I'm reading, the badge, the counter — agrees with me while the server disagrees, and then eleven vendors get the original. The same codebase already knows better: `commitOrder` (`CoordinationScreen.tsx:305-319`) explicitly rolls back and explains a rejected reorder, calling a floating `void` on an optimistic update "the one failure an optimistic update must never have." That reasoning was never applied to the email bodies.
- **Fix:** Debounce + await + surface failures per card; block the transmit button while any PATCH is in flight or failed; render the badge from the server's returned `dirty`.

**[BLOCKER] An LLM's reading of a vendor email sends a commitment in my name within ~10 seconds, and human mode does not gate it**

- **What:** `handle_inbound` classifies a reply with an LLM (`backend/services/inbound/handler.py:219-259`); intent `confirmed` flips the candidate to `confirmed` and the item to `filled` with **no `negotiation_mode` check anywhere in that branch** (`handler.py:592-650`) — unlike the `counter` branch beside it, which honours the mode (`:552`). `tick_handoff` runs every 10s and is **on by default** (`HANDOFF_ENABLED` default `"true"`, `engine.py:76-77, 711-716`). It picks up every `status = 'confirmed'` candidate (`backend/services/handoff/scan.py:_BASE`) and sends `send_selected` (`backend/services/handoff/emails.py:177-224`): *"Great news — {couple names} have chosen {vendor}… please hold the date"* plus a `Where things landed:` block containing `- Agreed price: $N` pulled from `counter_payload`. It is not a draft row, has no `dispatch_deadline`, never appears in the Gatekeeper, and there is no path to review or stop it. It is also the moment vendor contact unlocks.
- **Why it matters:** A vendor writes "we'd love to have you, we can hold it" and a machine decides that is a booking. Ten seconds later an email leaves under my name telling them we've chosen them and naming a price. I never saw it, never approved it, and cannot recall it. "Human confirm" mode is stamped across the Gatekeeper summary strip (`GatekeeperScreen.tsx:179-185`) — this path ignores it.
- **Fix:** Route `intent == 'confirmed'` through the same `dispatch_window_seconds(mode, auto_send)` gate the counter branch uses, and render `send_selected` as a reviewable draft when the window is blocking. At minimum, hold it behind a "confirm this booking" acknowledgement in the tracker before any vendor-facing mail goes out.

> **Editorial note (added post-review, not from the reviewer):** Priya assumed she'd learn of this because she is cc'd. She is not — the cc-to-couple was removed by remediation unit W1, and `handler.py:327`'s comment asserting otherwise is stale (§7.2, §8.4). That makes this finding *worse*: the couple receives no copy of the commitment sent in their name.

**[MAJOR] "Auto-send follow-ups" doesn't send follow-ups — it authorizes first-contact pitches to vendors I never picked**

- **What:** The toggle reads "Auto-send follow-ups… On — Ellie sends after a 5-min window you can intercept" (`CoordinationScreen.tsx:1970-1978`). It writes `coordination_items.auto_send`, whose only consumer is `dispatch_window_seconds` (`engine.py:915-928`). That function has exactly two callers: (1) `advance_and_schedule` (`apps/workers/engine.py:129-143`), which drafts `kind='auto-advance'` — a **first-touch pitch to the next vendor down the ranking**, someone who has never heard of my wedding, after my top pick was dropped on a timer; and (2) the counter-reply path (`handler.py:539-562`), an **LLM-written price negotiation** (`_NEGOTIATE_SYSTEM`, `drafts.py:561-573`). Neither is a follow-up. Separately, the "5-min window you can intercept" is only interceptable if my browser is sitting on the live dashboard when the `pending_draft` SSE arrives (`DashboardScreen.tsx:286-299, 565-571`) — the backend's `auto_dispatch_drafts` fires on its own 5s tick regardless (`apps/workers/engine.py:222-262`), and nothing emails or otherwise reaches me.
- **Why it matters:** I would flip that toggle for a linens vendor thinking I'd allowed a polite nudge. What I actually allowed was Ellie introducing us to strangers and haggling over price in my voice, with a five-minute veto I can only exercise if I happen to be staring at the right tab.
- **Fix:** Rename and re-scope. If auto-advance first contact and LLM negotiation replies are delegable, they need their own opt-ins with their own words. And a window I can't be present for isn't a window — notify out of band, or make it blocking.

**[MAJOR] Nothing in the UI can stop a queued draft, and the countdown keeps running while I'm editing it**

- **What:** `POST /api/drafts/{id}/cancel` exists and is correct (`routes/drafts.py:329-368`, race-guarded). `DraftsApi.cancel` is defined at `web/app/_lib/api.ts:675-676` and has **zero callers** in the entire web app. The intercept banner offers only "Edit now" and "Send now" (`DashboardScreen.tsx:1075-1088`); the full-auto banner offers no controls at all (`:572`). Worse, the auto-dispatch effect keys on `[pendingDraft, negotiationMode]` (`:326-347`) and opening the editor only sets `editingDraft` — `pendingDraft` is never cleared — so the timer keeps ticking while I rewrite, and at the deadline `dispatchDraft(pendingDraft)` fires the **unedited** body out from under my cursor.
- **Why it matters:** "Can I stop it" is the first question I ask about any system that acts for me, and the answer is no — not because the capability is missing, but because nobody wired the button. And the one place I might reasonably think I'd paused things is the place where it fires anyway.
- **Fix:** Add "Don't send" to the banner and modal, wired to `DraftsApi.cancel`. Pause or clear the dispatch timer while the editor is open.

**[MAJOR] The exclusive window is a one-way authorization: no visible deadline, no extension, no cancel, and the drop is silent**

- **What:** `escalates_at` is stamped once, at send time, from `coordination_items.wait_hours` (`drafts.py:1025-1038`). `patch_item` updates `wait_hours` but never re-derives `escalates_at` on the live thread (`coordination.py:857-901`), and after transmit the venue step is frozen and redirects to the tracker (`PlannerApp.tsx:354-358`), so the control is unreachable once it matters. When the timer fires, `tick_sequential_escalations` sets thread and candidate to `dropped` and drafts a pitch to #2 (`apps/workers/engine.py:186-219`) — my first-choice venue is out of contention with no confirmation step. The live screen shows only "Escalates if the top pick doesn't respond" with no time (`DashboardScreen.tsx:1792-1798`), justified by a comment that is now factually wrong — *"waitHours (CoordinationScreen) is local UI state, never persisted"* (`:1770-1773`) — when it plainly is persisted (`CoordinationScreen.tsx:544-547`) and `escalates_at` is already exposed on the thread API (`threads.py:77`).
- **Why it matters:** I set 48 hours before anything sent. Forty-eight hours later, on a Sunday, a machine decided my favourite venue was out and wrote to my second choice — no clock on screen, no button to give them another day, no way to say "wait, they emailed me directly."
- **Fix:** Show the real `escalates_at` countdown on the tracker (the data is already there), and give it "give them another day" and "stop escalating" actions. Fix the stale comment.

**[MINOR] "Looks good" leaves no trace, so the audit trail can't tell approval from walking past**

- **What:** The venue step's Continue is a pure client-side `goNext` (`PlannerApp.tsx:692-721`); no endpoint is called and no `agent_actions` row is written. The only recorded acts on that step are `user.swap_primary` (`coordination.py:944-951`) and `coordination.patch_slot` (`:890-897`). Meanwhile every machine act is logged — `engine.dispatch_draft` (`drafts.py:1053-1061`), `handoff.vendor_selected_sent` (`emails.py:169-173`), `agent.classify_reply` (`handler.py:667-678`). **Correcting the premise I was handed:** an *empty* track does not get the same button — `CoordinationScreen.tsx:157` hides Continue and `EmptyTrackGate` supplies real actions. The conflation that remains is a shortlist where every card is over budget or unpriced: identical "Looks good →", no record.
- **Why it matters:** When this goes wrong in four months, the log will show precisely what Ellie did and nothing about what I agreed to. That asymmetry is exactly backwards for a system sending mail in my name.
- **Fix:** Write a `user.approve_shortlist` action on advance, carrying the ranked candidate ids as they stood. One insert.

**Blind spot:** I would put a confirmation dialog in front of every one of these and never notice I'd made the product unusable. Concretely, I am over-indexed on the escalation timer: I want it visible, extendable, cancellable and announced, and I have no feel for whether a venue that hasn't replied in 48 hours is worth the friction of asking me again. Someone should check whether the couple digest in `dispatch_draft` Phase 4 (`drafts.py:1063-1094`) is actually sufficient transparency for most couples, because for me it never will be. And I have deliberately ignored what any of this does to completion rates.

**Unverified:**
- Whether `useGatekeeper` revalidates mid-edit (poll, focus, SSE refetch) — if so, the render-time resync at `GatekeeperScreen.tsx:76-81` would clobber in-progress typing. I read `useAsync`'s call sites but not its implementation.
- Whether `patchDraft` calls are actually reordered under a real network — structurally present, not observed.
- Whether `DAYOF_ENABLED` is on in the deployed config. If so, `tick_dayof_confirmations` auto-activates plans and mails every vendor on a T-minus schedule (`apps/workers/engine.py:312-392`) — another unapproved-outbound path I did not trace.
- The `pending_draft` SSE behaviour when the couple is not on the live dashboard.
- I reviewed `web/`, not `web_2/`.
- Real-mode classification accuracy for the `confirmed` intent (`_CLASSIFY_SYSTEM`, `handler.py:130-149`) — no eval data on how often a polite "we'd love to host you" is labelled `confirmed`.

---

## 3. The anchoring economist

*Asks: who learns what, in what order, and who does that favour?*

**[BLOCKER] The negotiation email states the couple's entire wedding budget to a single vendor**

- **What:** `drafts.py:660` passes `brief.get("budget_cents")` — the whole-wedding number — into `_counter_clauses`, which renders it at `:604-605` as `target_clause = f"our budget of {target}"`. That string goes into the LLM prompt at `:669` (`f"our target: {clauses['target_clause']}"`) and into the deterministic fallback body at `:584`: *"If we can land closer to our budget of $45,000, {couple_names} are ready to move quickly."* `render_counter_reply` receives `item_row` (`:642`) and therefore has `slot_spec.fee_max_cents` — the per-track envelope — available, and never reads it.
- **Why it matters:** This is the exact defect the codebase already identified and fixed *in the other direction*. `drafts.py:366-373` documents the fix on the initial pitch: *"The track's envelope, NOT the whole wedding budget. Quoting the latter — which this did until 2026-08-01 — told a florist the budget was the entire wedding number. That is a negotiating-position leak, not a rounding error."* The fix landed on first contact only. The counter-reply — the one email whose entire purpose is price movement — still ships the unsplit number. Order of learning: the vendor has already stated their price; Ellie then replies with the couple's total budget *and* the words "ready to move quickly." The vendor learns the ceiling and the urgency in the same sentence, after committing to nothing. `services/booker/page.py:212-219` calls this same leak on the portal "not a high anchor, it is the end of the negotiation" — identical judgment, identical value, three directories away.
- **Fix:** Pass `(_loads(item_row["slot_spec"]) or {}).get("fee_max_cents")` with the whole-budget fallback removed. Better: stop naming a target number at all in a counter-reply and ask "what's your best number for this scope?" — the vendor has already anchored; restating our ceiling only caps how far they can fall.

**[BLOCKER] The counter-reply carrying that number can self-send with no human ever reading it**

- **What:** The Venue step's auto-send toggle writes `coordination_items.auto_send` (`coordination.py:854,879`). `handler.py:552` calls `dispatch_window_seconds(mode, bool(item_row["auto_send"]))`, defined at `engine.py:915-928`: `TRACK_AUTOSEND_WINDOW_S = 300` for the per-track opt-in, `AUTO_MODE_WINDOW_S = 1.5` for account-level `negotiation_mode='auto'`.
- **Why it matters:** The gatekeeper is the only place the budget line is visible to the couple before it leaves (`GatekeeperScreen.tsx:375-377` — the body is an editable textarea, the real mitigation for the initial pitch). Auto-send removes it for the negotiation turn. In `auto` mode the interceptable window is 1.5 seconds. The comment at `engine.py:908` calls this "the mechanism behind the product promise that no message sends without the couple" — the mechanism holds for consent, but consent to *auto-send* is not consent to *disclose the budget*, because the couple has never been shown that the message contains it. A toggle labelled as a convenience is silently a disclosure setting.
- **Fix:** Fix the leak above first — then this toggle is only a convenience. Failing that, exclude any draft whose body contains a rendered money figure from the auto-send window.

**[MAJOR] Every venue card's Budget bar is a model-invented number rendered with no provenance, and the code that documents otherwise is wrong**

- **What:** Four links in one chain:
  1. `db/migrations/0045_vendor_verification.sql:25` — `fee_source text not null default 'estimated'`, with the migration's own note at 16-17: *"fee_source defaults to 'estimated' because that is what every existing row actually is: hand-typed on the seed, model-invented on the scraped rows."*
  2. `backend/services/matching/scorers.py:92-133` — `_price_fit` calls `estimate_line(vendor.pricing, ...)` and uses `low`/`high`. It **never reads `pricing.source`.** An `'estimated'` band produces a hard `price_estimate_cents` identically to a `'published'` one.
  3. `backend/services/coordination/pool.py:38-43` documents the opposite: *"`_price_fit`'s own honest-unknown rule already treats 'estimated' no better than absent."* False. `pool.py` filters on provenance itself (`_UNVERIFIED_FEE_SOURCES`, line 29); the scorer feeding the ranked list does not.
  4. `CoordinationScreen.tsx:1674-1698` — `BudgetRow` takes `{estimateCents, envelopeCents}` and nothing else, rendering `$2,250 of your $1,263 budget — $987 over`. `ScoreBreakdown` (`core/schemas.py:782-815`) carries no source field, so provenance cannot cross the wire even if the component wanted it.

  Worse, `backend/services/matching/notes.py:228-234` renders the same figure as *"The lowest **published** price of your four, at $12,000."* `backend/data/OFFERINGS_REPORT.md` records 0 `quoted` and 45 `unknown` of 81 researched rows; `scripts/rollup_vendor_offerings.py:164` updates the fee columns and **never writes `fee_source`**, so even a roll-up derived from cited offerings leaves the row reading `'estimated'` forever.
- **Why it matters:** Order of learning, this time pointed at the couple. Before any real information exists, the couple is given a dollar figure, a percentage, a colour, and a phrase — "$987 over" — that defines what "over budget" means for the rest of the flow. Every later real quote is evaluated as a deviation from a number nobody measured. The contrast is damning within the product itself: `ConfirmScreen.tsx:755,767,820,842-851` carries the full provenance apparatus. The venue step, where the couple actually chooses, has none of it. The screen that decides is the screen with no caveat.
- **Fix:** Carry `fee_source` on `ScoreBreakdown` and render the qualifier in `BudgetRow`, reusing `ConfirmScreen`'s vocabulary. Make `_render_cheapest`'s "published" provenance-conditional. Make `_price_fit` return `PriceFit(0.5)` for `source in {'estimated','unknown'}` — the behaviour `pool.py` already claims — or delete the false claim. Have `rollup_vendor_offerings.py` write `fee_source` from `_best_evidence`.

**[MAJOR] The booker portal re-publishes the exact number it deliberately redacted, labelled "Proposed budget"**

- **What:** `services/booker/page.py:17-19` states the rule: the vendor block was stripped because a wholesale dump handed the vendor *"our own fee band with its `fee_source` — i.e. our estimate of what they charge, which is the number we are about to negotiate against."* `_public_vendor` (`:58-77`) duly omits the fee band. Then `:167` sets `"all_in_cents": candidate_fee(candidate, vendor, brief)`, and `candidate_fee` (`:204-223`) returns **`vendor.fee_min_cents`** — the same field. `web/app/b/[token]/page.tsx:239` renders it as `<AskRow k="Proposed budget" ... accent />`, emphasised, directly above a blank `Counter all-in $` input (`:379-386`).
- **Why it matters:** The redaction and the leak are eleven lines apart in one returned dict. The vendor is shown a number labelled "Proposed budget" that is not the couple's budget — it is Ellie's guess at the vendor's own floor, `'estimated'` provenance per 0045 — presented as a live offer with a fill-in-the-blank counter beneath it. If the guess is above what the vendor would have asked, the couple has published a higher reservation price than they hold. If below, the vendor learns Ellie's model of them is cheap and can price the gap knowingly. Either way the vendor learns our valuation of them before quoting — the precise thing `page.py:17-19` was written to prevent.
- **Fix:** Return `None` from `candidate_fee` and let the page render an open ask, which is what its own docstring at `:218-219` says the honest answer is.

**[MAJOR] Sequential + exclusive window structurally guarantees the couple negotiates with zero leverage — and the code knows it**

- **What:** `core/schemas.py:908` defaults `outreach_mode` to `"sequential"`; `web/app/_data/catalog.ts:12-16` marks catering, photo, florals, music and officiant sequential. Drafts are rendered for the rank-1 candidate only (`drafts.py:3`), so in sequential mode exactly one vendor per track has been contacted at any time. `drafts.py:1029-1038` sets `escalates_at`; `apps/workers/engine.py:185-215` drops and advances only after it expires. Meanwhile `_has_competing_estimate` (`drafts.py:620-635`) gates the negotiation's only leverage line on another candidate *on the same item* having `status='estimate_received'` or a non-null `counter_payload`. Under sequential mode no such sibling can exist, so `competing` is false, and `:670` instructs the model: `"competing estimates in hand: no — do not imply otherwise"`.
- **Why it matters:** This is a negotiation protocol, and the default setting disarms the couple. During the exclusive window the vendor faces no competition, and Ellie is *forbidden by construction* from implying otherwise — correctly, since it would be a lie. So the sequenced couple discloses their budget while structurally unable to disclose competition. Every disclosure runs one way. The UI never says this: `CoordinationScreen.tsx:2073` reads "Exclusive window — escalate after [N] hrs" and the card copy at ~2112 reads "Ellie writes to {name} first." Nothing tells the couple that "exclusive" is a concession they are granting, or that the toggle is the difference between having leverage and not. The vendor is not told they hold exclusivity either — so the couple pays the cost of granting a monopoly and receives none of the goodwill of having granted it.
- **Fix:** Label the toggle honestly — "One at a time (vendor knows of no competition)" vs "All at once (competing quotes give Ellie room to negotiate)". Consider defaulting price-sensitive tracks to parallel.

**[MAJOR] Ellie prices the couple the same way it warns vendors not to price the couple**

- **What:** `web/app/admin/(console)/page.tsx:460-464` renders, immediately beside the quote input: `Their budget: {fmtMoney(couple.budget_cents)} · no minimum · up to ${QUOTE_MAX}`, with the comment *"Their stated budget is the only sizing signal we hold, so it belongs next to the box where the number gets typed."* `PRICING.md` §10: *"Typical quote — no anchor exists yet. Local planners charge 10–20% of budget; that is the only external reference."* `routes/deposit.py:81-84` puts guest count and budget into the approval context. The customer-facing claim at `web/app/pricing/page.tsx:177` is *"never a percentage of your budget."*
- **Why it matters:** Strictly the claim is true — there is no formula, `core/billing.py` holds only bounds. But the mechanism is identical to the one this review is about: the seller sees the buyer's budget before naming a price, and the only documented reference point is a percentage of it. `/terms:133` states the narrower and accurate version ("never a percentage of your *vendor contracts*"); the pricing page broadened it to "your budget," which is the one thing the console operator is looking at.
- **Fix:** Align the pricing-page wording with `/terms`. Consider whether the console needs the budget in view at all — guest count, track count and region are the workload signals; the budget is a willingness-to-pay signal.

**[MINOR] The vendor is shown a deadline 3× longer than the one that actually drops them**

- **What:** `apps/api/booker_tokens.py:21` — `_TTL_HOURS = 72`. `page.py:172` puts `booker_token_expires_at` into `ask.expires_at`, rendered as `Request expires <date>` (`b/[token]/page.tsx:246`). The escalation that drops the vendor runs on `wait_hours`, default **24** server-side (`core/schemas.py:909`), displayed as **48** in the couple's stepper (`CoordinationScreen.tsx:543`). `engine.py:203-209` sets both to `'dropped'` with no vendor notification.
- **Why it matters:** Against the couple, not just the vendor. A vendor pacing to the stated 72 hours is silently dropped at hour 24, so the couple's top-ranked option is removed while its portal still says the request is live. Three numbers describe one deadline, and the one the vendor sees is the only one that isn't real.
- **Fix:** Derive `ask.expires_at` from `escalates_at` when the track is sequential. Reconcile the 24/48 mismatch.

**Blind spot:** I am over-indexed on the disclosure of a *number* as the whole game. If real Sea-to-Sky vendors price weddings off a rate card and a date, budget disclosure changes nothing and I have manufactured a harm. Two things would falsify me and I cannot check either: (a) paired outreach — same brief, budget stated vs withheld — showing no quote difference; (b) evidence that couples *want* the budget stated, because in a market where nothing is published, an unpriced inquiry gets ignored and a budgeted one gets a reply. `OFFERINGS_REPORT.md`'s finding that every venue routes F&B through a sales consultation is genuinely consistent with the second story, and if it holds, finding 1's fix costs response rate. I am also reasoning from mechanism about *couple* anchoring with no measurement whatsoever. Finally, I have given this codebase less credit than it earns: `vendor_note` (`notes.py:461-475`) and its `COMPARATIVE_TOKENS` guard, the `_public_vendor` allowlist, the whole-budget removal from `candidate_fee`, and the de-bluffing of the competitive clause are all careful work by someone thinking about exactly these incentives. My findings are mostly that the fix stopped one call site short.

**Unverified:**
- Actual `fee_source` distribution on the live `vendors` table. Ran no query.
- What the **real** model emits for `draft_email`. The deterministic fallbacks state the budget unconditionally, so at minimum the timeout path leaks.
- Whether the initial pitch's envelope figure is materially safer than the whole budget.
- Whether couples edit the budget sentence out in the gatekeeper textarea. No telemetry.
- Whether `verification_status = 'verified'` gating was added to the matcher pool query.
- I did not review `web_2/`, `_design_dl/`, or the `.zip` design bundles at repo root.

---

## 4. The input-modality auditor

*Wants to reach every action without a mouse. Judged against WCAG 2.2 Level AA.*

**[BLOCKER] Promoting a vendor to #1 on the Vendors / Styling / Rentals tracks is drag-only — no keyboard, no single-pointer path** — *2.1.1 Keyboard (A), 2.5.7 Dragging Movements (AA)*

- **What:** `VendorRanking` wraps the shortlist in `Reorder.Group` with `onReorder={commitOrder}` (`CoordinationScreen.tsx:826-841`). The row it renders, `VendorRankRow` (`:844-888`), contains only an `<h3>`, the why-line, the rate, and — top row only — a `ScorePanel` and `WebsiteLink`. **There is no promote button anywhere in it.** Compare the venue track, which passes `onPromote` into `VenueOptionCard` (`:665`) and renders a real `<button>Make this my top pick →</button>` (`:1507-1513`). The code's own comment at `:628` states the intent — *"the 'Make this my top pick' button stays as the pointerless path to the same call"* — but that path was only built for venues.

  The drag itself has zero keyboard support. Installed drag layer is `framer-motion` `Reorder` (`web/package.json:22`; no dnd-kit, no react-beautiful-dnd). `node_modules/framer-motion/dist/es/components/Reorder/Item.mjs` renders `motion.li` with `drag: axis` and handlers `onDrag`/`onDragEnd` only — no `keydown`, no `tabIndex`, no ARIA. The `<li>` is not focusable at all. Confirmed by grep: **zero `onKeyDown`/`onKeyUp` handlers exist in `CoordinationScreen.tsx` (2725 lines), `PlannerApp.tsx`, or `VendorPoolDrawer.tsx`.**
- **Why it matters:** A couple using a keyboard, a switch, voice control, or a screen reader cannot change which caterer, photographer, or florist Ellie writes to first. That is the primary action of the screen, and `commitOrder` (`:305-319`) persists it via `swapCandidate` — real state, real money, real outreach, reachable by pointer-drag only.
- **Fix:** Render the same promote button in `VendorRankRow` for every non-top row, wired to the identical `commitOrder([pick, ...rest])` call the venue card already uses. That single change clears both SCs for these tracks.

**[MAJOR] The venue runners-up (ranks 2→N) reorder by drag only — and that drag is silently a no-op** — *2.5.7 (AA), 2.1.1 (A)*

- **What:** The runners-up sit in their own `Reorder.Group` (`:645-670`). Promotion to #1 has a keyboard path (the button at `:1507`) and a drag path (`armPromote`/`dropPromote`, `:342-359`). But reordering *among* ranks 2..N has no non-drag equivalent. Separately, `commitOrder` bails early on any non-top change: `if (!topChanged || !eventId || !itemId) return;` (`:310`). So that drag mutates local `picks` state and never writes the server.
- **Why it matters:** Two ways to lose. A keyboard user cannot perform the gesture the on-screen instruction explicitly asks for (`:673` — *"Drag to reorder"*). And every user, pointer or not, gets a reorder that visibly succeeds and evaporates on refresh.
- **Fix:** Decide which it is. If 2↔3 order isn't persisted, it's decoration — remove the drag affordance and the copy, keep the promote button, and 2.5.7 resolves by deletion. If it's meant to persist, add "Move up / Move down" buttons.

**[MAJOR] Every Leaflet venue pin is a nameless focusable `role="button"` in the tab order** — *4.1.2 (A), 2.4.3 (A)*

- **What:** `VenueMapInner.tsx:23-31` builds pins with `L.divIcon({ html: '<div style="…"></div>' })` — a bare styled `div`, no text, no `alt`, no `title`. Leaflet's `Marker` defaults to `keyboard: true` and unconditionally applies `icon.tabIndex = '0'; icon.setAttribute('role','button')` (`node_modules/leaflet/dist/leaflet-src.js:7914-7917`), while `icon.alt = options.alt || ''` is set **only** when `icon.tagName === 'IMG'` (`:7906-7908`) — which a divIcon never is. The venue name lives in a Leaflet `Tooltip` (`VenueMapInner.tsx:65-73`), a detached element with `role="tooltip"` and no `aria-describedby` back to the marker. `VenueMap.tsx` applies no `aria-hidden`, no `role`, no accessible name.
- **Why it matters:** Tabbing the venue step, a screen-reader user hits N consecutive announcements of "button" with no name. Not a trap, and critically **not a loss of information**: `VenueMap` is fed the same `venues` array the ranking renders (`:576` vs `:607`/`:651`), so every mapped venue is reachable as text. The map is redundant — it should be silent.
- **Fix:** `keyboard: false` and `alt: ""` in the marker options, `aria-hidden="true"` on the map wrapper.

**[MAJOR] The "like-for-like compare table" has no table semantics — venue names never associate with their values** — *1.3.1 (A)*

- **What:** `VenueCompareTable` (`:910-959`) and `CompareRow` (`:961-986`) are `<div>`s on `gridTemplateColumns` made of `<span>`s. No `<table>`, no `role="table"`, no `<th>`, no `scope`. Column headers are `<span>`s carrying only the venue's **first word, uppercased** (`const short = (n: string) => n.split(/\s+/)[0].toUpperCase()`, `:917`) at `text-[8px]` with `truncate`. Row labels are plain `<span>`s (`:975`).
- **Why it matters:** A screen-reader user gets an undifferentiated run — *"Seats your 120, 180 ✓, 120 ✓, 90, 240 ✓, From, $18,000, TBD…"* — with no way to know which number belongs to which venue. The one surface whose entire purpose is comparison becomes the least comparable thing on the page. This repo knows how to do it: real `<table>`/`<thead>`/`<th>` markup exists at `web/app/b/[token]/page.tsx:164-165`, `VenuePreviewScreen.tsx:106-107`, `admin/(console)/page.tsx:192-201`.
- **Fix:** A `<table>` with `<th scope="col">` carrying the **full** venue name (truncate with CSS, not by slicing the string) and `<th scope="row">` per question.

**[MAJOR] Nothing announces a reorder, a failed reorder, or a step change — no live region exists in the flow** — *4.1.3 (AA)*

- **What:** Across all of `web/app/`, `aria-live` appears exactly **once**, in `ConnectionBanner.tsx:28-29`. `CoordinationScreen.tsx` — 2725 lines — contains exactly **one** `aria-` attribute total (the `role="switch"` at `:1982`). So: reordering re-renders with no announcement of the new #1; a 409-rejected reorder renders `<ReorderNotice>` (`:892-899`) as a plain `<div>` with no `role="status"`, so *"This track is already confirmed, so the running order is locked"* is never spoken and the action silently reverts; and step navigation uses `window.history.pushState` (`PlannerApp.tsx:234`) deliberately so PlannerApp does **not** remount — with **no `focus()` call and no live region** anywhere in that file, and the `<h1>` in `StepMasthead` (`_components/primitives.tsx:205`) having no `tabIndex={-1}`.
- **Why it matters:** A screen-reader user presses "Looks good →" and hears nothing. The page is now the Vendors step; their virtual cursor is at the bottom of a page that no longer exists, or reset to `<body>` with no announcement of where they are.
- **Fix:** One `aria-live="polite"` region in `CoordinationBodyInner` announcing "Now ranked first: {name}" and mirroring `reorderError`; `role="status"` on `ReorderNotice`. In `PlannerApp`, move focus to the step `<h1>` on step change — that alone solves announcement and focus order together.

**[MAJOR] `aria-modal="true"` dialogs with no focus trap, and the page behind is never inert** — *2.4.3 (A), 4.1.2 (A)*

- **What:** `useDialogA11y` (`web/app/_lib/a11y.ts:21-55`) has Escape-to-close (`:44-46`), focus-into-panel on open (`:42`), focus-return on close (`:50`) — all genuinely good. But its own header comment states it is *"Deliberately NOT a full focus trap"* (`:11-17`). Meanwhile `VendorPoolDrawer.tsx:129-133` declares `role="dialog"` + `aria-modal="true"` and `inert={!open}` — inert applies to **the drawer while closed**, never to the page behind while open. Same at `PlannerApp.tsx:966-970`, `ThreadsPanel.tsx:207-210`, `DashboardScreen.tsx:1116-1119`.
- **Why it matters:** `aria-modal="true"` tells screen readers to hide everything outside the dialog. Tab from the last control then moves focus into background content the screen reader has been told does not exist — focus lands somewhere with nothing announced.
- **Fix:** Add a real focus trap, or apply `inert` to the main content wrapper while any dialog is open — React 19 supports the `inert` prop, which this codebase already uses.

**[MINOR] The Sequential/Parallel outreach toggle never exposes which mode is selected** — *4.1.2 (A), 1.4.1 (A)*

- **What:** `ModeToggle` (`:1940-1959`) renders two plain `<button>`s; selection is carried purely by `className`. No `aria-pressed`, no `role="radio"`/`aria-checked`, no `role="radiogroup"`. The `★` denotes Ellie's *recommendation*, not the selection, so it doesn't substitute.
- **Fix:** `role="radiogroup"` on the container, `role="radio"` + `aria-checked={active}` on each button.

**[MINOR] Icon-only steppers have no accessible name; the exclusive-window input has no label; primary text controls fall under the 24×24 target minimum** — *4.1.2 (A), 3.3.2 (A), 2.5.8 (AA)*

- **What:** The `−`/`+` buttons (`:2077-2082`, `:2090-2095`) contain only `<Icon name="minus">`/`<Icon name="plus">`, and `Icon` renders its SVG with `aria-hidden="true"` (`_components/Icon.tsx:182`) — accessible name empty. The `<input type="number">` between them (`:2084-2088`) has no `<label>`, no `aria-label`, no `aria-labelledby`; the visible text (`:2072-2074`) is an unassociated sibling `<span>`. And `Make this my top pick →` (`:1507-1513`), `Venue's view ↗` (`:1516-1522`), `Browse all venues →` (`:596-602`), `Edit your priorities →` (`:686-692`) are all `font-mono text-[9px]` with no padding — ~12px computed height, under the 24×24 minimum. The promote button is the *only* keyboard-and-touch path to the step's primary action, so its size matters most.
- **Fix:** `aria-label` on the steppers; a real label on the input; `py-2` on the four text buttons.

**Note on the SealBar — audited, no finding.** `SealBar` (`ConfirmScreen.tsx:641-650`) carries `aria-hidden="true"`, and the two sealed regions each ship a real `sr-only` explanation (`:462-465`, `:697-700`). A screen-reader user gets the seal *stated in words* — arguably better than the sighted experience. One gap: `SealedDraftCard` (`:885-899`, used at `:438`) has no `sr-only` sibling and announces as "Venue, Drafted", with the withheld name simply missing rather than described as sealed. A small inconsistency, not a severity line.

**Blind spot:** I am over-indexed on the ranked list. I only spot-checked `IntakeScreen.tsx` (10 form controls, 2 `<label>` elements, most carrying only `placeholder` text — likely a 3.3.2 problem I did not run down) and `GatekeeperScreen.tsx` (one `aria-busy`, nothing else). I also treat "there is a keyboard path" as near-sufficient and do not weigh how *long* that path is; a route requiring 40 tab stops passes 2.1.1 and I will call it fine. I am blind to whether any of this matters commercially — if the promote button is used by 2% of couples, my BLOCKER is still a BLOCKER by my lights, and I will not trade it against anything.

**Unverified:**
- Computed contrast of any token pair — 1.4.3/1.4.11 need rendered values.
- Focus-ring visibility. 56 uses of `outline-none` exist, most paired with `focus:border-pine` (a 1px colour swap). Whether that reads as an indicator is a 2.4.7 question only a rendered page answers.
- Whether the sticky `TopNav` and sticky left column obscure focused elements on scroll — a 2.4.11 risk **inferred** from CSS, not observed.
- Real screen-reader output (NVDA/JAWS/VoiceOver differ on `aria-modal`, on `role="switch"` nested in a `<button>` at `:1978-1988`, and on `list-none` stripping list semantics in Safari/VoiceOver).
- All touch behaviour, including whether framer's drag competes with page scroll and whether `scrollWheelZoom` traps two-finger scroll over the map.
- Whether the compare table reflows or squishes at 320px — `minmax(0,1fr)` with no `overflow-x: auto` suggests squishing, but 1.4.10 needs a real viewport.
- I did not audit `web_2/`.

---

## 5. The honest-emptiness auditor

*Asks of every figure: is this a real number, or a placeholder wearing a number's clothes?*

**[BLOCKER] The Budget bar prints LLM-invented fee bands to the dollar, with no provenance marker anywhere on the venue step**

- **What:** `_price_fit` (`scorers.py:92-133`) computes `price_estimate_cents` from `vendor.pricing` and **never reads `pricing.source`**. `ScoreBreakdown` (`core/schemas.py:782-816`) carries `price_estimate_cents` / `price_envelope_cents` / `distance_miles` / `preferred_matched` — and **no provenance field at all**. `BudgetRow` (`CoordinationScreen.tsx:1674-1697`) renders that figure as `{fmtWholeDollars(estimateCents)} of your {fmtWholeDollars(envelopeCents)} budget — $987 over` in clay, via `fmtWholeDollars` = `$${Math.round(cents/100).toLocaleString()}` (`:1663-1665`). No "est.", no "~", no source.

  What is behind the number: `backend/SOURCING.md:513-522` is the field-provenance table. For `source='osm'`/`'yelp'` — **202 yelp + 45 osm of 360 rows** — `fee_min/max` is marked **"LLM-invented"**. `services/sourcing/pipeline.py:148-172` inserts the fee columns and **never writes `fee_source`**, so those rows keep `0045_vendor_verification.sql:25`'s default `'estimated'`. Only `source='manual'` (69 rows) has bands with a `proof_url`.

  The product already owns the correct label and puts it one step later: `ConfirmScreen.tsx:820` — *"\*estimated — not a quote."* — plus a per-row provenance tally at `:161-165`. The disclosure exists where the couple *reviews*, and is absent where the couple *chooses*.
- **Why it matters:** The couple believes a specific vendor is $987 over a budget, in clay, to the dollar. Both halves are manufactured, and they are about to spend a paid outreach cycle ordering their shortlist around it. This is the figure that decides who Ellie emails first.
- **Fix:** Add `price_source: str` to `ScoreBreakdown`, populate from `pricing.source` in `_price_fit`, thread through `adaptCandidate` (`web/app/_lib/adapters.ts:792-800` — the data is already client-side on `vendor.pricing.source`, `_data/types.ts:59`), and have `BudgetRow` render a band with a source chip for anything not `quoted`/`published`. For `estimated`/`unknown`, render no dollar verdict at all.

**[BLOCKER] `_is_priced` and `_price_fit` disagree about what "priced" means, on the same screen, and the docstring asserting they agree is false**

- **What:** `services/coordination/pool.py:38-44`:
  ```python
  def _is_priced(vendor: Vendor) -> bool:
      """Real money on file, not a guess. ... `_price_fit`'s own
      honest-unknown rule (services/matching/scorers.py) already treats
      'estimated' no better than absent, for the same reason."""
      return pricing.known and pricing.source not in _UNVERIFIED_FEE_SOURCES
  ```
  `_price_fit` does no such thing — no reference to `source` in its 42 lines (`scorers.py:92-133`). So the browse drawer quarantines an `estimated`-priced vendor into the `unpriced` group — headed **"Price on request (N)"**, dimmed, collapsed by default (`_components/VendorPoolDrawer.tsx:50-54`) — while the matcher that produced the shortlist above it scored that same figure as a real price at 0.35 weight (`scorers.py:209`). `on_shortlist` is carried into the `unpriced` group unchanged (`pool.py:107-127`), so **the top pick can carry a dollar-precise "over budget" verdict on its card and appear under "Price on request · On your shortlist · 1st" in the drawer behind it.**
- **Why it matters:** The couple believes the two surfaces describe the same world. One says the price is unknown; the other says it is $987 too much. Whichever they read second, they were misled once.
- **Fix:** Make `_price_fit` return `PriceFit(0.5)` when `pricing.source in {"estimated","unknown"}` — what its own docstring already claims ("0.5 is the honest unknown", `:110`) and what `pool.py` already believes. Three lines, and it makes the drawer's comment true.

**[MAJOR] The estimate is the midpoint of a rollup across unrelated rooms — `choose_offering` was written and never wired**

- **What:** `scorers.py:117-120` calls `estimate_line(vendor.pricing, ...)` with the comment *"Per-offering minimums (an F&B floor) land when `choose_offering` is wired into candidate creation -- phase 4 of the design doc."* `grep -rn choose_offering --include=*.py` outside tests returns only its own definition (`core/pricing.py:277`) and two comments. **No caller.** So `vendor.pricing` is the denormalised `rollup()` (`core/pricing.py:337-378`): `min(mins)` and `max(maxes)` across every flat `space`/`package` row. `_price_fit:127` then takes `(low + high) // 2`.

  From `backend/data/OFFERINGS_REPORT.md`: Sea-to-Sky Gondola has 6 spaces + 3 packages + 1 add-on; Furry Creek 7 spaces; Fairmont 6. The couple's "$2,250" is the arithmetic midpoint of a span covering rooms that seat 20 and rooms that seat 400 — a number with no referent — then printed to the dollar and compared to another number to the dollar. `choose_offering:277-308` exists precisely to pick "the smallest room that still seats everyone" and is dead code.
- **Why it matters:** The couple believes $2,250 is what *their* wedding costs there. It is the average price of that venue's entire room inventory, most of which cannot host them.
- **Fix:** Wire `choose_offering(offerings, brief.attendee_count)` into candidate creation as phase 4 specifies. Until then, render the rollup as the band it is (`$X–$Y`), never its midpoint.

**[MAJOR] "The lowest published price of your four, at $1,500" — a provenance claim the note cannot possibly verify**

- **What:** `services/matching/notes.py:228-235`, `_render_cheapest`, returns `f"The lowest published price of your {_count_word(ctx.n)}, at {_money(mine)}"`. It reads `_price(c)` = `breakdown.price_estimate_cents` (`:97-98`), and `Pick` is deliberately narrowed to `ScoreBreakdown + capacity` (`:52-67`) — a struct with **no source field**. "Published" is asserted over a figure whose provenance the function is structurally incapable of seeing. `tests/test_match_notes.py:117` enshrines the string; its `_cand` fixture (`:27-50`) builds a `ScoreBreakdown` with no source, which is exactly the point.

  The file has the honest sibling and knows the distinction matters: `:326-330`, *"but it hasn't published a price, so the real number lands when Ellie hears back"* — but that fires only when `_price(...) is None`. An LLM-invented band is not None, so it takes the "published" branch.
- **Why it matters:** This is Ellie's italic note, the most-read line on the card. It converts a guess into a citation with a single adjective, in the product's most trusted voice.
- **Fix:** Once `price_source` is on `ScoreBreakdown`, gate the word. Add the inverse test — a note over an `estimated` band must not contain "published".

**[MAJOR] The scorers' explicit "unknown" (0.5) is rendered as a 50% measurement, and folded into the headline "% match"**

- **What:** `_price_fit` returns `PriceFit(0.5)` with `estimate_cents=None` on two paths (`scorers.py:113-114`, `:123-124`); `_geo_gate` returns `0.5` with no coordinates (`:76`); `capacity_fit` returns `0.5` for missing capacity (`:162-163`). In `ScorePanel` (`CoordinationScreen.tsx:1857-1885`), `hasBudgetFigures` is false, so the row falls to the generic bar at `:1874-1885`: **`Budget ▮▮▮▮▮ 50%`**, clay because `pct >= 60` fails. Nothing says it's a placeholder.

  The screen already solved this once: `AvailabilityRow` (`:1754-1769`) refuses a percentage and prints *"Not yet confirmed — Ellie checks when she reaches out"*, with the comment *"A percentage reads like a fuzzy match for something that's really a yes/no."* Budget and Distance never got the same treatment.

  It propagates upward: `adapters.ts:799` sets `match: Math.round((c.score ?? 0) * 100)`, and `c.score` is the weighted total including `0.35 × 0.5` from a vendor with no price at all — rendered as **"Top pick · 71% match"** (`:2175`) and **"Fit: 71%"** (`:2330`, `:2369`, `:2410`).
- **Why it matters:** "50%" is a measurement. "We don't know" is not. The couple reads a mediocre-but-real budget score where there is no budget data, and a composite 17.5 points of which are a constant.
- **Fix:** Give the unknown branch its own row the way `AvailabilityRow` does. Exclude unknown components from the composite denominator, or label it (`"71% on 3 of 4 measures"`).

**[MAJOR] "your $1,263 budget" is not the couple's number — it is an uncited industry rule of thumb that also moves between visits**

- **What:** The envelope is `slot.fee_max_cents`, from `core/budget.envelopes` (`backend/core/budget.py:87-108`) as `budget_cents * weight / total` over `CATEGORY_WEIGHTS` (`:40-56`). The table's own header comment (`:34-35`): *"Industry-typical proportions; **open decision 1 in the design doc is where they get a citation**."* Weights are normalised over whichever tracks the couple opened (`:100-102`), so opening or skipping a florals tab silently moves the venue ceiling. `remaining_envelopes` (`:111-134`) re-shrinks every open track as others confirm. The UI states it possessively: `"{estimate} of **your** {envelope} budget"` (`CoordinationScreen.tsx:1690`).
- **Why it matters:** The couple gave one number. They are shown a second number attributed to them, derived from an uncited split, and told a venue is over it. Both operands of "$987 over" are estimates; neither is marked as one.
- **Fix:** Attribute it — *"$2,250 against the ~$1,263 Ellie set aside for the venue (30% of your $25,000) — [change this]"* — and surface that it re-derives when tracks open, close, or confirm.

**[MAJOR] `must_have` is a hard filter over LLM-invented amenity tags, and `✗ bridal-room` cannot say "we don't know"**

- **What:** `score_venue` deletes a vendor outright when `not must.issubset(amen)` (`scorers.py:189-192`) — no candidate row, no diagnosis beyond `filtered_out`. `preferred_missed = sorted(preferred - amen)` (`:202`) renders as a clay `✗ {tag}` in `PreferredRow` (`CoordinationScreen.tsx:1801-1805`), visually identical to a verified negative.

  `SOURCING.md:520`: amenities are **"LLM-invented style tags"** for the 247 osm/yelp rows, hand-typed for the 38 seed rows, and *"hand-typed on 9 rows, else empty"* for the 69 manual rows — i.e. **60 of the 69 best-provenance vendors have an empty amenity list**. The repo names the flag itself: `LLM-GUESSED FEE + TAGS` (`SOURCING.md:~547`). `enrich_from_site` is described as *"the antidote to the LLM-invented style tags"* (`:317-324`) but *"Only touches rows whose `amenities` are empty"* unless run with `--refresh`.
- **Why it matters:** A venue with an empty tag list is not a venue without a bridal suite; it is a venue nobody asked. The couple sees three red crosses and believes three checks were performed. Worse, a must-have silently removed venues they will never learn existed — and the empty-track gate will tell them *"none matched your must-haves"* (`:1109`) as if the filter had evidence.
- **Fix:** Distinguish a tag absent from a *populated* list (`✗ no bridal room`) from one absent because the list is empty or LLM-sourced (`? bridal room — not stated; Ellie asks`). Downgrade `must_have` from hard filter to heavy penalty where amenity provenance is unverified.

**[MINOR] The empty state shipped and is good. The *thin* state did not.**

- **What:** **Correcting the premise I was handed:** `docs/superpowers/plans/2026-08-03-empty-track-gate.md` reads *"Status: planned, not started"* — **that header is stale; the plan is implemented.** `EmptyTrackGate` is live at `CoordinationScreen.tsx:997-1162` with all four diagnosed reasons and reason-specific actions (`:1099-1121`); `services/coordination/diagnosis.py` exists; `0054_coordination_last_sourced.sql` is in-tree; and Phase 3's key rule holds — `TabbedCoordination.tsx:101` sets `onContinue={activeEmpty ? undefined : handleNext}`, so the masthead "Looks good →" is **replaced, not supplemented**. The double-duty button is fixed for zero results.

  The residual gap is one and two results. `VenueCompareTable` returns `null` at `shown.length < 2` (`:913`) with no message, so the comparison panel silently vanishes. `couple_notes` falls to `_absolute_lead` (`notes.py:356-366`) — *"Seats your 120 in a room for 150."* — which reads as a recommendation drawn from a field, not the only thing found. And every comparative superlative fires at `len(priced) >= 2` (`:194`, `:213`, `:219`), so a two-venue shortlist with one unpriced can print *"The lowest published price of your two"* over a field of one.

  Also: the compare table's "From" row is `v.negotiated || (v.fee !== "—" ? v.fee : "TBD")` (`:946-950`), where `v.fee = fmtCents(v.fee_min_cents)` (`adapters.ts:561`) — the **floor** of the band, no source, in the same typeface as a negotiated agreed price. The table's own header comment (`:906-907`) promises *"Only the facts every venue is guaranteed to carry"*; "From" is not one of them.
- **Fix:** Extend the gate's diagnosis to `candidates < 3` with a stated fact and a distinct confirm label. Mark the "From" row's provenance or drop it.

**Blind spot:** I am over-indexed on the venue step, and I graded it against a standard the rest of the product already meets. `ConfirmScreen`, `derive.ts`'s `CostRow.source`, `pool.py`'s three-group split, and `VendorPoolDrawer`'s per-offering `· estimated` chip are genuinely careful provenance work; this codebase thinks about this harder than most. My blanket demand — that no unlabelled dollar figure appear on the venue card — would, given `SOURCING.md:519`, strip a dollar figure from roughly four of every five vendors and leave the Budget bar reading "unknown" on most cards. I have no evidence a couple prefers "we don't know" to "roughly this, and here's why." I also insisted `_price_fit` treat `estimated` as unknown without accounting for the consequence the code names at `budget.py:6-9`: a component returning 0.5 for most vendors ranks nothing, and the shortlist falls back to distance and amenity tags — the *least* trustworthy field in the catalogue. The honest fix is probably provenance-weighted, not binary, and I did not design that. I also assumed the 2026-07-25 `SOURCING.md` snapshot still describes the live catalogue.

**Unverified:**
- The live fee_source distribution across the 103 *listed* vendors. `conftest.py` blanks Supabase DSNs; I did not query the live project. Fractions come from `SOURCING.md:510-522` (2026-07-25: 360 rows / 103 listed / yelp 202, manual 69, osm 45, seed 38, couple 6) and `data/OFFERINGS_REPORT.md` (81 offering rows / 34 published / 45 unknown / 2 estimated / **0 quoted**).
- Whether `data/offerings_researched.csv` (500 rows, 413 `published`) was ever applied. `SOURCING.md:270-296` says the 2026-08-01 JSON pass *"was never loaded — nothing consumed it"*; I could not confirm the CSV successor ran.
- **Flagged, not confirmed:** the untracked root `repriced_offerings.csv` labels 18 rows `fee_source=quoted` with **blank prices**, where `backend/data/repriced_offerings.csv` has the same rows as `unknown`. No producer of `quoted` exists in code, so a `quoted` row means a vendor replied and none has. If applied, `_best_evidence` (`core/pricing.py:327-334`) would treat those blank rows as the sole cited evidence for 17 of 18 vendors and `rollup` would return NULL fee columns.
- Nothing was run in a browser.
- Whether any path writes a real quote back onto `vendors.fee_source`/`vendor_offerings`. `derive.ts:259-268` states outright that *"a real quote a vendor sends after outreach begins is invisible to the Estimates screen for the rest of the wedding"*.

---

## 6. The adversary with an account

*Asks: what is the cheapest way to get the thing you are gating?*

**[BLOCKER] The couple is handed each vendor's booker credential, and using it unlocks that vendor's contact details** ✅ *hand-verified — see §7.1*

- **What:** `OutreachThread.booker_token` (`core/schemas.py:454`) is populated unconditionally at `apps/api/routes/threads.py:72` and returned by `GET /api/events/{event_id}/threads`. `threads.py:45-49` redacts only `body`/`payload` of *inbound* messages — the token field is never redacted at any unlock state. That token is the vendor's entire credential for the public portal: `apps/api/booker_auth.py:39` `require_booker_thread` decodes it and does nothing else identity-wise ("the JWT-signed booker token IS the credential", `:3-5`). `POST /b/{token}/confirm` (`routes/booker.py:88-106`) calls `handle_inbound(..., intent="confirmed", channel="booker_portal")`, which at `services/inbound/handler.py:630` runs `update coordination_candidates set status = 'confirmed' where id = $1` — **it never writes `status_source`**, so the column keeps its migration default `'engine'` (`0044_candidate_couple_state.sql:18`). `confirmed_vendor_ids` admits any candidate with `cc.status_source = 'engine'` (`services/billing/fees.py:100-102`), so `redact_vendor_contact` is skipped for that vendor on every read path.

  Concrete chain, per vendor, no email and no forgery:
  1. `GET /api/events/{event_id}/threads` → read `[].booker_token`
  2. `POST /b/<booker_token>/confirm`
  3. `GET /api/events/{event_id}/coordination` → `candidates[].vendor.attributes.booker_email` / `booker_phone` are now present

  Loop over every thread. The `/b/` rate limit is 30/min (`middleware.py:45`) — ample.
- **Why it matters:** This is the exact attack `fees.py:86-92` was written to stop. That comment reasons carefully that a couple relabelling a sourced vendor to `confirmed` must not release contacts, and `relabel_candidate` correctly stamps `status_source = 'couple'` (`coordination.py:1392`). But the booker portal is a second, unguarded door to the same state — and the key to it is served to the couple in their own API response. The "first confirmed vendor" gate becomes "one POST per vendor."
- **Fix:** Two independent changes. (a) Stop serializing `booker_token`/`booker_token_expires_at` to the couple — nothing in `web/` reads them (verified). (b) Make provenance explicit rather than default-derived: have the booker portal and inbound handler write a distinct `status_source`, and have `confirmed_vendor_ids` require it, so a status set by anything other than an authenticated vendor action can never unlock. **Note this needs a migration** — 0044's CHECK permits only `('engine','couple')`, so there is no `'vendor'` value to write yet.

**[MAJOR] The pool endpoint returns the entire vendor table for a type — no limit, no pagination — and the caller controls the filter that would have trimmed it**

- **What:** `services/coordination/pool.py:78-83` is the whole query: `select {VENDOR_COLS} from vendors where vendor_type = $1 and listed = true and user_id is null and verification_status != 'rejected'`. No `LIMIT`, no `OFFSET`; `VendorPoolResponse` (`core/schemas.py:867-874`) exposes no pagination parameters; `GET /api/events/{id}/coordination/{item_id}/pool` takes no query params at all (`coordination.py:682-688`). Geo-failing rows are not dropped but *deliberately included* as `out_of_area` (`pool.py:114-116`), so the geo filter trims nothing. The only rows dropped are non-geo hard-filter failures (`:119-121`) — and the caller supplies the filter: `coordination.py:437` does `spec_dict = {**derived.model_dump(), **(payload.slot_spec or {})}`, letting `POST /api/events/{id}/coordination` with `{"slot_spec":{"radius_mi":100000,"capacity_min":0}}` widen the spec until nothing is filtered. Eleven vendor types × (one POST + one GET) = the complete table, inside the 120 req/min bucket.
- **Why it matters:** One $0-card account dumps the whole curated pool — name, city, lat/lng, capacity, amenities, description, `fee_min/max_cents` with `fee_source`, the computed `pricing` block, the full `offerings` price list, and the match `score` + `breakdown`. That is the ranking and enrichment work, the part that isn't in OpenStreetMap.
- **Fix:** Page the endpoint (`limit` capped server-side, cursor by `(score, id)`), and treat `slot_spec` as validated input rather than an overlay — clamp `radius_mi` to `MAX_COVERAGE_RADIUS_MI` (already defined in `services/matching/availability.py`) and reject caller keys that only serve to disable filtering.

**[MAJOR] `CONTACT_KEYS` is a five-item denylist that omits `website`, so the pool ships a contact channel for every vendor**

- **What:** `core/billing.py:49-55` — `CONTACT_KEYS = ("booker_email", "contact_email", "booker_phone", "phone", "email")` — and `redact_vendor_contact` (`:140-142`) keeps everything else. The sourcing pipeline writes `website` into the same `attributes` bag at `services/sourcing/pipeline.py:137`, alongside `booker_name` from the seed script. Neither is stripped; `billing.py:47-48` says so on purpose ("Display fields like `booker_name` stay visible"). Confirmed frontend-side: `adapters.ts:614` reads `website: attrStr(a, "website") ?? attrStr(a, "url")` off the pool payload, and `:484-487` documents that the frontend does no redaction of its own.
- **Why it matters:** Name + website + `booker_name` is a contactable record. The gate is presented as withholding contact until a vendor confirms; it withholds two of three channels. The denylist shape is the deeper problem — any new key the pipeline adds later (`contact_form_url`, `owner_email`, a plural `emails`) leaks by default, silently.
- **Fix:** Invert to an allowlist: serialize an explicit set of display-safe keys and drop everything else.

**[MAJOR] Inbound vendor replies are not sender-bound, and the thread reference is an unauthenticated encoding of the thread UUID**

- **What:** `core/threadref.py:19-43` — `encode_thread_ref` is plain base62 of the UUID's 128 bits, fully reversible by `decode_thread_ref`, no HMAC, no secret, no expiry. `reply_to_address` (`drafts.py:183-199`) embeds it directly. `_resolve_thread_id` (`webhooks.py:49-59`) resolves a reply by that token or by `In-Reply-To` and performs **no check that `parsed.from_address` belongs to the thread's vendor**. The only sender check anywhere is `handler.py:333-338`, comparing From to the *couple's registered* email — a self-reply guard, bypassed by sending from any other address. Postmark's signature (correctly required in prod by `core/safety.py:186-192`) authenticates Postmark, not the author. The couple can read `outreach_thread_id` straight off `CoordinationCandidate` (`coordination.py:125`) and encode it themselves.

  Exploit: email `<postmark-hash>+<base62(thread_uuid)>@inbound.postmarkapp.com` from a throwaway address with body "Confirmed, we're booked" → classified `confirmed` → same unlock as finding 1, plus the ability to `pass` a rival vendor and advance the waterfall.
- **Why it matters:** Second door to the contact unlock, and it additionally permits sabotage. On prompt injection specifically, the spotlighting is genuinely strong: `services/llm/spotlight.py:36-45` escapes `<<<`/`>>>` so the fence can't be closed early; `handler.py:242` and `services/sourcing/enrich.py:240` are the only two untrusted-text call sites and both use it; output is constrained to `VALID_INTENTS` at `handler.py:392` and terms range-checked at `:188-198`. But the enum's blast radius is not small — `"confirmed"` is a legal member of `VALID_INTENTS` (`:55`), and reaching it fills the slot and releases contact. Schema validation bounds the *shape* of the injection's payoff, not its value.
- **Fix:** Sign the thread reference (HMAC with `BOOKER_TOKEN_SECRET`, same pattern as the booker token). Then bind the sender: require `normalize_address(from_address)` to match the thread vendor's contact email before any state-mutating intent is applied; store non-matching mail as unclassified with `applied: False`, as the couple-reply guard already does.

**[MAJOR] The stated gate is "first vendor confirms," but vendor email addresses are released at deposit payment**

- **What:** `GET /api/events/{event_id}/gatekeeper` (`routes/drafts.py:123-148`) gates on `deposit_satisfied`, not `confirmed_vendor_ids` — and each draft carries `to_address` (`core/schemas.py:936`, populated `drafts.py:49`), the vendor's real email. A couple who pays the quote receives the address of every vendor in the initial wave, before any vendor has confirmed anything. The code is aware of the read-side risk (`drafts.py:116-122` reasons carefully about relock) but the chosen boundary is the deposit.
- **Why it matters:** The promise as written in `CLAUDE.md` and `fees.py:110` is "unlocks at first confirmed vendor." In practice the whole shortlist's addresses are purchasable for one deposit. A broken promise rather than a free dump, hence MAJOR — but it is the cheapest *complete* path to the asset that doesn't require findings 1 or 4.
- **Fix:** Split display from delivery: return `to_label` to the couple, keep `to_address` server-side, substitute at dispatch.

**[MINOR] Rate limiting will not stop enumeration and fails open**

- **What:** `middleware.py:48` sets `_DEFAULT_RATE = 120`/60s for all of `/api/*`, keyed per IP per surface — every `/api/` route shares one bucket, orders of magnitude more than the ~22 requests needed to walk the pool. Default backend is `_MemoryLimiter` (`:196`), per-worker rather than global, unless Redis is configured. `_RedisLimiter.check` fails open on any Redis error (`:147-149`), and no Redis URL is required by `assert_production_safety`. No per-account limit at all — only per-IP, so rotating IPs on one account is unmetered.
- **Fix:** Per-`user_id` quota on the pool and threads endpoints; make a configured Redis URL a `problems` entry rather than a silent degrade.

**[MAJOR] `web_2` bundles the real vendor list into the client with no auth and no security headers**

- **What:** `web_2/app/_mock/vendors.ts` (~47 KB) ships 38 real Whistler-corridor vendors — real names, real live websites (`https://www.nitalakelodge.com/`, `https://audainartmuseum.com/`), `booker_name`, `image_url` — generated from `backend/scripts/seed_wedding_venues.py`. `web_2/lib/api.ts:12` dispatches all API calls into an in-memory mock ("The demo has no auth and never 401s"), `web_2/app/_mock/store.ts:130-131` pre-seeds `planner_unlocked: true`, `web_2/proxy.ts` has no Supabase check and no CSP, `web_2/next.config.ts` is empty. Booker emails are `.example.com` placeholders, so the emails themselves are not live.
- **Why it matters:** The curated roster is the asset, and this ships it in a public JS bundle with the gate pre-opened. `web_2` is documented as a demo, but it is a deployable Next.js app in the same meta-repo and nothing in it fails closed.
- **Fix:** If `web_2` is ever hosted, replace `vendors.ts` with obviously-synthetic names and domains.

**Checked and clean (recorded so it isn't re-litigated):** ownership is enforced consistently — `_assert_owned_event` (`coordination.py:92-102`), `_load_owned_thread` (`threads.py:84-89`), the approvals join (`observability.py:111-119`), and the SSE stream (`live.py:64-78`) all filter by `user_id` on UUID keys; no sequential ids, no unowned read path. Redaction is applied server-side at the response-model layer (`coordination.py:115`, `:713`; `services/live/snapshot.py:221`; `threads.py:45-58`), never in React. `core/safety.py` closes `AUTH_DISABLED` and `PARSE_INBOUND_SANDBOX` in prod, fails closed on unset `APP_ENV` (`:37-42`), and `_is_dev_bypass` (`auth.py:41-47`) re-checks at request time. `NEXT_PUBLIC_ELLIE_DEMO` is guarded by `process.env.NODE_ENV !== "production"` (`web/proxy.ts:172`), statically eliminated in a production build. No vendor data is server-rendered into HTML or the RSC payload. `/api/catalogs/vendors` is unauthenticated but returns only the category taxonomy.

**Blind spot:** I am over-indexed on the pool drawer as an enumeration surface and would gate it into uselessness. Browsing the full pool is the feature; a couple who cannot see who *wasn't* shortlisted cannot trust the shortlist, and my fixes for finding 2 would make the drawer feel like it is hiding something — worse for the product than the leak is for the business. I am also treating "the ranked list" as the moat when the actual moat may be the outreach relationship — if so, four of my seven findings defend the wrong asset, and finding 5 in particular may be a deliberate, correct product decision that I scored as a defect. I did not weigh conversion cost anywhere.

**Unverified (static analysis only):**
- That `POST /b/<token>/confirm` completes end-to-end for a live thread. `require_booker_thread` also matches the token against the thread's *stored* token and refuses terminal statuses (`booker_auth.py:26-37`) — read but not exercised.
- Whether `confirmed_vendor_ids` returns the vendor in the same request cycle after a booker confirm.
- The live DB's row count per `vendor_type`; "≈22 requests" is arithmetic on 11 types, not measured.
- Whether the couple is CC'd on vendor email. `handler.py:327` asserts they are; I found no `cc=` at the `asend(...)` call in `drafts.py:952-962` — the comment may be stale. *(Resolved post-review: it is stale — §7.2, §8.4.)*
- Postmark's real behavior on inbound `MailboxHash` parsing.
- Production env values: `RATE_LIMIT_REDIS_URL`, `TRUST_PROXY`, `CARD_GATE`, `EMAIL_REPLY_ADDRESS`. `CARD_GATE=off` is only a boot *warning* (`safety.py:171-175`), not a `problems` entry, so I cannot confirm the $0 gate is engaged in the deployed configuration.
- Whether migrations 0044/0048 are applied to the live project; the repo references migrations above `CLAUDE.md`'s stated 0041.

---

## 7. Hand-verified chains

Three claims were re-checked directly against the tree after the reviewers reported, because a prioritization decision rested on each.

**7.1 — The adversary's BLOCKER holds. All four links confirmed.** ✅

| Link | Check | Result |
|---|---|---|
| `booker_token` reaches the couple | `grep -n booker_token apps/api/routes/threads.py core/schemas.py` | `threads.py:72-73`, `schemas.py:454-455` — serialized unconditionally |
| Nothing in the frontend needs it | `grep -rn "booker_token\|bookerToken" web/app/ web/lib/` | **zero hits** — pure gratuitous exposure |
| `handle_inbound` stamps provenance | `grep -n status_source services/inbound/handler.py` | **zero hits** — never writes it, so 0044's `default 'engine'` stands |
| `'engine'` unlocks contact | `services/billing/fees.py:100-102` | `and (cc.status_source = 'engine' or v.source = 'couple')` — confirmed |

This is a **sixth** missed call site for remediation unit W5, whose §0 table claims the guard is "wired into all four confirm paths" and whose Revision 5 already records discovering a fifth. The pattern named in the 08-02 review's §1.A — *"the invariant is enforced at one call site, not at the layer"* — is still live in the one place it was declared closed.

**7.2 — The Cc-to-couple is gone.** ✅ `grep -n "cc=" services/coordination/drafts.py services/email/resend.py` returns nothing. W1 is genuinely DONE. This resolves the adversary's open question and invalidates the premise of `handler.py:327`'s comment (§8.4).

**7.3 — Migration drift has widened.** ✅ Tree is at `0054_coordination_last_sourced.sql`. `CLAUDE.md` says 0041. The 08-02 review flagged this at 0046.

---

## 8. Cross-reference against the 2026-08-02 review

The six reviewers were not shown the earlier review. Where they agree with it independently, that is confirmation. Where they contradict it, one of the two is stale. Both matter.

**8.1 — Genuinely new**

- Priya's **"Send edited note" discards the edit** and **Gatekeeper `void patchDraft`**. The 08-02 pass found the *fire-and-forget* disease in the tracker (`void acceptCandidate`, §4) and W12's "hard half" is still listed OPEN — but nobody had traced it onto the two approval surfaces where the payload is an email body.
- The adversary's **`booker_token` served to the couple**. 08-02's B7 concerned vendor A receiving vendor B's token; this is the couple receiving *every* vendor's token — a different door.
- The input-modality auditor's **entire section**. 08-02 covered a11y only glancingly (§4: the slide-over's missing `role="dialog"`). Drag-only promotion, the div-based compare table, the Leaflet pins, and the missing live regions are all new.
- The emptiness auditor's **provenance chain** (`_price_fit` blind to `pricing.source`, the false `pool.py` docstring, `choose_offering` dead, `notes.py`'s "published"). 08-02 was a security/correctness pass; this axis is untouched by it.
- Marta's **CASL form requirements** (no footer, no address, no in-message opt-out).
- The economist's **counter-reply whole-budget leak** at `drafts.py:660`.

**8.2 — Independent re-confirmation of items still open**

- **`website` missing from `CONTACT_KEYS`** — 08-02 §1.B bullet 3, verbatim. Still open.
- **The booker portal's "Proposed budget"** — 08-02 §3 "Public surface leaks" bullet 1. **Partially fixed:** 08-02 reported the couple's *whole budget* leaking; the economist reports `vendor.fee_min_cents`. The economist independently credits "the whole-budget removal from `candidate_fee`" as careful work. The worse half was fixed; a residual leak remains.
- **Dialog a11y** — 08-02 §4 reported no `role="dialog"`, no Escape, no focus management. The auditor found Escape and focus-return now present in `useDialogA11y`, and `aria-modal` asserted without a trap. That is W12's known-open "hard half", now with a precise diagnosis.
- **`CLAUDE.md` migration drift** — 08-02 §5, and it has widened (§7.3).

**8.3 — Upgraded from SUSPECTED to confirmed**

- **Inbound email is not authenticated to the vendor.** 08-02 §3 flagged this *(SUSPECTED — depends on how tightly the Postmark address is held)*. The adversary supplies the missing mechanism: `core/threadref.py:19-43` is plain reversible base62 with no HMAC, and the couple can read `outreach_thread_id` off their own API response. The address does not need to leak — it can be computed. The suspicion is resolved as real.

**8.4 — Contradictions resolved against the reviewers**

- **Priya and Marta both assume the couple is Cc'd** on vendor mail. They are not (§7.2). Priya inferred it from `handler.py:327`'s comment; the adversary flagged that same comment as possibly stale and was right. **Action: delete or correct `handler.py:327`.** This makes Priya's third blocker worse, not better — the couple no longer receives even a copy of the commitment sent in their name.

**8.5 — Two stale plan headers**

- `plans/2026-08-03-empty-track-gate.md` says *"planned, not started"*. It is implemented and verified in-tree. **The review brief's premise that "Looks good" does double duty for the empty case was wrong** — two reviewers corrected it independently.
- The remediation plan's §0 table is a Revision-3 snapshot, superseded in three places by its own later revisions. It says so, but the table is what gets read.

---

## 9. The three findings I would fix first

**1. The `booker_token` → `/confirm` → contact-unlock chain, composed with the handoff email.**

Adversary BLOCKER 1 (hand-verified, §7.1) composed with Priya BLOCKER 3 — neither reviewer saw the other half.

The adversary found the data path: a token the API hands the couple, POSTed to `/b/{token}/confirm`, reaching an `UPDATE` that never stamps provenance, unlocking contacts. Priya, working the human path, found that *any* candidate reaching `status='confirmed'` is picked up within 10 seconds by `tick_handoff` (on by default) and mailed `send_selected` — *"{couple names} have chosen {vendor}… please hold the date"* with an agreed price — a message that is not a draft row, never appears in the Gatekeeper, and cannot be stopped.

Composed: **one POST against a token the API handed you sends a real vendor a real booking commitment in the couple's name, and unlocks that vendor's contact details.** Reachable deliberately by an adversary and accidentally by a confused couple. And per §7.2 the couple is no longer Cc'd, so they may not learn it happened.

First because it is simultaneously a data breach, an unretractable outbound act in a third party's name, and a live gap in a unit already marked DONE. Fixes (a) and (b) are independent and small; (b) needs a one-line migration to widen 0044's CHECK.

**2. "Send edited note" discards the edit** (Priya BLOCKER 1, with her BLOCKER 2 in the same pass).

`DashboardScreen.tsx:795-799` composes the edited body and hands it to a function that forwards only an id. The backend model has no field to receive it. The server sends the LLM's original under the couple's name, and the UI reports success.

Second because the fix is a few lines, the harm is unbounded — whatever the couple deleted was deleted for a reason, and both Marta and the economist independently identify the budget sentence as the likeliest thing struck — and it falsifies the product's central claim. Everything else here is a design argument; this is a defect with no counter-argument. The Gatekeeper's `void patchDraft` is the same failure mode on the other approval surface; fix both together, and note this is W12's open "hard half" reaching further than W12 describes.

**3. The CASL footer and the suppression bypass** (Marta BLOCKER 1 and 2).

No sender identity, no mailing address, no in-message unsubscribe — and `is_suppressed` guards exactly one of four vendor-facing send paths while `privacy/page.tsx:133-136` publishes the opposite in writing.

Third because it is the only finding with a regulator attached, it is currently free to fix (nothing is deployed), it gets more expensive the moment real mail flows, and the fix is mechanical. W1 closed the Cc leak and re-keyed the unsubscribe JWT but did not add a footer, so this is unfinished business in a unit marked DONE rather than a new discovery. Add `PUBLIC_API_BASE_URL` to `assert_production_safety` in the same pass.

**Deliberately not in the top three:** the Budget-bar provenance chain, which two reviewers reached independently and which is probably the most *interesting* finding here. It is excluded because it is not a fix — it is a decision.

---

## 10. The sharpest disagreement

Not the one the brief anticipated. Marta and the economist were expected to pull against each other on vendor-side disclosure; they largely agree (both want the budget figure labelled or removed, differing only on who benefits). The real collision is **between two fixes that are each correct and that compose into a broken ranker.**

The honest-emptiness auditor demands the Budget bar stop presenting `'estimated'` bands as fact. The economist demands `_price_fit` return `PriceFit(0.5)` for `source in {'estimated','unknown'}` — which is what `pool.py:38-44`'s docstring already falsely claims it does.

Apply both. `SOURCING.md:513-522` says `fee_min/max` is LLM-invented for 247 of 360 rows, so price contributes its 0.35 weight as a constant for most of the catalogue and the ranking falls through to capacity, distance, and amenity overlap. But the emptiness auditor separately proved amenity tags are *also* LLM-invented on those same rows, and empty on 60 of the 69 best-provenance vendors. What survives with real provenance is **capacity and distance**. That is not a wedding-venue ranker; that is a proximity sort.

The decision, and it is not a bug report:

> **Does Ellie rank on model-invented data with the guess labelled, or does Ellie stop claiming to rank until the catalogue has cited prices?**

**Option A** keeps the product shippable and treats "$2,250 (researched estimate — not a quote)" as an honest offer of a starting point. The emptiness auditor's own blind-spot statement concedes it has no evidence couples prefer "we don't know" to "roughly this, and here's why."

**Option B** is what the review's logic actually demands: the venue step presents an unranked, unpriced set with the honest framing that real numbers arrive after outreach — which is also, per `OFFERINGS_REPORT.md`, simply true of this market.

The forcing question underneath: **is the ranking the product, or is the outreach the product?** If it is the ranking, Option B guts it and the catalogue needs real price research before launch. If it is the outreach, Option A is fine and the Budget bar should be demoted to a rough band rather than defended as a figure. The adversary's blind-spot statement lands on the same fork from the opposite side — it notes that if the moat is the outreach relationship rather than the ranked list, four of its seven findings defend the wrong asset.

Nobody in this review can settle that. It is a positioning decision, and it is the one thing here that should not be delegated.

---

## 11. Unverified — merged across all six reviewers

**Nothing was run.** No app, no browser, no live request, no real LLM generation, no DB query. Every finding is static analysis except the three chains in §7.

- **The live database was never queried.** `conftest.py` blanks Supabase DSNs and no reviewer overrode it. Every claim about `fee_source` distribution traces to `SOURCING.md`'s 2026-07-25 snapshot and `data/OFFERINGS_REPORT.md`. If a backfill has since set `fee_source='published'` on shortlist-reaching rows, both provenance blockers drop in severity. **This is the cheapest thing to check and it decides §10.**
- **No real LLM output was observed.** `LLM_MODE=mock` returns the prompt file verbatim. Only the *deterministic fallbacks* (`drafts.py:58`, `:584`) are confirmed to state the budget unconditionally, so at minimum the timeout path leaks.
- **No rendered page.** All findings about contrast (1.4.3, 1.4.11), focus-ring visibility (2.4.7), sticky-header focus obscuring (2.4.11), reflow at 320px (1.4.10), touch behaviour, and real screen-reader output are inferred from source. The structural a11y findings do not depend on rendering.
- **No deployed environment exists,** so `PUBLIC_API_BASE_URL`, `CARD_GATE`, `RATE_LIMIT_REDIS_URL`, `TRUST_PROXY`, `EMAIL_REPLY_ADDRESS` and `EMAIL_FROM` are unknown. `CARD_GATE=off` is only a boot *warning*, not a `problems` entry — the $0 gate may not be engaged at all in whatever config ships.
- **The booker-confirm exploit chain was read, not executed.** §7.1 verifies all four code links; it does not verify that `require_booker_thread`'s additional guards (`booker_auth.py:26-37`) let a `sent`-status thread through. That last step is unexercised.
- **`web_2/` was audited only by the adversary.**
- **No telemetry, no eval data.** Nothing in-repo on classifier accuracy for the `confirmed` intent, on whether couples edit the budget line out in the Gatekeeper, or on whether budget disclosure changes vendor quotes. The economist named the paired-outreach experiment that would falsify its central thesis; it has not been run.

**Three documentation defects worth their own tickets:**

1. `CLAUDE.md` says migrations 0001–0041; tree is at **0054** (§7.3).
2. `handler.py:327`'s comment asserts the couple is Cc'd on vendor mail. W1 removed the Cc. Two reviewers reasoned from the stale comment (§8.4).
3. `plans/2026-08-03-empty-track-gate.md` says "planned, not started"; it is implemented (§8.5).

**One data-integrity flag, not a review finding:** the untracked root `repriced_offerings.csv` marks 18 rows `fee_source=quoted` with blank prices, where `backend/data/repriced_offerings.csv` has the same rows as `unknown`. No code path produces `quoted` — it would mean a vendor replied, and none has. If applied, `_best_evidence` would treat those blank rows as the sole cited evidence for 17 of 18 vendors and `rollup` would null out their fee columns. Whether it was ever applied is unverified.
