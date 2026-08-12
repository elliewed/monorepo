# Deployment TODO

_Last updated: 2026-08-02 — **re-audited against the working tree AND, for the first time since 2026-07-20, against live Fly; two new work items added: §1b (port the vendor catalog dev → prod) and §5.0 (Fly secrets audit — completed).** Since the 2026-07-24 pass the tree got *cleaner but further ahead*: both submodules now have **clean working trees** — backend on `main` at `120e1e0`, **21 commits ahead of the last-fetched `origin/main`, unpushed**, with **0043/0044 finally committed and two new migrations on top: 0045 `vendor_verification`, 0046 `vendor_offerings`** (high-water mark is now **0046**); web clean at `a445545`, **8 commits ahead, unpushed**. The dirt moved up a level: the parent meta-repo carries modified `DEPLOYMENT-TODO.md` / `PRICING.md` and both moved submodule pointers, uncommitted. The 21-commit backend tranche is mostly **vendor-catalog tooling** (Whistler-workbook import, verification workflow, offerings rollup, `copy_vendors.py` — see §1b). **Pricing changed:** the **$75 metered brief change is gone** — brief changes are free at any point; `core/billing.py` keeps only `QUOTE_MAX_CENTS` (PRICING.md rewritten, §5.2 note updated). **Fly:** the live secrets audit **completed 2026-08-02** using a scoped **read-only token** (now in `.claude/settings.local.json`; the old full-power `rwcdC` org token that had been sitting in `~/.bashrc` was removed — revoke it, §5.0). Headline findings: **`CARD_GATE` and `DB_POOL_MIN` are *staged, not deployed*** — the running app has neither, so the card gate is live on its code default **`on`**, and both staged values will land *silently* on the next deploy (§2, §5.0); **releases v19/v20 exist** (Jul 20 00:58 / 02:52 UTC — every prior revision of this doc assumed v18 was the tip); `SUPABASE_ANON_KEY` is **already unset** (3 of §5.4's 4 dead secrets remain). Secret *values* stayed unreadable throughout — `secrets list` shows names + digests only, and the read-only token is refused for ssh/deploy. The §0 drift discipline still applies, now with a push step: push both submodules, commit the parent pointers, apply 0040–0046, and deploy together — or touch neither._

_Prior context (still accurate): 2026-07-20 — **the v18 outage is resolved.** The premise of every previous revision of this doc was "the DB is behind, migrate it carefully alongside the deploy." That was already inverted: all 39 migrations had been applied by hand, the deployed image was still the Jul 12 v16 build, and the schema had drifted *ahead* of the code — a hard 500 on every couple endpoint. See §0 for the post-mortem._
_Detailed runbooks: [backend/DEPLOY.md](backend/DEPLOY.md) (Fly) and [web/DEPLOY.md](web/DEPLOY.md) (Vercel)._

## Verified live state (2026-07-20 snapshot; ⚠️ rows re-checked 2026-08-02 from the tree, not live infra)

| Piece | State |
|---|---|
| Backend | Fly app **`backend-vtot7w`** (region `lax`), **release v20** (✅ re-verified live 2026-08-02: v18 Jul 20 00:16 → v19 00:58 → **v20 02:52 UTC**, all by the same user; the single `lax` machine `080d369ce40668` runs image `deployment-01KXYPZ6A1GZP3YSX69B9XTG68`, last updated at the v20 timestamp — whether v19/v20 rebuilt or just re-released v18's image wasn't determinable read-only; run the §0 image-id crosscheck at deploy time). ⚠️ **The running image is far behind the tree** — `main` is at `120e1e0` (**21 commits ahead of the last-fetched `origin/main`, unpushed**), and none of migrations 0040–0046's code is deployed (all six are now committed; the tree is otherwise clean) |
| Frontend | Live at **https://www.elliewed.com** (`elliewed.com` 308-redirects to www); repo `github.com/elliewed/frontend`. ⚠️ live deploy predates the uncommitted `web` changes below |
| Database | Supabase `fdzovkeghzfyrmdmvplh`. As of 2026-07-20, 0001–0039 applied and recorded in `schema_migrations`. ⚠️ **The tree now carries 0001–0046, all committed** (0045 `vendor_verification`, 0046 `vendor_offerings` are new — see §1a). Applied state is **unverified from this session** — check the high-water mark before deploying, and remember schema-ahead-of-code is exactly what caused §0. Previously verified: `couples.quote_status` gone, `deposit_status` / `card_on_file_at` / `stripe_customer_id` / `needs_room_block` / `guests_traveling_pct` present; `stripe_events`, `notifications_sent`, `billing_fees`, `admins` exist |
| Repos | ⚠️ **Submodules clean but unpushed; parent dirty.** Meta-repo: `backend` / `web` / `web_2` are submodules (`.gitmodules`). backend `main`@`120e1e0` — **working tree clean, 21 commits ahead of the last-fetched `origin/main`, unpushed** (the 07-24 "18 dirty files" tranche all landed, plus the vendor-catalog tooling of §1b); web `main`@`a445545` — **clean, 8 commits ahead, unpushed**. Parent HEAD `8c578c9` carries uncommitted edits to `DEPLOYMENT-TODO.md` / `PRICING.md`, both moved gitlinks, and three untracked research files (`Ellie Sample Designs 2.zip`, `Whistler_Corridor_Wedding_Vendors.xlsx`, `ellieimagepicks.html` — decide: commit, ignore, or keep out of git per the "researched vendor contact data" policy of parent commit `522a1b7`). **Push both submodules, then commit the parent's pointers, before any deploy** — an unpushed image source is as unreproducible as a dirty one once this disk is gone |
| Fly secrets | ✅ **Re-audited live 2026-08-02** (§5.0): **42 names — 40 `Deployed` + 2 `Staged` (`CARD_GATE`, `DB_POOL_MIN` — never delivered to the app; they land on the next deploy)**. Every §5.2-✅ secret confirmed present. `SUPABASE_ANON_KEY` already unset — **3** dead secrets remain (§5.4). All six `*_MODE` secrets share one digest (consistent with all `real`, which prod boot safety requires). `QUOTE_NOTIFY_EMAIL`'s digest equals `EMAIL_FROM`'s — deposit notifications go to the from-address; make sure that inbox is actually read. `ENGINE_ENABLED`, `APP_ENV=production`, `TRUST_PROXY`, `RATE_LIMIT_ENABLED` live in `fly.toml [env]`, not secrets. No new secret is required by the 0040–0046 work (§1a) |
| Launch switches | ✅ Re-verified live 2026-08-02: **`EMAIL_OVERRIDE_TO` still deployed** — all vendor mail redirects to the override inbox. `DAYOF_ENABLED` absent (off). ⚠️ **`CARD_GATE` is `Staged`, not `Deployed`** — the running app has never received it, so the gate is live on its **code default `on`** (fails closed: the Stripe publishable key is required in Vercel *today*, §2), and the staged value — which can't be read — **applies itself silently on the next deploy**. Re-set it explicitly in the deploy window instead of letting the stale staged value land |
| Data | 1 admin seeded, 9 couples in prod (2026-07-20). ⚠️ **`markets` (0041) must be applied for the coverage map to render** — the seed is embedded in the migration itself (3 Sea-to-Sky markets), so applying 0041 seeds it; no separate seed script. ⚠️ The researched/verified **vendor catalog lives in the dev DB and has not been ported to prod** — see §1b |

---

## 0. ✅ RESOLVED — the 2026-07-20 outage (post-mortem)

**Fixed by release v18** (2026-07-20 00:16 UTC). Verified in the logs immediately after startup: `POST /api/couples/me` → **201**, then `GET /api/couples/me` → **200** repeatedly. The last `KeyError` was 00:12:54, before the deploy. Keep this section — the failure mode is repeatable and the diagnosis is the valuable part.

**Symptom:** the planner never loads. Browser console shows a 404 on `GET /api/couples/me`, then a CORS error, then `ERR_FAILED`.

**The CORS error is a red herring.** CORS is configured correctly — verified against the live server, preflight and GET both return `access-control-allow-origin: https://www.elliewed.com`. The actual failure is in `fly logs`:

```
File "/app/apps/api/routes/couples.py", line 65, in _build_couple
    quote_status=row["quote_status"],
KeyError: 'quote_status'
```

Migration `0030_rename_quotes_to_deposits.sql` renamed `couples.quote_status` → `deposit_status`. The Jul-12 image still reads the old name. **The schema moved ahead of the code.**

**Blast radius is total, not just new signups.** `_build_couple()` is on the read path for *both* `GET` and `POST /api/couples/me`, so all 9 existing couples 500 on load too. The only reason a brand-new account shows a 404 first is that it has no couple row yet; it then 500s on the bootstrap POST.

**Why it looks like CORS:** Starlette's `ServerErrorMiddleware` sits *outside* `CORSMiddleware`, so an unhandled 500 returns with no CORS headers and the browser reports the misleading message instead of the crash. **Every future 500 in this app will present as a CORS error** — see §6 for the fix.

- [x] ~~`cd backend && flyctl deploy -a backend-vtot7w`~~ — done, v18. A real rebuild, not a config-only release; no migration work was needed
- [x] ~~Verify the couple endpoints return 200~~ — confirmed in the logs (201 on bootstrap, 200 on subsequent reads)
- [ ] Check Sentry actually captured the `KeyError`. `SENTRY_DSN` is set, so it should have — if it didn't page you, that's the missing alert rule in §7

> **How to tell a config-only release from a real deploy** — the trap that hid this for 8 days: `flyctl releases` increments the version for *both*. A secrets change logs `"Container image already prepared"` and reuses the existing image. Cross-check with `flyctl machines list -a backend-vtot7w` and compare the image deployment id, or just confirm the release you expect actually rebuilt.

> **Root-cause note for the workflow, not the incident:** migrations are being applied by hand in the Supabase SQL editor, which updates the schema but does nothing to force the app image to keep pace. That decoupling *is* this outage. Either run `uv run python -m scripts.apply_migrations` (which records into `schema_migrations` and lives next to the deploy step) or treat "migration applied" as strictly implying "deploy immediately after." Both directions of drift break: code-ahead-of-schema fails on the missing column, schema-ahead-of-code fails exactly as it did here.

## 1. Post-deploy behavior changes to expect

The Jul 12 → HEAD jump activated several things at once, and **they are live now**. The first item is the only one that does not fix itself — treat it as urgent, not as pre-deploy prep:

- [ ] **Stripe dashboard: repoint the webhook** to `https://backend-vtot7w.fly.dev/api/deposit/stripe-webhook`. Migration 0030 moved the routes from `/api/quotes/*` to `/api/deposit/*` (verified: `deposit.py` mounts `prefix="/api/deposit"` with `@router.post("/stripe-webhook")`). A webhook still pointed at the old path **404s the moment the new image is up** — this is the one item that does *not* fix itself with the deploy
- [ ] **Handoff pipeline goes live** (`tick_handoff`, on by default): vendor "selected" email, three-way intro, couple action-needed nudges. Plus the billing gates — contact-details paywall and the deposit gate on outreach (brief changes are now **free** — the $75 metering was removed, see §1a and PRICING.md). `EMAIL_OVERRIDE_TO` being set makes the first smoke test safe
- [ ] **Send semantics change (0038)**: `dispatch_draft` now claims a draft as `sending` before calling the provider and settles it after, so a mid-send crash parks the row at `send_failed` for a human. **The deployed v16 image has the old behavior, which duplicate-mails real vendors on any post-send failure** — reason enough to deploy before `EMAIL_OVERRIDE_TO` comes off. Watch for `reaped stuck 'sending' drafts` in the logs; those need manual review (we can't distinguish "never sent" from "sent, then crashed")
- [ ] **Engine ticks isolate failures per row** rather than per batch — a poison row no longer aborts the sweep forever. Expect `…failed for …; continuing` lines where the old image stalled silently
- [ ] **Onboarding asks the room-block question** (0039): check the hotel track pre-selects and the room count follows `guests_traveling_pct` instead of the old flat 20%

> **⚠ Superseded high-water mark — 2026-08-11.** This section audits **0040–0046**. The tree is now at **0056**, and **0055 + 0056 have been applied to the dev Supabase project (`fdzovkeghzfyrmdmvplh`) and recorded in `schema_migrations`** — verified by reading the constraints back. Both change *behaviour*, not just schema, so they must not reach prod ahead of the code that reads them:
>
> - **0055 `status_source_vendor`** — widens `coordination_candidates.status_source` to include `'vendor'`, widens `outreach_messages.channel` to include `'sandbox'`, and backfills `'vendor'` onto confirmed candidates that have vendor-reply evidence on their thread. **Schema-ahead-of-code is safe here** (the new values simply go unused). **Code-ahead-of-schema is not** — `handle_inbound` writes `'vendor'` and the old CHECK rejects it, which would fail every inbound vendor reply. Apply first, then deploy.
> - **0056 `estimates_clear_gate`** — adds `couples.estimates_cleared_at`, null. Every existing couple lands sealed, which is the intended fail-closed default, **but it means every couple who could previously see their Estimates total loses it until an admin clears them in the console.** On the dev project that is 14/14 couples. Decide whether to pre-clear existing couples before this reaches anyone real.
>
> Sections 1a/1b below have **not** been re-audited against the current tree; 0047–0054 are unreviewed here. Treat the per-item detail as accurate for its own tranche only.

## 1a. New since v18 — migrations 0040–0046 + the feature work on top of them (updated 2026-08-02)

This tranche is **in the tree, committed, not deployed.** As of 2026-08-02 all of 0040–0046 (and the code they lean on) are committed on backend `main`@`120e1e0` with a clean working tree — but **unpushed** (21 commits ahead of the last-fetched `origin/main`). Push, then do the deploy + `uv run python -m scripts.apply_migrations` together, or the §0 drift repeats — schema-ahead *or* code-ahead depending on which you do first. The **DB's** applied high-water mark is still unverified from this session (the 2026-08-02 read-only Fly audit, §5.0, covers secrets/releases — not the database); check `schema_migrations` before deploying.

- [ ] **0040 — the pinned $300 deposit is gone; the deposit is now a per-couple custom quote.** `deposits.amount_cents` is no longer pinned to 30_000, and a new `deposits.nonrefundable_cents` (default 0) records the portion forfeit the moment it's paid. An admin types both figures in the console at approval time. **Band changed**: there is now **no lower bound** and a **$15,000 ceiling** (`QUOTE_MAX_CENTS = 1_500_000` in `core/billing.py`; `QUOTE_MIN_CENTS` was removed — the doc's old "$500–$15,000" wording is stale, corrected in §5.2). The `nonrefundable_cents` default of 0 is deliberate for the backfill — couples who paid the old flat $300 keep fully-refundable-until-outreach terms
- [ ] **0041 — `markets` coverage table.** Curated "where we plan weddings" list, **not** derived from vendor cities. New endpoints in `apps/api/routes/coverage.py`: `GET /api/coverage/markets` (the curated markets, with a live vendor count computed at read time) and `GET /api/coverage` (haversine vendor count around a couple, `radius_mi` defaulting to the `COVERAGE_RADIUS_MI = 60.0` constant, capped at 300). **The seed is inside the migration** (Vancouver / Squamish / Whistler) — apply 0041 and the map draws its blobs; skip it and `/api/coverage/markets` returns `[]` and the frontend map is blank. RLS deny-all (0036 pattern); the frontend reads through the backend
- [ ] **0042 — per-track `auto_send` opt-in.** `coordination_items.auto_send` (default false). Human confirm is now **truly blocking** by default: auto-generated drafts (promoted backups, replies to counters) wait for the couple's explicit approval and never self-send. `auto_send=true` per track (or account `negotiation_mode='auto'`) gives that track's auto-drafts a short interceptable countdown instead. This is the mechanism behind the "you approve every message before it sends" promise — **expect fewer autonomous sends than the v18 image did**; watch `services/coordination/engine.py::dispatch_window_seconds`
- [ ] **0043 — `vendor_meetings` (vendor↔couple scheduling).** When a vendor taps "Let's talk" on the booker portal they propose 2–3 free-text times (or paste a booking link); the couple picks one in-app via `POST /api/events/{event_id}/coordination/{item_id}/meeting/schedule`. Confirmation email to both parties — **deliberately no calendar/.ics integration** (`services/calendar` stays a mock stub, §5.2). One live request per thread (unique index). **Not committed yet** — commit before deploying
- [ ] **0044 — couple-authored candidate state.** `coordination_candidates` gains `couple_note` (free text) and `status_source` (`'engine'` default vs `'couple'`). Behind `POST /api/events/{event_id}/coordination/{item_id}/candidates/{candidate_id}/status` — the couple can mark a vendor confirmed (booked off-platform), pass on one, or **reopen** one that had locked in and fell through. The tracker shows a "you set this" tag for manual relabels
- [ ] **0045 — vendor verification (new 2026-08-02).** `vendors` gains `verification_status` (`unverified` default, check-constrained), `verified_at` / `verified_by` / `verification_notes`, and `fee_source` (`estimated` default) — the human-review gate behind `scripts/verify_vendors.py`. This is the column §1b's `--verified-only` publish filter runs on: **without 0045 applied on the target, the vendor port can't filter unreviewed rows.** Supporting tooling landed in the same tranche: `import_vendors_xlsx.py` (the Whistler workbook), `apply_research_csv.py`, `enrich_from_site.py`, `backfill_addresses.py`, `clear_invented_enrichment.py`, `edit_vendor.py`
- [ ] **0046 — `vendor_offerings` (new 2026-08-02).** Per-vendor offering rows (kind / unit / fee-source check constraints) plus `coordination_candidates.offering_id` (FK, `on delete set null`). Populated by `scripts/rollup_vendor_offerings.py`. **Note for §1b: `copy_vendors.py` copies only `public.vendors` — offerings do not travel** and must be regenerated on the target
- [ ] **Billing change, no migration: the $75 metered brief change is removed.** Brief changes are free at any point — nothing writes `billing_fees` rows with `kind='change'` anymore (the 0026 check constraint still permits `'change'` so historical rows stay readable). Rationale in PRICING.md §6: `PATCH /events/{id}` now also persists `brief.flow_state`, so a metered brief would have billed couples for navigating tabs. This also closes the old "known gap" of change fees accruing un-invoiced

## 1b. Port the vendor catalog (venues + every vendor type) dev → prod (added 2026-08-02)

The researched, human-verified Whistler-corridor catalog lives in the **dev** database; prod still has whatever it was seeded with. The tool is **`scripts/copy_vendors.py`** (committed in the §1a tranche) — it copies every row of `public.vendors` including the pgvector `embedding`, jsonb `attributes`, and the **original UUIDs**, so re-runs land on their counterparts. The documented publish invocation:

```bash
cd backend
uv run python -m scripts.copy_vendors \
    --source "<dev DSN>" --target "<prod DSN>" \
    --upsert --listed-only --verified-only
# DSNs can also come from SOURCE_DATABASE_URL / TARGET_DATABASE_URL
```

- [ ] **First, pin down which DSN is which.** The local `backend/.env` DSN points at `postgres.fdzovkeghzfyrmdmvplh` — the *same* Supabase ref this doc has always called the prod DB — and Fly's `DATABASE_URL` value can't be read from this machine (§5.0). If dev work has been running against the live project all along, the "port" collapses to verifying `listed` / `verification_status` counts in place; if there are genuinely two projects, get both DSNs explicit before running anything. **Do not guess this from memory — misordering source/target with `--truncate` is catastrophic**
- [ ] **Apply migrations through 0046 on the target first** (`uv run python -m scripts.apply_migrations` pointed at the target): 0045's `verification_status` is the very column `--verified-only` filters on, and 0046 must exist before offerings can be regenerated
- [ ] Run with **`--upsert`** (never `--truncate` on a DB with couple activity — its `truncate … cascade` empties the whole FK closure: outreach threads, coordination items/candidates, drafts, meetings, day-of tables). Upsert is re-runnable and also carries **retractions** — a vendor delisted/rejected in dev lands on prod as an UPDATE instead of silently keeping its stale `listed=true` row
- [ ] Keep `--listed-only --verified-only` — that's the publish gate 0045 exists for; unlisted scraped leads and unreviewed rows stay behind in dev
- [ ] **Regenerate offerings on prod afterwards** — `copy_vendors.py` does *not* copy `vendor_offerings` (verified: zero references in the script). Run `uv run python -m scripts.rollup_vendor_offerings` against the target, or extend the copy script
- [ ] Verify: listed/verified row counts match expectations on prod, spot-check one vendor's `fee_source` + verification fields and one hotel (no capacity requirement — that was relaxed in this tranche), and confirm the coverage map's per-market vendor counts moved (`GET /api/coverage/markets` computes them at read time)
- [ ] Sequence with the deploy: the port itself is code-independent (plain SQL over `vendors`), but the surfaces that *read* 0045/0046 columns are only in the new image — so port any time after the target is migrated, but expect the new fields to be invisible until the §1a deploy ships

## 2. Frontend (Vercel) — confirm before the smoke test

- [ ] **`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`** (`pk_live_…`) — **required unless `CARD_GATE=off`.** The backend runs `PAYMENTS_MODE=real`, so card-setup reports `provider="stripe"` and mounts the Elements form. Without the key the gate cannot render — and because the gate *replaces* the planner rather than overlaying it, that combination walls **every** couple out with no way through. Two acceptable exits, pick deliberately: set the key (keeps the LLM-spend brake), or set `CARD_GATE=off` (opens the planner, accepts the spend exposure). **Do not ship with neither.** ⚠️ Audit finding (2026-08-02): `CARD_GATE` is **`Staged`, not `Deployed`** — the running app has never received it and is on the code default **`on`**, so the key is required **today**; and the staged value (unreadable) will apply itself on the next deploy. In the deploy window, don't let the stale staged value decide: run `flyctl secrets set CARD_GATE=<on|off> -a backend-vtot7w` with the value you actually want (this also flushes the staged `DB_POOL_MIN`)
- [ ] Confirm `NEXT_PUBLIC_API_BASE_URL=https://backend-vtot7w.fly.dev`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_ELLIE_BOOKING_URL`, `NEXT_PUBLIC_ELLIE_PLANNER_GATE=off`, and that **`NEXT_PUBLIC_ELLIE_DEMO` is not set anywhere**
- [ ] Confirm the Sentry vars (§5.3)

> The CSP **moved out of `next.config.ts` into `proxy.ts`** with a per-request nonce. Consequences: (a) `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_API_BASE_URL` / `NEXT_PUBLIC_SENTRY_DSN` are read at **runtime**, so a wrong value no longer needs a rebuild to fix — but a *missing* one silently drops that origin from `connect-src` on every request; (b) a nonce bug breaks every inline script at once, i.e. a blank page rather than a subtle regression. Hence the explicit CSP smoke check in §8.

## 3. Infra that can't be verified from this machine

**Supabase Auth email (SMTP)** — auth email does *not* go through the backend's Resend adapter; Supabase sends password-reset/confirmation mail itself, and without custom SMTP it uses a project-wide test sender rate-limited to a couple of messages per hour (`email rate limit exceeded`):
- [ ] Supabase → Authentication → Emails → SMTP Settings: host `smtp.resend.com`, port `587`, username `resend`, password = Resend API key, sender on the verified domain
- [ ] Supabase → Authentication → Rate Limits: raise the email send limit (pinned low until custom SMTP is on)
- [ ] Confirm you're configuring the project the app points at (dashboard name `venue_planner`, ref `fdzovkeghzfyrmdmvplh`)
- [ ] Verify end to end: request a reset on www.elliewed.com → email arrives from your domain → link lands on `/update-password` (not `/plan`) → new password works. (Each new request invalidates the previous link — older ones return `otp_expired` by design)

**Supabase Auth URLs:**
- [ ] Site URL = `https://www.elliewed.com`
- [ ] Redirect allowlist includes the domain (the reset flow uses `<domain>/auth/callback?next=/update-password`; an incomplete allowlist silently drops `redirectTo` and strands couples in `/plan` still signed in)

**Email DNS / Resend:**
- [ ] Confirm the sending domain shows **verified** in Resend (SPF + DKIM) — `EMAIL_FROM` is set on Fly, but verification status isn't visible from here
- [ ] Confirm the Resend delivery webhook (`/webhooks/email/delivery`) is registered and matches `RESEND_WEBHOOK_SECRET`
- [ ] Confirm the Postmark inbound webhook URL embeds the basic-auth creds (`https://user:pass@backend-vtot7w.fly.dev/webhooks/email/inbound`)

---

## 4. The two deployed apps

Two independent platforms, each its own git repo — now wired as **submodules** of the `nowadays_clone` meta-repo (`backend` → `elliewed/backend`@`main`, `web` → `elliewed/frontend`@`main`; `web_2` is a second `elliewed/frontend` checkout pinned to the `demo` branch). There is still **no shared deploy pipeline**: each submodule deploys from its own remote (`cd backend` → Fly, `cd web` → Vercel git-push), and the meta-repo only records pointer commits — so after you commit inside a submodule you must also commit the bumped pointer in the parent. Deploying one never deploys the other — the frontend can be perfectly healthy while the backend serves a 3-week-old image, which is exactly what §0 was.

### 4.1 Fly — backend (`backend-vtot7w`)

| | |
|---|---|
| App | **`backend-vtot7w`** — *not* `ellie-backend`; several docs still say otherwise |
| Org / region | `personal` / **`lax`** (primary) |
| URL | `https://backend-vtot7w.fly.dev` |
| Machines | **1** × `shared-cpu-1x` / 1GB, `auto_stop_machines = 'off'`, `min_machines_running = 1` |
| Process | `uvicorn apps.api.main:app --workers 2` (`WEB_CONCURRENCY`) |
| Health check | `GET /health` every 15s — **no I/O**, so it stays green with a dead DB. `/ready` is the real probe (§7) |
| Repo | `github.com/elliewed/backend`, branch `main` |
| Config | `backend/fly.toml` (committed) + Fly secrets (§5.2) |
| Dashboard | https://fly.io/apps/backend-vtot7w |

```bash
cd backend
flyctl deploy -a backend-vtot7w              # real rebuild + release
flyctl logs   -a backend-vtot7w              # live; add --no-tail for recent history
flyctl status -a backend-vtot7w
flyctl releases -a backend-vtot7w            # version history
flyctl machines list -a backend-vtot7w       # confirm which image is actually running
flyctl secrets list -a backend-vtot7w        # names + digests only, never values
flyctl secrets set KEY=value -a backend-vtot7w   # restarts machines
flyctl releases rollback -a backend-vtot7w   # roll back a bad deploy
```

> **Gotchas.** (a) The app was provisioned via Fly's GitHub-connected launch UI, which once **regenerated `fly.toml`** and clobbered `internal_port`, taking the whole backend down — if you re-run a launch flow, diff `fly.toml` afterward. (b) Any `secrets set`/`unset` restarts the machines, so batch them. (c) With one machine, the rate limiter is in-memory per worker; `RATE_LIMIT_REDIS_URL` is required before scaling out. (d) The engine leader-elects across the 2 uvicorn workers via a Postgres advisory lock — `"another leader holds the lock; standing by"` in the logs is normal, not an error.

### 4.2 Vercel — frontend (`www.elliewed.com`)

| | |
|---|---|
| URL | **https://www.elliewed.com** (apex `elliewed.com` 308-redirects to www) |
| Repo | `github.com/elliewed/frontend`, branch `main` — **its own repo**, project root = repo root |
| Framework | Next.js 16 (App Router), auto-detected — no build/output overrides |
| Region | **`sfo1`**, pinned in `web/vercel.json` |
| Config | `web/vercel.json` (framework + region), `next.config.ts` (Sentry + build), `proxy.ts` (auth gate + **nonce CSP**) |
| Env vars | Project Settings → Environment Variables, **Production + Preview** (§5.3) |

Deploys are **git-push-triggered** on `main`; there's no CLI step in the normal path. Use the Vercel dashboard for build logs, and redeploy from there to pick up changed env vars.

> **Gotchas.** (a) The CSP **moved out of `next.config.ts` into `proxy.ts`** with a per-request nonce, so `NEXT_PUBLIC_*` values are now read at **runtime** — a wrong one is fixable without a rebuild, but a *missing* one silently drops that origin from `connect-src`. (b) A nonce bug blanks the whole page rather than degrading, hence the §7 smoke check. (c) `web/DEPLOY.md` is **stale in two places**: it gives `https://ellie-backend.fly.dev` as the backend URL (the real one is `backend-vtot7w.fly.dev`) and justifies `sfo1` as colocating with "a Seattle-region backend" (the backend is in `lax`). Both are cosmetic — `sfo1` and `lax` are both US West — but don't copy those values. (d) The backend's `CORS_ORIGINS` must list this origin or every call is blocked; both `www` and apex are currently allowed and verified.

## 5. Complete environment variable reference

Everything the two deployed services read, where each value comes from, and its current state. ✅ = set in prod, ⬜ = not set (fine, defaulted), ⚠️ = needs a decision.

### 5.0 Live secrets audit — completed 2026-08-02 (read-only)

**Method.** A scoped read-only Fly token (`fly tokens create readonly`, org caveat attenuated `rwcdC → r`, expiring) lives in `.claude/settings.local.json` for sandboxed auditing. With it, `flyctl secrets list` returns **names + digests only — values are structurally unreadable** (the token is refused for `ssh console`, deploys, and `secrets set`, which are the only value-exposure paths). The previous arrangement — a **full-power `rwcdC` org token exported from `~/.bashrc`** — was removed mid-audit; that token could have read every value via SSH and could deploy/delete apps.

- [ ] **Revoke the old full-power token**: `fly tokens list` → `fly tokens revoke <id>` (identity was `b895aa88-…@tokens.fly.io`). First check it isn't also the GitHub Actions `FLY_API_TOKEN` repo secret backing the opt-in deploy job — if it is, mint `fly tokens create deploy -a backend-vtot7w` for CI before revoking
- [ ] Move the token block in `.claude/settings.local.json` from `permissions.env` to **top-level `env`** so future sessions load it automatically (mis-nested when first added)

**Findings** (42 secret names: 40 `Deployed`, 2 `Staged`):

| Finding | Action |
|---|---|
| **`CARD_GATE` + `DB_POOL_MIN` are `Staged`, not `Deployed`** — set with `--stage` and never delivered; the running app has neither. Gate runs on code default `on`; both staged values land silently on the next deploy | Re-set `CARD_GATE` explicitly in the deploy window (§2) |
| `SUPABASE_ANON_KEY` no longer exists — one of §5.4's four dead secrets was already removed | §5.4 list trimmed to 3 |
| All six `*_MODE` secrets (`LLM`/`EMAIL`/`EMAIL_INBOUND`/`PAYMENTS`/`STORAGE`/`IDENTITY`) share one digest — same value, consistent with all `real` (required by `assert_production_safety()` on a booting prod app) | None — expected |
| `QUOTE_NOTIFY_EMAIL` digest == `EMAIL_FROM` digest — deposit-request notifications are addressed to the sender address | Confirm that inbox is actually monitored |
| `EMAIL_OVERRIDE_TO` confirmed `Deployed` (launch switch still on); `DAYOF_ENABLED` confirmed absent | §8 unchanged |
| Releases now run to **v20** (v19 Jul 20 00:58, v20 02:52 UTC); machine `080d369ce40668` image `deployment-01KXYPZ6A1GZP3YSX69B9XTG68` last updated at the v20 timestamp | At deploy time, do the §0 image-id crosscheck to learn whether v19/v20 rebuilt |
| Every secret marked ✅ in §5.2 is present; everything marked ⬜ is genuinely absent (`ADMIN_EMAILS`, `RATE_LIMIT_REDIS_URL`, `POSTMARK_INBOUND_SECRET`, `EMAIL_REPLY_DOMAIN`, `DAYOF_REPLY_DOMAIN`, `SVIX_TOLERANCE_SECONDS`, `MAX_REQUEST_BYTES`, `LLM_MODEL*`, `DB_POOL_MAX`) | None — matches the reference below |

### 5.1 Backend — `fly.toml [env]` (non-secret, committed)

Edit `backend/fly.toml` and redeploy; these are visible in the repo by design.

| Var | Value | Purpose |
|---|---|---|
| `APP_ENV` | `production` | ✅ Arms `assert_production_safety()` — refuses to boot on `AUTH_DISABLED`, default/missing secrets, mock email/payments/storage, non-`real` LLM mode, or unverified inbound webhooks |
| `ENGINE_ENABLED` | `true` | ✅ Runs the 5 in-process tick loops (leader-elected via Postgres advisory lock) |
| `TRUST_PROXY` | `true` | ✅ Rate limiter keys on `X-Forwarded-For`, not Fly's proxy IP |
| `RATE_LIMIT_ENABLED` | `true` | ✅ Per-IP fixed-window limiting |
| `LOG_FORMAT` | `json` | ✅ Structured logs for `fly logs` |
| `PORT` / `WEB_CONCURRENCY` | `8000` / `2` | ✅ Uvicorn bind + worker count |

### 5.2 Backend — Fly secrets

Set with `flyctl secrets set KEY=value -a backend-vtot7w`. Setting any secret restarts the machines.

**Database — Supabase → Project Settings → Database → Connection string**

| Var | Where to get it | State |
|---|---|---|
| `DATABASE_URL` | **Transaction pooler**, port `6543`. Used by FastAPI + workers | ✅ |
| `DIRECT_DATABASE_URL` | **Direct/session** connection, port `5432`. **Required** — `LISTEN/NOTIFY` does not traverse the transaction pooler, so SSE and the engine need it | ✅ |
| `DB_POOL_MIN` / `DB_POOL_MAX` | Tuning only; defaults 1 / 10 | ⬜ |

**Auth — Supabase → Project Settings → API**

| Var | Where to get it | State |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL. Backend uses it for JWKS + the Identity adapter | ✅ |
| `SUPABASE_SERVICE_ROLE_KEY` | `service_role` secret. Admin API (user_id → email) and RLS bypass | ✅ |
| `SUPABASE_JWT_SECRET` | JWT Settings → JWT Secret. Only needed for legacy HS256 projects | ✅ |
| `ADMIN_EMAILS` | You choose. **Bootstrap/emergency fallback only** — the `admins` table (0022) is the source of truth; manage with `scripts/add_admin.py` | ⬜ |
| `AUTH_DISABLED` | Dev escape hatch. **Refused at boot under `APP_ENV=production`** | ⬜ never |

**Service modes** — all must be `real` in prod; `assert_production_safety()` refuses to boot otherwise.

| Var | State |
|---|---|
| `LLM_MODE`, `EMAIL_MODE`, `EMAIL_INBOUND_MODE`, `PAYMENTS_MODE`, `STORAGE_MODE`, `IDENTITY_MODE` | ✅ all `real` |
| `ESIGN_MODE`, `CALENDAR_MODE`, `FLIGHTS_MODE`, `HOTELS_MODE`, `DOC_PARSE_MODE` | ⬜ **must stay `mock`** — these adapters are `NotImplementedError` stubs. None of their provider keys (`DOCUSIGN_*`, `GOOGLE_CLIENT_*`, `DUFFEL_*`, `AMADEUS_*`, `HOTELBEDS_*`, `UNSTRUCTURED_*`, `LLAMAPARSE_*`) are needed |
| `EMBEDDINGS_MODE`, `GEOCODING_MODE`, `SOURCING_MODE`, `PLACES_MODE` | ⬜ default `mock`. Only `SOURCING_MODE=real` (+ `YELP_API_KEY`) and `GEOCODING_MODE=real` matter, and only for the offline `scripts/source_vendors.py` run — not the request path |

**LLM — console.anthropic.com → API Keys**

| Var | Where to get it | State |
|---|---|---|
| `ANTHROPIC_API_KEY` | Anthropic Console → API Keys | ✅ |
| `LLM_DRAFT_TIMEOUT_SECONDS` | Tuning; default 20s, degrades to template on expiry | ✅ |
| `LLM_MODEL` / `LLM_MODEL_<TASK>` | Leave unset — per-task routing in `services/llm/routing.py` already picks the cheapest tier (Haiku for classify/why_match, Sonnet for drafts/ranking, Opus for negotiation) | ⬜ |

**Email — Resend (outbound) + Postmark (inbound)**

| Var | Where to get it | State |
|---|---|---|
| `RESEND_API_KEY` | resend.com → API Keys | ✅ |
| `EMAIL_FROM` | A sender on your **Resend-verified** domain | ✅ |
| `RESEND_WEBHOOK_SECRET` | Resend → Webhooks → endpoint signing secret (Svix). Verifies delivered/bounced | ✅ |
| `POSTMARK_INBOUND_USER` / `_PASSWORD` | **You choose them**, then embed the same pair in the inbound webhook URL you register in Postmark | ✅ |
| `POSTMARK_INBOUND_SECRET` | Alternative to basic auth (HMAC). The prod guard requires **one of the two** — basic auth is set, so this is optional | ⬜ |
| `EMAIL_REPLY_ADDRESS` | Postmark → Servers → Inbound Stream → Setup. The **no-DNS path**; thread id rides as a `+` sub-address. Takes precedence over `EMAIL_REPLY_DOMAIN` | ✅ |
| `EMAIL_REPLY_DOMAIN` | Only if you route a real domain's inbound mail to Postmark instead | ⬜ |
| `QUOTE_NOTIFY_EMAIL` | You choose — where deposit-request notifications land. Falls back to `EMAIL_OVERRIDE_TO`, then a placeholder | ✅ |
| `EMAIL_OVERRIDE_TO` | You choose. **Redirects every recipient to one inbox** | ⚠️ **set — unset at launch (§8)** |
| `SVIX_TOLERANCE_SECONDS` | Replay window override; default 300 | ⬜ |

**Payments — dashboard.stripe.com**

| Var | Where to get it | State |
|---|---|---|
| `STRIPE_SECRET_KEY` | Developers → API keys → Secret key (`sk_live_…`). **Boot requirement** under `PAYMENTS_MODE=real` | ✅ |
| `STRIPE_WEBHOOK_SECRET` | Developers → Webhooks → your endpoint → Signing secret (`whsec_…`). Also a boot requirement — without it the app looks healthy while 400-ing every delivery, so invoices stay unpaid and gates never unlock | ✅ |
| `STRIPE_CURRENCY` / `STRIPE_INVOICE_DUE_DAYS` / `PAYMENTS_TIMEOUT_SECONDS` | Defaults `usd` / 7 / 30 | ✅ |

**Storage — Cloudflare dashboard → R2**

| Var | Where to get it | State |
|---|---|---|
| `R2_ACCOUNT_ID` | R2 overview (or the account id in the dashboard URL) | ✅ |
| `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` | R2 → Manage R2 API Tokens → Create | ✅ |
| `R2_BUCKET` | Your bucket name. **Needs a CORS rule allowing the web origin with PUT + GET** — the browser hits R2 directly via presigned URLs | ✅ |

**App URLs + toggles**

| Var | Where to get it | State |
|---|---|---|
| `PUBLIC_API_BASE_URL` | `https://backend-vtot7w.fly.dev`. Builds the `List-Unsubscribe` header | ✅ |
| `BOOKER_LINK_BASE` | `https://www.elliewed.com` — must point at the **web** app, or emailed `/b/{token}` links open the API | ✅ |
| `BOOKER_TOKEN_SECRET` | **Generate yourself:** `python -c "import secrets; print(secrets.token_urlsafe(32))"`. HS256, 72h expiry | ✅ |
| `CORS_ORIGINS` | Comma-separated web origins. Under `APP_ENV=production` this is the **only** allowlist — include both `https://www.elliewed.com` and `https://elliewed.com` | ✅ verified working for both |
| `CARD_GATE` | `on` (default) / `off`. The $0 planner card wall. Fails closed | ⚠️ **set — confirm the value (§2)** |
| `HANDOFF_ENABLED` | Kill switch for the handoff loop, independent of `ENGINE_ENABLED`. Default `true` | ✅ |
| `DAYOF_ENABLED` | T-14/T-3/T-1 vendor confirmation emails. Default off | ⬜ decision (§8) |
| `DAYOF_AUTO_ACTIVATE_DAYS` | Default 21 — keep comfortably above the 14-day confirmation offset | ✅ |
| `DAYOF_REPLY_DOMAIN` | Optional; without it the correlation token goes in the body | ⬜ |
| `SENTRY_DSN` | sentry.io → project → Settings → Client Keys (DSN) | ✅ |
| `RATE_LIMIT_REDIS_URL` | Upstash → database → `rediss://…`. **Only needed past 1 Fly machine** — the limiter is per-worker in memory otherwise | ⬜ |
| `MAX_REQUEST_BYTES` | Override the per-surface defaults (1MB general, 15MB `/webhooks/*`) | ⬜ |
| `PARSE_INBOUND_SANDBOX` | Dev simulator. **Refused at boot in production** | ⬜ never |

**Billing — nothing to set.** The deposit is quoted per couple (0040): an admin types two figures in the console at approval time — the total (`deposits.amount_cents`) and the non-refundable portion (`deposits.nonrefundable_cents`) — with **no lower bound and a $15,000 ceiling** (`QUOTE_MAX_CENTS` in `core/billing.py`; the old `QUOTE_MIN_CENTS` floor was removed). There is no package fee and no change fee — `core/billing.py` holds only `QUOTE_MAX_CENTS` and `NONREFUNDABLE_WARN_PCT`; brief changes are free at any point (PRICING.md §6).

> Worth preserving the reason: the old code defaults were $1,500 / $2,500 / $4,000 at boundaries 1 / 4 with a $150 change fee, meant to be overridden in prod via env. No `BILLING_*` secret was ever set on Fly, so the first deploy of the billing code would have invoiced couples up to $2,100 more than the page they were quoted from. Constants remove the failure mode rather than documenting it.

### 5.3 Frontend — Vercel environment variables

`NEXT_PUBLIC_*` ships to the browser; treat everything else as secret.

| Var | Where to get it | Required? |
|---|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | `https://backend-vtot7w.fly.dev` | **Yes** |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Settings → API → Project URL (same project as backend) | **Yes** |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Settings → API → `anon` public key | **Yes** |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Stripe → Developers → API keys → **Publishable** (`pk_live_…`) | **Yes unless `CARD_GATE=off`** (§2) |
| `NEXT_PUBLIC_ELLIE_BOOKING_URL` | Your Cal.com / Calendly link. Falls back to `/contact` if unset | Recommended |
| `NEXT_PUBLIC_ELLIE_VENDOR_BOOKING_URL` | Vendor-facing variant; falls back to the above, then the native picker | Optional |
| `NEXT_PUBLIC_ELLIE_PLANNER_GATE` | `off` / `booked` / `paid` — the *pre-planner* consultation gate, distinct from `CARD_GATE` | `off` |
| `NEXT_PUBLIC_ELLIE_DEMO` | Skips the auth gate outside production builds | **Must not be set** |
| `NEXT_PUBLIC_SENTRY_DSN` | sentry.io → **frontend** project → Client Keys | Recommended |
| `SENTRY_DSN` | Same DSN, for the server + edge runtimes | Recommended |
| `SENTRY_ORG` / `SENTRY_PROJECT` | sentry.io → Settings (org + project slugs) | For source maps |
| `SENTRY_AUTH_TOKEN` | sentry.io → Settings → Auth Tokens (needs `project:releases`) | For source maps |
| `NEXT_PUBLIC_SENTRY_ENVIRONMENT` / `SENTRY_ENVIRONMENT` / `*_TRACES_SAMPLE_RATE` | Your choice | Optional |

### 5.4 Dead secrets on Fly — safe to remove

Verified read by **zero** non-test backend files (three remain as of the 2026-08-02 audit):

- [ ] `SUPABASE_PASSWORD` — superseded by the full DSN in `DATABASE_URL`
- [ ] `STRIPE_BACKUP` — leftover
- [ ] `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — a frontend var that never belonged on the backend
- [x] ~~`SUPABASE_ANON_KEY`~~ — already unset (confirmed absent in the 2026-08-02 `secrets list`)

```bash
flyctl secrets unset SUPABASE_PASSWORD STRIPE_BACKUP NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY -a backend-vtot7w
```

⚠️ This restarts the machines — fold it into the §0 deploy window rather than doing it separately. If any of these values were ever the ones sitting in plaintext in `backend/.env`, rotate them at the provider rather than just unsetting.

---

## 6. Fix the error-masking bug

Not launch-blocking, but it cost real debugging time in the §0 incident and will do so again.

- [ ] Add an `@app.exception_handler(Exception)` in `apps/api/main.py` that returns a genuine `500` response, so unhandled errors pass back *through* `CORSMiddleware` and reach the browser as `500` with a Sentry trace id — instead of a connection-level failure the browser can only describe as "No 'Access-Control-Allow-Origin' header." Until this lands, **treat every unexplained CORS error in prod as a backend 500 and go straight to `fly logs`**

## 7. Observability

- [ ] Sentry alert rules (new-issue email at minimum) on **both** projects — the §0 `KeyError` should have paged someone
- [ ] External uptime check on `https://backend-vtot7w.fly.dev/ready` — Fly's health check only watches `/health`, which does no I/O, so a dead DB pages nobody
- [ ] Confirm the Supabase plan's backup/PITR tier and note the restore procedure (the DB is the only state)

## 8. Launch switches + smoke test

Current position (re-verified live 2026-08-02): `EMAIL_OVERRIDE_TO` **deployed** (all vendor mail → your inbox; the loud boot warning is expected), `DAYOF_ENABLED` **absent** (off), `HANDOFF_ENABLED` on, `CARD_GATE` **staged-but-never-deployed** — the running gate is the code default **`on`**, and the stale staged value fires on the next deploy unless you re-set it explicitly (§2).

1. [ ] **Before anything else**, load www.elliewed.com and open the console — the nonce CSP is new and a nonce failure blanks the page. Zero CSP violations plus a rendering planner is the gate; refused scripts point at `proxy.ts`, not the backend
2. [ ] After the deploy, run one full flow: signup → brief (**now asks the room-block question** — check the hotel track pre-selects and the room count tracks `guests_traveling_pct`, not the old flat 20%) → **coverage map renders** (0041 — markets + vendor counts draw; blank map = 0041 unapplied) → venue → **per-couple deposit quote + card gate** (0040 — admin-typed total; the old flat $300 is gone; Stripe Elements exercises §2's publishable key; skipped under `CARD_GATE=off`, in which case verify the planner opens with no card on file) → confirm → pitch emails arrive at the override inbox → reply to one, confirm it's classified into the thread → **handoff**: vendor "selected" email + three-way intro fire → contact-details paywall unlocks after deposit payment → booker portal link works
3. [ ] **Exercise the 0042–0044 surfaces**: on the live tracker, relabel a candidate (0044 — mark confirmed / pass / **reopen**, and confirm the "you set this" tag); from the booker portal tap "Let's talk", propose times, and pick one in-app (0043 — both parties get a confirmation email); confirm a per-track `auto_send` toggle exists and that with it **off** an auto-generated draft parks for approval instead of self-sending (0042)
4. [ ] Confirm **exactly one** email per vendor (0038's whole point) and that `stripe_events` gains a row per webhook with no double-processing on Stripe's redelivery
4. [ ] Watch Sentry + `fly logs` throughout
5. [ ] `flyctl secrets unset EMAIL_OVERRIDE_TO -a backend-vtot7w` → machine restarts → **live**
6. [ ] Decide `DAYOF_ENABLED`. Off by default; enable when you want T-14/T-3/T-1 confirmation emails going out (also needs `ENGINE_ENABLED=true` ✅ and `DIRECT_DATABASE_URL` ✅). Day-of now **arms itself** inside the `DAYOF_AUTO_ACTIVATE_DAYS` window once a vendor is booked; `declined` (0035) is the couple's way out

## Later (not launch-blocking)

- [ ] `RATE_LIMIT_REDIS_URL` (Upstash) before scaling past 1 Fly machine — the limiter is per-machine otherwise
- [ ] `web/.env.local.example` says the Stripe secret key lives in "the backend's `STRIPE_API_KEY`" — the real var is `STRIPE_SECRET_KEY`; fix the comment
- [ ] Update stale docs: `CLAUDE.md` still says "Neither has been deployed", says **"the parent dir is not a git repo"** (it's now a meta-repo with submodules — §4), and gives an old migration high-water mark — the tree is now at **0046** (`nowadays_clone/CLAUDE.md` says 0041; the live-DB note there also lags). backend `DEPLOY.md` examples still reference `ellie-backend`/`sea` — the app is `backend-vtot7w`/`lax`. `core/billing.py`'s module docstring still narrates a change fee that no longer exists
- [ ] Prune `stripe_events` (0037) periodically — `delete from stripe_events where received_at < now() - interval '30 days'`. Rows are tiny and Stripe only retries ~3 days, so this is hygiene, not urgency
- [ ] `style-src` is still `'unsafe-inline'` after the nonce migration — nonces don't apply to style *attributes*, so closing it needs the leaflet/inline-style refactor, not a header change
- [ ] Replace the JWT-in-query-string SSE auth with short-lived stream tickets
- [ ] Replace the hot-linked Unsplash hero with a local optimized asset
- [ ] Resolve the `karsten.uy@gmail.com` admin+couple overlap (the guards bounce that account between `/plan` and `/admin`)
- [ ] Consider a staging Fly app + Supabase branch before big changes
- [ ] Playwright smoke test for `web/` CI; **`bash.exe.stackdump` is now committed into `web` HEAD — `git rm` it and add it to `.gitignore`** (a Git-Bash crash dump shouldn't be tracked); untrack any `sourcing-*.log` files in backend; fix the RIDER-era `pyproject.toml` description
