# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Current state

**Live product: Ellie — the wedding planner. RIDER (music booking) has been fully removed; the codebase is wedding-only (no `NICHE` toggle).**

**Backend** (`backend/`, FastAPI): couples + couple_preferences, events, coordination with a **`vendor` slot_type** (per-vendor tracks keyed `(event_id, "vendor", <kind>)`; the matcher filters `vendor_type = slot_key`), gatekeeper/drafts, live SSE, the public booker portal, quotes/payments, admin console, and day-of orchestration. SMS intake was removed (migration 0012 dropped its tables). Migrations run **0001–0060**, applied via `uv run python -m scripts.apply_migrations` (tracked in a `schema_migrations` table the runner creates itself). Coverage: `markets` (0041) is the curated "where we plan weddings" list — a business claim, deliberately **not** derived from vendor cities; the live vendor count shown beside each market is computed at read time in `apps/api/routes/coverage.py`. Wedding vendor seed in `scripts/seed_wedding_venues.py`. The `vendor_type` discriminator stays niche-neutral (`venue` / `catering` / `photo` / `florals` / `music` / `officiant` / `cake` / `beauty` / `stationery` / `rental` / `hotel`). Billing: one **quote typed per couple** (`deposits.amount_cents` + `nonrefundable_cents`, 0040) paid once before outreach; $0 card-on-file gate (0031); brief changes are free at any point (0026's `billing_fees.kind='change'` is a dead code path, no longer written); vendor-contact handoff unlocks per vendor at that vendor's first **vendor-attested** confirmation — `status_source='vendor'` since 0055, i.e. the booker portal or an inbound email whose sender binds to the thread's vendor; a couple's own relabel never releases a *sourced* vendor (anti-disintermediation, not payment). The **Estimates step is sealed until an admin clears it** — `couples.estimates_cleared_at` (0056), `POST /api/admin/couples/{id}/estimates`; it replaced a couple-triggered unlock (`deposit_status != 'none'`) so no unreviewed headline total reaches a couple. It is a review gate, **not** a confidentiality boundary — the per-vendor bands it sums still render on the Venues/Vendors ranking cards. See PRICING.md §7/§7.1 (the billing source of truth — BILLING-MODEL-PROPOSAL.md never existed).

**Privacy & provenance (from the 2026-08-17 adversarial review, see ADVERSARIAL-REVIEW-FINDINGS.md).** Inbound email identity is **two** checks, not one: the sender must bind to the thread's vendor AND the From domain must carry an aligned SPF/DKIM/DMARC pass, read only from an `Authentication-Results` header whose authserv-id is in `INBOUND_AUTHSERV_IDS` (`services/inbound/sender_auth.py`). `Headers[]` is a passthrough of the message as received, so an unrestricted scan reads headers the *sender* wrote — the allowlist is the trust boundary, and production refuses to boot without it. Erasure lives in `services/privacy/` and is driven by one hand-written table list, `COUPLE_SCOPED_TABLES`, which `tests/test_privacy_erasure.py` checks against the live schema: **add a couple-scoped table there or it escapes both the export and the deletion silently**. `agent_actions` is append-only and DELETE-refused for every role, so it is *redacted* to a tombstone (0059) rather than deleted — and route handlers must log field NAMES, never brief values, into `agent_actions.input`. `outreach_begun` (the refund ladder's only input) counts delivered effects — an outbound `outreach_messages` row, an in-flight `sending` draft, or a reaper's `engine.send_outcome_unknown` marker — never the transmit click. Retention: `events.retention_purge_after` (0059) + the engine's `retention` tick, `RETENTION_ENABLED` default on.

**Frontend** (`web/app/(main)/`, Next.js 16): the warm-editorial **Ellie** planner — a 7-step flow (Brief · Venue · Vendors · Styling · Confirm · Review · Live) with the couple-account slide-over, served by `app/_screens/PlannerApp.tsx` under `/plan`. Every screen is its own URL — `/plan` is the events list, `/plan/<eventId>/<step>` is one step of the flow (`details` · `venues` · `vendors` · `styling` · `rentals` · `estimates` · `outreach` · `tracker` · `day-of`, slugs matching the visible nav labels, not the internal step ids). All of them resolve through the single optional-catch-all route `app/(main)/plan/[[...slug]]/page.tsx`, and PlannerApp drives the URL with `history.pushState` rather than `router.push` so stepping never remounts it and drops the flow's cross-step state. Cream/ivory + Cormorant Garamond serif + pine/clay. The old mock-fallback layer is **gone** — backend errors surface honestly via the connection banner; `NEXT_PUBLIC_ELLIE_DEMO` only skips the auth gate and only outside production builds. The legacy `app/rider/` prototype has been deleted.

**API contract:** [architecture/14-ellie-frontend-api-contract.md](architecture/14-ellie-frontend-api-contract.md) is the source of truth for the frontend↔backend surface. [08-api-contract.md](architecture/08-api-contract.md) (the original RIDER contract) and [09-rider-api-implementation-plan.md](architecture/09-rider-api-implementation-plan.md) are **deprecated** — kept for history only.

Voice / STT / TTS / voice_bridge were removed — telephony is deferred indefinitely. [architecture/03-agent-voice.md](architecture/03-agent-voice.md) is the only surviving trace.

## Read order before any work

1. [architecture/00-overview.md](architecture/00-overview.md) — system map, subsystem index, cross-cutting concerns.
2. [architecture/06-orchestration.md](architecture/06-orchestration.md) — how the engine workers and HITL gates glue together. Read this *before* any individual agent doc; otherwise the agent docs read as isolated pieces.
3. [architecture/14-ellie-frontend-api-contract.md](architecture/14-ellie-frontend-api-contract.md) — the live frontend↔backend API surface (couples, events, coordination with the `vendor` slot model, gatekeeper, live/SSE, booker). **This supersedes 08/09 (RIDER, deprecated).**
4. The agent doc relevant to the current task ([02-agent-venue-sourcing.md](architecture/02-agent-venue-sourcing.md), [04-agent-estimate-normalization.md](architecture/04-agent-estimate-normalization.md), [05-agent-negotiation.md](architecture/05-agent-negotiation.md)).
6. [architecture/external-integrations.md](architecture/external-integrations.md) — single source of truth for every third-party provider. Reference it; don't re-decide provider choices inside other files.

## Workspace context

`nowadays_clone/` is a sibling of `cortyze_product/`, `cortyze_frontend/`, and `cortyze/` under `c:\Users\karst\Documents\Cortyze\`. The parent [`../CLAUDE.md`](../CLAUDE.md) documents those siblings — `nowadays_clone` is not listed there yet and shares no dependencies with them.

The parent dir is not a git repo. If/when this project becomes a git repo, it will be its own independent one.

## Planned stack (from the architecture docs)

- **Backend**: Python (FastAPI). v0 orchestration is in-process asyncio engine with Postgres advisory-lock leader; Temporal Cloud is the documented future state.
- **Frontend**: Next.js 16 (App Router) — note the breaking changes from earlier versions; `proxy.ts` is the renamed middleware.
- **Data**: Supabase Postgres (with pgvector) via pooler endpoint, Upstash Redis, Cloudflare R2 (presigned PUT/GET URLs).
- **LLM**: Anthropic Claude as the primary, routed through `services/llm/` adapter so model swaps are one-file changes.
- **Email**: Resend for outbound; Postmark inbound webhooks for replies.
- **Realtime**: SSE backed by Postgres `LISTEN/NOTIFY` per-event channel.

Do not introduce a different stack without surfacing the trade-off — the architecture docs assume this stack and reference it across files.

## Implementation conventions (when code lands)

- **Provider isolation**: every third-party API goes through an adapter module (`services/<capability>/`). Business logic must not import vendor SDKs directly. This is non-negotiable — the architecture docs assume provider swaps are local.
- **Agent boundaries**: each agent in [architecture/](architecture/) is its own module with its own LLM tool surface, its own prompt template under `backend/prompts/`, and its own evaluation set. Don't merge agents.
- **Async vs request/response**: time-driven, multi-step, or human-gated work runs in the engine workers (see [06-orchestration.md](architecture/06-orchestration.md)). Synchronous request handlers stay short.
- **Audit trail**: every endpoint that mutates state writes an `agent_actions` row in the same transaction (with `latency_ms` and `llm_trace_id` populated for LLM calls). If you're adding a new agent tool, add the audit-log write at the same time, not later.
- **Mock-first**: every adapter ships a working mock. `MODE=mock` (or per-cap override `LLM_MODE`, `EMAIL_MODE`, etc.) lets the whole stack run with no provider keys.

## What exists now / what doesn't

Both projects are fully built out and installed (deps synced, live Supabase DB migrated — see below). Key facts:

`backend/` has:
- 18 route modules under `apps/api/routes/` mounted at `/api/*` (events, coordination, drafts, threads, live SSE, booker portal, quotes, admin, dayof, webhooks, catalogs, …), `/health` (liveness, no I/O) + `/ready` (DB probe)
- `apps/api/auth.py` — Supabase JWT validation (HS256 + JWKS), DB-backed admin auth (`admins` table OR `ADMIN_EMAILS` fallback); `AUTH_DISABLED=true` dev bypass refused at boot under `APP_ENV=production`
- `core/safety.py` `assert_production_safety()` — under `APP_ENV=production` refuses to boot with `AUTH_DISABLED`, default/missing secrets, mock email/payments/storage modes, non-`real` LLM mode, or unverified real inbound webhooks
- In-process asyncio engine (`apps/workers/engine.py`): 5 tick loops, Postgres advisory-lock leader election **with re-election** (followers retry every `ENGINE_LEADER_RETRY_SECONDS`; leader health-checks its lock connection), graceful drain
- Service adapters under `services/<cap>/` — real implementations exist for llm (Anthropic), email (Resend), email inbound (Postmark), storage (R2), payments (Stripe, checkout/payouts still stubbed), identity (Supabase admin), sourcing/places/geocoding; **calendar / doc_parse / esign / flights / hotels remain `NotImplementedError` stubs** — their `*_MODE` must stay `mock` in prod
- Deploy artifacts: `Dockerfile`, `fly.toml` (app `ellie-backend`), `DEPLOY.md` (the runbook), `CI_BASELINE.md`, `.github/workflows/ci.yml` (ruff + mypy --strict + offline pytest + DB-integration on throwaway pgvector Postgres + docker boot check, all green and required; opt-in Fly deploy job)
- `conftest.py` **guards against remote DBs**: DSNs pointing at Supabase are blanked unless `ALLOW_TESTS_AGAINST_REMOTE=1`, so local `uv run pytest` runs the offline suite and DB-gated tests skip. Never run the DB suites against the live project.

`web/` has:
- The Ellie planner (`app/(main)/` + `app/_screens/`), login/signup/reset + auth callback, admin console (`app/admin/`, gated by `AdminGate` → backend `/api/admin/me`), public booker preview and quote pages, `proxy.ts` auth gate
- Deploy artifacts: `vercel.json`, `DEPLOY.md`, `.github/workflows/ci.yml` (lint + tsc + build, green); Sentry wired via `instrumentation.ts` / `sentry.*.config.ts`; CSP + security headers in `next.config.ts` (derived from env at build time)

Neither has been **deployed** — Fly app, Vercel project, and email DNS (Resend/Postmark) are unprovisioned. See [DEPLOYMENT-TODO.md](DEPLOYMENT-TODO.md) for the manual launch checklist.

Live DB state (Supabase ref `fdzovkeghzfyrmdmvplh`): `schema_migrations` tracking is in place; apply new migrations with `uv run python -m scripts.apply_migrations`. Check the applied high-water mark against the tree before assuming a table exists — the repo is at 0060, and `markets` (0041) must be applied and seeded or `/api/coverage/markets` returns an empty list and the map draws no coverage blobs. **0059 and 0060 are unapplied as of 2026-08-17**: 0059 widens the `agent_actions` UPDATE guard to permit redaction and adds `events.retention_purge_after`; 0060 adds `couples.terms_version`. The erasure path (`DELETE /api/account`) calls `agent_actions_redaction_marker()`, which 0059 creates — it will error until 0059 is applied.

Note on naming: real-provider files for adapters whose provider name collides with a likely top-level import use the `_real` suffix (`llm/anthropic_real.py`, `payments/stripe_real.py`). Other adapters use the provider name directly (`email/resend.py`, `storage/r2.py`, etc.).
