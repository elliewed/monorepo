# Deployment TODO

_Rewritten 2026-08-14 to say what is needed **now**. Prior revisions accumulated months of archaeology; the resolved incidents are compressed into §8 and the rest is gone. Re-audited against the working tree this pass; **live Fly/Supabase state was NOT re-read this session** — the last live audit was 2026-08-02 (secrets + releases) and rows depending on it are marked ⚠️._

_Sibling docs: [LEGAL-TODO.md](LEGAL-TODO.md) (what blocks the first vendor email), [PRICING.md](PRICING.md) (billing source of truth). Runbooks: [backend/DEPLOY.md](backend/DEPLOY.md) (Fly), [web/DEPLOY.md](web/DEPLOY.md) (Vercel)._

---

## 0. ⛔ The deploy is hard-blocked — and it's not a code problem

**The next `flyctl deploy` will not boot.** `assert_production_safety()` now refuses to start under `APP_ENV=production` when the CASL sender identity is unset ([backend/core/safety.py:162](backend/core/safety.py#L162)), and **none of the three vars exist on Fly**:

```
ELLIE_LEGAL_NAME        # the name you carry on business under
ELLIE_MAILING_ADDRESS   # a physical mailing address, one line
ELLIE_CONTACT           # phone / email / URL, valid 60+ days
```

There are no defaults, deliberately — [backend/core/sender_identity.py:25](backend/core/sender_identity.py#L25) explains why a plausible-looking wrong legal address is worse than a refused send. This is not something engineering can clear: it needs the incorporate-or-sole-prop decision and a mailing address (**LEGAL-TODO §3.1**, ~1 week).

**Consequences, in order of what bites first:**

1. The **running v20 image is fine** — it predates the guard. Nothing is broken today.
2. The moment you deploy the current tree with those vars unset, the machine crash-loops on boot. Fly will roll back, but you'll spend the window debugging a failure that is fully explained above.
3. Even with the vars set, **`EMAIL_OVERRIDE_TO` is still deployed**, so no vendor receives mail until you unset it (§9).

**Do not schedule a deploy window until §0 is answered.** Everything below assumes it has been.

---

## 1. Verified state

| Piece | State |
|---|---|
| **Repos** | ✅ **Cleanest they've been.** Parent meta-repo on `main`, in sync with `origin/main`, only `web_2` modified (the mockup clone — not deployed). `backend` `main`@`211bc5a` **clean, 1 commit ahead of origin**; `web` `main`@`5d694d2` **clean, 1 commit ahead**. Push both, then commit the parent's pointer bumps |
| **Migrations** | Tree is at **0057** (`0057_drop_account_auto_mode.sql`). Per the 2026-08-12 session, **0055 + 0056 are applied to `fdzovkeghzfyrmdmvplh`**; **0057's applied state is unverified.** ⚠️ Read the `schema_migrations` high-water mark before deploying — drift in *either* direction is what caused §8's outage |
| **Backend** | Fly app **`backend-vtot7w`** (`lax`), release **v20** (⚠️ 2026-08-02 reading). The running image is far behind the tree — migrations 0040–0057 and their code are undeployed |
| **Frontend** | Live at **https://www.elliewed.com** (apex 308-redirects to www), repo `github.com/elliewed/frontend`. ⚠️ live deploy predates the 1 unpushed commit |
| **Fly secrets** | ⚠️ 2026-08-02: **42 names — 40 `Deployed`, 2 `Staged`** (`CARD_GATE`, `DB_POOL_MIN` — never delivered; they land silently on the next deploy). **Plus the 3 CASL vars from §0, absent** |
| **Launch switches** | ⚠️ 2026-08-02: `EMAIL_OVERRIDE_TO` **deployed** (all vendor mail → one inbox). `DAYOF_ENABLED` absent (off). `HANDOFF_ENABLED` on. `CARD_GATE` staged-but-never-deployed, so the gate runs on its **code default `on`** |
| **Data** | 1 admin, 9 couples in prod (2026-07-20); 14 couples on the dev project. ⚠️ `markets` (0041) must be applied or the coverage map draws nothing — the seed is inside the migration. ⚠️ The researched vendor catalog is still **dev-only** (§4) |

---

## 2. Cost per user signing up — **$0, until they pay the deposit**

**Confirmed by reading the gates, not by assumption.** A couple can sign up, fill in the brief, browse ranked venues and every vendor track, upload styling images, and sit on the Estimates step — and the marginal cost of that account is **zero metered spend**. Every paid call sits *downstream* of a gate.

### 2.1 What a signup actually consumes

| Cost source | Pre-deposit? | Marginal cost | Why |
|---|---|---|---|
| **Anthropic (LLM)** | **Never** | **$0** | The one expensive action — `start_event_engine`, ~12 tracks × 1 `draft_email` call — is behind `deposit_satisfied()` at [backend/apps/api/routes/events.py:407](backend/apps/api/routes/events.py#L407). The old per-candidate `why_match` fan-out that *did* spend pre-deposit was **replaced by pure Python** ([services/matching/notes.py](backend/services/matching/notes.py)); "sourcing no longer calls a model at all" ([engine.py:468](backend/services/coordination/engine.py#L468)). Classification, replies, and negotiation are all post-outreach |
| **Vendor discovery** (OSM / Yelp / Google Places) | n/a | **$0** | `services/sourcing` is imported by **zero files under `apps/`** — it is offline tooling (`scripts/source_vendors.py`). Matching runs against the stored `vendors` table. Nothing in the request path calls a discovery provider |
| **Stripe** | Yes (card gate) | **$0** | The planner gate is a **$0 SetupIntent** ([fees.py:161](backend/services/billing/fees.py#L161)). Stripe charges nothing to create one or to vault a card. Money moves only when the deposit invoice is paid |
| **Geocoding** | Yes (map picker) | **$0** | `/api/geocode` → Nominatim (free OSM), and `GEOCODING_MODE` is unset in prod so it resolves to `mock` anyway |
| **Resend (email)** | 1–2 messages | **$0** within free tier | Pre-deposit a couple triggers roughly one quote-request notification to the team inbox. Resend's free tier is 3,000/mo; past that, $20/50k ≈ **$0.0004/email** |
| **Supabase** (auth row, Postgres rows) | Yes | **$0** | Auth is MAU-priced with a large free allotment; the rows a planning couple writes are kilobytes |
| **Cloudflare R2** | Only if they upload | **≈$0** | Styling/inspiration uploads. 10 GB storage + 1M Class-A ops free; beyond that $0.015/GB-mo |

**The two gates, in order:**

1. **`planner_unlocked`** — a $0 card on file (or an accepted deposit) opens the planner. Enforced server-side at [coordination.py:424](backend/apps/api/routes/coordination.py#L424), not just in the React `CardGate` — the comment there is explicit that hiding the button is not a gate.
2. **`deposit_satisfied`** — a paid quote lets Ellie do any vendor outreach at all. This is the one that guards real money.

### 2.2 The reassuring part

**Turning `CARD_GATE=off` does not create a cost exposure.** It lifts gate 1 only; gate 2 is independent and still holds, and everything gate 1 protects (candidate population) is now DB matching with no model call. So even wide open, a signup costs $0 in metered spend. The card gate's remaining job is filtering unserious accounts and protecting the *sourcing* work — not capping a bill.

The residual risks of opening it are abuse-shaped, not billing-shaped: DB row growth and Nominatim's usage policy on `/api/geocode`. Neither is an invoice.

### 2.3 Where the money actually starts

Everything is **fixed platform cost until a deposit is paid**, then step-changes at kickoff:

- **Fixed monthly** (order of magnitude — *not read from invoices this session; check the billing pages*): Fly 1× `shared-cpu-1x`/1GB ≈ $5–6 · Supabase free-or-Pro ($0 or $25) · Vercel ($0 or $20) · Resend free tier · Sentry free tier. Call it **~$10–70/mo regardless of how many couples sign up.**
- **Per paying couple, at kickoff:** ~12 `draft_email` LLM calls (Sonnet-tier per `services/llm/routing.py`) + ~12 outreach emails, then per-reply classification for the life of the negotiation. This is the *only* variable cost of consequence, and it is bounded by `assert_transition` (one kickoff per event) and `uq_events_one_active_per_user` (one active event per couple), plus the `consumed_event_id` binding at [events.py:426](backend/apps/api/routes/events.py#L426) that stops cancel→create→kickoff from replaying a single paid quote.

**Answer to the question as asked: $0 per signup. The gate structure is deliberate and it holds.**

---

## 3. The deploy window — do these in order

Everything here is one session's work **once §0 is cleared.**

- [ ] **1. Set the three CASL vars** (§0) — `flyctl secrets set ELLIE_LEGAL_NAME=… ELLIE_MAILING_ADDRESS=… ELLIE_CONTACT=… -a backend-vtot7w`. Without this the deploy crash-loops
- [ ] **2. Push both submodules**, then commit the parent's pointer bumps. An unpushed image source is as unreproducible as a dirty one once this disk is gone
- [ ] **3. Read the applied migration high-water mark** on the target DB before anything else. Tree is at 0057; 0055/0056 are believed applied, 0057 unverified
- [ ] **4. Apply migrations, then deploy — in that order.** `uv run python -m scripts.apply_migrations`, then `flyctl deploy -a backend-vtot7w`. **0055 must land before the code**: `handle_inbound` writes `status_source='vendor'` and the old CHECK constraint rejects it, which would fail *every inbound vendor reply*. (0056 is the safe direction — schema-ahead is inert)
- [ ] **5. Decide the 0056 backfill.** `couples.estimates_cleared_at` defaults NULL, so **every existing couple loses their Estimates total** until an admin clears them (`POST /api/admin/couples/{id}/estimates`). That's the intended fail-closed default, but pre-clear the 9 prod couples if any of them are real and mid-planning
- [ ] **6. Re-set `CARD_GATE` explicitly** — don't let the stale staged value from 2026-08-02 decide. `flyctl secrets set CARD_GATE=<on|off> -a backend-vtot7w` (this also flushes the staged `DB_POOL_MIN`). Per §2.2 this is now a seriousness filter, not a spend brake — choose on that basis
- [ ] **7. Repoint the Stripe webhook** to `https://backend-vtot7w.fly.dev/api/deposit/stripe-webhook`. Migration 0030 moved the routes from `/api/quotes/*`; a webhook on the old path **404s the moment the new image is up**. This is the one item that does not fix itself with the deploy
- [ ] **8. Drop the dead secrets in the same restart** — `flyctl secrets unset SUPABASE_PASSWORD STRIPE_BACKUP NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY -a backend-vtot7w` (read by zero non-test files). If any of these values ever sat in plaintext in `backend/.env`, rotate at the provider rather than just unsetting
- [ ] **9. Revoke the old full-power Fly token** (identity `b895aa88-…@tokens.fly.io`) — it can read every secret via SSH and delete apps. First check it isn't the GitHub Actions `FLY_API_TOKEN`; if it is, mint `fly tokens create deploy -a backend-vtot7w` for CI first
- [ ] **10. Deploy the frontend** (git push to `main` on `elliewed/frontend`) and confirm §5's env vars

> **Crosscheck the deploy actually rebuilt.** `flyctl releases` increments for config-only changes too. Compare `flyctl machines list -a backend-vtot7w`'s image deployment id before and after — this is exactly what hid §8's outage for 8 days.

---

## 4. Port the vendor catalog dev → prod

The researched, human-verified Whistler-corridor catalog lives in the **dev** database; prod has whatever it was seeded with. Tool: **`scripts/copy_vendors.py`** — copies every `public.vendors` row including the pgvector `embedding`, jsonb `attributes`, and **original UUIDs**, so re-runs land on their counterparts.

```bash
cd backend
uv run python -m scripts.copy_vendors \
    --source "<dev DSN>" --target "<prod DSN>" \
    --upsert --listed-only --verified-only
```

- [ ] **First, pin down which DSN is which.** The local `backend/.env` DSN points at `postgres.fdzovkeghzfyrmdmvplh` — the *same* ref this doc calls the prod DB — and Fly's `DATABASE_URL` value can't be read from here. If dev work has been running against the live project all along, the "port" collapses to verifying `listed`/`verification_status` counts in place. **Do not guess — misordering source/target with `--truncate` is catastrophic**
- [ ] Migrations through 0046 must be applied on the target first — 0045's `verification_status` is the column `--verified-only` filters on
- [ ] **Always `--upsert`, never `--truncate`** on a DB with couple activity — its `truncate … cascade` empties the whole FK closure (threads, items, candidates, drafts, meetings, day-of). Upsert is re-runnable and carries retractions
- [ ] **Regenerate offerings afterwards** — `copy_vendors.py` does not copy `vendor_offerings`. Run `uv run python -m scripts.rollup_vendor_offerings` against the target
- [ ] Verify: row counts, one vendor's `fee_source` + verification fields, and that `GET /api/coverage/markets` per-market counts moved (computed at read time)

---

## 5. Frontend (Vercel)

- [ ] **`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`** (`pk_live_…`) — **required unless `CARD_GATE=off`.** The backend runs `PAYMENTS_MODE=real`, so card-setup mounts the Elements form; without the key the gate cannot render, and because it *replaces* the planner rather than overlaying it, that combination walls **every** couple out with no way through. Set the key, or set `CARD_GATE=off` — **not neither**
- [ ] Confirm `NEXT_PUBLIC_API_BASE_URL=https://backend-vtot7w.fly.dev`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_ELLIE_BOOKING_URL`, `NEXT_PUBLIC_ELLIE_PLANNER_GATE=off`, and that **`NEXT_PUBLIC_ELLIE_DEMO` is not set anywhere**
- [ ] Confirm the Sentry vars (§7.3)

| | |
|---|---|
| URL | **https://www.elliewed.com** (apex 308-redirects to www) |
| Repo | `github.com/elliewed/frontend`, branch `main` — its own repo, project root = repo root |
| Framework | Next.js 16 (App Router), auto-detected — no build/output overrides |
| Region | **`sfo1`**, pinned in `web/vercel.json` |
| Deploys | **git-push-triggered** on `main`; redeploy from the dashboard to pick up changed env vars |

> **Gotchas.** (a) The CSP lives in `proxy.ts` with a **per-request nonce**, so `NEXT_PUBLIC_*` values are read at **runtime** — a wrong one is fixable without a rebuild, but a *missing* one silently drops that origin from `connect-src`. (b) A nonce bug blanks the whole page rather than degrading — hence the §9 smoke check. (c) `web/DEPLOY.md` is stale twice: it names `ellie-backend.fly.dev` (real: `backend-vtot7w.fly.dev`) and justifies `sfo1` by a "Seattle-region backend" (it's `lax`). Cosmetic, but don't copy those values. (d) The backend's `CORS_ORIGINS` must list this origin or every call is blocked.

---

## 6. Infra that can't be verified from this machine

**Supabase Auth email (SMTP)** — auth mail does *not* go through the backend's Resend adapter; Supabase sends it, and without custom SMTP uses a project-wide test sender rate-limited to a couple of messages/hour:
- [ ] Authentication → Emails → SMTP: host `smtp.resend.com`, port `587`, user `resend`, password = Resend API key, sender on the verified domain
- [ ] Authentication → Rate Limits: raise the email send limit
- [ ] Confirm you're in the project the app points at (`venue_planner`, ref `fdzovkeghzfyrmdmvplh`)
- [ ] End-to-end: request a reset → mail arrives from your domain → link lands on `/update-password` (not `/plan`) → new password works

**Supabase Auth URLs:**
- [ ] Site URL = `https://www.elliewed.com`
- [ ] Redirect allowlist includes the domain (the reset flow uses `<domain>/auth/callback?next=/update-password`; an incomplete allowlist silently drops `redirectTo` and strands couples in `/plan` still signed in)

**Email DNS:**
- [ ] Resend sending domain shows **verified** (SPF + DKIM)
- [ ] Resend delivery webhook (`/webhooks/email/delivery`) registered, matching `RESEND_WEBHOOK_SECRET`
- [ ] Postmark inbound webhook URL embeds the basic-auth creds (`https://user:pass@backend-vtot7w.fly.dev/webhooks/email/inbound`)

**Observability:**
- [ ] Sentry alert rules (new-issue email minimum) on **both** projects — §8's `KeyError` should have paged someone
- [ ] External uptime check on `/ready`. Fly's health check watches `/health`, which does **no I/O** and stays green with a dead DB
- [ ] Confirm the Supabase backup/PITR tier and note the restore procedure — the DB is the only state

---

## 7. Environment reference

✅ set in prod · ⬜ not set (fine, defaulted) · ⚠️ needs a decision

### 7.1 Backend — `fly.toml [env]` (committed, non-secret)

| Var | Value | Purpose |
|---|---|---|
| `APP_ENV` | `production` | ✅ Arms `assert_production_safety()` |
| `ENGINE_ENABLED` | `true` | ✅ 5 in-process tick loops, advisory-lock leader |
| `TRUST_PROXY` | `true` | ✅ Rate limiter keys on `X-Forwarded-For` |
| `RATE_LIMIT_ENABLED` | `true` | ✅ Per-IP fixed-window |
| `LOG_FORMAT` | `json` | ✅ |
| `PORT` / `WEB_CONCURRENCY` | `8000` / `2` | ✅ |

### 7.2 Backend — Fly secrets

`flyctl secrets set KEY=value -a backend-vtot7w`. **Any set/unset restarts the machines — batch them.**

**Legal identity (CASL)** — see §0

| Var | State |
|---|---|
| `ELLIE_LEGAL_NAME`, `ELLIE_MAILING_ADDRESS`, `ELLIE_CONTACT` | ⛔ **absent — production refuses to boot** |
| `PUBLIC_API_BASE_URL` | ✅ base for the `List-Unsubscribe` link; also a boot requirement |

**Database** (Supabase → Settings → Database → Connection string)

| Var | Notes | State |
|---|---|---|
| `DATABASE_URL` | **Transaction pooler**, port `6543` | ✅ |
| `DIRECT_DATABASE_URL` | **Direct/session**, port `5432`. Required — `LISTEN/NOTIFY` does not traverse the pooler, so SSE and the engine need it | ✅ |
| `DB_POOL_MIN` / `DB_POOL_MAX` | Tuning; defaults 1 / 10 | ⚠️ MIN is **staged, undelivered** |

**Auth** (Supabase → Settings → API)

| Var | Notes | State |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | JWKS + Identity adapter | ✅ |
| `SUPABASE_SERVICE_ROLE_KEY` | Admin API + RLS bypass | ✅ |
| `SUPABASE_JWT_SECRET` | Legacy HS256 projects only | ✅ |
| `ADMIN_EMAILS` | Bootstrap fallback only — the `admins` table (0022) is the source of truth (`scripts/add_admin.py`) | ⬜ |
| `AUTH_DISABLED` | **Refused at boot under `APP_ENV=production`** | ⬜ never |

**Service modes** — all must be `real` in prod; boot fails otherwise.

| Var | State |
|---|---|
| `LLM_MODE`, `EMAIL_MODE`, `EMAIL_INBOUND_MODE`, `PAYMENTS_MODE`, `STORAGE_MODE`, `IDENTITY_MODE` | ✅ all `real` |
| `ESIGN_MODE`, `CALENDAR_MODE`, `FLIGHTS_MODE`, `HOTELS_MODE`, `DOC_PARSE_MODE` | ⬜ **must stay `mock`** — `NotImplementedError` stubs. None of their provider keys are needed |
| `EMBEDDINGS_MODE`, `GEOCODING_MODE`, `SOURCING_MODE`, `PLACES_MODE`, `MATCHING_MODE` | ⬜ default `mock`/rule-based. Only matter for the offline `scripts/source_vendors.py` run — **not the request path** (this is why §2 is $0) |

**LLM / Email / Payments / Storage**

| Var | Notes | State |
|---|---|---|
| `ANTHROPIC_API_KEY` | | ✅ |
| `LLM_DRAFT_TIMEOUT_SECONDS` | Default 20s, degrades to template | ✅ |
| `LLM_MODEL` / `LLM_MODEL_<TASK>` | Leave unset — `services/llm/routing.py` already picks the cheapest tier per task | ⬜ |
| `RESEND_API_KEY`, `EMAIL_FROM`, `RESEND_WEBHOOK_SECRET` | | ✅ |
| `POSTMARK_INBOUND_USER` / `_PASSWORD` | You choose them; embed the same pair in the Postmark webhook URL | ✅ |
| `POSTMARK_INBOUND_SECRET` | HMAC alternative; prod requires **one of the two** | ⬜ |
| `EMAIL_REPLY_ADDRESS` | The no-DNS path — thread id rides as a `+` sub-address | ✅ |
| `QUOTE_NOTIFY_EMAIL` | Deposit-request notifications. ⚠️ Its digest equals `EMAIL_FROM`'s — **confirm that inbox is actually read** | ✅ |
| `EMAIL_OVERRIDE_TO` | Redirects every recipient to one inbox | ⚠️ **set — unset at launch (§9)** |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Both boot requirements. Without the webhook secret the app looks healthy while 400-ing every delivery — invoices stay unpaid, gates never unlock | ✅ |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | Bucket needs a CORS rule allowing the web origin with PUT + GET | ✅ |

**Toggles**

| Var | Notes | State |
|---|---|---|
| `BOOKER_LINK_BASE` | `https://www.elliewed.com` — must point at **web**, or emailed `/b/{token}` links open the API | ✅ |
| `BOOKER_TOKEN_SECRET` | `python -c "import secrets; print(secrets.token_urlsafe(32))"` | ✅ |
| `CORS_ORIGINS` | The **only** allowlist under production — include both `www` and apex | ✅ |
| `CARD_GATE` | `on` (default) / `off`. Fails closed | ⚠️ **staged, never deployed — re-set explicitly (§3.6)** |
| `HANDOFF_ENABLED` | Kill switch for the handoff loop. Default `true` | ✅ |
| `DAYOF_ENABLED` / `DAYOF_AUTO_ACTIVATE_DAYS` | T-14/T-3/T-1 confirmations, off by default / 21 | ⬜ / ✅ |
| `SENTRY_DSN` | | ✅ |
| `RATE_LIMIT_REDIS_URL` | **Only needed past 1 Fly machine** — limiter is per-worker in memory | ⬜ |
| `PARSE_INBOUND_SANDBOX` | Dev simulator. **Refused at boot in production** | ⬜ never |

**Billing — nothing to set.** One quote typed per couple (0040): an admin enters the total (`deposits.amount_cents`) and the non-refundable portion (`nonrefundable_cents`) in the console. **No lower bound, $15,000 ceiling** (`QUOTE_MAX_CENTS`). No package fee, no change fee — brief changes are free at any point (PRICING.md §6).

> Worth preserving: the old code defaults were $1,500/$2,500/$4,000 tiers plus a $150 change fee, meant to be overridden via env. No `BILLING_*` secret was ever set on Fly, so the first deploy of that code would have invoiced couples up to $2,100 above their quote. Constants removed the failure mode rather than documenting it.

### 7.3 Frontend — Vercel

| Var | Source | Required? |
|---|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | `https://backend-vtot7w.fly.dev` | **Yes** |
| `NEXT_PUBLIC_SUPABASE_URL` / `_ANON_KEY` | Supabase → Settings → API | **Yes** |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Stripe → API keys → Publishable | **Yes unless `CARD_GATE=off`** |
| `NEXT_PUBLIC_ELLIE_BOOKING_URL` | Cal.com / Calendly link; falls back to `/contact` | Recommended |
| `NEXT_PUBLIC_ELLIE_PLANNER_GATE` | `off` / `booked` / `paid` — the *pre-planner* consult gate, distinct from `CARD_GATE` | `off` |
| `NEXT_PUBLIC_ELLIE_DEMO` | Skips the auth gate outside production builds | **Must not be set** |
| `NEXT_PUBLIC_SENTRY_DSN` / `SENTRY_DSN` | Sentry → frontend project → Client Keys | Recommended |
| `SENTRY_ORG` / `SENTRY_PROJECT` / `SENTRY_AUTH_TOKEN` | Sentry → Settings (token needs `project:releases`) | For source maps |

---

## 8. Known failure modes (compressed — keep, they repeat)

**Every unexplained CORS error in prod is a backend 500.** Starlette's `ServerErrorMiddleware` sits *outside* `CORSMiddleware`, so an unhandled 500 returns with no CORS headers and the browser reports "No 'Access-Control-Allow-Origin' header" instead of the crash. Go straight to `flyctl logs`. **Still unfixed** — adding `@app.exception_handler(Exception)` in `apps/api/main.py` (verified absent) would return a real 500 with a Sentry trace id. Not launch-blocking; it cost real debugging time once already.

**Schema/code drift breaks in both directions.** The 2026-07-20 outage: migration 0030 renamed `couples.quote_status` → `deposit_status`, the schema was hand-applied in the SQL editor, and the 3-week-old image still read the old name — `KeyError: 'quote_status'` on `_build_couple()`, which is on the read path for *both* GET and POST `/api/couples/me`. Blast radius was total, not just new signups. Fix: always `apply_migrations` next to the deploy, or treat "migration applied" as strictly implying "deploy immediately after."

**Config-only releases look like deploys.** `flyctl releases` increments for both; a secrets change logs `"Container image already prepared"` and reuses the image. Crosscheck with `flyctl machines list`.

**Fly gotchas.** The app was provisioned via Fly's GitHub launch UI, which once **regenerated `fly.toml`** and clobbered `internal_port`, taking the backend down — diff `fly.toml` if you re-run a launch flow. With one machine the rate limiter is in-memory per worker. `"another leader holds the lock; standing by"` in the logs is normal (2 uvicorn workers, one advisory lock), not an error.

---

## 9. Launch switches + smoke test

Run after the deploy, in this order:

1. [ ] **Before anything else**, load www.elliewed.com and open the console. The nonce CSP blanks the page on failure rather than degrading — zero CSP violations plus a rendering planner is the gate; refused scripts point at `proxy.ts`, not the backend
2. [ ] Full flow: signup → brief (asks the room-block question; hotel track pre-selects, room count tracks `guests_traveling_pct`) → **coverage map renders** (blank = 0041 unapplied) → venue ranking → **card gate** ($0 SetupIntent; skipped under `CARD_GATE=off`) → **admin clears Estimates** (0056 — verify the total is *absent from the DOM*, not blurred, before clearing) → admin-typed deposit quote → pay → kickoff → pitch emails arrive at the override inbox → reply to one → confirm it classifies into the thread
3. [ ] **Vendor-attested handoff** (0055): confirm a candidate via the booker portal or an inbound reply and check `status_source='vendor'`; then confirm a couple's *own* relabel does **not** release a sourced vendor's contact details
4. [ ] **0042–0044 surfaces**: relabel a candidate (confirm / pass / **reopen**, with the "you set this" tag); from the booker portal tap "Let's talk", propose times, pick one in-app (both parties emailed); confirm that with per-track `auto_send` **off** an auto-generated draft parks for approval instead of self-sending
5. [ ] **Exactly one email per vendor** (0038's whole point), and `stripe_events` gains a row per webhook with no double-processing on redelivery
6. [ ] Watch Sentry + `flyctl logs` throughout
7. [ ] `flyctl secrets unset EMAIL_OVERRIDE_TO -a backend-vtot7w` → restart → **live**
8. [ ] Decide `DAYOF_ENABLED`. Day-of arms itself inside the `DAYOF_AUTO_ACTIVATE_DAYS` window once a vendor is booked; `declined` (0035) is the couple's way out

---

## 10. Later (not launch-blocking)

- [ ] `RATE_LIMIT_REDIS_URL` (Upstash) before scaling past 1 Fly machine
- [ ] Move the read-only Fly token in `.claude/settings.local.json` from `permissions.env` to **top-level `env`** so sessions load it automatically
- [ ] **Stale docs:** `CLAUDE.md` gives 0056 as the high-water mark (tree is 0057) and still says "Neither has been deployed" (both are); `backend/DEPLOY.md` still says `ellie-backend`/`sea` (real: `backend-vtot7w`/`lax`); `web/.env.local.example` names `STRIPE_API_KEY` (real: `STRIPE_SECRET_KEY`); `core/billing.py`'s docstring still narrates a change fee that no longer exists
- [ ] Prune `stripe_events` (0037) periodically — `delete from stripe_events where received_at < now() - interval '30 days'`. Hygiene, not urgency
- [ ] `style-src` is still `'unsafe-inline'` — nonces don't apply to style *attributes*, so closing it needs the leaflet/inline-style refactor
- [ ] Replace JWT-in-query-string SSE auth with short-lived stream tickets
- [ ] Replace the hot-linked Unsplash hero with a local optimized asset
- [ ] Resolve the `karsten.uy@gmail.com` admin+couple overlap (guards bounce that account between `/plan` and `/admin`)
- [ ] Consider a staging Fly app + Supabase branch before big changes
- [ ] Playwright smoke test for `web/` CI; `git rm` the committed `bash.exe.stackdump` (present in `web` and in `backend/db/migrations/`) and gitignore it; untrack any `sourcing-*.log`; fix the RIDER-era `pyproject.toml` description
- [ ] Decide what to do with the untracked research files in the parent (`Ellie Sample Designs 2.zip`, `Whistler_Corridor_Wedding_Vendors.xlsx`, `ellieimagepicks.html`) per the "researched vendor contact data" policy of parent commit `522a1b7`
