# Wedding AI Agent — Project Memory

> This is the persistent project context for Claude Code. Read this at the start of every new session.

## What we're building

An autonomous AI agent that books destination weddings end-to-end on behalf of couples. The agent lives in iMessage / SMS as the primary surface and uses a web app for visual moments. Inspired by Nowadays (corporate events), applied to weddings.

Working name for the in-product persona: **Ellie**. (Final brand name TBD — see Open Questions.)

## Founder & origin

- Bradley, Vancouver, BC
- Not from the wedding industry; doing customer research now
- Targeting US/Canadian destination weddings starting with the Whistler corridor

## The thesis in one paragraph

Every existing wedding tech product (The Knot, Zola, Joy, Pearl Planner, Nupt.AI, TheWeddingPlanner.ai, etc.) sells couples *information*: directories, recommendations, checklists, budget dashboards. Nowadays sells corporate event planners *outcomes*: their AI calls venues, runs RFPs, negotiates, and books. We are building the outcomes product for weddings. The Knot and Pearl Planner cannot copy this without destroying their vendor-ad cash cow, which gives us a durable wedge.

## The wedge

US/Canadian destination weddings, starting Whistler-only. Couples can't physically visit their vendors, so the agent's value is *obvious* in a way it isn't for home-metro weddings. Cluster has 180+ venues and is drivable from Vancouver.

## Business model

5–10% commission on vendor spend, captured via IATA travel-agency accreditation (same model as Nowadays). Couples pay nothing or a small flat fee. The Knot/Pearl can't copy this because it cannibalizes their ad inventory.

## v0 scope (months 0–4 of build)

Ship these and only these. Everything else is v1+.

1. Marketing site + 60-second SMS signup
2. Vision intake conversation in iMessage (15 questions, 10 min)
3. Budget & destination estimator (Whistler only, v0)
4. AI email outreach to 5–10 Whistler venues per couple (IATA line in the email)
5. AI phone follow-ups when emails don't get a reply within 48hrs (Bland.ai)
6. Proposal Board — web app, mobile-responsive, side-by-side comparison
7. Approval + e-sign + Stripe deposit flow
8. Daily iMessage update from the agent

That's it for v0. Do not build photographer/florist/music/seating-chart/registry. Those are v2.

## v1 scope (months 4–8)

After 20 booked weddings:
- Hotel room block sourcing
- Catering RFP layer
- Smart budget tracker with region benchmarks
- Wedding website builder (custom URL)
- Guest list + QR-code RSVPs
- iOS app beta

## v2 scope (months 8–14)

After 100 weddings:
- Photographer + florist + DJ as vendor categories (aesthetic match)
- Family workspace with permissioned access
- Seating chart designer
- Day-of orchestration mode
- iMessage Business approval + iOS App Intents / Live Activities
- Tofino + Okanagan expansion

## Tech stack

- **Frontend**: Next.js 15 (App Router), TypeScript, Tailwind, shadcn/ui
- **Auth**: Supabase Auth (phone-OTP)
- **Database**: Supabase Postgres + pgvector for vendor embeddings
- **ORM**: Drizzle
- **Messaging**: Twilio Conversational Messaging (SMS, MMS, RCS, iMessage Business, WhatsApp through one API)
- **Voice**: Bland.ai (outbound calls to vendors); Retell as fallback
- **LLM**: Claude API (Anthropic). Tool use for agent workflows.
- **Email outbound**: Resend
- **Email inbound**: Postmark webhooks → parse vendor replies into structured proposals
- **Background jobs**: Inngest (durable workflows for the multi-day RFP cycle)
- **Payments**: Stripe Connect (commission split + deposit flows + Apple Pay)
- **E-sign**: DocuSign or Dropbox Sign
- **Hosting**: Vercel
- **Error tracking**: Sentry
- **Product analytics**: PostHog

## Repo structure

```
wedding-ai/
├── CLAUDE.md                          # This file
├── README.md
├── apps/
│   ├── web/                            # Next.js app (marketing site + couple web app)
│   │   ├── app/
│   │   │   ├── (marketing)/            # Public marketing routes
│   │   │   ├── (app)/                  # Authenticated couple-facing app
│   │   │   │   ├── proposals/          # Proposal Board
│   │   │   │   ├── budget/             # Budget tracker
│   │   │   │   ├── timeline/           # Day-of timeline (v2)
│   │   │   │   └── settings/
│   │   │   └── api/                    # Webhooks (Twilio, Postmark, Stripe, Bland)
│   │   └── components/
│   └── agent/                          # The actual agent system
│       ├── workflows/                  # Inngest functions
│       │   ├── vendor-outreach.ts      # Email + voice RFP flow
│       │   ├── proposal-parsing.ts     # Postmark webhook → structured proposal
│       │   ├── negotiation.ts          # Competitive-pressure cycle
│       │   └── daily-digest.ts         # iMessage daily summary
│       ├── tools/                      # Claude tool definitions
│       │   ├── send-email.ts
│       │   ├── make-call.ts
│       │   ├── update-budget.ts
│       │   └── send-imessage.ts
│       └── prompts/                    # System prompts for each agent role
│           ├── intake.ts
│           ├── outreach-email.ts
│           ├── follow-up-call.ts
│           └── proposal-summary.ts
├── packages/
│   ├── db/                             # Drizzle schema + queries
│   ├── ui/                             # Shared shadcn/ui components
│   └── types/                          # Shared TypeScript types
└── infra/
    └── supabase/                       # Migrations, RLS policies
```

## Data model — initial entities

- `couple` — phone, names, wedding date, location, budget, vision-intake answers
- `vendor` — name, category, city, contact email/phone, IATA-eligible flag, our agreement status
- `rfp` — outbound request: couple, vendor, sent_at, channel (email/phone), status
- `proposal` — vendor's response: parsed amount, dates, terms, line items, source_pdf
- `booking` — locked proposal: signed_contract_url, deposit_status, total_amount, commission_amount
- `imessage_thread` — couple's iMessage conversation history (for context to the agent)
- `task` — agent's queue of next actions per couple (e.g., "follow up with Tarryn in 48hrs")

## Core agent loops to build

In rough order of complexity:

1. **Outbound email RFP** — Couple completes intake → agent picks 5–10 Whistler venues from `vendor` table → composes personalized email with the Nowadays IATA line → sends via Resend → logs in `rfp` table.
2. **Inbound proposal parsing** — Postmark webhook receives vendor reply → Claude parses PDF/text into structured `proposal` record → triggers daily-digest update to couple.
3. **Follow-up voice call** — If `rfp.status = 'sent'` and >48hrs old and no proposal → Inngest job triggers Bland.ai call → call transcript saved → if availability gathered, proposal record created.
4. **Negotiation cycle** — When ≥3 proposals received, agent re-emails lowest 2 with competitive-pressure message ("we have an offer at $X — can you match?").
5. **Daily digest** — Inngest cron at 9am couple's local time → Claude summarizes RFP activity since yesterday → sends as iMessage via Twilio.
6. **Approval & booking** — Couple replies "yes" to approval prompt → agent triggers contract generation → DocuSign send → Stripe deposit charge → updates `booking` table.

## Design principles (locked)

1. **iMessage as front door, web as visual layer.** Most interactions stay in the thread. Web is for the visual moments (Proposal Board, contract review, budget dashboard).
2. **Cross-platform from day one.** SMS works for everyone. RCS for Android. iMessage Business for iOS (Apple approval comes in v1).
3. **Hybrid autonomy by category, biased toward "approve each booking" in v0.** Autopilot for commodity vendors only.
4. **Phone number = identity. Passwordless via SMS code.** No passwords.
5. **The agent has opinions, sourced.** "Tarryn agreed to 12% because I mentioned the Fairmont quote" — never editorial.
6. **Batched updates.** One daily digest, not 12 pings.

## Brand & voice (working)

- Agent persona name: **Ellie** (working — change in one place if updated)
- Tone: warm but efficient. Like a friend who happens to be a brilliant planner. Never "AI-bro." Never sales-y. Never bridal-magazine-flowery.
- Pronouns for the agent: she/her
- Forbidden words: "magical," "dream day," "blissful," "celebrate love"
- Words we like: "lock in," "let's get this done," "I'll handle it," "back to you by [time]"

## Open questions (not yet decided)

- Final brand name (working: TBD)
- Final agent name (working: Ellie — strong but not locked)
- Pricing tier structure: just commission, or commission + optional $99 "concierge" tier with human ops backup?
- Which destination to add first after Whistler — Tofino or Okanagan?
- Whether to bring on a wedding-industry advisor / co-founder
- IATA application: solo founder applying or wait for entity setup
- Funding plan: bootstrap → YC → seed, vs Canadian VC angle (Version One in Vancouver)

## What NOT to build

These look tempting but explicitly out of scope:

- Registry (Zola owns it; integrate, don't rebuild)
- Save-the-date / invitation templates (Minted/Paperless Post; integrate)
- Pinterest-style inspiration feed (Pinterest already exists)
- Games / activities (Nowadays-style; useless for weddings)
- Bridesmaid coordination apps (niche, distracts from core)
- A native iOS app in v0 (web responsive first; native in v1)

## Competitive landscape (TL;DR for the agent)

- **Direct competitors**: Nupt.AI ($150K seed, dashboard-shaped), TheWeddingPlanner.ai ($40/mo, ~2K couples, dashboard), planning.wedding ("agent we are building"), Pearl Planner (David's Bridal, "agentic" budgeting but no booking).
- **Distribution incumbents**: The Knot Worldwide owns The Knot + WeddingWire + Hitched (Canada uses WeddingWire Canada). 73% of wedding-AI citation share.
- **Opposite-side B2B**: AlphaVenue.AI (Ella) — autonomous AI for venues responding to inbound couple inquiries. Our future negotiating counterparty.
- **Playbook source**: Nowadays (YC S23, $2M seed). Same model exactly but for corporate events.

## Key wedge-validating data points

- US destination wedding market: $4.3B in 2025 → $6.8B by 2035 (4.7% CAGR)
- 25% of US couples now do destination weddings
- Vancouver BC weddings cost ~25% above Canadian national average (~$45–55K AOV)
- Whistler has 180+ venues, ~1,000+ weddings per year, 35–45% destination from outside BC
- Average US wedding: $35K, median $10–18K
- 10.5 vendors per wedding
- Standard wedding referral commissions: 5–20% (preferred-vendor positions: 30–40%)
- 36% of engaged couples currently using AI for planning (up from 20% in 2025)

## How to talk to me about this project

When you start a new Claude Code session, you can just say "let's continue on wedding-ai" and reference this file. Some specific prompts that should always work:

- "Build the next missing piece of the v0 scope" — refer to the v0 list above.
- "Show me where we are vs the v0 checklist" — keep a running TODO in the README.
- "Update the data model for [new entity]"
- "Write the system prompt for [agent loop name]"

When code touches the agent itself (workflows, prompts, tools), be explicit about which agent loop (1–6 above) is being modified.

## First five things to do in Claude Code

1. `npx create-next-app@latest wedding-ai --typescript --tailwind --app` — initialize the repo
2. Set up Supabase project, create initial schema for `couple`, `vendor`, `rfp`, `proposal`
3. Twilio account → buy a phone number → wire up Conversational Messaging webhook
4. Resend account → set up domain → first transactional email template
5. Build the marketing site + SMS signup flow (the funnel) before anything else. First 100 lines of code.

## Files we already have (in Cowork outputs folder)

- `Wedding_AI_Competitive_Analysis.xlsx` — 8-sheet competitive matrix
- `Wedding_AI_Competitive_Brief.docx` — written briefing on the thesis
- `Wedding_AI_Beating_Incumbents_Playbook.docx` — the 12-pattern playbook
- `Context_Handoff_To_LiveMusic_Chat.md` — earlier handoff doc

These are reference material. Don't move them into the code repo; keep them in a separate `docs/` folder if you want them tracked.
