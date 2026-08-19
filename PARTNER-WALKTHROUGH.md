# Ellie — partner walkthrough

_A guided tour of the live product: what to click, in what order, to see the whole thing
work. Written 2026-08-18, checked against the deploy that was live that day._

Your logins are in Proton Pass. You need two of them:

| Login | Where it gets you |
|---|---|
| **Couple account** | The planner — what a bride or groom sees. |
| **Admin account** | The operator console — what we see. |

They are separate accounts. The admin login does **not** show you the couple experience,
and the couple login does not open `/admin`. Do the couple tour first; the console makes
far more sense once you've seen what it's operating on.

Everything runs on two hosts: the site itself (`www.elliewed.com`) and the API behind it.
If a screen says **"Can't reach the server"**, the API is down and nothing you click will
save — stop and message Karsten rather than retrying.

---

## 1. Read this before you click anything

Most of the site is safe to poke at. Three buttons reach the outside world, so know what
they do before you press them.

### The three that leave the building

**"Confirm & send invoice"** (admin console) — creates a Stripe invoice and Stripe **emails
it to that couple**. Two things make this less scary than it sounds, and both need
confirming with Karsten rather than taken on faith:

- Production is still on **Stripe sandbox keys** (it's on the shared TODO list to swap
  them), so today no real money moves.
- The moment those keys are swapped, this same button bills real money with no other
  change. Ask before you press it.

Either way: press it only on a test couple you created yourself. The amount **freezes** once
sent — the system refuses to edit an invoiced quote, so a mistake means declining and
re-quoting.

**"Yes, send the first wave"** (planner, Outreach step) — hands ~12 drafted emails to the
sender at once. There's a production switch (`EMAIL_OVERRIDE_TO`) that redirects every
vendor email to one internal inbox, and it is **still set** — unsetting it is on the launch
TODO, not done. So today this button is safe. **Confirm that's still true before pressing
it**, because the day it's unset, this emails a dozen real Whistler vendors on behalf of
whatever fake wedding you were demoing.

**"Decline"** (admin console) — emails the couple. Own account only.

### The one rule that matters

**This is production, with real couples in it.** The admin table holds real signups —
around 9 at last count. They are strangers who found the site, not test data. Read their
rows freely; **don't use the action buttons on anyone but your own test account.**

### 🟢 The safe way to move a couple through the flow

**`Set status` → Apply.** It writes the status directly and **sends nothing** — no email,
no invoice, no charge, no refund. It's the tool built for exactly this: getting an account
into whatever state you want to look at, without touching money or anybody's inbox.

That one control skips every gate in this document.

---

## 2. The short version — a 25-minute tour

If you only have half an hour, do these eight things in this order.

| # | Go to | What you're looking at |
|---|---|---|
| 1 | `www.elliewed.com` | The pitch. Landing page, then `/pricing`. |
| 2 | `/signup` → make a **new** account with your own email | You're now a couple. This is the test account you'll use for anything destructive. |
| 3 | `/plan` → start a wedding | The Brief: date, region, guest count, budget, which vendors they want. |
| 4 | `/plan/<id>/venues` then `/vendors` | Ranked, real Whistler-corridor venues and vendors — our own sourced catalog, not a directory scrape. |
| 5 | `/plan/<id>/estimates` | The money screen. Sealed until an admin releases it — §5. |
| 6 | `www.elliewed.com/admin` (admin login) | The console. Find your test couple, read the drawer, then `Set status → Accepted → Apply`. |
| 7 | Back to the planner, `/plan/<id>/outreach` | Ellie's drafted vendor emails, one per track, editable. The single best screen to demo. |
| 8 | `/plan/<id>/tracker` | Where replies, quotes and negotiation land once outreach is live. |

The rest of this doc is that tour with the detail filled in.

---

## 3. Tour A — the couple's side

Sign up at **`/signup`** with your own email. Use a fresh account, not one of the real
couples.

The planner is a nine-step flow. Every step is its own URL, so any screen can be linked
directly:

```
/plan                          the couple's list of weddings
/plan/<eventId>/details        01 · Details    (the brief)
/plan/<eventId>/venues         02 · Venues
/plan/<eventId>/vendors        03 · Vendors
/plan/<eventId>/styling        04 · Styling
/plan/<eventId>/rentals        05 · Rentals
/plan/<eventId>/estimates      06 · Estimates   🔒 gated
/plan/<eventId>/outreach       07 · Outreach    🔒 gated
/plan/<eventId>/tracker        08 · Tracker
/plan/<eventId>/day-of         09 · Day-of
```

### What each step is for

**01 Details** — the brief. Date, region, guest count, budget, style, and which vendor
categories they want chased (venue, catering, photo, florals, music, officiant, cake,
beauty, stationery, rentals, hotel). What they tick here drives every later step: the
Vendors step only shows tracks they asked for.

There's a **map picker** for the region. ⚠️ On the live deploy the coverage shading is
missing — see §7. The picker itself works.

**02 Venues** — ranked venue candidates from our researched catalog of the Whistler
corridor. Each card carries a price band with a **provenance badge**: `Quoted` (a vendor
told us), `Published` (their public pricing), `Estimated` (our model).

That badge is a deliberate honesty feature, and it's worth understanding as a business
point: **no Sea-to-Sky venue publishes an F&B minimum and no hotel publishes a static
nightly rate.** Those numbers only become real once a vendor replies to us. The badge is
how a couple can tell a real number from our guess — which is precisely the thing our
competitors blur.

**03 Vendors** — the same ranking, one tab per category they selected.

**04 Styling** — mood and inspiration uploads.

**05 Rentals** — furniture, tenting, tableware.

**06 Estimates** 🔒 — the headline number: every sourced slot as a line item, with a total
range. **Sealed until an admin clears it.** See §5.

**07 Outreach** 🔒 — the payoff screen. Ellie has drafted a personalised email to every
shortlisted vendor; you can click into any one and rewrite it. Nothing sends until an
explicit second confirmation, and the panel says plainly that sending locks the flow.

**08 Tracker** — the live view once outreach is out: who replied, who quoted what, who
declined, and the negotiation in progress. Updates in real time.

**09 Day-of** — run-of-show timeline and vendor day-of contacts. The screen is there; the
automated T-minus confirmation emails behind it are **switched off in production**, so read
this one as a preview of the shape rather than a working loop.

### The couple account panel

The account control opens a slide-over with profile and preferences. ⚠️ The export/delete
controls there are newer than the deployed API — see §7.

---

## 4. Tour B — the admin console

**`www.elliewed.com/admin`**, admin login. Non-admins are bounced to `/plan` rather than
shown a 403, so if you land back in the planner you're on the wrong account.

The console does one job: **decide who gets quoted, and for how much.** Everything else on
the screen exists to repair that decision when it goes wrong. It is the only surface that
can set a price — the emailed review link can decline but never approve, so every number
that ever reaches a couple was typed by a logged-in human and is attributable.

### The table

Tabs are **All · Requested · Approved · Accepted · Declined**. `Requested` is the inbox —
couples waiting on us. Nothing clears them automatically.

| Status | Meaning |
|---|---|
| **No request** | Signed up, never asked for a consultation. Nothing owed. |
| **Requested** | They booked a consultation. **Our inbox.** |
| **Approved** | We quoted them; invoice emailed. Waiting on them. |
| **Accepted** | Paid **and** accepted. The planner is unlocked. |
| **Declined** | We turned them down, and they were emailed. Reversible. |

`Accepted` ≠ paid on its own — it means paid *and* accepted. The **Paid** column is the
money question; read that one when you care about cash.

### The drawer

Click any row for their brief, their message, their email, the price boxes, and
**Activity** — a full audit trail, newest first. Every state-changing action in the system
writes an audit row in the same transaction as the change, so Activity is trustworthy.
When you're unsure what happened to a couple, read it *before* changing anything.

### The controls, ranked by how far they reach

| Control | What it does | Safe to demo? |
|---|---|---|
| **Set status → Apply** | Writes the status. No email, no invoice, no money. | ✅ Yes — the demo tool |
| **Activity** | Read-only audit log | ✅ Yes |
| **Comp · mark paid** | Marks paid without charging (comps, e-transfers) | ⚠️ Own account only |
| **Resend email** | Re-sends the existing invoice | ⚠️ Own account only |
| **Decline** | Declines **and emails them** | ⚠️ Own account only |
| **Confirm & send invoice** | Stripe invoice → their inbox (§1) | 🔴 Own account only |

### The guardrails

Four rules stand between a slipped digit and a live invoice, all enforced on the **server**
— the browser's inline hints are a courtesy, not the gate:

- A total above **$15,000** is refused outright. Check for an extra zero.
- A non-refundable portion larger than the total is refused. They're two independent
  figures, not "total" and "remainder".
- Making **more than half** the quote non-refundable demands a written **Why**, stored in
  the audit trail. You may proceed — you just can't proceed silently.
- Changing an amount after the invoice has gone out is refused. Decline, then re-quote.

The full operator runbook — including a repair playbook for every way this goes wrong — is
[ADMIN-GUIDE.md](ADMIN-GUIDE.md). This section is the tour; that one is the manual.

---

## 5. The three gates, and how to get past each

The product deliberately walls off three things. Each has a demo-safe bypass.

### Gate 1 — the card wall (before the planner)

A **$0 card on file** opens the planner. Nothing is charged; it's a card *listing*, and the
number goes into Stripe's own iframe, never our server.

Because production runs the real Stripe code path (against sandbox keys, §1), you'll get a
genuine Stripe card form. Ask Karsten whether a test card number will clear it or whether
you should use a real one — either way, **nothing is charged**.

*Bypass:* Karsten can flip `CARD_GATE=off`.

*Why it exists:* **not** to cap a bill. A signup costs us **$0 in metered spend** either
way — every paid call in the system sits behind gate 2. The card wall filters unserious
accounts and protects the sourcing work. That's a useful fact for investor conversations:
we can open the funnel wide without the cost following.

### Gate 2 — the deposit (before any vendor outreach)

This is the one guarding real money. A couple needs a **paid, accepted quote** before Ellie
contacts a single vendor, enforced server-side rather than by hiding a button.

*Bypass:* console → **`Set status → Accepted → Apply`**. Unlocks them having never been
charged. That's the intended escape hatch — just know that's what you're doing.

*Why it exists:* kickoff is where our cost starts — ~12 AI-drafted emails, then per-reply
classification for the life of the negotiation. Before that point, a signup is free to us.

### Gate 3 — the Estimates seal (a review gate, not a secret)

A couple's Estimates step stays sealed until an admin has read the numbers and released
them, so **no unreviewed headline total ever reaches a couple.** If the ranking produced
something silly, we catch it first.

It's a review gate, not a confidentiality boundary — the per-vendor bands it sums are
already on the Venues and Vendors cards. Only the summed total is held back.

*Release:* clears automatically on **Confirm & send invoice**, or manually via **Clear
estimates** in the drawer. ⚠️ The manual buttons are broken on the live deploy — see §7.
`Set status` does not clear the seal.

---

## 6. Tour C — the surfaces nobody logs into

Three of the most important screens have no login at all. They're reached by tokenised
links in emails, so you can't browse to them — but Karsten can mint you a link for any.

| Surface | URL shape | Who lands there |
|---|---|---|
| **Vendor booker portal** | `/b/<token>` | A venue or vendor, from our outreach email. They see the request and can **hold the date, counter with a price, or ask to talk** — with no account. This is the vendor-side product. |
| **Quote review link** | `/deposit/<token>` | The couple, from the invoice email. Accept or decline — **never approve a price.** Approval is admin-only, by design. |
| **Guest stay page** | `/stay/<token>` | The couple's guests, for hotel room blocks. |

Public marketing pages, browsable by anyone: `/pricing`, `/terms`, `/privacy`, `/contact`.

One mechanic in the booker portal is worth knowing because it protects the business:
**vendor contact details unlock per vendor, at that vendor's first confirmation — and only
when the *vendor* attests it**, either through this portal or by replying from an address
that provably belongs to them. A couple marking a vendor "confirmed" themselves does **not**
release the contact. That stops a couple taking our sourcing work and booking around us.

---

## 7. ⚠️ Known rough edges on the live deploy — it's not you

**The site is newer than the API behind it.** The web app was redeployed recently; the
backend is running an older release. So a few screens call endpoints that don't exist yet
and will error or come up empty. This is deploy lag, not breakage, and it clears the next
time the backend ships.

Verified against the live API on 2026-08-18:

| What you'll see | Where | Why |
|---|---|---|
| **Map draws no coverage shading** | Brief / region picker | Markets endpoint not deployed |
| **Estimates preview, Clear estimates / Re-seal fail** | Admin drawer | Endpoint not deployed. Approving an invoice still clears the seal — that path is older and works |
| **Add/revoke admin fails** | Console | Endpoint not deployed. Karsten can add admins from the command line |
| **Account export / delete fails** | Couple account panel | Endpoint not deployed |
| **Some newer vendor-pool and meeting-scheduling controls fail** | Planner | Same cause |

Two further points about production state come from an audit on **2026-08-02** and haven't
been re-verified since — worth a word with Karsten before relying on either:

- Day-of automation switched off.
- `EMAIL_OVERRIDE_TO` still redirecting vendor mail (the shared TODO list still carries
  "unset EMAIL_OVERRIDE_TO" as outstanding, which corroborates it).

And one thing that is **not** deploy lag: the researched vendor catalog is **richer on the
dev database than on production**. The live ranking works, but if you're judging catalog
depth — for an investor, say — ask to see it on dev.

---

## 8. When something looks wrong

1. **"Can't reach the server"** in the console header → the API is down. Nothing you click
   will save. Don't retry blindly; message Karsten.
2. **One screen errors, the rest works** → check §7 first; probably a known gap.
3. **A couple can't get into the planner** → check their status against the gates in §5.
4. **You need to know what happened to a couple** → the drawer's **Activity** tab. Every
   mutation is logged with who did it and when. Read it before changing anything.

---

## 9. Where the written detail lives

| Question | Doc |
|---|---|
| How do I operate the console day to day? | [ADMIN-GUIDE.md](ADMIN-GUIDE.md) |
| What do we charge, and why? | [PRICING.md](PRICING.md) |
| What's blocking launch? | [DEPLOYMENT-TODO.md](DEPLOYMENT-TODO.md) |
| What's blocking the first real vendor email? | [LEGAL-TODO.md](LEGAL-TODO.md) |
