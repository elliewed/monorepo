# Architecture Overview

## What the system does

Single-tenant SaaS that automates a multi-party booking workflow end-to-end: takes a brief, sources counterparties across multiple coordinated tracks, runs personalized outreach, parses inbound replies, runs negotiations under a configurable automation policy, and surfaces a live dashboard with HITL gates.

**Live niche: WEDDING** — *Ellie*, a couple-side wedding-planning product. The couple files an event brief; the engine coordinates parallel vendor tracks (venue, catering, photo, florals, music, officiant, cake, beauty, stationery, rentals), runs the negotiation, and books each vendor. See [14-ellie-frontend-api-contract.md](14-ellie-frontend-api-contract.md) for the live API surface. (The product began as **RIDER**, a music-booking product, since fully removed; [08-api-contract.md](08-api-contract.md) and [09-rider-api-implementation-plan.md](09-rider-api-implementation-plan.md) are the **deprecated** RIDER contracts, kept for history.)

The architecture stays niche-neutral wherever possible: `vendors` is generic with a `vendor_type` discriminator, `EventBrief.extras` carries niche-specific fields, and the coordination/orchestration layer is the same shape regardless of vertical.

## Current state (implemented)

- **Backend** (`backend/`): FastAPI + asyncpg + Supabase JWT auth. ~52 REST/SSE routes + signed email/SMS webhooks, **10 migrations** (`0001`–`0010`), **13 provider adapters** (Protocol + mock + real), and **5 engine worker loops**. Suite passing against a real Supabase DB.
- **Frontend** (`web/`): Next.js 16 App Router. Events-list landing → 7-step planner (Brief · Venue · Vendors · Styling · Confirm · Review · Live) → live dashboard, with a map-based location/radius picker and a post-transmit lock. See [10-frontend-flow.md](10-frontend-flow.md).
- **Geo / travel-radius matching**: the venue, local vendors (catering, photo, florals, music, officiant, cake, beauty, stationery), and rentals are matched by real great-circle distance from a couple-picked origin. Geocoding via a `services/geocoding/` adapter (mock table + OSM Nominatim). See [02-agent-venue-sourcing.md](02-agent-venue-sourcing.md) and [external-integrations.md](external-integrations.md).

## System context

```mermaid
flowchart LR
    Couple([Couple]) -->|browser| Web["Next.js 16 web<br/>(Vercel)"]
    Booker([Venue booker]) -->|/b/&lcub;token&rcub; link| Web
    Web -->|"REST + JWT"| API["FastAPI API"]
    Web <-->|"SSE (text/event-stream)"| API
    API <--> PG[("Postgres<br/>Supabase + pgvector")]
    API --> R2[("Cloudflare R2<br/>presigned URLs")]
    Engine["Engine worker loops<br/>(same process)"] <--> PG
    API -. "LISTEN/NOTIFY" .-> Engine
    API --> Providers["Provider adapters<br/>email · llm · calendar · geocoding · …"]
    Postmark([Postmark inbound]) -->|webhook| API
    Resend([Resend delivery]) -->|webhook| API

    classDef ext fill:#1f1f1f,stroke:#00ff66,color:#fff;
    class PG,R2,Providers,Postmark,Resend ext;
```

## High-level booking flow

```mermaid
flowchart TD
    A[Brief + origin/radius] --> B["ensure_items_for_event<br/>1 coordination_item per track"]
    B --> C["populate_candidates<br/>rank 1..4 per item (distance-gated)"]
    C --> D["generate_initial_draft<br/>rank-1 pitch per track"]
    D --> E{{"Gatekeeper review<br/>(HITL gate)"}}
    E -->|Approve & transmit| F["Dispatch ungated wave<br/>venue + vendors"]
    F --> G["Inbound replies parsed<br/>hold / counter / pass / confirm / talk"]
    G --> H{Auto or human?}
    H -->|auto + fits tier-2| I[Auto-accept]
    H -->|else| J["Counter-reply draft<br/>+ intercept window"]
    G --> K["Timers: hold expiry,<br/>sequential escalation"]
    K --> L["advance_waterfall<br/>promote rank 2 → 1"]
    I --> M["Venue locks → release<br/>gated tracks (rental)"]
    M --> N[Date-shift cascade if accepted]
    N --> O([Booked])
```

## Major subsystems

| Subsystem | Responsibility | File |
|---|---|---|
| Core stack | Web app, API, DBs, storage, schema | [01-core-stack.md](01-core-stack.md) |
| Sourcing + coordination | Multi-track matching (geo-aware) + initial drafts | [02-agent-venue-sourcing.md](02-agent-venue-sourcing.md) |
| Voice agent | Phone calls — **deferred indefinitely** | [03-agent-voice.md](03-agent-voice.md) |
| Inbound email handler | Parse counters / holds / confirms from replies | [04-agent-estimate-normalization.md](04-agent-estimate-normalization.md) |
| Negotiation agent | Counter-replies under auto/human mode + tier-2 prefs | [05-agent-negotiation.md](05-agent-negotiation.md) |
| Orchestration | In-process engine worker loops + HITL gates (Temporal as future state) | [06-orchestration.md](06-orchestration.md) |
| Compute & infrastructure | Topology, sizing per scale tier, deployment, observability, DR | [07-compute-infrastructure.md](07-compute-infrastructure.md) |
| API contract (live) | Frontend → backend endpoint inventory (Ellie) | [14-ellie-frontend-api-contract.md](14-ellie-frontend-api-contract.md) |
| API contract (deprecated) | Original RIDER endpoint inventory — historical | [08-api-contract.md](08-api-contract.md) |
| RIDER API implementation plan (deprecated) | Phased build plan — historical | [09-rider-api-implementation-plan.md](09-rider-api-implementation-plan.md) |
| Frontend flow | Events list, wizard, post-transmit lock, map picker | [10-frontend-flow.md](10-frontend-flow.md) |
| External integrations | Third-party API providers | [external-integrations.md](external-integrations.md) |

## Cross-cutting concerns

- **Event record as single source of truth.** Every track (coordination_item), candidate, message, and draft links back to one `events.id`.
- **Adapter isolation.** Every third-party API goes through `services/<capability>/` (Protocol + mock + real). Business logic never imports vendor SDKs directly.
- **HITL gates.** The Gatekeeper review screen and the "intercept window" before auto-dispatch are first-class workflow steps backed by the `approvals` table + `outbound_drafts` state.
- **Audit trail.** Every mutating endpoint writes an `agent_actions` row in the same transaction, including LLM trace IDs and latency.
- **Real-time updates.** Dashboard subscribes via SSE (`text/event-stream`) backed by Postgres `LISTEN/NOTIFY` on `rider:event:{id}` channels.
- **Mock-first.** `MODE=mock` (or per-cap `LLM_MODE`, `EMAIL_MODE`, `GEOCODING_MODE`, …) runs the whole stack with no provider keys.

## Read order

1. This file
2. [06-orchestration.md](06-orchestration.md) — how engine workers + HITL gates glue together
3. [01-core-stack.md](01-core-stack.md) — code/data layer
4. [14-ellie-frontend-api-contract.md](14-ellie-frontend-api-contract.md) — the live frontend ↔ backend surface (08 is the deprecated RIDER contract)
5. [10-frontend-flow.md](10-frontend-flow.md) — the web app's screens, wizard, and lock
6. [07-compute-infrastructure.md](07-compute-infrastructure.md) — production compute, deployment topology, sizing tiers
7. Agent files (02, 04, 05) in any order
8. [external-integrations.md](external-integrations.md) — when wiring providers
9. [09-rider-api-implementation-plan.md](09-rider-api-implementation-plan.md) — historical build plan (delivered)
