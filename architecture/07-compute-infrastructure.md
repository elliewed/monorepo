# Compute & Infrastructure

Reference document covering everything required to run this system in production: total compute, deployment topology, sizing per scale tier, network shape, observability, disaster recovery, and security.

Assumes the **single-tenant SaaS** positioning. The live niche is **wedding** (*Ellie* wedding planning) — see [00-overview.md](00-overview.md).

## v0 vs Growth shape

This doc describes the **Growth shape** as the target. The **v0 shape** (current build, see [09-rider-api-implementation-plan.md](09-rider-api-implementation-plan.md)) collapses some of the topology to fit one FastAPI process:

| Layer | v0 | Growth |
|---|---|---|
| API | 1 × FastAPI container | N × FastAPI pods behind LB |
| Workers | Same process as API (asyncio engine, advisory-lock leader) | Separate pool, Temporal-driven |
| Orchestrator | In-process asyncio loops + Postgres `LISTEN/NOTIFY` | Temporal Cloud |
| Real-time | SSE via dedicated asyncpg connection per subscriber | Same, scaled |
| Voice/telephony | **Deferred indefinitely** — no voice integrations active. SMS (Twilio) *is* wired for the SMS booking-intake flow (`services/messaging/`) | (see [03-agent-voice.md](03-agent-voice.md) if voice is revived) |

Below, sizing tables include voice line items for historical completeness; treat voice as deferred until/unless telephony returns. SMS intake is live.

---

## 1. Compute shape — three things to know upfront

1. **No GPUs required.** Every ML capability (LLM, embeddings) is third-party API. The system buys intelligence, never hosts it. This eliminates ~70% of typical AI-product ops complexity (model servers, GPU pooling, batch jobs, model versioning).
2. **Almost entirely I/O-bound.** Servers route bytes; the slow paths are LLM calls, DB queries, and external HTTP. Tiny instances scale further than intuition suggests.
3. **No real-time constraints.** Workflows run for hours to weeks with human gates. Latency tolerance is measured in seconds, not milliseconds. Cold starts are tolerable. Single-region is fine.

Together, this is one of the cheapest-per-customer compute shapes a software product can have. The variable cost at scale is almost entirely LLM API consumption, not server compute.

---

## 2. Topology

### High-level data flow

```mermaid
flowchart TB
    User([End User])
    Vercel["Vercel (Edge)<br/>Next.js Web<br/>proxy.ts auth gate"]
    API["Fly.io / Render<br/>FastAPI tier"]
    Workers["Fly.io / Render<br/>Temporal workers"]
    Temporal[("Temporal Cloud<br/>Workflows")]
    DB[("Supabase Postgres<br/>pgvector + Auth + RLS")]
    R2[("Cloudflare R2<br/>PDFs + media")]
    Redis[("Upstash Redis<br/>cache + rate limits")]
    Anthropic[("Anthropic Claude API")]
    Resend[("Resend<br/>email send")]
    Stripe[("Stripe<br/>payments")]
    Esign[("DocuSign<br/>e-signature")]

    User -->|HTTPS| Vercel
    Vercel -->|JWT-authed fetch| API
    API -->|asyncpg pool| DB
    API -->|HTTPS| Anthropic
    API -->|HTTPS| Resend
    API -->|signals + queries| Temporal
    API --> R2
    API --> Redis
    Workers -->|polls task queues| Temporal
    Workers --> DB
    Workers --> Anthropic
    Workers --> Resend
    Workers --> Stripe
    Workers --> Esign
    Workers --> R2
```

### ASCII fallback (for terminals without Mermaid rendering)

```
                  ┌─────────────────────────┐
                  │  User Browser           │
                  └────────────┬────────────┘
                               │ HTTPS
                               ▼
                  ┌─────────────────────────┐
                  │  Vercel (CDN+Edge)      │
                  │  Next.js + proxy.ts     │
                  └────────────┬────────────┘
                               │ JWT-authed fetch
                               ▼
                  ┌─────────────────────────┐    ┌────────────────────┐
                  │  Fly.io: FastAPI tier   │◄──►│  Supabase Postgres │
                  │  (N stateless pods)     │    │  pgvector + Auth   │
                  └────┬───────────────┬────┘    └────────────────────┘
                       │               │                  ▲
                       ▼               ▼                  │
                  ┌─────────┐    ┌──────────┐             │
                  │ R2 / S3 │    │ Anthropic│             │
                  │ Storage │    │ Claude   │             │
                  └─────────┘    └──────────┘             │
                       ▲                                  │
                       │                                  │
                  ┌────┴─────────────────────────┐        │
                  │  Fly.io: Worker tier         │────────┘
                  │  (Temporal activity workers) │
                  └──────────────┬───────────────┘
                                 │ polls
                                 ▼
                  ┌─────────────────────────┐
                  │  Temporal Cloud         │
                  │  workflow orchestration │
                  └─────────────────────────┘
```

### Why this split

- **Web (Vercel)** — static + server components, edge-cached, owns auth UI and JWT acquisition.
- **API (Fly.io / Render)** — stateless FastAPI pods. Public surface; mediates DB access; runs short request-response logic. **v0: also hosts the engine workers as asyncio tasks** (single-leader via `pg_try_advisory_lock`).
- **Workers (Fly.io / Render)** — **Growth-shape only.** Separate pool of containers that poll Temporal task queues. Long-running activities (LLM calls, email sends, PDF parsing) run here. No public ingress. v0 collapses this into the API pod.
- **Postgres (Supabase)** — single source of truth. pgvector for vendor search. Supabase Auth issues JWTs the API validates. SSE subscribers also open dedicated `asyncpg.connect()` connections here for `LISTEN`.
- **Temporal (Temporal Cloud)** — **Growth-shape only.** Orchestrates multi-day workflows. State lives in Temporal's history DB, not yours. v0 uses an in-process asyncio engine instead — see [06-orchestration.md](06-orchestration.md).
- **R2 (Cloudflare)** — vendor documents/PDFs, couple avatars, vendor attachments. Egress-free. Browser uploads via presigned PUT URLs.
- **Redis (Upstash)** — small. Rate limits and ephemeral cache.

---

## 3. Per-component runtime profile

| Component | Profile | Latency target | Scaling axis | Bottleneck |
|---|---|---|---|---|
| Next.js (Vercel) | Mostly static, server components for auth | Edge-cached | Auto | Vercel concurrent invocations (paid tiers raise) |
| FastAPI (Fly) | I/O-bound, stateless | <200ms p95 typical routes | Horizontal | DB connections, LLM TPM |
| Temporal workers (Fly) | Async activities, long sleeps | <60s per activity | Horizontal per task queue | Memory × concurrent workflows |
| Temporal Cloud | Workflow coordination | <50ms per signal | Vertical (Cloud handles) | History DB write throughput |
| Postgres (Supabase) | OLTP + pgvector | <50ms typical, <200ms vector top-k | Vertical → read replicas | Working set vs RAM; HNSW index memory |
| Redis (Upstash) | Cache + rate-limit counters | <5ms | Vertical | Memory (small) |
| R2 | Object storage | <300ms presigned-URL fetch | Trivially horizontal | Egress (free on R2) |
| Anthropic Claude | LLM API | 2–10s per turn | Provider-side | Rate limit (TPM) + cost budget |
| Resend | Outbound email | <500ms | Provider-side | Provider quota |

**Bottlenecks appear in this order as you grow**: (1) Postgres connection limit, (2) Anthropic TPM, (3) Temporal task queue throughput. First two appear at hundreds of customers; the third at thousands.

---

## 4. Tiered sizing & cost

Concrete numbers. Costs are USD/month and exclude per-usage API costs unless noted. Updated as of mid-2026.

### MVP — first 10 customers, ~100 events/month

| Layer | Spec | Vendor | $/mo |
|---|---|---|---|
| Web | Free tier, ~100K function invocations | Vercel | $0 |
| API | 1 × shared-cpu-1x, 1 GB RAM | Fly.io | $5–15 |
| Workers | 1 × shared-cpu-1x, 2 GB RAM | Fly.io | $10–20 |
| Postgres | 8 GB RAM, 50 GB disk, pooler endpoint | **Supabase Pro** | $25 |
| Temporal | Starter tier | Temporal Cloud | $25 |
| Redis | 256 MB | Upstash free or $10 | $0–10 |
| Object storage | 10 GB, presigned URLs | R2 | $0.15 |
| Email | 3K/mo | Resend free | $0 |
| LLM | ~$0.50–2 per event × 100 | Anthropic | $50–200 |
| Observability | Sentry free, Langfuse free | — | $0–25 |
| Domain + DNS | Cloudflare | — | $0–15 |
| **Subtotal** | | | **~$120–340/mo** |

**Floor**: Supabase **Pro** is non-negotiable once you load real vendor data. The free tier caps at 500 MB and pauses after inactivity — neither survives a real venue dataset with embeddings.

### Growth — 200 customers, ~3K events/month, ~300 concurrent workflows

| Layer | Spec | Vendor | $/mo |
|---|---|---|---|
| Web | Pro tier (analytics, custom domains, no cold pause) | Vercel | $20 |
| API | 3 × dedicated-cpu-1x, 2 GB RAM, behind LB | Fly.io | $60–120 |
| Workers | 5 × dedicated-cpu-2x, 4 GB RAM, per-queue isolation | Fly.io | $200–400 |
| Postgres | 16 GB RAM, 100 GB+ disk, daily backups | **Supabase Team** | $599 |
| Temporal | Scale tier | Temporal Cloud | $200–500 |
| Redis | 1 GB managed | Upstash | $20 |
| Object storage | 100 GB + CDN | R2 + Cloudflare | $5–20 |
| Email | 50K/mo + dedicated IP | Resend | $20–60 |
| LLM | $1–5K (3K events × $0.50–1.50) | Anthropic | $1K–5K |
| Observability | Sentry Team + Langfuse paid | — | $100–300 |
| **Subtotal** | | | **~$2.2K–7K/mo** |

**Where money goes at Growth**: ~50–80% LLM, ~10–15% Postgres, ~5–10% compute, rest small. Optimize LLM first (model routing, prompt caching, eval-gated downgrades), not servers.

### Scale — 2K+ customers, 30K+ events/month, 1K+ concurrent workflows

| Layer | Spec | Vendor | $/mo |
|---|---|---|---|
| Web | Enterprise tier | Vercel | $250+ |
| API | 10–20 × dedicated-cpu-2x | Fly.io / AWS ECS | $1K–3K |
| Workers | 20–50 × dedicated-cpu-4x per queue | Same | $1K–5K |
| Postgres | Dedicated 64+ GB RAM, read replicas | Supabase Enterprise / AWS RDS | $3K–10K |
| Temporal | Self-host 3-node cluster OR Cloud Enterprise | Either | $1K–5K |
| Redis | 8 GB cluster, multi-AZ | Upstash / ElastiCache | $200–500 |
| Object storage | TB-scale + CDN | R2 | $50–500 |
| Email | Dedicated IP pool, 500K+/mo | Resend / SendGrid | $200–800 |
| LLM | $10K–80K depending on volume + model mix | Anthropic + maybe Groq for classifiers | $10K–80K |
| Observability | Datadog APM + Langfuse paid | — | $500–3K |
| **Subtotal** | | | **~$17K–110K/mo** |

At this scale, ~70% of the bill is LLM. Compute is rounding error. Have a dedicated infra/ML-ops engineer.

---

## 5. Deployment targets (recommended defaults)

| Role | Recommended | Why | Switch threshold |
|---|---|---|---|
| Web | Vercel | Best DX for Next.js, edge CDN, free tier | Never (unless you self-host) |
| API + Workers | Fly.io | Cheap, region-pinnable, easy migrations | At ~$3K/mo, evaluate AWS ECS for reserved discounts |
| Postgres | Supabase | Auth bundled, pgvector, dashboard, RLS | At >100 GB DB, evaluate AWS RDS / AlloyDB |
| Workflows | Temporal Cloud (Starter, then Scale) | Zero ops; pay-per-action; self-host only when ops headcount allows | Self-host at $5K/mo Temporal spend |
| Object storage | Cloudflare R2 | Egress-free vs S3 | Stay on R2 forever unless contractual S3 |
| Cache | Upstash Redis | Serverless pricing, generous free tier | Switch to ElastiCache only at multi-region |
| Email | Resend | Modern API, generous free tier, good deliverability | Postmark for inbound parsing if Resend lacks it |
| Geocoding | OSM Nominatim (real) / built-in table (mock) | Keyless; powers radius matching + map search. Map tiles via CARTO (keyless) | Paid geocoder (Mapbox/Google) at Nominatim rate limits |
| LLM | Anthropic (Claude) | Primary; thin adapter for OpenAI / Groq fallback | Add LiteLLM/Portkey at $5K+/mo LLM spend |
| Observability | Sentry + Langfuse | Both have generous free tiers | Datadog when you need APM correlation |
| Secrets | Doppler or 1Password Secrets Automation | Both better than `.env` in CI | Cloud KMS at SOC 2 prep |

---

## 6. Network & data flow

### Request path (typical user action)

1. User hits `https://app.example.com` (Vercel).
2. `proxy.ts` reads Supabase session cookie. If absent → redirect to `/login`. Otherwise → render.
3. Server component fetches data from `https://api.example.com/events` with `Authorization: Bearer <jwt>`.
4. API validates JWT (HS256 against `SUPABASE_JWT_SECRET`, or RS256 via Supabase JWKS).
5. API runs route handler → asyncpg pool → Supabase Postgres (transaction mode, port 6543).
6. Response returns to server component → SSR-rendered HTML to browser.

Latency budget: ~50ms Postgres + ~50ms API logic + ~100ms render = ~200ms server-side. Vercel adds edge handoff (~30ms typical). Total ~250ms cold; <100ms after warmup.

### Workflow path (vendor sourcing example)

1. User clicks "Start sourcing" → API → starts `PlanEventWorkflow` via Temporal SDK (~50ms).
2. Workflow runs on a worker process → activity: `search_vendors` → API to Postgres → returns top 30.
3. Workflow → activity: `draft_emails` → invokes LLM adapter (Anthropic API, ~3s per call).
4. Workflow → `signal-wait: outreach_approval` (sleeps until dashboard sends signal).
5. User approves in UI → API → Temporal signal → workflow resumes.
6. Per vendor: `send_email` activity → Resend API.
7. Inbound webhook (Resend → API → signal Temporal) advances workflow as replies arrive.

The whole flow can take days. State lives in Temporal; your servers stay stateless.

### Region pinning

- **One region** (e.g. AWS `us-east-1` or Fly `iad`) at MVP and Growth. Pin Fly app + Supabase project + Temporal Cloud region to the same.
- Cross-region adds 80–200ms per query, compounding across chatty endpoints.
- Multi-region only when you have a contractually required customer (data residency, latency SLA).

### Webhook receivers

Every webhook (Resend inbound, Stripe, e-sign, Supabase Auth events) follows this contract:

1. Verify signature header against per-provider secret.
2. Idempotency: dedupe by provider event ID; store in `webhook_events` table with unique constraint.
3. Ack fast (<1s); enqueue heavy work to Temporal or background task.
4. Retry-safe: a replayed webhook must produce no extra side effects.

---

## 7. Observability stack

Three orthogonal layers. Each can start on a free tier.

### 7.1 Application telemetry (traces + metrics)

- **OpenTelemetry SDK** in FastAPI + worker processes.
- Export to **Grafana Cloud** (free tier covers MVP) or **Datadog** at growth.
- Tag every span with: `request_id`, `user_id`, `workflow_id`, `event_id`, `vendor_id`, `agent_name`.

### 7.2 LLM-specific observability

- **Langfuse** (free tier generous). Tracks prompt, completion, tokens in/out, cost, eval scores.
- Every LLM call passes a trace_id all the way through to the audit log row in `agent_actions.llm_trace_id`.
- Why this matters: 70% of variable cost is LLM; you need cost attribution per customer, per workflow, per agent prompt version.

### 7.3 Error tracking

- **Sentry** for both frontend (Next.js SDK) and backend (FastAPI middleware).
- Source maps uploaded from Vercel build hook.
- Alerts on new error types or volume spikes.

### Critical dashboards

The 4 dashboards that catch ~90% of production issues:

1. **Cost per day per customer** — LLM + email + storage. Bills your customers will see, before they see them.
2. **Workflow durations** — p50/p95 by workflow type; alerts when negotiation workflows stall >7 days.
3. **DB connection saturation** — % of pool in use; alerts at 80%.
4. **LLM rate-limit hits** — count of 429s per hour per provider.

---

## 8. Disaster recovery

| Asset | Backup mechanism | RPO | RTO | Test cadence |
|---|---|---|---|---|
| Supabase Postgres | Daily snapshots (Pro: 7 days; Team: 14 days; Enterprise: PITR) | 24 h (Pro) / 5 min (Enterprise) | 1–4 h | Quarterly restore drill |
| R2 objects | Versioning ON, 30-day lifecycle | Effectively zero | <1 h | Annual |
| Temporal history | Temporal Cloud retains; you don't manage | N/A | N/A | N/A |
| App secrets | Doppler / 1Password export snapshots | Daily | <30 min | Annual |
| Code | GitHub (already DR'd by Git) | Continuous | <1 h | N/A |

**Critical rule**: an untested backup is not a backup. **Quarterly fire drill**: restore Supabase from a backup to a scratch project, verify schema + a sample of data. 30 minutes per quarter. Don't skip.

**Run-book** for known disasters (kept in `docs/runbook.md` once you go live):
- DB outage: status page → enable read-only mode → wait or escalate to Supabase.
- LLM provider outage: thin adapter falls back to OpenAI / Groq (need adapter wired *before* you need it).
- Vercel outage: marketing site has a static fallback (S3-hosted); app is unavailable.
- Temporal outage: rare, but workers buffer and resume; no data loss.

---

## 9. Security posture

### Authentication
- All API routes require Supabase JWT, validated by [`apps/api/auth.py`](../backend/apps/api/auth.py).
- Frontend stores session in HTTP-only cookies via `@supabase/ssr`.
- `proxy.ts` validates session server-side on every navigation.

### Authorization
- Currently: user-scoped queries (`where user_id = $1::uuid`).
- Post-launch: RLS policies enforce per-row access. Policies live in DB migrations.

### Secrets
- `SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY`, `RESEND_API_KEY`, etc.: backend env only. Never to browser. Never to logs.
- Rotation calendar: 90 days for API keys, 365 for Supabase service-role key.
- Secret manager: Doppler / 1Password Secrets Automation. Never `.env.production` checked into Git.

### Data
- No PII beyond emails + names in MVP scope.
- Audit log (`agent_actions`) retains LLM trace IDs but not full prompts/completions (those live in Langfuse with shorter retention).
- GDPR: data export endpoint by user_id; data deletion endpoint cascades to all tables.

### Transport
- HTTPS everywhere. Vercel + Fly both terminate TLS.
- Internal API → DB uses Supabase pooler with TLS.

### Compliance trajectory
- SOC 2 prep starts at ~100 customers, not at launch. Document control language early; audit late.
- HIPAA / PCI: only if a customer demands; both are months of work.

---

## 10. LLM ops (because it's where the money is)

At scale, LLM cost dominates. Engineering effort focused here has the highest leverage.

### Per-call discipline
- **Prompt caching**: Anthropic supports prompt caching. Repeated event briefs (same brief, multiple vendor candidates) cost ~10x less when cached. Use it from day one.
- **Model routing**: cheap models (Haiku) for reply classification, draft summarization. Premium (Sonnet/Opus) for negotiation and complex reasoning. Mid-tier (Sonnet) for the bulk.
- **Token budgets**: per-workflow LLM spend cap. Hitting it pauses for review rather than silently overspending.

### Per-tenant attribution (if you ever pivot to multi-tenant)
- Tag every LLM call with `customer_id` for cost attribution.
- Weekly digest of cost-by-customer; investigate outliers.
- Free-tier accounts cap at $X/mo of LLM spend; paid tiers scale.

### Evaluation
- Golden test set per agent (~200 hand-labeled examples).
- CI runs evals on every PR touching `services/llm/` or agent code.
- Block merges that regress eval scores.
- Langfuse hosts the eval runner (or your CI does it locally).

### Fallback
- Adapter abstracts the provider; switching Anthropic → OpenAI is a config change.
- Have OpenAI keys hot even if unused. Saves you when Anthropic has an incident.

---

## 11. Open architectural decisions

Items that aren't decided yet and meaningfully affect the build:

| Decision | Options | Trade-off | When to decide |
|---|---|---|---|
| Workflow orchestrator | In-process asyncio (**v0, decided**) / Temporal Cloud / Inngest / Restate | In-process = zero infra, fits prototype; Temporal = needed at multi-region or thousands of concurrent workflows; Inngest = simpler hosted alternative | Already decided for v0; revisit at $5K/mo LLM spend or multi-region |
| Vendor data sourcing | Web scrape / partnership API / hand-curated | Volume, accuracy, legal risk | Phase 3 (before search ships) |
| LLM provider routing | Thin adapter (current) / LiteLLM / Portkey | Off-the-shelf saves engineering; thin adapter gives total control | When you hit $5K+/mo LLM spend |
| Eval infrastructure | Langfuse hosted / self-host Langfuse / DIY | Hosted is easy; self-host gives data control | Phase 4 |
| LLM transcript retention | 30 / 90 / 365 days | Compliance vs cost vs debuggability | Pre-launch |
| Custom-domain story | Vercel wildcard / Cloudflare for SaaS | Vercel simpler; CF supports unlimited domains | When a customer asks |
| Multi-region | Not yet / region per customer / global | Adds 80–200ms + complexity | When contractually required |

---

## 12. Commit-now vs defer

**Commit now** (cheap, regret-free):
1. Pooler endpoint for all DB connections. Free; saves you at growth.
2. Audit log on every adapter call (`agent_actions` table). Already in place.
3. Single region. Easy to start with.
4. Sentry + Langfuse on free tiers. Free.

**Defer until needed** (premature optimization):
1. Multi-region.
2. Self-hosted Temporal.
3. Self-hosted LLM inference (even at $50K/mo, the engineering cost dwarfs the savings).
4. Kubernetes.
5. Schema-per-tenant DB partitioning (single-tenant SaaS doesn't need it).
6. CDN caching of dynamic responses (AI workloads are rarely cacheable).

---

## 13. Glossary

- **HITL** — human-in-the-loop. Workflow steps that wait for explicit human approval.
- **HNSW** — hierarchical navigable small world; the index type pgvector uses for fast approximate nearest-neighbor search on embeddings.
- **JWKS** — JSON Web Key Set; the public-key bundle Supabase exposes for verifying asymmetric JWTs.
- **OLTP** — online transactional processing; row-level reads and writes (what most app DBs do, vs OLAP analytics).
- **RLS** — row-level security; Postgres feature for declarative access policies per row.
- **TPM** — tokens per minute; the rate limit unit LLM providers use.
- **Pooler** — Supabase's pgbouncer-based connection pooler. Necessary for serverless or worker pools that would otherwise exhaust the direct connection limit.

---

## 14. Estimated total cost summary

| Stage | Customers | Events/mo | $/mo (infra+API) | Notes |
|---|---|---|---|---|
| Pre-launch dev | 0 | 0 | $0–25 | All free tiers |
| MVP | 1–10 | <100 | $120–340 | Supabase Pro mandatory |
| Early growth | 10–50 | 100–500 | $300–1.2K | Add Pro Vercel; LLM costs start mattering |
| Growth | 50–200 | 500–3K | $1.5K–7K | Supabase Team; per-queue workers |
| Scale | 200–2K | 3K–30K | $7K–25K | Sharded workers; Datadog APM |
| Enterprise | 2K+ | 30K+ | $17K–110K+ | Dedicated infra eng; 70% LLM |

Most products never reach Scale. Build for MVP→Growth and let real load tell you when to invest further.
