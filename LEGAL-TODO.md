# LEGAL-TODO

_Updated 2026-08-12. Sibling to [DEPLOYMENT-TODO.md](DEPLOYMENT-TODO.md) (infra) and [PRICING.md](PRICING.md) (billing)._

> **Not legal advice.** An engineering read of what the product does and what the law appears to require. §3.3 is a pre-written question list so the counsel hour is cheap.

---

## 1. The problem

**We cannot legally email a single vendor until three strings exist: a legal name, a mailing address, and a contact route.**

Canadian anti-spam law requires every commercial email to name who sent it and carry a physical mailing address. Ellie is not incorporated and has no address, so we have neither.

- **Exposure if we send anyway:** up to **$1M** (individual) or **$10M** (organisation) per violation.
- **The code is done and enforces this.** Production **refuses to boot** without those values. Every vendor email now carries a compliant footer, checks the unsubscribe list, and refuses to send if it can't attach a working opt-out.
- **Cost to clear it:** one decision, ~1 week, one hour of counsel, five minutes of config.

**Nothing on this list is blocked on engineering.**

---

## 2. Who we answer to

### 2.1 Laws — cannot contract out of

| Regulator | Law | Where it hits us | Penalty |
|---|---|---|---|
| **CRTC** | CASL + SOR/2012-36 | **every vendor email** — identification footer, unsubscribe | **$1M / $10M** per violation |
| **Privacy Commissioner of Canada** | PIPEDA | couple data; s.4.01 is *why* we may hold vendor addresses at all | findings, Federal Court damages |
| **BC OIPC** | BC PIPA | same, provincially — **has order-making power the OPC lacks** | binding orders |
| **Consumer Protection BC** | BPCPA | the quote, the non-refundable portion, pre-payment disclosure | restitution, penalties, cancellation rights |
| **Competition Bureau** | Competition Act | marketing claims | criminal (s.52) / civil (s.74.01) |
| **CRA** | Excise Tax Act | GST/HST past $30k revenue — not yet | back taxes + interest |
| **BC Registries** | BC Business Corporations Act | only once §3.1 is answered | — |

**If you read two rows, read CASL and PIPEDA.** They touch the product every single day.

### 2.2 Contracts — you lose the data, not a fine

| Whose | What we take | The catch |
|---|---|---|
| **OpenStreetMap** (ODbL) | vendor discovery — the catalogue's backbone | attribution ✅ · **share-alike unresolved** (Q3) |
| **Google Places** | website, address, photos | caching limits (Q4) |
| **Yelp** | officiants | storage limits; scraping outside the API is banned |
| **Anthropic** | drafting + classification | processor; no training ✅ |

Not a fine — but the catalogue *is* the product, so losing it is worse.

### 2.3 One thing we promised that doesn't apply

The privacy page offers **GDPR** and **CCPA** rights. Neither regime is engaged by Canadian couples marrying in the Sea-to-Sky corridor — but a published promise is enforceable regardless. **Honour them or narrow the page.**

---

## 3. Decisions and actions

| # | Action | Time | Blocks |
|---|---|---|---|
| 1 | **Incorporate, or sole prop + virtual mailbox?** | a decision | everything |
| 2 | **Get a mailing address** | ~1 week | the footer |
| 3 | **One hour with counsel** (§3.3) | 1 hour | confidence |
| 4 | **Set four env vars** (§3.2) | 5 min | **the first send** |
| 5 | Put a real person behind the Privacy Officer inbox | 1 hour | — |
| 6 | Google Places: re-fetch on a schedule, or re-source the fields? | a decision | — |
| 7 | Yelp: confirm API vs scrape | 1 hour | — |
| 8 | GST/HST: watch the $30k threshold | track | — |

### 3.1 Incorporate? — the decision everything hangs on

**With no company, your own legal name goes in the footer of every vendor email** — permanently, in archived inboxes, at every venue in the corridor.

Incorporating buys: a company name instead of yours · a **registered office address already public on BC Registries, which solves #2 for free** · limited liability behind the contracts the terms page disclaims · the ability to sign Stripe/Resend/Postmark as a business.

**Recommendation: incorporate.** BC company, ~$350 filing, or ~$1,000–1,500 with a lawyer. Sole prop + virtual mailbox (~$20–80/mo) is cheaper and legal, but publishes a person's name to every vendor and leaves liability weak. **Do not use a home address** — it publishes a residence, irreversibly.

### 3.2 The four variables

```bash
fly secrets set \
  ELLIE_LEGAL_NAME="<from #1>" \
  ELLIE_MAILING_ADDRESS="<from #2, one line>" \
  ELLIE_CONTACT="<phone, email, or URL — must stay valid 60+ days>" \
  PUBLIC_API_BASE_URL="https://ellie-backend.fly.dev"
```

No defaults exist, deliberately: a plausible-looking wrong legal address is worse than a refused send, because it ships and nobody notices.

### 3.3 Questions for counsel

1. Does the **CASL s.6(5)(b)** business-inquiry exemption cover our first pitch, or does the embedded portal link defeat *"consists solely of an inquiry"*?
2. Under **s.6(2)(a)**, must we name us, the couple, or both? *(We built for both — confirm we didn't overshoot.)*
3. Is our OSM-derived catalogue a **Derivative Database** under ODbL (share-alike) or a Produced Work (attribution only)? → decides whether the catalogue can be proprietary.
4. Does storing Places-sourced **website / address / photos** breach the Places terms? *(Scope is known — see §4.)*
5. Does negotiating vendor contracts for a consumer need a **licence or bonding in BC**, and does it create agency duties we haven't disclaimed?
6. Is the **non-refundable portion enforceable** under the BPCPA as disclosed?
7. **Incorporate now or later**, given §3.1?

---

## 4. Already handled — no action needed

- **One guarded path for all vendor email.** Suppression had *one* call site across eleven send paths; now every path checks it, carries the statutory footer, and refuses to send without an opt-out. A test enumerates send sites and fails when a new one appears — it caught an unguarded path (day-of confirmations, which bypassed the usual helper entirely) on its first run.
  *Correction (2026-08-17).* That test was, until now, **weaker than this claimed**. It matched a regex over three hardcoded receiver names (`self._email` / `email_client` / `_email`), so `client.send(...)`, `mailer.send(...)`, `get_email_client().send(...)` or an aliased `asend` import would all have kept it green. It is now an AST scan for *any* `.send(` call or bare `asend(` in `apps/` and `services/`, regardless of naming — and that rewrite immediately surfaced `dispatcher.send(...)` in `services/dayof/confirmations.py`, a real vendor-facing path the old scan never saw. (It routes through `vendor_send` correctly; the point is that the scan had not been looking.)
- **The marketing claim is now true.** *"You approve — every message, every time"* was false: full-auto mode sent replies 1.5s after drafting. Account-level auto mode is gone (migration `0057`); the per-track 5-minute countdown, which couples opt into themselves, survives.

  *Correction (2026-08-17).* The *code* claim held; the *marketing page* did not. `web/app/page.tsx` carried "Every message, every time" unqualified in three places while the opt-in 5-minute auto-send existed — a couple who enables it and steps away gets a message sent with no individual approval, so the absolute claim was literally false for that send (Competition Act s.74.01, general-impression test). All three now name the auto-send exception.
- **Provenance audited.** OSM = discovery. Places = *enrichment only* (website, address, photos). Yelp = officiants. Vendor sites = the address we actually mail. **Places is not the discovery layer**, which narrows Q4 considerably.

  *Correction (2026-08-17).* This list previously included `place_id` among the stored Places fields. **It is not stored.** `services/places/google.py`'s field mask requests `places.id`, but `resolve_website` (`services/sourcing/website.py`) returns only the website string and discards the rest — so the one field Google's terms carve out for indefinite retention is the one we throw away, while the address, photo URI and website (which the caching limits *do* cover) are kept indefinitely with no refresh job. That is the wrong way round, and it makes F11 of the adversarial review a live issue rather than a handled one.
- **Privacy policy.** Cross-border storage now states plainly that data sits **in the US, not Canada**, names each processor, and states the real consequence. Adds Privacy Officer, 30-day response, breach reporting, a vendor "where we got your address" section, ODbL attribution, and the Anthropic disclosure.
- **Terms.** §3 carries the CASL both-parties naming; §4 now describes what the code actually does.

---

## 5. Two corrections to earlier drafts of this file

- **The exemption is s.6(5)(b), not s.6(6)(b).** s.6(6)(b) is the separate *transactional* exemption — which is what day-of confirmations to an already-booked vendor legitimately rely on. The old draft merged them.
- **Terms §8 was already correct.** The earlier warning that D2 "widened refundability" was wrong: the refund zeroes on `any_confirmed` **or** `outreach_sent`, and confirmation can only follow outreach, so D2 never moved money. Left alone rather than "fixed".

<sub>**Verified against primary text this pass:** CASL s.6(1)/(2)/(3)/(5)(b)/(6)(b); SOR/2012-36 s.2(1), s.3; PIPEDA s.2(1) "business contact information", s.4.01 — these are what the code enforces. Other citations in §2.1 are reliable at the level of "this is the governing law" but were not re-verified; don't quote a section number from them without checking.</sub>
