# 12 — Backend Handoff (remaining work)

> ⚠️ **Historical snapshot (RIDER era).** Dated point-in-time handoff from before the wedding pivot. References to RIDER, `08`/`09` as the live contract, and counts like "7 migrations / 4 engine workers" are **not** current — today: 10 migrations (`0010` drops the artist tables), 13 route modules, 5 engine loops, and the live contract is [14-ellie-frontend-api-contract.md](14-ellie-frontend-api-contract.md). The provider-status table below is broadly still accurate. For current state see [00-overview.md](00-overview.md) / [01-core-stack.md](01-core-stack.md).

> Written 2026-06-06. Hand this to a session continuing **backend** work. Pair
> with [11-remaining-work-and-email-testing.md](11-remaining-work-and-email-testing.md)
> (detailed history of the email subsystem + the non-LLM provider batch) and the
> frontend handoff [13-frontend-handoff.md](13-frontend-handoff.md).

## Orientation

FastAPI backend in `backend/`. Mock-first: every external capability is an
adapter (`services/<cap>/` = Protocol + mock + real). `LLM_MODE=mock` is the
intended default — the inbound reply classifier is keyword-based, so the whole
flow runs with **zero LLM calls**. Read order for a newcomer:
1. [00-overview.md](00-overview.md), [06-orchestration.md](06-orchestration.md),
   [08-api-contract.md](08-api-contract.md), [09-rider-api-implementation-plan.md](09-rider-api-implementation-plan.md).
2. [11](11-remaining-work-and-email-testing.md) for what's real vs mock today.
3. [external-integrations.md](external-integrations.md) for provider choices.

All 8 build phases shipped (~49 endpoints, 7 migrations, 4 engine workers). The
email loop is **real and verified live** (Resend out, Postmark in, no DNS).

## Provider status (what's real)

| Capability | Mode | State |
|---|---|---|
| LLM (`services/llm`) | mock | real `anthropic_real.py` is a stub — **kept mock by design** |
| Email out (`services/email`) | real ✅ | Resend (`resend.py`); `EMAIL_OVERRIDE_TO` redirects to one inbox for testing |
| Email inbound (`services/email_inbound`) | real ✅ | Postmark parser + Basic-Auth + attachment→storage |
| Delivery webhook (`services/inbound/signature`) | real ✅ | Svix verification (`verify_resend`) |
| Storage (`services/storage`) | real ✅ | Cloudflare R2 (`r2.py`, boto3); verified live |
| Embeddings (`services/embeddings`) | real ✅ (prep) | Voyage (`voyage.py`); **no consumer yet** |
| Geocoding (`services/geocoding`) | real avail | Nominatim (`nominatim.py`) |
| Payments (`services/payments`) | mock | Stripe stub — **deferred (no route consumes it)** |
| E-sign (`services/esign`) | mock | DocuSign stub — **deferred (heavy JWT-OAuth, unused)** |
| Calendar/doc_parse/flights/hotels | mock | stubs — deferred per vertical |

## How to run & test

```bash
cd backend
uv sync
uv run uvicorn apps.api.main:app --reload          # :8000, Swagger at /docs
EMAIL_MODE=mock LLM_MODE=mock uv run pytest -q      # full suite (see landmines)
DATABASE_URL= uv run pytest -q                      # offline subset only (DB tests skip)
```

### ⚠️ Landmines (read before debugging)
1. **`.env` is not hot-reloaded.** The app calls `load_dotenv(override=False)` at
   startup; `uvicorn --reload` restarts on `.py` changes but keeps the original
   `os.environ`, so a changed `.env` value (e.g. `STORAGE_MODE`, `BOOKER_LINK_BASE`)
   **won't apply until a full Ctrl+C restart.** Always restart after editing `.env`.
2. **Don't run the suite with `EMAIL_MODE=real`.** The live `.env` sets it; the
   DB-backed tests would fire real Resend emails to `EMAIL_OVERRIDE_TO` and the
   mock-assert tests fail. Always prefix `EMAIL_MODE=mock` (the two pure-mock
   adapter tests already force it; the rest don't).
3. **The remote (Neon/Supabase free-tier) DB is ~90 ms/query** and the pooler
   forces `statement_cache_size=0`; `conftest.py` re-applies all migrations per
   session and has hit a Postgres **statement-timeout** on the migration batch.
   The full DB suite can take ~10 min or error on migration. For fast/green test
   runs use a **local Postgres** (`createdb rider`, point both URLs at it). The
   offline subset (no DB) runs in seconds.
4. **Vendor emails are synthesized fakes** (`booking@<slug>.example.com`) until
   real vendor ingestion lands — keep `EMAIL_OVERRIDE_TO` set for any real send.
5. **Webhooks need a public URL** in dev: `cloudflared tunnel --url http://localhost:8000`.
   The API runs `AUTH_DISABLED=true` — stop the tunnel when not testing.

## Remaining backend work (prioritized)

### A. Finish the live email/infra wiring (small, high value)
1. **Resend delivery webhook (live).** Code is done; configure the endpoint in
   the Resend dashboard → URL = `<tunnel>/webhooks/email/delivery`, copy the
   `whsec_…` into `RESEND_WEBHOOK_SECRET`, trigger a bounce (`bounced@resend.dev`),
   confirm `outreach_messages.payload.delivery_state` updates.
2. **Resend domain verification.** Add a domain + SPF/DKIM DNS in Resend, set
   `EMAIL_FROM` to a verified sender, drop `EMAIL_OVERRIDE_TO` → email real venues.
3. **Postmark production inbound (optional).** Move off the built-in inbound
   address to a custom domain: set Postmark inbound domain + MX on
   `reply.<yourdomain>`; switch `EMAIL_REPLY_ADDRESS`→`EMAIL_REPLY_DOMAIN` form.

### B. Feature follow-ups
4. **doc_parse of inbound attachments.** Reply attachments now land in R2
   (`inbound/{thread_id}/…`, see `services/email_inbound/postmark.store_inbound_attachments`).
   Wire `services/doc_parse` to parse estimate PDFs into structured offer terms
   feeding the negotiation state machine (`services/inbound/handler.py`).
5. **Svix replay-tolerance** is implemented (`SVIX_TOLERANCE_SECONDS`, default
   300). If you front Postmark with a Svix-style signer, mirror the same.
6. **Real LLM** (`services/llm/anthropic_real.py`) — when you want AI-written
   pitch copy + structured reply classification instead of the mock template
   ("KAIRO NULL" placeholder). Use the `anthropic` SDK (already a dep) + prompt
   caching; keep the `LLMClient` Protocol. The mock substring-matches prompt →
   `prompts/*.md`; the real path generates finished prose (the `{placeholder}`
   fill in `services/coordination/drafts.py` becomes a no-op).
7. **Payments (Stripe) / E-sign (DocuSign)** — only when a route needs them
   (attendee checkout / vendor payouts / contracts). Both stubs match their
   Protocols; DocuSign needs JWT-grant OAuth from scratch (`pyjwt` is available).

### C. Ops / hardening
8. **Engine in prod:** `ENGINE_ENABLED=true` (single-leader Postgres advisory
   lock in `apps/workers/engine.py`); needs `DIRECT_DATABASE_URL` for the SSE
   `LISTEN/NOTIFY` relay.
9. **Observability:** `LANGFUSE_*` / `SENTRY_DSN` are env stubs — wire if needed.
10. **Embeddings consumer:** Voyage is real but unused. When matching uses
    pgvector, fix the column dimension to the active mode (**real 1024 vs mock 384**).

### D. Housekeeping
11. **Refresh `../CLAUDE.md`** "What exists now" — it predates Phases 3–8 and the
    real providers (still says "44 endpoints pending", every provider a stub).

## Files changed in the latest batch (for review/context)
- `services/storage/r2.py` (R2, new) + `tests/test_storage_r2.py`
- `services/embeddings/voyage.py` (Voyage, new) + `tests/test_embeddings_voyage.py`
- `services/inbound/signature.py` (`verify_resend` → real Svix; `verify_postmark` Basic-Auth)
- `services/email/resend.py` (Resend send), `services/email_inbound/postmark.py` (attachments + MailboxHash)
- `services/coordination/drafts.py` (`reply_to_address`, `thread_reply_headers`), `core/threadref.py` (new)
- `apps/api/routes/webhooks.py` (Svix headers + attachment storage)
- `db/migrations/0007_drop_mock_outbox.sql`, `pyproject.toml` (+`boto3`), `.env.example`
- Tests: `test_inbound_auth.py`, `test_email_resend.py`, `test_adapters.py`

## Verification
```bash
# offline (fast): R2 presign, Svix, Voyage, adapters
DATABASE_URL= uv run pytest tests/test_storage_r2.py tests/test_embeddings_voyage.py \
   tests/test_inbound_auth.py tests/test_adapters.py tests/test_email_resend.py -q
# email-flow regression (needs a responsive Postgres):
EMAIL_MODE=mock uv run pytest tests/test_webhooks.py tests/test_gatekeeper.py -q
```
Live smoke tests already passed this session: R2 put/get/head/presign/delete, and
the inbound-webhook-with-attachment → R2 path end-to-end.
