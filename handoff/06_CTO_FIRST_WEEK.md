# CTO First Week — Day-by-Day Plan

Your one-week goal: take the project from zero shipped code to a deployed Next.js app with a working SMS spine. By Friday end-of-day, Bradley should be able to text a phone number and get a reply from the agent.

## Day 1 (Monday) — Read everything, get oriented

**Morning (3 hrs)**
- Read this whole handoff folder in order (README → 00 → 01 → 02 → 03 → 04 → 05 → 06)
- Optional deep dives: `reference/Wedding_AI_Competitive_Analysis.xlsx` and the two `.docx` files

**Afternoon (2 hrs)**
- 60-min sync with Bradley. Discuss:
  - Anything you disagree with strategically or technically
  - The four open decisions in `02_PRODUCT_VISION.md` ("Open product decisions")
  - Cadence (Monday standup, Friday demo, daily async)
  - Equity / compensation if not already settled
- Set up your dev environment locally: Node 22, pnpm, Claude Code (`npm install -g @anthropic-ai/claude-code`)
- Get added to all the SaaS accounts: GitHub, Vercel, Supabase, Twilio, Anthropic, Resend, Postmark, Stripe, Sentry, PostHog (Bradley sends invites; you accept)

**Output by EOD:** You can summarize the project back to Bradley in your own words. Local dev environment ready. Access to all accounts.

## Day 2 (Tuesday) — Repo setup and scaffolding

**Morning (3 hrs)**
- Clone the existing repo (or create it if Bradley hasn't yet)
- Drop `CLAUDE.md` from this handoff into the repo root
- Open Claude Code in the project: `cd wedding-ai && claude`
- First prompt: "Read CLAUDE.md and confirm understanding. List the 5 plugins we should install per the handoff."
- Install the 5 Claude Code plugins: Supabase, Stripe, Twilio, GitHub, Vercel (commands in `05_QUICKSTART.md` Step 2)

**Afternoon (3 hrs)**
- Run `05_QUICKSTART.md` Step 4 — scaffold the Next.js 15 app per the structure in CLAUDE.md
- Initialize git, push to GitHub
- Connect repo to Vercel; get a deploy URL working
- Set up `.env.local` and `.env.local.example` with every variable

**Output by EOD:** Empty Next.js scaffold deployed at `your-app.vercel.app`. Git history clean.

## Day 3 (Wednesday) — Database and schema

**Morning (3 hrs)**
- Create the Supabase project (Pacific region preferred)
- Implement the Drizzle schema from `03_TECHNICAL_ARCHITECTURE.md` — all 8 tables
- Push first migration to Supabase
- Verify tables exist in Supabase dashboard
- Set up RLS policies — even tho v0 has no real users yet, get the pattern right early

**Afternoon (3 hrs)**
- Seed the `vendor` table with 30 Whistler venues. Use the list in `03_TECHNICAL_ARCHITECTURE.md` plus EventEctive scraping if needed.
- Build the auth flow: phone OTP via Supabase Auth + Twilio
- Build `/api/signup/route.ts` per `05_QUICKSTART.md` Step 9

**Output by EOD:** Schema live. 30 seeded vendors. Couples can sign up via phone and get a row created.

## Day 4 (Thursday) — Landing page and SMS round-trip

**Morning (3 hrs)**
- Build the marketing landing page per `05_QUICKSTART.md` Step 8
- Mobile-first responsive
- Phone capture form that POSTs to `/api/signup`
- Use the design principles from `02_PRODUCT_VISION.md` (warm, clean, peach accent on CTAs)

**Afternoon (3 hrs)**
- Buy Twilio Canadian number (~$1/month)
- Build `/api/sms/inbound/route.ts` for inbound Twilio webhook
- Build outbound first-message logic in `/api/signup/route.ts` — when a couple is created, agent texts them: "Hi! I'm Ellie — your wedding planner. To get started, tell me your name and your partner's name."
- Verify Twilio webhook signature on every inbound
- Test end-to-end: visit deployed URL on your phone, enter your number, receive SMS, reply

**Output by EOD:** Full SMS round-trip works on the deployed Vercel URL.

## Day 5 (Friday) — Polish and the first state-machine bit

**Morning (3 hrs)**
- Build intake state machine v0: hard-code the 10 intake questions from `02_PRODUCT_VISION.md`. State stored in `couple.intake_data`.
- Each inbound SMS → look up couple → determine next question → send.
- After all 10 questions answered, set `couple.intake_complete = true` and send confirmation: "All set. I'm going to start sourcing venues for you. I'll have proposals to share in 48 hours."

**Afternoon (2 hrs)**
- Wire up Sentry for error tracking
- Wire up PostHog for funnel tracking (landing → phone capture → intake start → intake complete)
- Build the basic `/admin` dashboard (password-protected) so Bradley can see active couples and their intake state

**End of week sync (1 hr)** with Bradley:
- Demo the full flow: marketing site → phone capture → SMS conversation → completed intake → row in admin dashboard
- Plan week 2 (Phase 2 of `04_BUILD_ROADMAP.md` — vendor outreach engine)
- Open Inngest account if not already done

**Output by EOD Friday:** A real couple can sign up, complete intake, and be ready for vendor outreach in week 2.

## Week 2 preview (so you know what's coming)

- Build the Inngest workflow for vendor sourcing (Loop 2 in `03_TECHNICAL_ARCHITECTURE.md`)
- Build the email outreach flow (Loop 3): Resend + IATA-line email template
- Build the Postmark inbound webhook for parsing vendor replies (Loop 4)
- Build the Proposal Board UI

By end of week 2: a real couple finishes intake, agent emails 5–10 Whistler venues, vendor replies come back, parsed proposals appear in the Proposal Board.

By end of week 4: end-to-end booking with e-sign and deposit.

By end of week 8: first real wedding booked through the platform.

## Things to keep in mind during week 1

**Don't build anything not in the v0 list.** No photographer category. No registry. No multi-stakeholder UI. We will get to those — not now.

**Push back if Bradley scope-creeps.** He's a non-technical founder. He'll have great ideas. Your job is to track scope. Use ROADMAP.md as the contract.

**Talk to Bradley about IATA status.** This is the slowest-moving critical path. He should have filed in week 1. The outreach email template's IATA line is on hold until accreditation lands.

**The agent's tone matters.** Words like "lock in," "I'll handle it," "back to you by [time]" are right. Words like "magical," "your dream day," "blissful" are forbidden. Be diligent in code reviews — sloppy copy ships easily.

**Friday demo discipline.** Every Friday, show progress. Even if it's small. This is the cadence that keeps Bradley confident and you accountable.

## Pitfalls to expect

- **Twilio webhook misconfigured** — make sure URL has https, no trailing slash, set in the right place in Twilio config
- **Supabase migration vs runtime connection** — use the direct connection string for migrations, the pooler for runtime queries
- **Vercel build failing on env vars** — every variable in `.env.local` must also be in Vercel's env settings
- **Phone format errors** — Twilio is strict about E.164 (`+16041234567`). Normalize before saving to DB
- **iMessage Business confusion** — you cannot get this approved in week 1. Use SMS/MMS for v0; apply for iMessage Business in v1

## Cadence going forward

- **Monday standup** (30 min): plan the week
- **Tues–Thurs**: heads-down build
- **Friday demo** (30 min): show what shipped + plan next week
- **Daily async** (Loom or Slack): unblockers + status
- **No two-week sprints in v0** — too slow. Weekly is the right rhythm.

## Permanent ground rules

1. Every PR has a description with what changed and why
2. Code style: ESLint + Prettier set up day 2; CI enforces
3. Never commit secrets
4. Migrations are reviewed by both of you before push
5. RLS policies have unit tests
6. The agent's prompts are versioned in `apps/agent/prompts/` — never inlined in business logic
7. Tool definitions for Claude are typed and versioned
8. Twilio inbound webhook always verifies signature

Welcome to the project. Ping Bradley when you hit anything you can't unblock yourself. By Friday EOD, the SMS spine is live.
