# Inbound Email Handler

> **Historical note.** This doc originally described a corporate-niche "proposal normalization" agent that parsed PDF rate sheets into a structured `Proposal` schema. The live wedding niche doesn't deal in PDFs — vendors reply by email (or via the booker portal) with short text-only counters. The structured-PDF flow is deferred until a niche pivot brings it back.

## Purpose

Take an inbound reply (Postmark webhook from a venue, OR a `/b/{token}` portal action) and classify it into one of five intents, persist the message, update thread state, and notify the dashboard.

## Inputs

- **Email path**: Postmark inbound webhook payload (raw email — From, To, Subject, Body, headers).
- **Portal path**: a click on `/b/{token}/hold`, `/b/{token}/counter`, `/b/{token}/confirm`, `/b/{token}/talk`.

Both paths funnel through the same handler: `backend/services/inbound/handler.py:handle_inbound(conn, llm, parser, thread_id, body)`.

```mermaid
sequenceDiagram
    participant Booker
    participant API as FastAPI
    participant H as handle_inbound
    participant LLM
    participant DB as Postgres
    participant SSE as Dashboard (SSE)

    alt Email reply
        Booker->>API: POST /webhooks/email/inbound (Postmark)
        API->>API: verify signature + resolve thread_id
    else Portal action
        Booker->>API: POST /b/{token}/hold|counter|confirm|talk
    end
    API->>H: handle_inbound(thread_id, body)
    H->>LLM: classify_reply.md → intent
    LLM-->>H: hold | counter | pass | confirmed | talk
    H->>DB: INSERT outreach_messages + UPDATE thread/candidate
    opt intent == counter
        H->>DB: INSERT outbound_drafts(kind=counter-reply, dispatch_deadline)
    end
    H->>DB: pg_notify rider:event:{id}
    DB-->>SSE: NOTIFY → frame
    H->>DB: INSERT agent_actions(agent.classify_reply)
```

## Output

- `outreach_messages` row (direction=`inbound`, channel=`email | booker_portal`, `status_signal`, `payload`).
- Thread + candidate state updates (`outreach_threads.status`, `hold_until`, `counter_payload`, `counter_is_date_shift`).
- Optional `outbound_drafts` row with `kind='counter-reply'` (when intent is `counter` and auto mode is off — the intercept-banner draft).
- `agent_actions` row (`agent.classify_reply`).
- Postgres NOTIFY on `rider:event:{id}` so the SSE dashboard updates.

## Intent classification

LLM call against [`backend/prompts/classify_reply.md`](../backend/prompts/classify_reply.md). Output is one of:

| Intent | Effect on thread |
|---|---|
| `hold` | `status='interested'`, set `hold_until` from message (or default 24h) |
| `counter` | `status='needs_info'`, set `counter_payload` (fee/date/door split), compute `counter_is_date_shift` |
| `pass` | `status='dropped'` → engine calls `advance_waterfall(reason='inbound_pass')` |
| `confirmed` | `status='estimate_received'+confirmed`, lock candidate, release gated tracks |
| `talk` | `status='needs_info'` + call `CalendarClient.create_event` |

The classifier is intentionally a small/cheap model in production (Haiku-tier). Ambiguous results fall back to a `talk` intent (safer default — surfaces to the user).

## Producing counter-reply drafts

When intent is `counter`:

- If `negotiation_mode='auto'` and the counter clears the auto-accept policy (`_fits_tier2`): auto-accept directly, no draft generated. **Today** that policy only checks a fee floor *if one is present*, and no fee-floor column is persisted yet — so an auto-mode couple with a prefs row auto-accepts. See [05-agent-negotiation.md](05-agent-negotiation.md).
- Otherwise generate an `outbound_drafts` row:
  - `kind='counter-reply'`
  - `original_body` = LLM-rendered initial response
  - `dispatch_deadline = now() + (1.5s if auto else 5min)` — the **intercept window**
- Background worker `auto_dispatch_drafts` picks up the row at the deadline (see [06-orchestration.md](06-orchestration.md)).

This is the durable backing for the intercept banner — the user has a fixed window to edit/cancel/send-now before the engine auto-dispatches.

## Webhook vs sandbox

Two entry points share the same `handle_inbound` function:

1. `POST /webhooks/email/inbound` — production path. Verifies Postmark signature, resolves `thread_id` from plus-addressed `reply+{thread_id}@…` or `In-Reply-To` lookup against `outreach_messages.payload.message_id`.
2. `POST /api/events/{id}/parse-inbound` — dashboard sandbox. Lets the user paste body text + pick a preset (`shift|hold|pass`) to test the same handler. Feature-flagged off in production via `PARSE_INBOUND_SANDBOX`.

## Date-shift cascade

If the counter is a date-shift (`counter_is_date_shift=true`) and the user accepts via `POST /api/events/{event_id}/coordination/{item_id}/candidates/{candidate_id}/accept` with `resync_target_date`:

- `events.brief.target_date` updated.
- Every **other** track resets to `planning` + regenerates initial drafts in a single transaction.
- NOTIFY `resync` event so the dashboard cascade UI fires.

Implementation lives in `services/coordination/engine.py:cascade_resync`.

## Implementation status — built

- `services/email_inbound/` — Protocol + mock parser + Postmark real impl built.
- `services/inbound/handler.py` — built; shared by the sandbox (`POST /api/events/{id}/parse-inbound`) and the webhook (`POST /webhooks/email/inbound`). Covered by `tests/test_webhooks.py` + `tests/test_live.py`.
- `outreach_messages` table — created in `0004`.
- `apps/api/routes/webhooks.py` — built (inbound + delivery), signature-verified, returns 200 always.
- `classify_reply.md` prompt template — present at `backend/prompts/classify_reply.md`.

## Evaluation

- Golden set of ~100 hand-labeled real venue replies → classifier accuracy.
- Track field-level accuracy on counter extraction (fee, door_split, date).
- Block prompt/model changes that regress eval scores.
