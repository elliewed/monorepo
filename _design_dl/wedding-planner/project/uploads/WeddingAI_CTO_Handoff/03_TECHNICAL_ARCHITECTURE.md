# Technical Architecture

## The high-level shape

```
   ┌─────────────────────┐
   │   Couple's iPhone   │
   └──────────┬──────────┘
              │ SMS / iMessage / RCS
              ▼
   ┌─────────────────────┐         ┌──────────────────┐
   │      Twilio         │◄────────┤  Vercel (Next.js)│
   │  Conversational     │ webhook │  - Marketing site│
   │     Messaging       │────────►│  - Web app       │
   └─────────────────────┘         │  - API routes    │
                                   └──────────┬───────┘
                                              │
                       ┌──────────────────────┼─────────────────────┐
                       │                      │                     │
                       ▼                      ▼                     ▼
              ┌────────────────┐    ┌──────────────────┐  ┌──────────────────┐
              │    Supabase    │    │   Inngest        │  │  Anthropic API   │
              │  - Postgres    │    │   (background    │  │   (Claude)       │
              │  - Auth (phone)│    │    workflows)    │  │                  │
              │  - pgvector    │    │                  │  │                  │
              │  - Storage     │    │                  │  │                  │
              └────────────────┘    └────────┬─────────┘  └──────────────────┘
                                             │
                              ┌──────────────┼──────────────┐
                              ▼              ▼              ▼
                        ┌──────────┐  ┌──────────┐   ┌─────────────┐
                        │  Resend  │  │ Postmark │   │   Stripe    │
                        │ (outbound│  │ (inbound │   │   Connect   │
                        │  email)  │  │  email)  │   │  (payments) │
                        └──────────┘  └──────────┘   └─────────────┘
```

## The stack — what each piece does and why

| Layer | Choice | Why this not something else |
|---|---|---|
| Frontend framework | **Next.js 15 App Router + TypeScript** | LLMs (Claude, ChatGPT) know it best — fastest path with AI-pair-programming. Vercel deploys are instant. App Router for server components + actions. |
| UI library | **Tailwind + shadcn/ui** | Copy-paste components, mobile-responsive defaults, zero theme drift. Don't waste time on bespoke design system in v0. |
| Auth | **Supabase Auth (phone OTP)** | Phone is our identity. Passwordless. Supabase Auth gives us this for free. No need for Clerk. |
| Database | **Supabase Postgres + pgvector** | Hosted Postgres + auth + storage + vector search in one provider. pgvector for vendor embeddings (search "Whistler venue with floating pier" semantically). |
| ORM | **Drizzle** | Type-safe, AI-generates well, lighter than Prisma. Edge-runtime compatible. |
| Messaging | **Twilio Conversational Messaging** | One API for SMS, MMS, RCS, iMessage Business, WhatsApp. Pricing in Canada: ~$0.0075/msg. |
| Voice (deferred v2) | Bland.ai | Not in v0 — see Product Vision. When we add it, Bland is cheapest at ~$0.07/min. |
| LLM | **Anthropic Claude (Sonnet 4.5 / Opus 4)** | Best for tool use and long agent workflows. Streaming + caching cuts cost. |
| Outbound email | **Resend** | Best DX, reliable deliverability, supports React Email templates. |
| Inbound email | **Postmark** | Best inbound parser — converts vendor email replies into structured payloads via webhook. |
| Background workflows | **Inngest** | Durable execution for multi-day RFP cycles. Schedules, retries, fan-out built in. Native Vercel integration. |
| Payments | **Stripe Connect** | Commission splits (us + vendor), couple-side deposits, Apple Pay. |
| E-sign | **Dropbox Sign or DocuSign** | Industry-standard. Dropbox Sign is cheaper for v0; switch to DocuSign if vendors prefer. |
| Hosting | **Vercel** | One-click Next.js. Preview URLs per PR. Edge functions where needed. |
| Errors | **Sentry** | Standard. Wire alerts to Slack/Discord. |
| Analytics | **PostHog** | Free tier covers us pre-launch. Session replay + funnels in one. |

## Data model

Detailed Drizzle schema. All tables include `id uuid primary key`, `created_at timestamptz default now()`, `updated_at timestamptz default now()`. RLS enabled, policies enforce couple-level access.

```typescript
// couple — the central entity
couple {
  id              uuid pk
  phone           text unique not null    // E.164 format, e.g. "+16041234567"
  email           text                    // optional, captured during intake
  partner_a_name  text                    // captured during intake
  partner_b_name  text
  wedding_date    date                    // null until intake completes
  guest_count     int
  total_budget    int                     // in cents
  destination     text                    // 'whistler' | 'tofino' | etc.
  vibe            text[]                  // 3 words from intake
  cultural_notes  text
  multi_stakeholder boolean default false // are parents involved
  intake_complete boolean default false
  intake_data     jsonb                   // raw answers from intake
  status          text default 'pending_intake'
                                          // pending_intake | sourcing | reviewing | booked | post_wedding
  created_at      timestamptz
  updated_at      timestamptz
}

// vendor — vendor catalog (manually populated for v0, scaled later)
vendor {
  id              uuid pk
  name            text not null
  category        text not null           // 'venue' | 'catering' | 'room_block' | etc.
  city            text not null
  email           text
  phone           text
  contact_name    text
  capacity_min    int
  capacity_max    int
  starting_price  int                     // in cents, base rate
  iata_eligible   boolean default false   // does vendor pay IATA commissions
  our_agreement   text                    // 'none' | 'verbal' | 'signed_loi' | 'preferred' 
  commission_rate decimal(4,2)            // e.g. 8.00 for 8%
  embedding       vector(1536)            // pgvector for semantic search
  metadata        jsonb                   // unique features: 'floating pier', 'rooftop', etc
  created_at      timestamptz
  updated_at      timestamptz
}

// rfp — outbound request to a vendor
rfp {
  id              uuid pk
  couple_id       uuid fk → couple
  vendor_id       uuid fk → vendor
  sent_at         timestamptz
  channel         text                    // 'email' | 'voice' | 'manual'
  status          text default 'sent'     // sent | acknowledged | proposal_received | no_response | rejected
  follow_up_count int default 0
  last_follow_up_at timestamptz
  email_thread_id text                    // Postmark message ID for threading
  created_at      timestamptz
  updated_at      timestamptz
}

// proposal — parsed vendor response
proposal {
  id              uuid pk
  rfp_id          uuid fk → rfp
  total_amount    int                     // in cents, all-in after taxes/fees
  available_date  date
  capacity        int
  line_items      jsonb                   // [{label, amount, notes}]
  raw_pdf_url     text                    // stored in Supabase Storage
  raw_email_body  text
  parsed_at       timestamptz
  parser_version  text                    // for reproducibility
  fit_score       int                     // 0-100, agent's match score
  fit_reasoning   text                    // sourced reasoning for the score
  status          text default 'received' // received | negotiating | accepted | rejected
  created_at      timestamptz
  updated_at      timestamptz
}

// booking — finalized booked vendor
booking {
  id                uuid pk
  couple_id         uuid fk → couple
  vendor_id         uuid fk → vendor
  proposal_id       uuid fk → proposal
  total_amount      int                     // final agreed amount
  deposit_amount    int
  deposit_paid_at   timestamptz
  deposit_charge_id text                    // Stripe charge ID
  contract_url      text                    // signed contract from DocuSign/Dropbox Sign
  contract_signed_at timestamptz
  commission_rate   decimal(4,2)            // what we earn
  commission_amount int                     // calculated, for our books
  commission_status text default 'pending'  // pending | invoiced | paid
  event_date        date
  setup_time        time                    // for day-of confirmation
  created_at        timestamptz
  updated_at        timestamptz
}

// imessage_thread — the agent ↔ couple message log
imessage_thread {
  id          uuid pk
  couple_id   uuid fk → couple
  direction   text not null            // 'inbound' | 'outbound'
  channel     text                     // 'sms' | 'rcs' | 'imessage'
  body        text not null
  media_urls  text[]                   // for MMS attachments
  twilio_sid  text                     // Twilio message SID for traceability
  metadata    jsonb                    // delivery status, errors, etc.
  sent_at     timestamptz
  created_at  timestamptz
}

// task — agent's queue of next actions per couple
task {
  id            uuid pk
  couple_id     uuid fk → couple
  type          text not null          // 'send_rfp' | 'follow_up' | 'parse_proposal' | 'send_digest' | etc
  payload       jsonb
  scheduled_for timestamptz
  status        text default 'pending' // pending | in_progress | completed | failed
  inngest_id    text                   // link to Inngest run
  attempts      int default 0
  last_error    text
  created_at    timestamptz
  updated_at    timestamptz
}

// vendor_call_log — for v2 voice; track all human + AI vendor calls in v0
vendor_call_log {
  id            uuid pk
  vendor_id     uuid fk → vendor
  couple_id     uuid fk → couple (nullable)
  rfp_id        uuid fk → rfp (nullable)
  caller        text                   // 'founder' (v0) | 'agent_v2' (later)
  call_at       timestamptz
  duration_sec  int
  recording_url text
  transcript    text
  outcome       text                   // 'reached' | 'voicemail' | 'no_answer' | 'wrong_number'
  notes         text                   // founder-entered notes in v0
  created_at    timestamptz
}
```

### RLS policies (Supabase Row-Level Security)

Every table with `couple_id` enforces: authenticated user's `auth.uid()` must match a `couple_user` link (a join table mapping Supabase Auth users to couple records). This handles the case where one couple has two users (both partners) and eventually three+ (parents, MOH).

```typescript
couple_user {
  id          uuid pk
  couple_id   uuid fk → couple
  user_id     uuid fk → auth.users
  role        text                  // 'primary' | 'partner' | 'parent' | 'planner' | 'moh'
  permissions jsonb                 // { view_budget: true, view_contracts: false, ... }
  created_at  timestamptz
}
```

## The six agent loops

The agent system is really six discrete workflows orchestrated by Inngest. Each is independently testable.

### Loop 1: Intake conversation
**Trigger:** Couple sends first inbound SMS.
**Flow:** Twilio webhook → `imessage_thread` insert → Inngest job loads couple's intake state → Claude generates next question based on prior answers (10 questions total) → Send via Twilio → Wait for next inbound → Repeat → Mark `intake_complete = true` when all answered.
**Reasoning:** State machine, not free-form chat. Each question has a clear "answer received" condition. Resilient to couples taking 3 days to reply between questions.

### Loop 2: Vendor sourcing
**Trigger:** `intake_complete` becomes true.
**Flow:** Inngest job → Claude reads `couple.intake_data` → semantic search over `vendor` table (pgvector) for top 10 matches in their destination + budget + capacity → returns ranked list.
**Output:** 5–10 `rfp` rows created with `status = 'pending_send'`.

### Loop 3: Email outreach + follow-up
**Trigger:** New `rfp` rows.
**Flow:** For each: Claude generates personalized email (with IATA line) → Resend sends → `rfp.sent_at` set → schedule follow-up at +48 hours.
**Follow-up logic:** If `proposal` not received in 48h, generate second email (gentle bump). If still no response at +96h, create a `task` for Bradley with vendor's phone number — *founder makes the call manually in v0*. After 3 failed contacts, mark `rfp.status = 'no_response'`.

### Loop 4: Inbound proposal parsing
**Trigger:** Postmark webhook receives vendor email reply.
**Flow:** Webhook → identify which `rfp` via threading (Message-ID header) → Claude parses email body + any PDF attachments → structured `proposal` record created → couple notified via daily digest (not immediate — batch).

**Edge case:** Vendor replies with questions ("how many guests?") instead of a proposal. Loop 4 detects this and routes to a sub-flow: Claude generates a reply, sends via Resend, increments a counter. If 3 back-and-forths fail to produce a proposal, escalate to Bradley.

### Loop 5: Daily digest
**Trigger:** Inngest cron at couple's local 9am.
**Flow:** Query all activity since last digest (new proposals received, vendor replies, deadlines approaching, payments due) → Claude summarizes in 1–2 SMS-friendly messages → Send via Twilio.

**Smart batching:** if nothing material happened, skip. Don't text just to text.

### Loop 6: Approval & booking
**Trigger:** Couple reacts 👍 or replies "approve" to an approval prompt.
**Flow:**
1. Lock proposal: update `proposal.status = 'accepted'`, mark other proposals from that RFP as 'rejected'.
2. Final negotiation pass: Claude emails chosen vendor with competitive-pressure ask ("we have offer at $X, can you match?"). Wait 24h for response.
3. Generate contract (DocuSign or Dropbox Sign templated PDF with couple + vendor + price + dates pre-filled).
4. Send contract for couple's e-sign.
5. On signature webhook: charge Stripe deposit.
6. On successful charge: create `booking` row, link signed contract, send confirmation SMS.

## Claude tool definitions

The agent uses these tools (Anthropic tool use schemas). Each tool is a TypeScript function the agent can invoke via structured output.

```typescript
// 6 agent tools — keep this list minimal
const tools = [
  {
    name: 'send_sms',
    description: 'Send an SMS/iMessage to a couple via Twilio.',
    input_schema: { couple_id, body, media_urls? }
  },
  {
    name: 'send_email_to_vendor',
    description: 'Send an outreach email to a vendor via Resend with the IATA-certified pitch.',
    input_schema: { vendor_id, couple_id, subject, body, in_reply_to? }
  },
  {
    name: 'search_vendors',
    description: 'Semantic + filter search over the vendor catalog.',
    input_schema: { query, category?, city?, capacity_min?, capacity_max?, max_results }
  },
  {
    name: 'create_task',
    description: 'Schedule a future task for the agent or for the founder (Bradley) to handle manually.',
    input_schema: { type, payload, scheduled_for, assigned_to: 'agent' | 'founder' }
  },
  {
    name: 'update_couple',
    description: 'Patch the couple record (intake data, status, etc).',
    input_schema: { couple_id, patch }
  },
  {
    name: 'get_couple_state',
    description: 'Load the full couple context — intake data, recent messages, active RFPs, proposals.',
    input_schema: { couple_id }
  }
]
```

Tools are intentionally minimal. The agent should not be calling arbitrary code; it should be filling structured inputs that the deterministic application layer handles.

## Webhook security

All inbound webhooks verify signatures before processing:

- **Twilio:** `X-Twilio-Signature` header verified against the request URL + body using `TWILIO_AUTH_TOKEN`. Reject if mismatched.
- **Postmark:** Server-token authentication on the inbound webhook endpoint. Optional IP allowlist for additional safety.
- **Stripe:** `Stripe-Signature` verified via `STRIPE_WEBHOOK_SECRET`.
- **DocuSign / Dropbox Sign:** HMAC signature verification.

## Background workflow patterns (Inngest)

Each agent loop is an Inngest function. Key patterns:

- **Durable execution:** if Vercel crashes mid-RFP-send, Inngest resumes at the failed step.
- **Fan-out:** `vendor_sourcing.completed` event triggers parallel `send_rfp` jobs for each of 10 vendors.
- **Sleep:** `await step.sleep('48-hour-follow-up', '48 hours')` — Inngest handles this cleanly.
- **Idempotency:** every step has a key so re-runs don't double-send.

## Auth flow (phone OTP)

1. Couple enters phone on landing page → POST `/api/signup` with `{ phone }`
2. Server uses Supabase Auth `signInWithOtp` → Supabase sends a 6-digit code via Twilio
3. Couple types code → POST `/api/auth/verify` → Supabase issues session → cookie set
4. Subsequent web app requests authenticate via the cookie
5. SMS messages don't require web auth — Twilio inbound webhook trusts the phone number → looks up `couple` by phone

## Deployment

- **Production:** Vercel main branch → `https://[brand].com`
- **Preview:** Every PR gets a `https://[brand]-pr-N.vercel.app` preview
- **Database migrations:** Drizzle Kit. Run on local dev → push migration → deploy. **Never** run migrations from Vercel — too risky. Manual approval required.
- **Secrets:** All env vars in Vercel for production. Local `.env.local` (gitignored) for dev. Never commit secrets.

## Testing strategy

- **Unit tests:** Vitest. All pure functions (intake state machine, email templates, fit-score math) get unit tests.
- **Integration tests:** Vitest + Supabase local. Test full Inngest flow end-to-end with mocked Twilio/Resend.
- **E2E:** Playwright on Vercel preview URLs. Smoke test: signup → SMS round-trip → proposal board.
- **Manual test:** Bradley runs himself as a fake couple weekly.

## Monitoring

- **Sentry:** error tracking, alerts to Slack on any production exception
- **PostHog:** funnel metrics — landing → phone capture → intake start → intake complete → proposal viewed → booking
- **Inngest dashboard:** per-workflow run history, failure rates
- **Supabase observability:** query performance, RLS rejection counts
- **Custom dashboard at `/admin`:** active couples, RFPs sent today, proposals received, bookings this week. Password-protected for Bradley.

## Critical perf assumptions

- Twilio SMS round-trip: <30s p99 from couple-send to agent-reply landing on phone
- Email RFP send: <5s after `intake_complete` trigger
- Proposal Board first paint: <1s on 4G
- Inbound proposal parsing: <60s from email arrival to `proposal` row in DB

If we miss these, fix before scaling.

## Cost model (rough, pre-revenue)

Per-month while pre-launch (1–10 couples in pipeline):
- Twilio: $5–20 (number rental + handful of messages)
- Vercel: $0 (Hobby tier)
- Supabase: $0 (Free tier)
- Resend: $0 (free 3K emails/mo)
- Postmark: $0 (free 100 inbound/mo)
- Inngest: $0 (Hobby tier)
- Anthropic API: $30–100 (depending on couple volume)
- Sentry: $0 (Hobby)
- PostHog: $0 (free)
- **Total: ~$50–150/mo**

At 100 active couples:
- Twilio: ~$200/mo
- Anthropic: ~$500/mo
- Supabase Pro: $25/mo
- Resend: $20/mo
- Inngest: $50/mo
- **Total: ~$800–1,000/mo**

These are operational costs only. Customer acquisition costs and human ops (Bradley's time, eventual contractor labor) are separate.

## What's deliberately NOT in v0 architecture

- **Native mobile apps** — web responsive only in v0. iOS app in v1. Android app in v1.5.
- **Apple Business Chat** — requires Apple approval (4–8 weeks). Apply during v1.
- **App Intents / Live Activities / Apple Wallet** — v2.
- **Voice (Bland.ai)** — v2 (see Product Vision for rationale).
- **WhatsApp Business** — eventually needed for international destination outreach (Mexico, Caribbean). v2.
- **Multi-language** — English only in v0. Spanish for Mexican vendors in v2.
- **AI photo analysis / aesthetic match** — v2 when we add photographer / florist.
