# 11 — Remaining Work & Email-Out Mock Testing

> ⚠️ **Historical snapshot (RIDER era).** Dated point-in-time handoff from before the wedding pivot. Counts and "remaining work" below describe the **RIDER** build (e.g. "49 endpoints, 6 migrations, 4 engine workers", `web/app/rider/` 8-step prototype) and are **not** current — today: 10 migrations, 13 route modules, 5 engine loops, and the 7-step **Ellie** planner under `web/app/(main)/`. Several "remaining" items here have since shipped (Resend/Postmark/R2/Voyage real adapters, the booker portal). For current state see [00-overview.md](00-overview.md), [01-core-stack.md](01-core-stack.md), and the code.

> Written 2026-06-06. Snapshot of what's actually built vs. what's left, with a
> focus on the **email-out systems** and how to exercise them in a mock
> environment. Supersedes the stale "What exists now / what doesn't" section of
> [../CLAUDE.md](../CLAUDE.md) — that file predates Phases 3–8.

---

## 1. TL;DR

- **The backend is feature-complete in mock mode.** All 8 phases of
  [09-rider-api-implementation-plan.md](09-rider-api-implementation-plan.md)
  shipped: 49 endpoints, 6 migrations, 13 service adapters, 4 engine workers,
  ~141 tests. CLAUDE.md still describes the pre-Phase-3 state and is wrong about
  "44 endpoints pending."
- **The email-out pipeline is fully wired end-to-end in mock mode** — draft →
  gatekeeper transmit → dispatch → thread log → escalation → inbound reply →
  state machine → auto-dispatch → gated release. See §3 for the full inventory.
- **What's left is "real," not "mock":** every third-party provider is a
  `NotImplementedError` stub (10 of them, including `email/resend.py`), the
  frontend is fully mocked and not wired to the API, and there's no live DB.
- **Testing blocker right now:** the `DATABASE_URL` in `backend/.env` points at a
  dead Supabase project (`tenant postgres.fdzovkeghzfyrmdmvplh not found`), and
  this machine has no local Postgres or Docker. The pure-mock adapter tests pass;
  the DB-backed email flow (the interesting part) cannot run until a Postgres is
  available. See §4.

---

## 1b. Live end-to-end verification (2026-06-06)

Ran the **real** email loop against a live Neon/Supabase DB, real **Resend** (out)
and real **Postmark** (in) — **no DNS required**:

- **Outbound**: pitch dispatched via Resend (`provider=resend`, real message-id),
  landed in a Gmail inbox via `EMAIL_OVERRIDE_TO`.
- **No-DNS inbound**: used Postmark's built-in inbound address
  (`EMAIL_REPLY_ADDRESS=<hash>@inbound.postmarkapp.com`) + a cloudflared tunnel to
  the local webhook. A Gmail reply → Postmark → `POST /webhooks/email/inbound 200`.
- **State machine + gating**: the "holding the date" reply classified as **hold**,
  flipped the venue thread to `interested`, and **auto-released the 2 gated tracks**
  (marketer + rental) as real Resend sends. Confirmed via `/threads`.

Fix made during the run: the reply-to local part exceeded RFC 5321's 64-char limit
(Postmark's 32-char hash + `+` + 36-char UUID = 69 → Resend HTTP 422). Resolved by
encoding the thread id as a compact **base62 ref** (`core/threadref.py`, ≤22 chars);
the parser decodes MailboxHash / `+sub-address` back to the UUID.

## 2. Verified current state (2026-06-06)

| Area | State | Evidence |
|---|---|---|
| Mock email adapters (`send`, inbound `parse`) | ✅ pass, no DB needed | `pytest tests/test_adapters.py::test_email_send_mock ...` → 2 passed |
| Full DB-backed flow (engine, gatekeeper, threads, webhooks) | ⚠️ blocked | 48 tests **error** at connection: `asyncpg ... tenant ... not found` |
| Real providers | ❌ not implemented | 10 `NotImplementedError` stubs (see §5) |
| Frontend ↔ backend wiring | ❌ mocked only | `web/app/rider/` is fully mocked (per CLAUDE.md) |
| Local infra (Postgres/Docker) | ❌ absent | `docker`, `psql`, `pg_ctl` all NOT FOUND |

---

## 3. Email-out system inventory (what "all the email systems" means)

Every surface that sends, receives, or routes mail. All run in mock today.

### Outbound (sending)
1. **Outbound adapter** — `services/email/` (`protocol.py` / `mock.py` / `resend.py`).
   `get_email_client()` resolves `EMAIL_MODE` → mock (logs + returns
   `mock_msg_<hash>`) or real (Resend, **stub**).
2. **Draft generation** — `services/coordination/drafts.py:generate_initial_draft`.
   One LLM call against `prompts/draft_email.md`, safe-`format_map` fill, persisted
   as an `outbound_drafts` row (`status='drafted'`). Kinds: `initial`,
   `counter-reply`, `auto-advance`.
3. **Dispatch pipeline** — `drafts.py:dispatch_draft`. Ensures a thread exists,
   mints a per-thread booker link, calls `email_client.send(...)`, logs an
   outbound `outreach_messages` row, marks the draft `sent`, schedules the
   sequential escalation timer.
4. **Gatekeeper transmit** — `routes/drafts.py`:
   `POST /api/events/{id}/gatekeeper/transmit` sends ungated tracks (venue +
   instruments) immediately, holds gated (marketer + rental). Plus per-draft
   `PATCH` (edit), `POST /send` (Send now), `POST /cancel`.
5. **Manual thread reply** — `routes/threads.py`:
   `POST /api/threads/{id}/messages` (the "Counter back" composer).
6. **Engine auto-dispatch** — `apps/workers/engine.py:auto_dispatch_drafts` (5s
   loop): sends drafts whose intercept window elapsed. Plus `tick_hold_expiries`,
   `tick_sequential_escalations`, `release_gated_sweep`.
7. **Gated release** — `services/coordination/gating.py:release_gated_items`:
   dispatches held marketer/rental drafts once the venue locks.

### Inbound (receiving → drives outbound)
8. **Inbound parser** — `services/email_inbound/` (`mock.py` template presets;
   `postmark.py` real-payload mapper).
9. **Inbound state machine** — `services/inbound/handler.py:handle_inbound`:
   classifies intent (`hold`/`counter`/`pass`/`confirmed`/`talk`), persists the
   message, mutates thread/candidate state, drafts counter-replies, NOTIFYs the
   live dashboard. Shared by the sandbox and the webhook.
10. **Sandbox** — `routes/live.py`: `POST /api/events/{id}/parse-inbound`
    (presets `shift` / `hold` / `pass`), gated by `PARSE_INBOUND_SANDBOX=true`.
    This is the primary mock-testing entry point for the reply loop.
11. **Webhooks** — `routes/webhooks.py`: `POST /webhooks/email/inbound`
    (Postmark) and `POST /webhooks/email/delivery` (Resend/Postmark delivery
    events: delivered/bounced/complained). Signature checks in
    `services/inbound/signature.py` (dev-accept when no secret set).

---

## 4. How to test all email-out systems in a mock environment

The mock adapters work standalone, but the **full pipeline is DB-backed** — the
draft table, threads, candidates, and message log all live in Postgres. So the
one prerequisite is a reachable Postgres. The current `.env` `DATABASE_URL` is
dead and there's no local DB engine on this machine.

### Step 0 — provide a Postgres (pick one)
- **Free hosted** (fastest, zero install): create a Supabase or Neon project,
  copy the connection string into `backend/.env` as both `DATABASE_URL` and
  `DIRECT_DATABASE_URL` (the SSE relay needs a direct, non-pooled connection).
- **Local Postgres**: install Postgres 15+, `createdb rider`, point both URLs at
  `postgresql://localhost:5432/rider`.
- **Docker**: `docker run -e POSTGRES_PASSWORD=dev -p 5432:5432 postgres:16`.

Migrations apply automatically: `conftest.py` runs every `db/migrations/*.sql`
once per session when `DATABASE_URL` is set, and they're idempotent.

### Step 1 — run the mock test suite (no provider keys needed)
```bash
cd backend
uv sync
uv run pytest -q                      # full suite, ~141 tests, MODE=mock
uv run pytest tests/test_adapters.py  # adapter conformance (no DB)
uv run pytest tests/test_engine.py tests/test_gatekeeper.py \
              tests/test_threads.py tests/test_webhooks.py \
              tests/test_live.py tests/test_coordination.py   # the email flow
```
These cover: mock send shape, draft→transmit (gated vs ungated), single-draft
send/cancel, manual reply, inbound presets + intent state machine, counter-reply
drafting, auto-dispatch on elapsed window, gated release, hold expiry, sequential
escalation, Postmark plus-address + In-Reply-To routing, delivery state updates.

### Step 2 — exercise the live flow by hand (mock end-to-end)
```bash
# .env already has MODE=mock, EMAIL_MODE=mock, AUTH_DISABLED=true,
# PARSE_INBOUND_SANDBOX=true, BOOKER_TOKEN_SECRET=<set one>, ENGINE_ENABLED=true
uv run uvicorn apps.api.main:app --reload      # :8000, watch the log for MOCK[email] lines
```
Then drive it (auth disabled → no token needed):
1. `POST /api/artists/me` — create the artist profile.
2. `POST /api/events` with a brief → `POST /api/events/{id}/initialize-engine`
   (builds coordination items + candidates + drafts).
3. `GET /api/events/{id}/gatekeeper` — see the queued drafts.
4. `POST /api/events/{id}/gatekeeper/transmit` — ungated sends fire; watch the
   `MOCK[email]: to=... id=mock_msg_...` log lines (this is "email out").
5. `POST /api/events/{id}/parse-inbound {"preset":"hold"}` — venue holds →
   gated marketer/rental drafts release (more MOCK[email] lines).
6. `POST /api/events/{id}/parse-inbound {"preset":"shift"}` — counter-reply draft
   with an intercept window; let the engine `auto_dispatch_drafts` send it, or
   `POST /api/drafts/{id}/send` to send now.
7. `POST /api/events/{id}/parse-inbound {"preset":"pass"}` — declines, waterfall
   advances, auto-advance pitch drafted + dispatched.
8. Simulate a provider reply: `POST /webhooks/email/inbound` with a Postmark-
   shaped body whose `To` is `reply+{thread_id}@…` (no signature needed — dev
   accept). Confirm it drives the same `handle_inbound` path.

Because `EMAIL_MODE=mock`, nothing leaves the machine — every "send" is a log
line + an `outreach_messages` row. Query `outreach_messages` / `outbound_drafts`
to assert state.

### What was verified for this doc
- ✅ `test_email_send_mock`, `test_email_inbound_mock_templates` — **pass**.
- ⚠️ Everything DB-backed — **errored on the dead DB**, not yet run green here.
  (The suite is written and expected to pass against a live Postgres.)

---

## 5. Remaining work

### A. Email-out gaps fixed (2026-06-06) ✅
These three were fixed in this pass. Adapter-level changes are covered by no-DB
tests (`test_adapters.py`, 18 passing); the dispatch/thread/webhook wiring
compiles + imports clean and is exercised by the DB-backed suite once a Postgres
is connected.
1. **`dispatch_draft` now sets `reply_to`.** Added `core.config.email_reply_domain()`
   (+ `EMAIL_REPLY_DOMAIN` env, default `reply.nowadays.test`) and
   `drafts.reply_to_address()`; both `dispatch_draft` and the manual-reply path
   (`threads.py`) now send `reply_to=reply+{thread_id}@<domain>` and store it on
   the outbound `outreach_messages` row.
2. **Threading headers produced + propagated.** `EmailClient.send` gained
   `in_reply_to` / `references`; `drafts.thread_reply_headers()` derives them from
   the thread's logged message-ids (most-recent inbound → `in_reply_to`, full
   chain → `references`). The Postmark webhook now persists the inbound
   `message_id` + `from_address` into the message payload, so the data the headers
   depend on actually exists. `resend.py` documents how to map them to Resend
   headers when implemented.
3. **`mock_outbox` dropped.** New migration `0007_drop_mock_outbox.sql` removes the
   dead table — every send is already recorded in `outreach_messages`, and wiring
   the pure-sync mock adapter to the DB would have coupled it to Postgres and
   broken parity with the real adapter. `mock.py` docstring updated;
   `test_migrations.py` migration list refreshed (now `0001`–`0007`).

### B. Real provider implementations (9 `NotImplementedError` stubs remaining)
Email-relevant:
- `services/email/resend.py` — ✅ **implemented (2026-06-06).** Resend HTTP send
  via `httpx`; maps `reply_to` + `in_reply_to`/`references` → headers; returns
  Resend's `id` as `message_id` (matches the delivery webhook's `email_id`).
  Requires `RESEND_API_KEY` + `EMAIL_FROM` (Resend-verified sender). Supports
  `EMAIL_OVERRIDE_TO` to redirect all recipients to one inbox for safe testing
  (the system's vendor addresses are synthesized `…@example.com` fakes). Covered
  offline by `tests/test_email_resend.py` (httpx monkeypatched). Caveat: the sync
  protocol means a blocking `httpx.post` per send — fine at v0 volume.
- `services/email_inbound/postmark.py` + `routes/webhooks.py` inbound —
  ✅ **implemented (2026-06-06).** Real **HTTP Basic Auth** (`POSTMARK_INBOUND_USER`
  / `POSTMARK_INBOUND_PASSWORD`, Postmark's recommended scheme), with the HMAC
  secret path kept for a signing proxy and dev-accept when unset
  (`signature.verify_postmark`). Inbound **attachments** are now base64-decoded
  and written to object storage via `store_inbound_attachments()` (keys
  `inbound/{thread_id}/{name}`), threaded onto the persisted message. Covered
  offline by `tests/test_inbound_auth.py`; DB-backed routing already in
  `tests/test_webhooks.py`. Follow-up: run inbound attachments (estimates)
  through `doc_parse`.
- `routes/webhooks.py` delivery — ✅ **implemented (2026-06-06).** Real **Svix**
  verification (`signature.verify_resend`): HMAC-SHA256 over the raw bytes
  `{id}.{timestamp}.{body}` with the `whsec_`-decoded secret (`validate=True`),
  honoring only `v1,<b64>` tokens in `svix-signature`, with a replay-tolerance
  window (`SVIX_TOLERANCE_SECONDS`, default 300); dev-accept when
  `RESEND_WEBHOOK_SECRET` is unset. Offline coverage incl. version + stale-timestamp
  rejection in `tests/test_inbound_auth.py`. (Hardened per adversarial review.)

Non-email real providers:
- `services/storage/r2.py` — ✅ **implemented (2026-06-06).** Cloudflare R2 via
  boto3 (S3-compatible); full `StorageClient` contract incl. presigned PUT/GET.
  Consumed by uploads, artist avatar/tech-rider, inbound attachments. Offline
  tests in `tests/test_storage_r2.py` (presign signs locally); put/get verified
  manually. Caveat: R2 bucket needs a CORS rule for direct browser PUT/GET.
- `services/embeddings/voyage.py` — ✅ **implemented (2026-06-06).** Voyage via
  `httpx` (1024-dim voyage-3). Prep only — no scorer consumes embeddings yet;
  the 1024-vs-384 dim gap matters once a fixed-dim pgvector column is wired.
  Offline tests in `tests/test_embeddings_voyage.py`.

Remaining stubs (each behind its own `*_MODE`, deferred — no route consumes them):
`llm/anthropic_real.py` (keep mock; non-LLM batch), `payments/stripe_real.py`,
`esign/docusign.py` (heavy JWT-OAuth), `calendar/google.py`,
`doc_parse/unstructured.py`, `flights/duffel.py`, `hotels/hotelbeds.py`. See
[external-integrations.md](external-integrations.md) for provider choices.

### C. Frontend wiring
- `web/app/rider/` is a fully-mocked 8-step prototype. Connect it to the live
  API via `lib/api.ts` (gatekeeper, threads, live SSE, parse-inbound sandbox).
- **Booker portal page** — ✅ **implemented (2026-06-06).** Public client route
  `web/app/b/[token]/page.tsx` fetches the offer via `BookerApi` (token-auth, no
  Supabase JWT) and renders the artist/ask/relationship + Hold / Confirm / Counter /
  Request-a-call actions wired to `/b/{token}/...`. `web/proxy.ts` allowlists `/b/`
  so anonymous bookers aren't bounced to `/login`; `BOOKER_LINK_BASE` now points at
  the web app (`http://localhost:3000`). Verified by a clean `next build`. Run the
  web app (`npm run dev`) for the link to resolve.

### D. Infrastructure / ops
- Stand up a real Supabase project; apply migrations `0001`–`0006` to it.
- Configure `DIRECT_DATABASE_URL` (port 5432) for the SSE `LISTEN/NOTIFY` relay.
- Run the engine in prod with `ENGINE_ENABLED=true` (single-leader advisory lock).
- Domain + DNS for the outbound sender and the `reply+…@` inbound domain.

### E. Housekeeping
- Update [../CLAUDE.md](../CLAUDE.md) "What exists now" to reflect Phases 3–8.

---

## 6. Priority order

1. **Unblock testing** — provide a Postgres, run the suite green (§4 Step 0–1).
2. **Fix the mock email-out bugs** — reply-to, threading headers, mock_outbox (§5A).
3. **Implement Resend + Postmark for real** behind `EMAIL_MODE=real` (§5B email).
4. **Wire the frontend** to the live email/thread/gatekeeper surfaces (§5C).
5. **Remaining real providers** as each vertical needs them (§5B rest).
6. **Refresh CLAUDE.md** (§5E).
