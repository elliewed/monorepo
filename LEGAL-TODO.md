# LEGAL-TODO

_Created 2026-08-12. Rewritten 2026-08-12 after the engineering pass in §C._
_Sibling to [DEPLOYMENT-TODO.md](DEPLOYMENT-TODO.md) (infrastructure) and [PRICING.md](PRICING.md) (the billing model)._

> **This is not legal advice.** It is an engineering read of what the product does, what the law appears to require, and which gaps are blocked on a decision only a human can make. Everything in §A should be confirmed with Canadian counsel before the first real vendor email goes out. §B is a pre-written question list so that hour is cheap.

**Where this stands.** The code side is done. Every vendor-facing email now leaves through one guarded path that checks the suppression list, appends a statutory identification footer, and refuses to send at all if it cannot attach a working unsubscribe link. Production refuses to boot without the values that footer needs.

What remains is not code. It is **three facts that do not exist yet** — a legal name, a mailing address, and a contact route — plus one hour with a lawyer. When those three strings exist they are set as environment variables and outreach is legal to send. Nothing else is in the way.

| Status | Meaning |
|---|---|
| 🔴 **BLOCKS LAUNCH** | Real mail cannot go out until a human does this |
| 🟠 **Before real users** | Fine while mock/dev; not fine with live data |
| 🟡 **Should do** | Real exposure, not launch-blocking |
| ✅ **Done** | Shipped this pass; see §C |

---

## 0. What binds us

Everything in this file traces back to one of the instruments below: nine statutes and regulations, which we cannot contract out of, and four private licences, which we accepted by using someone else's data. Two of the nine are conditional — incorporation law applies only once §A.1 is answered, and the tax registration arrives with revenue. The other seven bind us today.

The two that touch the product every single day are **CASL** (every vendor email) and **PIPEDA** (every couple record and every vendor address). If you read only two rows, read those.

### 0.1 Statutes and regulations

| Instrument | Governs | Where it binds this product | Enforced by | Teeth |
|---|---|---|---|---|
| **CASL** — *An Act to promote the efficiency and adaptability of the Canadian economy…*, S.C. 2010, c. 23 | commercial electronic messages | **every vendor email we send** — consent, identification, and a working unsubscribe | **CRTC** (Competition Bureau and OPC share jurisdiction) | AMPs to **$1M** (individual) / **$10M** (organisation) per violation, s.20 |
| **Electronic Commerce Protection Regulations (CRTC)**, SOR/2012-36 | *what* must appear in a CEM | the footer's exact contents — s.2(1)(a)–(d) — and that it be "clearly and prominently" set out, s.3(1) | CRTC | as above; it is how CASL s.6(2) is satisfied |
| **Electronic Commerce Protection Regulations (Governor in Council)**, SOR/2013-221 | CASL definitions and further exemptions | possibly relevant to the first-pitch exemption question | CRTC | as above |
| **PIPEDA**, S.C. 2000, c. 5 | private-sector personal information, federally | couple data; accountability, access and breach duties; **s.4.01** is what lets us hold vendor business contact details at all | **Office of the Privacy Commissioner of Canada** | findings, Federal Court damages, breach-reporting offences |
| **BC PIPA** — *Personal Information Protection Act*, S.B.C. 2003, c. 63 | private-sector personal information, within BC | BC is "substantially similar", so intra-provincial handling falls here rather than under PIPEDA | **BC Office of the Information & Privacy Commissioner** | orders — stronger than the OPC's |
| **BPCPA** — *Business Practices and Consumer Protection Act*, S.B.C. 2004, c. 2 | consumer contracts, deceptive practices, distance sales | the quote, the non-refundable portion, and pre-payment disclosure | **Consumer Protection BC** | restitution, administrative penalties, cancellation rights |
| **Competition Act**, R.S.C. 1985, c. C-34 | false or misleading representations | marketing claims — *"you approve, every message, every time"* was the live example, §C.3 | **Competition Bureau** | s.52 criminal; s.74.01 civil AMPs |
| **BC Business Corporations Act**, S.B.C. 2002, c. 57 | incorporation, registered office | only once §A.1 is answered — and a registered office then solves §A.2 for free | BC Registries | — |
| **Excise Tax Act**, R.S.C. 1985, c. E-15 | GST/HST | registration required past the $30k small-supplier threshold, §A.7 | **CRA** | back taxes, interest, penalties |

### 0.2 Private licences and terms — contracts, not statutes

Breaching these is not a regulatory matter. The realistic consequence is losing the data or the account, not a fine — which does not make it cheaper, because the catalogue is the product.

| Agreement | What we take under it | What it obliges |
|---|---|---|
| **ODbL 1.0** (OpenStreetMap) | the discovery layer of the vendor catalogue | attribution wherever OSM-derived data is rendered ✅; **share-alike** if the catalogue is a Derivative Database — unresolved, §B.3 |
| **Google Maps / Places Platform Terms** | website, formatted address, photo refs, `place_id` | limits on caching content beyond `place_id` — §A.6, §B.4 |
| **Yelp API Terms of Service** | officiant discovery | storage and display limits; scraping outside the API is prohibited outright — confirm which route was used, §A.6 |
| **Anthropic Commercial Terms** | LLM drafting and classification | we are the controller, Anthropic the processor; content not used for training — now stated in the privacy policy ✅ |

### 0.3 Claimed but not actually triggered

The privacy policy offers **GDPR** and **CCPA** rights sections. Neither regime is engaged by planning weddings in the Sea-to-Sky corridor for Canadian couples — but a published promise is enforceable as a representation whether or not the statute applies. Either honour them or narrow the page. Do not leave a right advertised that no process exists to service. ⚪ Track.

### 0.4 What was verified, and what was not

Checked against the primary text this session: **CASL s.6(1), s.6(2), s.6(3), s.6(5)(b), s.6(6)(b)**; **SOR/2012-36 s.2(1) and s.3**; **PIPEDA s.2(1) "business contact information" and s.4.01**. Those are quoted accurately here and in the code comments, and they are the ones the build actually turns on.

The remaining citations in §0.1 were **not** re-verified against primary text this pass. They are reliable at the level of "this is the statute that governs this", which is what §0 is for — but do not quote a section number out of them without checking it first.

---

## A. What only you can do

### A.1 🔴 Decide the legal entity, then set three environment variables

Decision **D14** recorded that Ellie is **not incorporated**. Under CASL the sender of a commercial electronic message must be identified, so with no company the sender is **an individual, and that individual's legal name goes in the footer of every vendor email** — permanently, in archived inboxes, at every venue in the corridor.

**Why the law requires this, specifically.** CASL s.6(1) prohibits sending a commercial electronic message unless the recipient consented **and** "the message complies with subsection (2)". s.6(2)(a) requires the message to "set out prescribed information that identifies the person who sent the message and the person — if different — on whose behalf it is sent". The prescribed information is in the Electronic Commerce Protection Regulations (CRTC), SOR/2012-36, s.2(1):

| Regulation | Requires | Comes from |
|---|---|---|
| s.2(1)(a) | the name the **sender** carries on business under | `ELLIE_LEGAL_NAME` — **you** |
| s.2(1)(b) | the name the party **on whose behalf** it is sent carries on business under | resolved per message from the couple ✅ |
| s.2(1)(c) | a statement identifying which is which | rendered ✅ |
| s.2(1)(d) | a mailing address **and** a phone, email, or web address | `ELLIE_MAILING_ADDRESS`, `ELLIE_CONTACT` — **you** |

> **Correction to the previous draft of this file.** It said naming the party on whose behalf a message is sent is something "people miss" and that "both likely need naming". It is not a judgment call — s.2(1)(b) prescribes it outright. That half is now built and enforced: a vendor email that cannot name the couple raises rather than sends.

**What incorporating buys, beyond the footer:** a company name instead of a personal one in every vendor email; a **registered office address** already public on BC Registries, which resolves A.2 at no extra cost; limited liability behind the contracts the terms page disclaims (*"You sign everything; we sign nothing"* is a much stronger position from behind a corporate veil); and the ability to sign Stripe / Resend / Postmark agreements as a business rather than a person.

**Recommendation:** incorporate (BC company, ~$350 filing + name approval, or ~$1,000–1,500 with a lawyer). Sole proprietorship + a virtual mailbox is cheaper and legal, but it publishes a person's name to every vendor and leaves the liability position weak.

**Owner:** you. **Unblocks:** everything below.

### A.2 🔴 Get a mailing address

SOR/2012-36 s.2(1)(d) requires a **mailing address** in the message, and CASL s.6(3) requires the contact information to stay valid for **at least 60 days** after sending. Options, cheapest first:

| Option | Cost | Notes |
|---|---|---|
| **Registered office of the corporation** | $0 once incorporated | Already public on BC Registries. **Best answer — see A.1.** |
| **Virtual mailbox / office** | ~$20–80/mo | Anytime Mailbox, Regus, Intelligent Office. A real street address that receives mail. Reads professional to an events manager. **Recommended if not incorporating yet.** |
| **Canada Post PO Box** | ~$200/yr | Generally accepted. Reads less established to a venue deciding whether you are real. |
| **Founder's home address** | $0 | Legal and immediate. **Strongly discouraged:** publishes a residence to every vendor, permanently and irreversibly. |

**The 60-day rule is about the values, not the code.** Do not put a phone number in `ELLIE_CONTACT` that gets disconnected next month. The unsubscribe link itself is good for a year and is pinned by a test.

### A.3 🔴 Set the variables, and the app boots

Once A.1 and A.2 exist, this is the whole remaining engineering task:

```bash
fly secrets set \
  ELLIE_LEGAL_NAME="<the name from A.1>" \
  ELLIE_MAILING_ADDRESS="<the address from A.2, one line>" \
  ELLIE_CONTACT="<phone, email, or URL — valid 60+ days>" \
  PUBLIC_API_BASE_URL="https://ellie-backend.fly.dev"
```

**Until you do, a production build refuses to start**, by design — `core/safety.py::assert_production_safety()` lists all four as boot problems. There is no default and no placeholder, because a plausible-looking wrong legal address is worse than a refused send: it ships, and nobody notices.

### A.4 🔴 One hour with counsel — questions in §B

### A.5 🟠 Put a person behind the Privacy Officer inbox

The privacy policy now designates a **Privacy Officer** role, commits to a 30-day response window, and describes the breach-reporting path. Canadian privacy law requires an organisation to designate a specific individual accountable for its compliance. The role is published; **a person has to actually answer it**. That is you until it is someone else. Write the one-page internal runbook while it is still cheap — it is the thing that is embarrassing to be missing *after* an incident.

### A.6 🟠 Confirm the third-party data positions

The catalogue is built from OpenStreetMap, Google Places, Yelp, and vendors' own sites. §C.4 documents which fields come from where — that audit is **done**, and it narrows two of the counsel questions. What remains is a business decision on each:

- **Google Places** is used for *enrichment*, not discovery: `services/places/google.py` plus the `backfill_websites.py`, `backfill_addresses.py`, and `backfill_place_photos.py` scripts populate website, formatted address, and photo references, keyed by `place_id`. Places terms historically permit storing place IDs indefinitely while restricting other cached content. **Photos are the tightest constraint and the easiest to drop.** Decide: re-fetch on a schedule, or re-source those fields from OSM and vendor sites.
- **Yelp** was used for officiants. Confirm whether that ran through the API or a scrape — the answer changes whether the retained data is permitted at all.
- **OSM** attribution now appears in the privacy policy alongside the ODbL link ✅. The open question is share-alike, not attribution: §B.3.

### A.7 🟡 Sales tax

GST/HST on a planning service to BC consumers, plus PST considerations. Registration required above the $30k small-supplier threshold. Not urgent at zero revenue; the threshold arrives faster than expected.

---

## B. Questions for counsel

Written so a single paid hour covers all of it. **Q3 and Q4 are now scoped questions rather than open ones** because the provenance audit in §C.4 is done — bring that section.

1. **Does the CASL s.6(5)(b) exemption cover our first pitch?** A couple's planner emails a venue's published booking address to ask about availability for a specific date. The message carries a link to our portal where the venue can reply. Does the embedded link defeat *"consists solely of an inquiry or application"*?

   > **Citation corrected.** The previous draft cited this as s.6(6)(b). The business-inquiry exemption is **s.6(5)(b)**: *"that is sent to a person who is engaged in a commercial activity and consists solely of an inquiry or application related to that activity."* **s.6(6)(b)** is the separate *transactional* exemption — a message that *"facilitates, completes or confirms a commercial transaction that the person to whom the message is sent previously agreed to enter into"* — which is what day-of confirmations to an already-booked vendor rely on. The code cites both correctly; this file had them merged.

   Note the exemption does not remove the work regardless: the rest of the lifecycle (negotiation replies, follow-ups, "you've been chosen", meeting scheduling) is not an inquiry at all, and the vendor's real complaint was never legal — she could not tell who was writing to her. The footer is built either way, which converts "we think we're exempt" into "it doesn't matter whether we're exempt."
2. **Who must be identified under s.6(2)(a)** — us, the couple, or both — when we compose and send but the message goes on the couple's behalf and under their name? *(We have built for "both", per SOR/2012-36 s.2(1)(b). Confirm we have not over- or under-shot.)*
3. **Is a curated vendor list built from OSM extractions a Derivative Database under ODbL**, triggering share-alike, or a Produced Work requiring attribution only? *(We attribute either way. The question is whether the catalogue can be treated as proprietary.)*
4. **Does storing Google Places–sourced website, address, and photo fields persistently breach the Places terms**, and what is the compliant pattern? *(Scope is now known: enrichment fields only, keyed by `place_id` — §C.4.)*
5. **Does negotiating vendor contracts on a consumer's behalf require any licence or bonding in BC**, and does it create agency obligations we have not disclaimed?
6. **Is a non-refundable deposit portion enforceable** under the BPCPA as currently disclosed, and is the pre-payment disclosure sufficient? *(Terms §7 states the non-refundable amount is named in the quote before payment; §8's ladder is verified against the code — §C.5.)*
7. **Incorporate now or later?** Given A.1's downstream effects.

---

## C. What was built this pass

All of it is shipped and green under `ruff`, `mypy --strict`, and `pytest` (backend), and `eslint` + `tsc --noEmit` (web).

### C.1 ✅ One guarded path for vendor email

`services/email/vendor_send.py` is now the only function permitted to hand a vendor-bound message to a provider. It guarantees three things that were previously per-call-site and mostly absent:

1. **Suppression** — checked immediately before the provider call. Previously `is_suppressed` had **exactly one call site** across eleven send paths. CASL s.11(1) requires an opt-out be given effect; s.20 sets administrative monetary penalties up to **$1M for an individual and $10M for an organisation**. This was the most expensive gap in the file: not "we omitted a link" but "we were told to stop and did not".
2. **Identification** — the footer is appended here, with the couple's name resolved *from the thread* rather than passed in, so a call site cannot forget it or get it wrong.
3. **Opt-out** — derived from the thread id. A message that requires one and cannot build one **raises instead of sending**. Previously `unsubscribe_link()` returned `None` when `PUBLIC_API_BASE_URL` was unset and the send proceeded anyway.

Converted: the initial pitch (`drafts.py`), the couple's manual reply (`threads.py` — now 409s rather than silently claiming to send), the vendor meeting notice (`coordination.py`), "you've been chosen" (`handoff/emails.py`), and day-of confirmations (`dayof/dispatch.py`).

**The day-of path is the one worth noting.** It never called `asend` — it reached `EmailClient.send` directly — so every earlier audit that grepped for the usual helper came back clean while day-of confirmations went to vendors with no suppression check at all.

`web/app/privacy/page.tsx` promised suppression worked. That promise is now kept rather than edited.

### C.2 ✅ The footer, and a test that catches the next sibling

`services/email/footer.py` renders the block deterministically — **none of it goes through the model**, because a statutory identification line must not be delegated to something that can paraphrase or time out. It is idempotent, so a manual resend cannot produce two mailing addresses and two opt-out links in one message (SOR/2012-36 s.3(2) requires the mechanism be "readily performed"). It carries the D4 AI-disclosure sentence.

`tests/test_vendor_send.py::test_no_unguarded_vendor_send_sites` enumerates every direct provider send in `apps/` and `services/` and fails when the set changes. **It found an unguarded path on its first run.** The send-site count went 12 → 13 during a single earlier review session, which is exactly how a guard gets left off a new sibling. It ignores comments and docstrings, so prose about sending does not trip it.

Also pinned: the unsubscribe token TTL must be **≥ 60 days** (CASL s.6(3)). It is 365, and now cannot silently regress.

### C.3 ✅ The marketing claim is true now (D16)

`SiteFooter.tsx` says *"Ellie drafts, you approve — every message, every time."* That was **false** on every page: `AUTO_MODE_WINDOW_S = 1.5` meant an account in full-auto sent a negotiation reply 1.5 seconds after drafting it. Nobody reviews a draft in 1.5 seconds.

D16 chose the product over the sentence. Account-level auto mode is gone: the constant and its branch are deleted, `NegotiationMode` is now `Literal["human"]`, migration `0057` backfills any `'auto'` row and constrains the column so the value cannot be written again, and both UI surfaces (Profile automation tab, dashboard mode chip) report the policy instead of offering a switch. The per-track opt-in survives — a 5-minute countdown the couple turns on for one track and can intercept, which is a different thing from an account-wide always-on.

### C.4 ✅ Vendor data provenance — audited

| Source | What it provides | Where |
|---|---|---|
| **OpenStreetMap** | discovery: name, location, category, sometimes website/phone | `services/sourcing/osm.py` |
| **Google Places** | *enrichment only*: website, formatted address, photo refs, `place_id` | `services/places/google.py`, `scripts/backfill_{websites,addresses,place_photos}.py` |
| **Yelp** | discovery for officiants | `services/sourcing/yelp.py` |
| **Vendor's own site** | `booker_email` — the address we actually mail | `services/sourcing/website.py` |

The useful correction: **Places is not the discovery layer.** The catalogue is OSM-discovered and Places-enriched, which narrows the exposure in A.6 considerably and turns counsel Q4 into a scoped question.

### C.5 ✅ Terms §8 verified against the code — deliberately unchanged

The previous draft warned that D2 "widened refundability, so §8 may now understate what the couple is owed." **That is not the case.** `core/billing.py::refundable_cents` returns 0 when `any_confirmed **or** outreach_sent`, and a vendor can only confirm after outreach has begun — so the `any_confirmed` term never moves money on its own. D2 changed *what counts as a confirmation* (`status_source='vendor'`), which governs the **contact-unlock gate**, not the refund ladder. Terms §8 already describes what the code does, so it was left alone.

### C.6 ✅ Privacy policy

- **Cross-border storage** now says plainly that data is stored and processed **in the United States, not Canada**, names each processor (Supabase US West, Fly LAX, Resend, Postmark, Stripe, Anthropic), and states the actual consequence — reachable by US courts and authorities, potentially without notice. Canadian law permits the transfer but requires individuals be told; the previous wording ("may be transferred to countries other than your country of residence") was too soft to discharge that.
- **Privacy Officer**, a 30-day response commitment, refusal-with-reasons, and the complaint route to the Office of the Privacy Commissioner of Canada.
- **Breach reporting**: report where there is a real risk of significant harm, and keep a record of every breach for 24 months.
- **A vendor-facing section** — where we got your address, why we may hold it (business contact information is excluded from the consent rules by PIPEDA s.4.01, with its limit stated for sole proprietors whose work email is also personal), and how to make it stop.
- **OSM/ODbL attribution** for vendor *data*, not just map tiles, with the licence link.
- **The model**: Anthropic named as processor, what it receives, and that content is not used for training.

### C.7 ✅ Terms of service

- **§3** now states that CASL requires naming both the sender and the party on whose behalf a message is sent, and that the couple is agreeing to be named to the vendors we contact. This is the couple-side authorisation the s.6(2)(a) position rests on — counsel Q2.
- **§4** replaces "every outbound message is shown to you for approval" with what the code actually does: approval blocks indefinitely by default, and the only exception is a per-track auto-send the couple switches on themselves, on a 5-minute cancellable countdown. Plus the AI-disclosure commitment.

---

## D. Order of operations

| # | Item | Blocked on | Effort |
|---|---|---|---|
| 1 | Decide: incorporate, or sole prop + virtual mailbox | you | a decision |
| 2 | Get a mailing address | #1 | ~1 week |
| 3 | Counsel hour — §B, bring §C.4 | #1 | 1 hour |
| 4 | `fly secrets set` the four variables (§A.3) | #2 | 5 minutes |
| 5 | Put a person behind the Privacy Officer inbox | — | 1 hour |
| 6 | Decide the Places photo/website caching position | #3 | a decision |
| 7 | Confirm the Yelp collection route | — | 1 hour |
| 8 | GST/HST — watch the $30k threshold | — | track |

**Everything here is a human action. There is no code left between you and a compliant first send.**
