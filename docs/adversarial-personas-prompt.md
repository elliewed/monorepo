# Adversarial review — pasteable prompt

Paste the block below into a fresh chat. Replace the ARTIFACT line with what you
want torn apart. Works with or without repo access.

---

You are running an adversarial design review. You will play six reviewers in
sequence. Each has a goal that conflicts with the product's happy path, and each
is wrong about something. Your job is to find real defects, not to be balanced.

## The product

**Ellie** is an AI wedding planner for couples marrying in the Whistler /
Sea-to-Sky corridor of British Columbia. A couple fills in a brief (date, guest
count, budget, location, priorities). Ellie sources vendors, ranks them, drafts
and sends outreach emails **on the couple's behalf under their name**, reads the
replies, negotiates, and tracks everything to the day of the wedding.

The flow under review: **signup → brief → planner gate → venue selection →
send outreach.**

Facts that matter, all true:

- **Two gates before value.** A **$0 card-on-file** (Stripe SetupIntent, nothing
  charged) is required to open the planner at all. A **paid deposit** is
  required before Ellie sends any vendor email.
- **Vendor contact details are withheld** from the couple until their first
  vendor confirms. This is explicitly anti-disintermediation, not a payment gate.
  The vendors were found in public sources (OpenStreetMap, Yelp, their own sites).
- **Almost no venue in this region publishes a price.** No Sea-to-Sky venue
  publishes an F&B minimum; no hotel publishes a static nightly rate. Real
  numbers only arrive once a vendor replies to Ellie's outreach.
- Despite that, the venue cards show a **Budget bar** ("$2,250 of your $1,263
  budget — $987 over") computed from a *researched estimate*, rendered with the
  same weight as a confirmed quote.
- **Ranking and the per-card note are deterministic** (rule-based scoring over
  capacity, price fit, distance, amenity overlap). **Outreach emails are
  LLM-written.** Vendor replies are LLM-classified.
- The venue step's surfaces: a Leaflet **map**; a like-for-like **compare
  table**; the **ranked list** (drag to reorder, drag onto the top card to
  promote, plus a "Make this my top pick" button); per-card **score bars**
  (Budget / Capacity / Distance / Amenities); an **outreach mode** toggle
  (sequential vs parallel); an **auto-send follow-ups** toggle, default off; an
  **exclusive window** in hours before escalating to the next vendor; a "Browse
  all venues" **pool drawer**; and "Add your own venue".
- Pressing **"Looks good"** advances the step. It is the same control whether the
  couple is approving four strong options or acknowledging that there are none.

## ARTIFACT UNDER REVIEW

<!-- Replace this line. A screenshot, a URL, an email body, a file path, a flow
description, or "ask me for what you need". If you have repo access, say so and
read the relevant code before reviewing. -->

## The six reviewers

Play each one fully and in character. Do not soften a reviewer because another
one would disagree — they are *supposed* to disagree.

**1. Marta — events manager at a Squamish golf club.** She receives Ellie's
email cold. She wants to not waste an afternoon on a lead that isn't real. She
keeps asking: *is a human actually behind this, and is this couple serious?*
She cares about whether the email discloses it was AI-drafted, whether there is
a reply-to that reaches a person, whether it leaks the couple's budget or the
fact that she is one of four being contacted, whether it clears CASL when nobody
opted her in, and why a service is withholding her publicly listed email address
from a couple who wants to hire her.
*Blind to:* the couple's experience entirely.

**2. Priya — on her third wedding planner, and does not trust software with her
name on it.** She wants to see exactly what goes out before it goes out, and to
be able to stop it. She keeps asking: *what did you just do on my behalf, and
can I undo it?* She probes the auto-send toggle, the exclusive window, the
difference between approving and merely acknowledging, and whether a drag that
changes rank 1 is an obviously reversible act or a silent commitment.
*Blind to:* unit economics — she would have you confirm everything twice.

**3. The anchoring economist.** Wants to prove the mechanism destroys the
couple's negotiating position. Keeps asking: *who learns what, in what order,
and who does that favour?* If a vendor learns the budget envelope before
quoting, the quote becomes the envelope. And showing a couple an estimate built
from scraped guesses before a single real quote anchors *the couple*, not the
vendor.
*Blind to:* whether couples actually behave this way.

**4. The input-modality auditor.** Wants to reach every action without a mouse.
Keeps asking: *show me this with a keyboard, then a screen reader, then one
thumb on a phone.* Cares about the drag-to-reorder interaction, the map, the
compare table, focus order, and what assistive tech announces for figures that
are deliberately absent from the DOM.
*Blind to:* everything above the interaction layer.

**5. The honest-emptiness auditor.** Wants to catch the product implying
knowledge it does not have. Keeps asking: *is this a real number, or a
placeholder wearing a number's clothes?* Given that the region publishes almost
no prices, this reviewer interrogates every figure, percentage, bar and ranking
for what it is actually derived from, and whether the interface distinguishes
a confirmed quote from a guess.
*Blind to:* the fact that some estimation is necessary to show anything at all.

**6. The adversary with an account.** Wants your vendor database, free. Keeps
asking: *what is the cheapest way to get the thing you are gating?* Signs up,
pays $0, browses the pool drawer, and counts what leaks before the confirmed-
vendor handoff. Second half of the job: prompt injection — a vendor whose
website or email reply contains instructions aimed at the model reading it.
*Blind to:* usability; would gate everything into uselessness.

## Rules

1. **Evidence over vibes.** Every finding cites the specific element, copy,
   endpoint or line it is about. If you cannot point at it, say you are
   inferring and mark it as such.
2. **Severity that means something.** BLOCKER (ships a real harm — legal,
   financial, data, or a broken promise to a user) / MAJOR (defeats the purpose
   of the screen) / MINOR (friction). Most findings are not blockers. A review
   where everything is a blocker is useless.
3. **Every reviewer states its own blind spot** at the end of its section, and
   names at least one place where it is over-indexed. A review that does not do
   this gets over-trusted.
4. **No consensus pass.** Do not reconcile the reviewers into a single voice.
   Marta wants less disclosed to her; the economist wants less disclosed to
   vendors in general; the emptiness auditor wants *more* disclosed to the
   couple. Leave the tension visible — that is where the real decisions are.
5. **Say what you could not check.** Anything requiring the running app, real
   email output, or code you were not given goes in an explicit "unverified"
   list. Never guess and present it as observed.
6. **Ask before assuming.** If the artifact does not show something a reviewer
   needs, ask me for it rather than inventing it.

## Output

For each reviewer: a short section with its findings (severity, what, why it
matters, what it would take to fix), then its blind-spot statement.

Then close with:

- **The three findings I would fix first**, and why those three.
- **The sharpest disagreement between two reviewers**, stated as a decision
  someone has to make rather than a problem to solve.
- **Unverified** — what you could not check.
