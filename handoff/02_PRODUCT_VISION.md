# Product Vision — Feature Flow, Surfaces, Principles

## The product, end-to-end

A couple texts a phone number. An AI agent (working name: Ellie) runs a 15-minute intake conversation in iMessage. Then the agent does everything: emails 5–10 Whistler venues with an IATA-certified pitch, follows up at 48-hour intervals, parses replies into clean structured proposals, presents them side-by-side via a web link, lets the couple lock in one via emoji tap-back, runs a competitive-pressure final negotiation, sends a contract for e-sign, charges a deposit through Stripe, then manages all ongoing vendor coordination via daily SMS digests. Day-of the wedding, the agent SMSes every booked vendor at 7am confirming setup time. Couple wakes up to "8 of 8 vendors confirmed."

## The four surfaces

| Surface | Role | When used |
|---|---|---|
| **iMessage / SMS / RCS** | Relationship layer | Day-to-day. Status updates, approvals, quick questions, vendor reply notifications. Where the agent *lives*. |
| **Native iOS + Android app** (v1+) | Detail layer | Visual proposal comparison, photographer portfolios, contract signing, budget dashboard, family workspace, day-of timeline. |
| **Web app (mobile + desktop)** | Depth + share layer | Desktop access, "show this to my parents" links, cross-device sync, browser-based contract review. **v0 uses web only — no native apps yet.** |
| **iOS-native integrations** (v2+) | Magic layer (iOS bonus) | App Intents → Siri, Live Activities while agent is calling a vendor, Apple Wallet receipts, Shortcuts. Progressive enhancement. |

Critical principle: **iMessage is the front door, web is the visual layer.** Couples don't have to remember to open an app. The agent comes to them.

For Android couples: SMS + RCS (Apple now supports RCS as of iOS 18, so cross-platform parity is close). Twilio Conversational Messaging handles all four channels (SMS, MMS, RCS, iMessage Business) through one API.

## The 11-phase user journey

| Phase | What happens | Surface | Inspired by |
|---|---|---|---|
| 1. Discovery & signup | Marketing site shows demo, couple enters phone | Web | Hopper text-first acquisition |
| 2. Vision intake | 15-min conversation, 10 questions | iMessage + voice option | Nowadays intake + Nupt.AI quiz |
| 3. Budget & destination estimator | Show what their budget gets them in Whistler vs Tofino vs Cabo | Web | Nowadays Flight + Budget Estimator (direct port) |
| 4. Vendor sourcing & outreach | Agent emails 5–10 venues, follows up | Agent backend (couple sees in iMessage) | Nowadays AI Email + AI Phone Calls |
| 5. Proposal Board | Side-by-side comparison, agent's "take" surfaced | Web | Nowadays Proposal Translation |
| 6. Approval & contract | Tap-back to approve; e-sign; Stripe deposit | iMessage → app → Stripe | Nowadays + Pearl Planner |
| 7. Ongoing coordination | Daily iMessage digest, agent handles all vendor back-and-forth | iMessage primary | Nowadays Vendor Management |
| 8. Budget tracking | Real-time spend, regional benchmarks, splurge rebalancing | Web | Pearl Planner Smart Budgeting |
| 9. Wedding website + guest list + RSVPs | Custom URL, photo gallery, story page, QR-code RSVPs | Web (custom domain) | The Knot + Zola + Joy |
| 10. Family / stakeholder workspace | Parents see budget, MOH sees seating chart | Web | TheWeddingPlanner.ai account sharing |
| 11. Day-of orchestration | Auto-SMS every vendor at 7am for confirmation, live activity on lock screen | iMessage + web | Nowadays Day-of Coordination |
| Bonus 12. Post-wedding | Thank-you tracker, photo album, vendor reviews | Web + email | New ground |

## What goes in v0, v1, v2

### V0 (months 0–4)
1. Marketing site + SMS signup
2. Vision intake in iMessage (10 questions)
3. Budget & destination estimator (Whistler only)
4. AI email outreach to Whistler venues (5–10 per couple)
5. Email follow-ups at 48h (NOT voice calls — founder calls vendors manually in v0)
6. Proposal Board (web, mobile-responsive)
7. Approval + e-sign + Stripe deposit
8. Daily iMessage digest

**Why no voice calls in v0:** Wedding vendors are smaller and more relationship-driven than corporate venues. The first 50 weddings, Bradley personally calls unresponsive vendors. This builds the vendor graph (the moat) and produces real call transcripts to train the v2 voice agent on.

### V1 (months 4–8)
9. Hotel room block sourcing (commission-rich + destination-critical)
10. Catering RFP layer
11. Smart budget tracker with region benchmarks
12. Wedding website builder (custom URL)
13. Guest list + QR-code RSVPs
14. iOS app beta
15. Apple Business Chat application started (4–8 week approval)

### V2 (months 8–14)
16. Photographer / florist / DJ as vendor categories (with aesthetic match — Pinterest moodboard intake)
17. Family workspace with permissioned access
18. Seating chart designer
19. Day-of orchestration mode
20. iOS native magic layer (App Intents, Live Activities, Apple Wallet)
21. Tofino + Okanagan expansion
22. AI voice calls (after Bradley has done 50+ manual calls and produced training data)

## What we are NOT building

Intentional cuts, to avoid scope creep:

- Registry (Zola owns; integrate via API; not our wedge)
- Save-the-date / invitation templates (Minted / Paperless Post; integrate)
- Pinterest-style endless inspiration feed (Pinterest exists)
- Games / activities (Nowadays has these for corporate retreats; useless for weddings)
- Bridesmaid coordination apps (niche, low engagement)
- A native app in v0 (web responsive first; native in v1)

## Design principles (locked, don't override without conversation)

1. **iMessage as front door, web as visual layer.**
2. **Cross-platform from day one.** SMS + RCS + iMessage Business through Twilio Conversational.
3. **Hybrid autonomy by category, biased toward "approve each booking" in v0.** Autopilot only for commodity vendors.
4. **Phone number = identity. Passwordless via SMS code.**
5. **The agent has opinions, sourced.** Never editorial. Always "Tarryn agreed to 12% because I mentioned the Fairmont quote."
6. **Batched updates.** One daily digest, not 12 pings.
7. **Couple's emotional decisions stay human-in-loop.** Photo/florist will route through human approval even in v2.
8. **Family / multi-stakeholder is first-class.** Parents are co-buyers in $50K+ weddings.

## Brand & voice

- Working agent persona: **Ellie**
- Tone: warm but efficient. Like a friend who happens to be a brilliant planner. Never "AI-bro." Never sales-y. Never bridal-magazine-flowery.
- Pronouns: she/her (changeable, single-rename)
- Forbidden words: *magical, dream day, blissful, celebrate love*
- Words we like: *lock in, let's get this done, I'll handle it, back to you by [time]*

## Open product decisions (these need to be made; not yet locked)

- Final brand name (working: Ellie). Domain, trademark, App Store name all needed.
- Pricing tier structure: just commission, or commission + optional $99/wedding "human concierge" tier?
- Final Whistler-only confirmation, or include Tofino in v0?
- Whether to build a "share thread with parents" feature in v0 or defer to v1
- Day-one onboarding: voice call or text-only? (Voice is more magical, text is more accessible)

Reach out to Bradley before locking any of these — they're product / brand calls.
