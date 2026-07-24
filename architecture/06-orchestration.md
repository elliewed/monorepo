# Orchestration

## What needs to run async, and why

Booking workflows are multi-day async processes with human checkpoints, retries, and external IO at every step. Specifically the engine must:

- Fire timers (hold expiries, sequential escalations, intercept windows) without a user being present.
- Auto-advance the waterfall when a primary candidate drops out.
- Auto-dispatch counter-reply drafts at their `dispatch_deadline`.
- Release gated tracks (rental) when the venue thread locks.
- Resume coherently after process restart — no in-memory timer that vanishes on deploy.

This rules out naive request/response handlers and naive job queues (which don't persist scheduled work).

## v0: in-process asyncio engine

The orchestrator is **5 asyncio polling loops spawned in the FastAPI `lifespan` startup** (gated on `ENGINE_ENABLED=true`), all in the same process as the API, plus the shared `advance_waterfall` routine they (and several endpoints) call.

```
backend/apps/workers/engine.py
  ├── start_engine(app) / run loop         # entrypoint; single-leader via pg_try_advisory_lock(8765432)
  ├── tick_hold_expiries           (10s)   # threads past hold_until → advance_waterfall
  ├── tick_sequential_escalations  (10s)   # rank-1 thread past escalates_at → advance_waterfall
  ├── auto_dispatch_drafts          (5s)   # drafts past dispatch_deadline → dispatch
  ├── release_gated_sweep          (30s)   # safety net for missed NOTIFYs (venue lock → release)
  └── tick_intake_nudges            (1h)   # re-prompt / time out stalled SMS-intake sessions

services/coordination/engine.py
  └── advance_waterfall(item_id, reason)   # shared: called by the loops + booker/coordination endpoints
```

```mermaid
flowchart LR
    subgraph proc["FastAPI process (single leader)"]
        API["request handlers<br/>(booker, coordination, drafts)"]
        L1["tick_hold_expiries (10s)"]
        L2["tick_sequential_escalations (10s)"]
        L3["auto_dispatch_drafts (5s)"]
        L4["release_gated_sweep (30s)"]
        AW["advance_waterfall()"]
    end
    L1 --> AW
    L2 --> AW
    API --> AW
    AW --> PG[("Postgres")]
    L3 --> PG
    L4 --> PG
    API -->|pg_notify| PG
    PG -. "LISTEN (direct conn, 5432)" .-> SSE["SSE relay<br/>per subscriber"]
    SSE -->|"text/event-stream"| Dash([Dashboard])
```

### Single-leader

Multi-worker uvicorn (`--workers N`) means N processes try to spawn the same loops. The first one to acquire `pg_try_advisory_lock(8765432)` wins; the others no-op. The lock is held for the process lifetime; uvicorn shutdown releases it. **The lock attempt MUST happen before the loops are spawned** — not after.

### NOTIFY-driven, polling as a safety net

The engine prefers Postgres `NOTIFY` over polling where possible:

- Mutating endpoints (`/b/{token}/hold`, `/api/threads/.../messages`, `/api/drafts/.../send`) call `notify_event(conn, event_id, event_type, data)` so SSE subscribers see the change immediately.
- The 5-30s polling loops above are a **safety net** for cases where NOTIFY missed (e.g., a deploy mid-NOTIFY) and for time-based triggers that have no event to listen for (hold expiries, dispatch deadlines).

> **Pooler constraint:** `LISTEN/NOTIFY` does **not** relay through the Supabase transaction pooler (port 6543). The SSE relay therefore opens a dedicated **direct** connection (`DIRECT_DATABASE_URL`, port 5432) — never a pooled one — and `notify_event` writes from the API still reach it. Local Postgres works without the split.

### Cost guardrail

`advance_waterfall` checks a per-account LLM spend cap before generating a counter-reply draft. Hitting it pauses with an `approvals` row of `gate_type='cost_cap_exceeded'` rather than silently overspending.

## HITL gates

Implemented as rows in the `approvals` table + state on `outbound_drafts`. Two gates today:

| Gate | Mechanism |
|---|---|
| Gatekeeper transmit | Initial drafts stay in `outbound_drafts.status='drafted'` until the user calls `POST /api/events/{id}/gatekeeper/transmit`. |
| Intercept window | `outbound_drafts.dispatch_deadline` set to `now()+5min` (human mode) when a counter-reply is generated. NOTIFY `pending_draft` → dashboard banner. The user can edit, cancel, or send-now; otherwise `auto_dispatch_drafts` fires at the deadline. |

`approvals` rows back the intercept window so the gate survives the user leaving the page. Live spec: [14-ellie-frontend-api-contract.md](14-ellie-frontend-api-contract.md).

## Outreach thread state machine

State transitions are centralized in `core/state_machine.py` (`assert_transition` raises 409 on an illegal move). A track's rank-1 thread walks this graph; on `dropped`/`pass`/hold-expiry the engine calls `advance_waterfall` to promote the next backup.

```mermaid
stateDiagram-v2
    [*] --> pending
    pending --> sent: transmit / dispatch
    sent --> interested: hold
    sent --> needs_info: counter / talk
    sent --> dropped: pass
    interested --> estimate_received: confirm
    interested --> dropped: hold expired
    needs_info --> estimate_received: accept
    needs_info --> dropped: walk away
    estimate_received --> closed: booked
    dropped --> [*]: advance_waterfall(rank 2→1)
    closed --> [*]
```

## Audit trail

Every engine tick that mutates state writes an `agent_actions` row in the same transaction:

- `engine.tick_hold_expiries`
- `engine.advance_waterfall` (with `reason`)
- `engine.auto_dispatch_draft`
- `engine.release_gated_items`
- `engine.transmit_initial_wave`
- `agent.classify_reply`
- `agent.negotiate.decide`
- `agent.negotiate.auto_accept`

Fields populated: `agent_name`, `action_name`, `input` (JSONB), `output` (JSONB), `latency_ms`, `llm_trace_id` (when LLM was involved). The activity panel and per-event timeline read directly from this table.

## Failure handling

- **Transient** (5xx, timeout): exponential backoff, max 5 retries per task tick.
- **Permanent** (4xx from provider, validation error): pause the affected track, raise an `approvals` row for the user.
- **LLM budget exceeded**: pause with `gate_type='cost_cap_exceeded'`.
- **Crash mid-transaction**: asyncpg holds the row lock until the connection drops; the next tick retries.

## Future: Temporal

The architecture docs originally specced [Temporal](https://temporal.io) for durable workflows. The in-process engine above covers v0 needs at much lower infra complexity (no Temporal Cloud, no separate worker pool, no signal-wait DSL). Switch to Temporal when:

- Workflows exceed a single Postgres advisory lock (multi-region, sharded).
- You need a workflow visualizer for non-engineering staff.
- LLM spend per workflow needs first-class budget primitives.

Migration path: each tick function becomes a Temporal activity; the per-event waterfall becomes a `PlanEventWorkflow` with `signal-wait` steps for the HITL gates. Nothing in the data model changes — `outbound_drafts.dispatch_deadline` and `outreach_threads.escalates_at` both translate cleanly to Temporal timers.

For reference, the originally specced shape was:

```
PlanEventWorkflow(event_id)
├─ activity: ensure_items_for_event
├─ activity: populate_candidates
├─ signal-wait: gatekeeper_transmit
├─ child workflow per track: TrackOutreachWorkflow
│   ├─ activity: dispatch_draft
│   ├─ signal-wait: inbound_received (timer: wait_hours)
│   ├─ activity: classify_reply
│   ├─ activity: negotiate.decide
│   └─ emits track_locked signal to parent
├─ wait for all tracks locked OR deadline
└─ activity: post-booking finalization
```

See [01-core-stack.md](01-core-stack.md) for the deployment topology that would result.
