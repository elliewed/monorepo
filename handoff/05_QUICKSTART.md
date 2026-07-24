# QUICKSTART — Get from empty folder to live app in 1 week

You have `CLAUDE.md` in your `wedding-ai` folder. This is the literal click-by-click sequence to get from that to a deployed Next.js app with a working marketing landing page and SMS-intake spine. Estimated total time: 8–12 hours across 2–3 sessions.

Each step has: what to do, the exact prompt to give Claude Code, and how to know it worked.

---

## Session 1 — Scaffold + accounts (~3 hours)

### Step 1 — Open Claude Code in your project
```bash
cd ~/path/to/wedding-ai
claude
```
**Success when:** Claude greets you, you see a `>` prompt. Type `read CLAUDE.md and summarize what we're building in 3 sentences` to confirm context is loaded.

---

### Step 2 — Install the five plugins
Run these inside Claude Code, one at a time. Wait for each to finish before running the next:

```
/plugin marketplace add anthropics/claude-plugins-official
/plugin install supabase@claude-plugins-official
/plugin install stripe@claude-plugins-official
/plugin install twilio@claude-plugins-official
/plugin install github-mcp-server@claude-plugins-official
/plugin install vercel@claude-plugins-official
```

**Success when:** type `what plugins are active?` and Claude lists all five.

---

### Step 3 — Create the accounts (do these in your browser while Claude Code waits)

Open new tabs and sign up:

1. **GitHub** — create new private repo called `wedding-ai`. Don't initialize with README; we'll push from local.
2. **Vercel** ([vercel.com](https://vercel.com)) — sign in with GitHub. Free Hobby tier.
3. **Supabase** ([supabase.com](https://supabase.com)) — create a project called `wedding-ai`. Pick a Pacific region (US West 1 or Vancouver if available). Save the project URL, anon key, and service role key.
4. **Anthropic Console** ([console.anthropic.com](https://console.anthropic.com)) — create an API key. Save it.
5. **Resend** ([resend.com](https://resend.com)) — sign up. Skip domain verification for now (you'll do it later).
6. **Twilio** ([twilio.com](https://twilio.com)) — sign up. Don't buy a phone number yet.
7. **Stripe** ([stripe.com](https://stripe.com)) — sign up. Stay in test mode for everything in this guide.

Open a text file and paste all the API keys + secrets in one place. You'll move them into `.env.local` in the next step.

---

### Step 4 — Scaffold the Next.js app

Copy-paste this exact prompt into Claude Code:

> "Read CLAUDE.md. Scaffold the Next.js 15 app per the repo structure outlined there. Specifically:
>
> 1. Run `npx create-next-app@latest . --typescript --tailwind --app --src-dir --import-alias '@/*'` (note the `.` to scaffold in the current directory — confirm with me before this if you're about to overwrite anything).
> 2. Set up the apps/web and apps/agent and packages/db folder structure as described in CLAUDE.md.
> 3. Install shadcn/ui: `npx shadcn@latest init` and `npx shadcn@latest add button input form label card dialog`.
> 4. Install Drizzle: `pnpm add drizzle-orm postgres` and `pnpm add -D drizzle-kit`.
> 5. Install Twilio, Stripe, Resend, Anthropic SDKs as listed in CLAUDE.md.
> 6. Create a `.env.local.example` file with every variable name we'll need (Supabase URL, anon key, service role, Anthropic key, Twilio SID + Auth + phone number, Resend key, Stripe test secret).
> 7. Create a `.env.local` (gitignored) where I'll paste actual values.
> 8. Create a barebones `app/page.tsx` that just says 'wedding-ai coming soon' so the build works.
> 9. Initialize git, make first commit with message 'initial scaffold', push to my GitHub repo `wedding-ai` (it's already created and empty).
> 10. Show me the final folder tree.
>
> Don't write any product code yet — just the scaffold."

**Success when:**
- You can see the folder tree matches CLAUDE.md structure
- `pnpm dev` (or `npm run dev`) runs locally and shows "coming soon" at `localhost:3000`
- The repo is pushed to GitHub

---

### Step 5 — Paste API keys into `.env.local`

Open `.env.local` and fill in every value you got from Step 3. Don't commit this file.

Then in Claude Code:
> "Verify all env vars are set correctly. Don't print the actual secrets, just confirm each variable has a non-empty value."

**Success when:** Claude confirms all env vars are present.

---

### Step 6 — Deploy to Vercel

In your browser, go to Vercel → Add New Project → Import the `wedding-ai` GitHub repo. Vercel auto-detects Next.js. Before deploying:

- Add all the same env vars from `.env.local` to Vercel's Environment Variables section (paste them in, mark them for Production + Preview)
- Click Deploy

**Success when:** `[your-vercel-url].vercel.app` shows "wedding-ai coming soon."

---

## Session 2 — Database + landing page (~3 hours)

### Step 7 — Push the Drizzle schema to Supabase

In Claude Code:
> "Write the Drizzle schema in `packages/db/schema.ts` for the tables defined in CLAUDE.md: `couple`, `vendor`, `rfp`, `proposal`, `booking`, `imessage_thread`. Use UUID primary keys, timestamps with timezone, and the column types from the CLAUDE.md data model.
>
> Then set up `drizzle.config.ts` pointing at Supabase via the `SUPABASE_DB_URL` env var (use the Postgres connection string from Supabase's Database settings, not the anon key).
>
> Generate the migration: `pnpm drizzle-kit generate`.
> Push it: `pnpm drizzle-kit push`.
>
> Then verify the tables exist by querying Supabase via the supabase plugin: list all tables in the public schema."

**Success when:** Claude shows the 6 tables exist in Supabase. You can also see them in the Supabase dashboard under Table Editor.

---

### Step 8 — Build the landing page

In Claude Code:
> "Build the landing page at `app/page.tsx`. It should have these sections, top to bottom, mobile-first responsive:
>
> 1. Sticky nav: 'Ellie' on the left, 'Beta — Whistler weddings' badge on the right.
> 2. Hero: headline 'Your destination wedding planner. In your iMessage.' Subheading: 'Ellie handles the venue calls, the contracts, the room blocks, the back-and-forth — so you can focus on actually getting married.' One CTA: 'Start with a text — enter your phone'. Underneath: a phone number input + 'Get started' button.
> 3. Three-feature row: (a) 'She calls the venues' with a phone icon, (b) 'She negotiates the rates' with a sparkles icon, (c) 'You approve from your couch' with a checkmark icon. Use Tabler icons via lucide-react.
> 4. A 'How it works' section with 3 numbered steps: (1) Tell Ellie about your wedding via text, (2) She emails and calls vendors on your behalf, (3) You compare proposals and approve in one tap.
> 5. Testimonial placeholder section (leave as 'Coming soon — our first couples are getting married this summer').
> 6. Final CTA: same phone number capture.
> 7. Minimal footer: 'Ellie · Vancouver, BC · hello@yourdomain'.
>
> Visual style: clean and warm. Use Tailwind. Slate-50 background, slate-900 text, one accent color (use a warm peach `#F5C4B3` for the CTAs). Inter or system font. Generous whitespace.
>
> Form behavior: on submit, POST to `/api/signup` (you'll build the route next). Show a loading state, then success message: 'Got it. Ellie will text you in the next 60 seconds.'
>
> Build it. Show me the result."

**Success when:** You load `localhost:3000` and the landing page renders. Submit the form and see the loading state.

---

### Step 9 — Build the signup API route

In Claude Code:
> "Build `/app/api/signup/route.ts`. It should:
>
> 1. Accept a POST with `{ phone: string }` in the body.
> 2. Validate the phone is a valid E.164 format (or convert from common North American formats).
> 3. Check if a `couple` already exists with that phone. If yes, return 200 with `{ status: 'returning' }`. If no, create a new `couple` row with just `phone`, `created_at`, and `status: 'pending_intake'`.
> 4. Don't send an SMS yet — we'll wire that up in the next step. Just return 200.
> 5. Add basic error handling.
>
> Write a tiny test with `vitest` or just a curl command I can run to verify."

**Success when:** Submitting the form on the landing page creates a new row in the `couple` table in Supabase.

---

## Session 3 — Twilio + first text reply (~2 hours)

### Step 10 — Buy a Twilio phone number

In your Twilio console: Phone Numbers → Buy a number. Filter by country (Canada), capability (SMS + MMS). Pick a Vancouver area code (604, 778, 236). ~$1/month USD. Buy it.

Copy the phone number into `.env.local` as `TWILIO_PHONE_NUMBER`. Update Vercel's env vars too.

In Twilio's number settings, scroll to "Messaging" → "A message comes in" → set Webhook to `https://[your-vercel-url].vercel.app/api/sms/inbound` and method POST. Save.

---

### Step 11 — Wire up the SMS flow

In Claude Code:
> "Build two pieces:
>
> 1. **Outbound first message.** In `/app/api/signup/route.ts`, after creating the `couple` row, send an SMS via Twilio to the new couple's phone. Message text: 'Hi! I'm Ellie — your wedding planner. To get started, tell me your name and your partner's name.'
>
> 2. **Inbound webhook.** Build `/app/api/sms/inbound/route.ts` that handles Twilio's incoming-message webhook. Parse the `From` and `Body` params. Find the matching `couple` row by phone number. Save the incoming message to `imessage_thread` with direction='inbound'. For now, just reply with a hardcoded acknowledgment ('Got it. I'll be right back.') via Twilio's TwiML response.
>
> Use the Twilio Node SDK. Make sure both routes verify the Twilio request signature for security.
>
> Show me the code and walk me through testing it locally with ngrok or via the deployed Vercel URL."

**Success when:**
- You submit your own phone number on the deployed landing page
- Within 30 seconds you get a text from your Twilio number
- You reply to it
- A new row appears in the `imessage_thread` table

---

### Step 12 — Verify the full loop

Do this end-to-end on the deployed Vercel URL (not localhost):

1. Open your phone, browse to `[your-vercel-url].vercel.app`
2. Enter your real phone number in the form
3. Confirm you get an SMS within 60 seconds
4. Reply to the SMS
5. Check Supabase: there should be one `couple` row and at least two `imessage_thread` rows (one outbound, one inbound)

**If this works: you have shipped the spine of the product. Everything else is layering on top.**

---

## What's deliberately NOT in this quickstart

These are next-week stuff, after the spine works:

- The 10-question intake conversation (you have the questions in CLAUDE.md; you'll build the state machine after the spine works)
- The vendor outreach engine
- The Proposal Board UI
- IATA application (file this on day 1 separately — it's parallel, not in the build sequence)
- Customer interviews (parallel)
- Driving to Whistler (parallel)

When you finish Step 12, come back to me and we'll start Phase 2 of the ROADMAP.md — the intake state machine and vendor outreach.

---

## When you get stuck

If any step takes more than 2x the estimated time, paste the error or the Claude Code output here and I'll debug. Common pitfalls:

- **Twilio webhooks not firing:** check the webhook URL has https://, no trailing slash, and is set in Twilio's number config (not the messaging-service config).
- **Supabase connection refused:** check you're using the **direct connection string** (not pooler) for migrations, and the pooler for runtime queries.
- **Vercel build failing on env vars:** make sure every variable in `.env.local` is also in Vercel's env settings, and that the names match exactly.
- **Phone number format errors:** Twilio is strict about E.164 (`+16041234567`, not `(604) 123-4567`). Convert in the API route before saving.

Good luck. Ship Step 12 by Friday.
