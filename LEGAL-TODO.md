# LEGAL-TODO

_Created 2026-08-12. Sibling to [DEPLOYMENT-TODO.md](DEPLOYMENT-TODO.md) (infrastructure) and [PRICING.md](PRICING.md) (the billing model)._

> **This is not legal advice.** It is an engineering read of what the product does, what the law appears to require, and which gaps are blocked on a decision only a human can make. Everything in §1 and §2 should be confirmed with Canadian counsel before the first real vendor email goes out. §6 is a pre-written question list so that hour is cheap.

**The shape of the problem:** almost nothing here is blocked on code. The blockers are two facts that do not exist yet — a legal entity and a mailing address — and both gate the same thing: the ability to send a commercial email to a stranger in Canada.

| Status | Meaning |
|---|---|
| 🔴 **BLOCKS LAUNCH** | Real mail cannot go out until this is resolved |
| 🟠 **Before real users** | Fine while everything is mock/dev; not fine with live data |
| 🟡 **Should fix** | Real exposure, not launch-blocking |
| ⚪ **Track** | Watch it; no action yet |

---

## 0. The two facts everything else waits on

### 0.1 🔴 There is no legal entity

Decision **D14** recorded that Ellie is **not incorporated**. Under CASL the "sender" of a commercial electronic message must be identified, so with no company the sender is **an individual, and that individual's legal name goes in the footer of every vendor email** — permanently, in archived inboxes, at every venue in the corridor.

**What incorporating buys, beyond this footer:**

- a company name instead of a personal one in every vendor email;
- a **registered office address** that is already public record on BC Registries — which resolves §0.2 at no extra cost;
- limited liability between the operator and the contracts §4 disclaims (the terms page's *"You sign everything; we sign nothing"* is a much stronger position from behind a corporate veil);
- the ability to sign a Stripe / Resend / Postmark agreement as a business rather than a person.

**Recommendation:** incorporate (BC company, ~$350 filing + name approval, or ~$1,000–1,500 with a lawyer). It is the single action that unblocks the most items on this list. Sole proprietorship + a virtual mailbox is the cheaper path and is legal, but it publishes a person's name to every vendor and leaves the liability position weak.

**Owner:** you. **Blocks:** §1.1, §1.2, and the quality of §4.

### 0.2 🔴 There is no mailing address

CASL s.6(2)(a) requires a **physical mailing address** in the message. Options, cheapest first:

| Option | Cost | Notes |
|---|---|---|
| **Registered office of the corporation** | $0 once incorporated | Already public on BC Registries; often the lawyer's or accountant's address. **Best answer — see §0.1.** |
| **Virtual mailbox / office** | ~$20–80/mo | Anytime Mailbox, Regus, Intelligent Office. A real street address that receives mail, which is what the regs contemplate. Reads professional to an events manager. **Recommended if not incorporating yet.** |
| **Canada Post PO Box** | ~$200/yr | Generally accepted. Reads less established to a venue deciding whether you are real — which is exactly the question the vendor persona asked. |
| **Founder's home address** | $0 | Legal and immediate. **Strongly discouraged:** it publishes a residence to every vendor contacted, permanently and irreversibly. |

**Owner:** you. **Blocks:** §1.1.

---

## 1. CASL — Canada's Anti-Spam Legislation

Every message Ellie sends to a vendor is a commercial electronic message (CEM) sent to a business the couple has no prior relationship with.

### 1.1 🔴 No identification footer exists anywhere

`grep` finds no footer builder in the backend. s.6(2) requires the sender's **name**, **mailing address**, and **one other contact route** (email, phone, or web) valid for 60 days.

There is a second requirement people miss. **s.6(2)(a) requires identifying the person who sent the message *and* the person on whose behalf it is sent, if different.** Ellie composes and sends; the couple is the party on whose behalf. **Both likely need naming.** The body already says *"planning the wedding of {couple_names}"* but not in the required form, and the operating entity appears nowhere at all.

**Proposed footer** (every line deterministic — none of it goes through the model; a legal requirement must not be delegated to something that can hallucinate or time out):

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

**Blocked on:** §0.1 (name), §0.2 (address). The engineering is one function (V3 in the remediation plan); the content is the blocker.

### 1.2 ⚪ The first pitch *may* be exempt — do not rely on it

CASL **s.6(6)(b)** disapplies s.6(1) for a message *"sent to a person who is engaged in a commercial activity and consists solely of an inquiry or application related to that activity."* A couple emailing a venue's published booking address to ask about booking that venue is close to the paradigm case — and because s.6(1) is the provision requiring both consent and s.6(2) compliance, disapplying it plausibly takes the identification and unsubscribe requirements with it.

**Three reasons this does not remove the work:**

1. **"Solely an inquiry" is narrow.** The pitch carries a `{booker_link}` to Ellie's portal and is signed by a service the vendor never contacted. An inquiry that also promotes the intermediary is arguably not *solely* an inquiry.
2. **The rest of the lifecycle is not an inquiry at all.** Negotiation replies, auto-advance follow-ups, "you've been chosen", meeting scheduling and day-of confirmations are ordinary CEMs. The exemption does not reach them.
3. **The trust problem survives the exemption.** The vendor persona's actual complaint was that she could not tell who was writing to her. That is a conversion problem before it is a compliance one, and the fix is identical.

**Position to take:** build the footer regardless. It costs one function and converts "we think we're exempt" into "it doesn't matter whether we're exempt."

**For counsel:** §6, question 1.

### 1.3 🟠 The unsubscribe mechanism exists but is not reliably attached

`apps/api/unsubscribe_tokens.py` mints per-thread unsubscribe links and the machinery works. Two gaps:

- **It fails silently.** `unsubscribe_link()` returns `None` when `PUBLIC_API_BASE_URL` is unset (`unsubscribe_tokens.py:72`), and the send proceeds anyway. In production that means every message ships with **no opt-out and nothing failing loudly.** Fix: add `PUBLIC_API_BASE_URL` to `core/safety.py::assert_production_safety()` so the app refuses to boot without it, and make the vendor-send wrapper raise rather than send when the link is unavailable.
- **CASL requires the opt-out to be honoured within 10 business days** and to remain functional for 60 days. Worth confirming the token TTL matches (it is currently a 365-day link, which is safely longer).

### 1.4 🟠 The suppression list guards 1 of ~10 vendor-facing sends

`is_suppressed` has **exactly one call site in production code** — `services/coordination/drafts.py:823`, behind a function-local import. There are **13 `asend()` call sites**, of which 3 are couple-facing (`deposit.py` ×2, the couple digest). Every other vendor-facing path — thread replies, the handoff "you've been chosen", meeting emails, the booker portal, day-of activation — **can mail an address that has already unsubscribed.**

Under CASL that is the expensive kind of violation: not "we failed to include a link" but "we were told to stop and did not." Administrative penalties run to $1M for an individual and $10M for an organisation per violation — rarely levied at that scale, but the exposure is real.

**Fix:** one `vendor_send()` wrapper that every vendor-facing send goes through, which checks suppression, appends the footer, and requires a `thread_id` so `reply_to` and `list_unsubscribe` can never be omitted. That is V3 in the remediation plan; the code is ready to write the moment §0.1/§0.2 land. Add the enumeration test alongside it — the send-site count went from 12 to 13 during this session, which is exactly how a guard gets left off a new sibling.

**Note:** `web/app/privacy/page.tsx:133-136` already promises suppression works. Today that promise is not kept.

### 1.5 🟡 AI disclosure

Decision **D4** = yes, disclose in the vendor footer. Not mandated by CASL, but:

- it is the honest answer to the question the vendor persona actually asked;
- AI-transparency rules are moving in Canada, and the EU AI Act's transparency articles are a plausible template (⚪ track);
- it makes the *next* disclosure question cheaper because the pattern already exists.

Included in the §1.1 footer draft.

---

## 2. Third-party data — the quietest risk on this list

The vendor catalogue is built from Google Places, Yelp and OpenStreetMap (named on `web/app/privacy/page.tsx:172`). Each has its own terms, and they differ.

### 2.1 🟠 OpenStreetMap — ODbL attribution for the *data*, not just the map

Map **tiles** are attributed correctly (`web/app/_components/MapPickerInner.tsx:122` carries the OSM + CARTO notice). The **vendor data derived from OSM** is not attributed anywhere, and `services/sourcing/osm.py` carries no licence note.

ODbL requires attribution for a Produced Work and has **share-alike obligations for a Derivative Database**. Whether a curated vendor list built from OSM extractions is a Derivative Database is a real question, and the answer changes what you must publish.

**Action:** attribute OSM on any surface rendering OSM-derived vendor data, and get §6 question 3 answered before treating the catalogue as proprietary.

### 2.2 🟠 Google Places — caching restrictions

Google's Places terms restrict how long you may store Places content; historically place IDs may be stored indefinitely while most other fields must not be cached beyond ~30 days. The catalogue stores vendor names, addresses and contact details persistently.

**Action:** determine which fields came from Places specifically (as opposed to OSM or the vendor's own site), and either re-fetch on a schedule or re-source them. This is the item most likely to be quietly non-compliant right now.

### 2.3 🟠 Yelp — terms of service

Yelp was used for officiants (`docs/superpowers/plans/2026-07-25-sourcing-verify-audit-fixes.md`). Yelp's API terms are restrictive about storage and display, and scraping outside the API is prohibited by its ToS. Confirm which route was used and whether the retained data is permitted.

### 2.4 🟡 Vendor business contact data and PIPEDA

Business contact information — name, title, work address, work email, work phone, collected to contact someone in a business capacity — is **excluded from PIPEDA's consent requirements** by s.4.01. That likely covers the catalogue.

It stops covering it where a vendor is a sole proprietor whose business email *is* a personal one, which is common in this market. Worth a line in the privacy policy and a documented deletion path for a vendor who asks.

---

## 3. Privacy (PIPEDA)

### 3.1 🟡 Couple data — access, correction, deletion

`web/app/privacy/page.tsx` exists and is reasonably specific. What is not evidenced in the tree is the **operational** side PIPEDA requires:

- a named **Privacy Officer** (a person, reachable);
- a documented process for access/correction requests, with a 30-day response deadline;
- **breach reporting** to the Privacy Commissioner for a "real risk of significant harm", plus a breach record kept for 24 months.

**Action:** name a Privacy Officer in the policy; write a one-page internal runbook. Small and entirely non-blocking — but it is the thing that is embarrassing to be missing *after* an incident.

### 3.2 🟡 Cross-border storage disclosure

Supabase (`aws-1-us-west-1`), Fly (`lax`), Resend, Postmark, Stripe, Anthropic — data is stored and processed **in the United States**. PIPEDA does not prohibit this but requires that individuals be told, because the data becomes reachable by foreign courts.

**Action:** confirm the privacy policy says so plainly. Verify — do not assume.

### 3.3 🟡 The LLM sees couple data

Brief details, vendor replies and couple names go to Anthropic for drafting and classification. Worth a policy line naming the processor and stating that content is not used for training (Anthropic's commercial default — but the couple should not have to know that).

---

## 4. Consumer protection and the billing terms

### 4.1 🟡 Non-refundable portion disclosure

PRICING.md's model is one typed quote per couple with a `nonrefundable_cents` portion forfeit on payment, and a refund ladder that steps down at outreach and at a vendor's confirmation. BC's *Business Practices and Consumer Protection Act* governs deceptive practices and, for distance sales, requires prescribed disclosures before the contract forms.

The terms page has §7 Payment of fees and §8 Cancellation and refunds.

**Action:** confirm the non-refundable portion is disclosed *before* payment, on the screen the couple actually pays from — not only in the terms. And reconcile §8 against `services/billing/fees.py`: V1's D2 change **widened** refundability (the balance now stays refundable until a vendor actually confirms, not merely until the pipeline recorded something), so §8 may now understate what the couple is owed.

### 4.2 🟡 "You sign everything; we sign nothing"

Terms §3. This is the right posture — Ellie negotiates but is not a party to any vendor contract. Two things for counsel:

- whether acting as an intermediary who negotiates price triggers any **licensing** requirement in BC (event planning is not a regulated profession, but confirm);
- whether the couple's authorisation for Ellie to send in their name is explicit enough in the terms to support the CASL "on whose behalf" position in §1.1.

### 4.3 ⚪ Sales tax

GST/HST on a planning service to BC consumers, plus PST considerations. Registration required above the $30k small-supplier threshold. Track; not urgent at zero revenue, but the threshold arrives faster than expected.

---

## 5. Claims the product makes that must be true

Advertising-accuracy items, and the cheapest on this list to fix.

### 5.1 🟠 "Ellie drafts, you approve — every message, every time"

`web/app/_components/SiteFooter.tsx:26`. **This is currently false**, on every page of the marketing site. `AUTO_MODE_WINDOW_S = 1.5` (`services/coordination/engine.py:912`) means an account in full-auto mode sends a negotiation reply 1.5 seconds after drafting it, which no human reviews.

Two ways to make it true, and **decision D16 already chose the first**:

1. **Drop account-level auto mode**, keeping the per-track intercept for genuine follow-ups only. The claim becomes true, no copy changes, and it closes several other findings at once. **Recommended, and already decided.**
2. Rewrite the claim. Weaker product, and it is the sentence the whole positioning rests on.

Misleading-advertising exposure under the Competition Act is real but modest; the bigger cost is that this is the exact promise a vendor or couple would quote back at you.

### 5.2 🟡 The privacy page's suppression promise

`web/app/privacy/page.tsx:133-136` states that unsubscribing works. Per §1.4 it works on one send path out of ten. Do not edit this page — **make it true** (V3), then verify.

---

## 6. Questions for counsel

Written so a single paid hour covers all of it.

1. **Does CASL s.6(6)(b) cover our first pitch?** A couple's planner emails a venue's published booking address to ask about availability for a specific date. The message carries a link to our portal where the venue can reply. Does the embedded link defeat "consists solely of an inquiry"? (§1.2)
2. **Who must be identified under s.6(2)(a)** — us, the couple, or both — when we compose and send, but the message is sent on the couple's behalf and under their name? (§1.1)
3. **Is a curated vendor list built from OSM extractions a Derivative Database under ODbL**, triggering share-alike, or a Produced Work requiring attribution only? (§2.1)
4. **Does storing Google Places–sourced contact fields persistently breach the Places terms**, and what is the compliant pattern? (§2.2)
5. **Does negotiating vendor contracts on a consumer's behalf require any licence or bonding in BC**, and does it create agency obligations we have not disclaimed? (§4.2)
6. **Is a non-refundable deposit portion enforceable** under the BPCPA as currently disclosed, and is the pre-payment disclosure sufficient? (§4.1)
7. **Incorporate now or later?** Given §0.1's downstream effects. (§0.1)

---

## 7. Do this in this order

| # | Item | Blocked on | Effort |
|---|---|---|---|
| 1 | Decide: incorporate, or sole prop + virtual mailbox | you | a decision |
| 2 | Get a mailing address | #1 | ~1 week |
| 3 | Counsel hour — §6 questions 1, 2, 7 | #1 | 1 hour |
| 4 | Build `vendor_send()`: footer + suppression + required unsubscribe (V3) | #2 | ~half a day |
| 5 | `PUBLIC_API_BASE_URL` in `assert_production_safety()` | — | 20 minutes |
| 6 | Drop account-level auto mode (D16) — makes §5.1 true | — | ~half a day |
| 7 | Audit which vendor fields came from Places vs Yelp vs OSM | — | ~half a day |
| 8 | Counsel — §6 questions 3, 4 | #7 | included in #3 |
| 9 | Name a Privacy Officer; verify cross-border disclosure | — | 1 hour |
| 10 | Reconcile terms §8 with the post-D2 refund ladder | — | 1 hour |

**Nothing below #6 blocks a launch. Nothing above #4 can be worked around in code.**
