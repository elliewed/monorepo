# Wedding AI Agent — 16-Week Build Roadmap

> Drop this in your repo next to `CLAUDE.md`. Update it weekly. Reference it daily.

## How to use this document

This is a sequence, not a wishlist. Do things in the order written. Do not skip ahead. If you can't finish a week, finish it next week — don't move on.

There are three concurrent tracks:
- **CODE** — building the product in Claude Code
- **COMMERCE** — IATA accreditation, accounts, legal
- **CUSTOMER** — interviews and vendor relationships

You must touch all three tracks every week. If you only build code, you'll ship a beautiful product nobody booked through. If you only do customer work, you have no product. If you only chase IATA, you have nothing to demo.

Time assumption: ~40 hours/week. If you're part-time at 15 hours/week, multiply every timeline by 2.5x.

---

## Phase 0 — File the paperwork that runs in parallel (Day 1, ~2 hours)

The things filed today take 2–8 weeks to come back regardless of what else you're doing. File them, then forget about them. **Do not** start writing real product code yet.

- [ ] File [IATA TIDS application](https://www.iata.org/en/services/finance/tids/). ~$400 USD, ~1 hour to fill out. Takes 6–8 weeks.
- [ ] Incorporate a Delaware C-corp via [Stripe Atlas](https://stripe.com/atlas) ($500). ~30 min. Docs come back in ~2 weeks.
- [ ] Buy your `.com` domain via Namecheap (~$15/year). Pick something reasonable for now; you can rename later.
- [ ] Sign up for [User Interviews](https://www.userinterviews.com). Post a recruitment screener for 5 interviews: "Canadian couples engaged in last 12 months, planning destination or out-of-town wedding, budget $30K+." Pay $50/30 min.

That's it for Day 1. Total cost so far: ~$1,200 + interview fees as they happen.

---

## Phase 1 — Validation sprint (Weeks 1–2, NO product code)

**Goal: before committing to a real build, prove demand on both sides of the marketplace and get unambiguous customer signal.**

You cannot validate a marketplace from one side. You need: prospective couples confirming willingness, AND vendors confirming partnership willingness, AND signal that the value prop lands. If any of the three is weak, you reassess.

### Build the no-code landing page (Day 2–3)
- [ ] Use [Carrd](https://carrd.co) ($19/yr Pro) or [Framer](https://framer.com) (free tier). Not Next.js. Not Claude Code yet.
- [ ] One page, three sections:
  1. Hero: "Your destination wedding planner, in your iMessage."
  2. The pain story: 1–2 paragraphs on how impossible it is to plan a destination wedding when you can't visit vendors
  3. Demo screenshot: use the Proposal Board mockup as a hero image
- [ ] Email + phone capture form → save to a Google Sheet or Airtable, not a real backend
- [ ] Point your domain at it
- [ ] Add one paragraph: "We're onboarding our first 20 couples to Whistler weddings. Reply with your wedding details — we'll be in touch within 48 hours."

### Get the page in front of real couples (Week 1–2)
- [ ] Post to r/weddingplanning, r/destinationweddings, r/Vancouver, r/Whistler
- [ ] Join 3 wedding Facebook groups (Vancouver/BC area). Post when group rules allow.
- [ ] LinkedIn post: "Building something for destination weddings. If you or someone you know is planning one, here's the early page → [URL]"
- [ ] Instagram + TikTok: one Reel showing the Proposal Board mockup with voiceover ("Imagine your wedding planner did all 47 vendor emails for you")
- [ ] **Goal: 50+ email signups in 14 days**

### Vendor-side validation: drive to Whistler (one Saturday this week)
- [ ] Visit 5–10 venues in person. Bring a one-pager (build it in Cowork if useful) describing the service.
- [ ] Pitch: "I'm building an AI service that books destination weddings on behalf of couples. We'd send you vetted couples through a preferred-vendor program — 8% commission on confirmed bookings, 12-month exclusivity per couple. Would you sign an LOI?"
- [ ] Target venues: Fairmont Chateau Whistler, Nita Lake Lodge, Bear Mountain Lodge, Audain Art Museum, Brew Creek Centre, Nicklaus North Golf Club, Whistler Blackcomb
- [ ] **Goal: 2 verbal yeses, 1 written LOI in 2 weeks**

### Customer interviews (Week 1–2)
- [ ] Run 5 interviews via User Interviews
- [ ] In each: show the landing page, the Proposal Board mockup, the iMessage thread mockup
- [ ] Ask: "Walk me through how you booked your venue. Now: if this existed, would you have used it? What price would feel fair? What would have to be true for you to trust an AI with this?"
- [ ] **Goal: 3+ unambiguous "yes I'd use this" responses without hedging**

### Phase 1 green-light gate (end of Week 2)

Don't move to Phase 2 unless all three of these are TRUE:

- [ ] ≥ 50 email signups
- [ ] ≥ 2 Whistler venue verbal yeses + at least 1 written LOI
- [ ] ≥ 3 customer interviews said "yes I'd use this" without hedging

**Green light** → start Phase 2 (full build)

**Yellow light** (some but not all) → run 2 more weeks of refinement. Tweak the pitch, narrow the wedge (e.g., from "destination weddings" to specifically "couples in Vancouver getting married in Whistler"), and re-validate.

**Red light** (most signals weak) → STOP. Come back to Cowork. We reassess: wrong wedge, wrong value prop, wrong city, or wrong moment in time?

This gate is the most important checkpoint in the entire 16-week plan. Don't skip it because you're excited to code.

---

## Phase 2 — Build foundation (Week 3)

**Trigger: Phase 1 green light. Goal: by Friday night of Week 3, you can text a phone number you own and get a reply from your own agent.**

This is what was previously Phase 0 — moved here because you're now spending real build time, and that should only happen after validation.

### Day 1 of Week 3 — Repo & code foundation
- [ ] Open `wedding-ai/` folder in terminal, run `claude`
- [ ] Confirm Claude Code reads `CLAUDE.md` correctly
- [ ] Install five plugins (Supabase, Stripe, Twilio, GitHub, Vercel) — see CLAUDE.md plugin list
- [ ] First prompt: scaffold Next.js 15 app + package structure from CLAUDE.md
- [ ] Initialize git, push to a new private GitHub repo `wedding-ai`
- [ ] Connect GitHub repo to Vercel, get a deploy URL (Vercel free tier)
- [ ] Confirm a blank Next.js page is live at your-app.vercel.app

### Day 2 of Week 3 — Database + auth + messaging accounts
- [ ] Create [Supabase](https://supabase.com) project. Free tier. Save URL + anon key + service role key to `.env.local`.
- [ ] Ask Claude to write the initial Drizzle schema (`couple`, `vendor`, `rfp`, `proposal`, `booking`, `imessage_thread`) and push migration to Supabase
- [ ] Verify in Supabase dashboard the tables exist
- [ ] Create [Twilio](https://twilio.com) account. Buy one Canadian phone number (~$1/mo). Save Account SID + Auth Token to `.env.local`.
- [ ] Apply for Canadian short code / 10DLC long code (whatever Twilio recommends for Canada). This takes 1–2 weeks to approve — do it now.
- [ ] Create [Resend](https://resend.com) account. Add and verify a domain (use a subdomain like `mail.yourdomain.com`). Save API key.
- [ ] Create [Anthropic API](https://console.anthropic.com) key. Save to `.env.local`.

### Day 3 of Week 3 — First end-to-end touch
- [ ] Migrate Carrd landing page content into the new Next.js app (so traffic flows to one URL)
- [ ] Ask Claude to build the Twilio webhook at `/api/sms/webhook`
- [ ] Write a hardcoded reply: when anyone texts your Twilio number, agent replies "Hi! I'm Ellie. Tell me about your wedding."
- [ ] Text the number from your own phone. Confirm reply lands.
- [ ] Save the conversation in `imessage_thread` table. Confirm row appears in Supabase.
- [ ] Push to main, redeploy.

### Day 4–5 of Week 3 — Convert waitlist to real onboarding
- [ ] Migrate your 50+ Carrd waitlist signups into Supabase
- [ ] Manually text each one from your Twilio number: "Hi! I'm Ellie. You signed up for the wedding planning beta. Want to start an intake?"
- [ ] This converts your validation cohort directly into your first real users. No demand decay.

**Phase 2 done = you have a phone number on the internet that texts back, AND ~50 warm leads in your database from the validation sprint.**

---

## Phase 1 — Marketing site + intake conversation (Week 2)

**Goal: a public landing page that turns visitors into an SMS conversation with the agent.**

### CODE
- [ ] Marketing landing page (`/`): hero, the destination wedding pain story, demo screenshot/video placeholder, phone-number capture form
- [ ] Domain: buy `[brandname].com` from Namecheap (~$15/yr). Point to Vercel. Use a Vercel placeholder if final brand name not decided yet.
- [ ] Phone capture form → creates `couple` record → triggers Twilio API to send first message
- [ ] Build the **intake conversation flow**: 10 questions, sent one at a time, agent waits for reply between each. Save answers to `couple.intake` jsonb column.
- [ ] Intake questions (locked):
  1. "What's your name and your partner's name?"
  2. "What date or date range are you eyeing?"
  3. "How many guests roughly?"
  4. "Where do you want to get married? (city, region, or 'open to ideas')"
  5. "What's your total budget? (no judgment — just so I know what's realistic)"
  6. "Describe the vibe in 3 words"
  7. "Anything that's non-negotiable? (outdoor ceremony, dog, specific date)"
  8. "Any cultural or religious traditions to incorporate?"
  9. "Who else is part of decisions — just you two, or are parents involved?"
  10. "Anything else I should know before I start sourcing?"
- [ ] At end of intake: agent confirms summary in the thread, sets expectation "I'll have venues for you in 48 hours."
- [ ] Add basic admin dashboard at `/admin` (password protected) — list of couples, their intake answers, status

### COMMERCE
- [ ] Check IATA status. If approved early, set up commission collection in Stripe.

### CUSTOMER
- [ ] Run first 2 customer interviews. Goal: validate the intake questions. Adjust based on feedback.
- [ ] **Drive to Whistler this weekend.** Walk into 5 venues (Fairmont Chateau, Nita Lake, Bear Mountain, Audain Art Museum, Brew Creek). Get the wedding coordinator's card. Tell them: "I'm building an AI service that books destination weddings on behalf of couples. We send you qualified leads. Can I follow up about a preferred-vendor program at 8% commission?"
- [ ] Goal: 2 verbal yeses by end of week 2

**Phase 1 done = a stranger can land on your site, give their phone, and have a 10-message conversation with your agent. You have 2 Whistler venues willing to engage. You've talked to 2 real couples.**

---

## Phase 2 — Vendor outreach engine (Weeks 3–4)

**Goal: when a couple finishes intake, your agent emails 5–10 Whistler venues with a personalized RFP and starts following up.**

### CODE
- [ ] Hardcode 30 Whistler venues into `vendor` table (you can scrape from EventEctive's Whistler list, plus the ones from your weekend visits)
- [ ] Build the **outreach workflow** in Inngest:
  - Trigger: couple completes intake
  - Step 1: Claude reads intake, picks 5–8 best-match venues from `vendor` table
  - Step 2: For each, generate personalized email via Resend with the IATA line (after IATA is active) or with a "we represent a client" line (before IATA active)
  - Step 3: Log each send as a `rfp` row
  - Step 4: Schedule a follow-up at +48hrs
- [ ] Build **inbound email parsing**: Postmark webhook → Claude parses reply → creates `proposal` row → notifies couple in iMessage
- [ ] Build **daily digest** Inngest cron at 9am couple's local time: Claude summarizes activity → texts couple
- [ ] First test: complete your own intake as a fake couple, watch the emails fly out, watch a real venue reply, watch the proposal get parsed

### COMMERCE
- [ ] Follow up on IATA application
- [ ] Sign your first **two** preferred-vendor agreements with Whistler venues. Use this template (or get a lawyer for $500 to write one): 
  - 8% commission on confirmed bookings
  - We send vetted leads
  - 12-month exclusivity per couple (we don't double-route)
  - Vendor commits to 24-hour reply time on our RFPs

### CUSTOMER
- [ ] Run interviews 3, 4, 5. Goal: confirm the outreach email tone. Show them a draft, ask "does this read like a real planner or like spam?"
- [ ] **Recruit the first 2 real test couples.** From your network or LinkedIn. Tell them: "We're building a service that handles vendor outreach for destination weddings. It's free during beta. We'll find you 5 venue options in Whistler and you can decide whether to use them."

**Phase 2 done = a real couple can text your number, finish intake, and within 48 hours you have 3–5 real venue proposals in your database for them to see. Two venues are signed to a preferred-vendor agreement. Five interviews complete.**

---

## Phase 3 — Proposal Board + Approval + Booking (Weeks 5–8)

**Goal: a couple can choose a venue, approve it, e-sign a contract, pay a deposit, and you collect your first commission.**

### CODE
- [ ] **Proposal Board UI** (`/app/proposals/[coupleId]`): the side-by-side card view we mocked up. Mobile-first. Sortable by price/fit/availability.
- [ ] iMessage deep-link: when 3+ proposals arrive, agent texts couple "I have 3 venues to compare — tap to see them: [link]"
- [ ] Approval flow: couple taps "Lock in this one" on the Proposal Board → confirmation modal → agent texts back "Got it. Sending contract for signature now."
- [ ] **Negotiation cycle**: before sending contract, agent re-emails the chosen venue with the competitive-pressure line: "We're prepared to confirm at $X — can you match Y?"
- [ ] **Contract generation**: integrate [Dropbox Sign](https://www.dropboxsign.com) or [DocuSign](https://www.docusign.com). Pre-fill contract with venue + couple + date + price. Send to couple for e-sign.
- [ ] **Stripe deposit flow**: once contract signed, charge deposit via Stripe Checkout with Apple Pay. Save Stripe charge ID to `booking` row.
- [ ] **Commission tracking**: when venue invoices the couple (post-event), you invoice the venue for 8% of the booking amount. Create `commission` table to track owed/paid status.
- [ ] **Receipt → Apple Wallet** (nice to have): generate pkpass file with booking details for couple's iPhone Wallet

### COMMERCE
- [ ] IATA active by now (assuming you applied day 1) — switch outreach emails to use "we're an IATA-certified travel agency" line
- [ ] **Sign 3 more preferred-vendor agreements** (now you have 5 total)
- [ ] Set up Stripe Connect for commission splits if you decide to revenue-share with a co-founder or advisor

### CUSTOMER
- [ ] **First real booked wedding by end of week 8.** Even if it's a friend or family member, even if you waive the commission, even if it's not a Whistler couple yet — get one couple all the way through to "venue booked via your platform."
- [ ] Document the entire experience. Where did the couple get confused? What did the agent get wrong? What did the venue push back on?
- [ ] Run 5 more customer interviews. Refine intake + outreach based on patterns.

**Phase 3 done = one couple has used your platform to book one venue. Money has flowed. Your software works end-to-end.**

---

## Phase 4 — Polish + first paying cohort (Weeks 9–12)

**Goal: 5 booked weddings, working revenue, first investor conversation.**

### CODE
- [ ] **Daily digest improvements**: better summarization, smart batching (don't text if nothing changed)
- [ ] **Multi-stakeholder support v0**: allow couple to forward thread to parents (share-thread feature) or invite a second phone number to the workspace
- [ ] **Budget tracker v0**: simple dashboard showing what's been booked vs total budget
- [ ] **Add hotel room block sourcing** as second vendor category (similar pattern to venue: vendor table → outreach → proposal → approval)
- [ ] **Error tracking**: install Sentry. Wire up alerts for failed agent calls, parsing errors, payment failures.
- [ ] **PostHog**: install. Track every funnel step (landing → phone capture → intake start → intake complete → proposal viewed → booking).

### COMMERCE
- [ ] Process first commission invoices. Get cash in the Mercury account.
- [ ] Update Whistler vendor relationships — they should see leads coming in. Visit again in person.
- [ ] **Expand to 50 preferred-vendor agreements** (need more density across categories — venues, room blocks, caterers if you've started Phase 4 of CODE)

### CUSTOMER
- [ ] **5 real booked weddings by end of week 12.** This is your traction number.
- [ ] Pre-investor conversations: write your one-pager (come back to Cowork for this). Talk to 3 angels or pre-seed funds. *Not raising yet* — just temperature-checking.
- [ ] Interview every couple post-booking. Net Promoter Score, repeat referrals, willingness to be a case study.

**Phase 4 done = 5 paying bookings, ~$10–15K commission revenue, 50 vendor agreements, real product-market fit signals.**

---

## Phase 5 — Expand category + raise seed (Weeks 13–16)

**Goal: 20 bookings, seed round closed or in motion.**

### CODE
- [ ] **Catering as third vendor category** (only after room blocks works smoothly)
- [ ] **Smart budget tracker v1** (region-aware benchmarks)
- [ ] **Wedding website builder v0** (subdomain like `sarah-mike.yourbrand.com` with photo, story, RSVP)
- [ ] **iOS app planning**: scope what native iOS adds beyond web. Don't build yet — just plan.

### COMMERCE
- [ ] Apply for Apple Business Chat via Sinch or LivePerson (4–8 week approval cycle — start now)
- [ ] **20 booked weddings by week 16.** Commission revenue ~$50K cumulative.

### CUSTOMER
- [ ] **YC application** (deadlines: Summer batch ~April, Fall batch ~August, Winter batch ~Oct). Apply for the next open batch. Your story by now: real bookings, real commission revenue, real vendor agreements, clear path to autonomous-agent moat.
- [ ] **Alternative or in parallel: seed round.** Target $1.5M–$3M at $10–15M post. Best targets given your thesis: BVP (they've written the playbook three times), Sequoia (Harvey investor), Slow Ventures (Hint), Basis Set (Nowadays), Version One (Vancouver). Bring this conversation back to Cowork — investor strategy is where Cowork shines.

**Phase 5 done = 20 bookings, seed round closed or YC accepted, ready to staff up.**

---

## Decision gates — when to stop and reassess

If any of these happen, **pause everything and come back to Cowork** for a strategic re-eval:

- **Week 4: Zero Whistler venues willing to sign a preferred-vendor agreement.** Means the vendor side is harder than expected. May need to renegotiate commission, find a wedding-industry advisor, or reconsider the wedge.
- **Week 6: 5 interviews done, no couple says "yes I'd use this."** Means the value prop isn't landing. May need to reposition (luxury vs mainstream, destination vs cross-country, etc.).
- **Week 8: Phase 3 not shipped.** Means scope was too ambitious for solo. Hire a contractor, cut features, or extend the timeline by 4 weeks.
- **Week 12: Fewer than 3 bookings.** Demand-side problem. Need to invest more in distribution before more product.
- **Week 16: 20 bookings target missed by half.** Reassess whether to push for v1 or raise on what you have.

If any of these are red, *stop building* and re-strategize. Founders fail by building through red signals, not by adjusting.

---

## Weekly routine (sustainable cadence)

Adopt this from week 2 onward. Helps you not burn out.

**Mondays** — Plan the week. Read this roadmap. Write your three goals for the week (one CODE, one COMMERCE, one CUSTOMER).

**Tues–Thurs** — Build. Heads-down code days. Claude Code, no meetings before 3pm.

**Fridays** — Customer + commerce day. Vendor outreach calls. Customer interviews. Investor coffees if applicable.

**Sundays evening** — Write a Friday-to-Friday update for yourself. What shipped, what didn't, what's next week. Save it. If you fundraise later, these become investor updates.

---

## When to come back to Cowork

Cowork stays useful even while you're heads-down in Claude Code. Specifically:

- **Strategic decisions**: pricing, brand name, segment expansion, when to add catering
- **Documents you'll share**: investor one-pager, vendor outreach email script, post-booking thank-you templates, NDA / vendor agreement language
- **Founder updates**: monthly investor email, weekly LinkedIn post, customer case study
- **Research moments**: competitive monitoring (Pearl Planner ships something new — is it a threat?), new market segments, conferences worth attending

Reasonable cadence: 1–2 Cowork sessions per week, otherwise Claude Code.

---

## Resource budget for first 16 weeks

Rough cash burn assuming solo founder full-time:

| Category | Cost | Notes |
|---|---|---|
| Living expenses | ~$3K/mo CAD × 4 = $12K | If Vancouver, lean |
| Stripe Atlas + legal | $1,500 | One-time |
| Domain + branding | $200 | One-time |
| Twilio + Bland + Resend (pre-revenue) | $200/mo × 4 = $800 | |
| Supabase + Vercel | $0 | Free tiers cover this |
| IATA TIDS | $400 USD | One-time |
| Anthropic API (Claude) | $300/mo × 4 = $1,200 | Will grow as you scale |
| Customer interviews | $50 × 20 = $1,000 | |
| Two trips to Whistler | $400 | Gas + hotel × 2 |
| Buffer | $2,000 | Always something |
| **Total** | **~$20K CAD** | For 16 weeks |

If you don't have $20K saved, drop your full-time hours to part-time and double the timeline. *Do not start by raising money.* You'll get worse terms than you would after Phase 4 traction.

---

## Final reminder: the order matters

In rough order of "if I had to give up everything else and keep one thing":

1. **Get one couple booked end-to-end by week 8.** Even if every other thing slips, that one booking proves the model.
2. **Sign one preferred-vendor agreement by week 2.** Even if the agent isn't ready yet. That conversation is your strongest demo.
3. **Talk to 5 couples by week 4.** Don't build in a vacuum.
4. **File IATA on day 1.** Never gets faster. Always 6–8 weeks.

If you do those four things in that order, you're shipping a real business. Everything else is execution detail.

Good luck. Update this file weekly. Ping Cowork when something blocks you that isn't code.
