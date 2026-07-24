# Negotiation Agent

## Purpose

Drive a counter-reply policy that respects the couple's automation preferences. Specifically: decide whether to auto-accept, auto-counter, or pause for human review when an inbound reply needs a response.

The agent is intentionally narrow — it does **not** decide initial pitch content (that's [02-agent-venue-sourcing.md](02-agent-venue-sourcing.md)) and it does **not** classify intent (that's [04-agent-estimate-normalization.md](04-agent-estimate-normalization.md)). It picks up after intent is known and the inbound is classified as a `counter`.

## Inputs

- The classified inbound (`outreach_messages` row with `status_signal='counter'`, `payload` containing `{fee_cents, door_split, date, notes}`).
- The candidate's prior offer (the rank-1 `coordination_candidate` + its `score_breakdown`).
- The couple's automation policy (`couple_preferences`):
  - `negotiation_mode ∈ {auto, human}`
  - `auto_decisions` (free-form JSONB: per-vendor overrides, blackout rules, etc.)

> **Not yet persisted.** The fee-floor / door-split / slot-tolerance "tier-2" knobs below were specced for RIDER but have **no columns** in `couple_preferences` today — only `negotiation_mode` + `auto_decisions` exist (migration `0008`). `_fits_tier2` (`services/inbound/handler.py`) defensively looks for a `fee_floor_cents` field and, finding none, auto-accept clears for any auto-mode couple that has a prefs row. Treat the tier-2 checks as a design target, not current behavior.

## Outputs

- `outbound_drafts` row with `kind='counter-reply'` and a `dispatch_deadline` reflecting mode (auto: `now()+1.5s`, human: `now()+5min`).
- Or a direct auto-accept: `coordination_candidates.status='confirmed'` + `coordination_items.filled_candidate_id` set, no draft generated.
- `agent_actions` rows: `agent.negotiate.decide`, optionally `agent.negotiate.auto_accept`.

## Decision flow

```mermaid
flowchart TD
    A["inbound counter classified"] --> B{"mode == auto<br/>AND counter clears auto-accept policy?"}
    B -->|YES| C["auto_accept(candidate)<br/>thread → confirmed · release gated · no draft"]
    B -->|NO| D["generate counter_reply_draft"]
    D --> E{mode}
    E -->|auto| F["dispatch_deadline = now() + 1.5s"]
    E -->|human| G["dispatch_deadline = now() + 5min<br/>+ NOTIFY pending_draft (intercept banner)"]
    F --> H["auto_dispatch_drafts loop fires at deadline"]
    G --> I["user can edit / cancel / send-now<br/>before the deadline"]
```

## What "clears auto-accept policy" means

**Current behavior** (`_fits_tier2` in `services/inbound/handler.py`): the only check wired up is

- `counter.fee_cents >= fee_floor_cents` — *and only if* a `fee_floor_cents` value is present on the prefs row. No such column exists yet, so in practice an auto-mode couple with a prefs row auto-accepts the counter.

**Design target** (not yet persisted): also gate on a door-split floor, a date / slot-tolerance window, and `auto_decisions` overrides (e.g. `never_auto_accept_vendor_ids: [...]`). Add the columns to `couple_preferences` before relying on these.

Failing any active check → fall through to draft generation.

## Counter-reply draft generation

LLM call against [`backend/prompts/negotiate.md`](../backend/prompts/negotiate.md). Prompt receives the couple record, the venue/vendor, the candidate's prior offer, the inbound counter, and any auto-accept policy as **internal constraints** (the model is told to negotiate toward the couple's walk-away but never quote the number).

Output: `{ subject?, body }`. Stored on `outbound_drafts.body` + `original_body`.

## Guardrails

- **No fabrication.** Prompt explicitly forbids inventing competing offers or non-existent venue history.
- **No commitments.** The draft can propose terms but never asserts "the couple commits to X." Confirmation flows go through the booker portal or an explicit `/api/events/{id}/coordination/{item_id}/candidates/{candidate_id}/accept`.
- **Walk-away numbers are internal only.** A configured fee floor is the couple's walk-away — never appears verbatim in any outbound body.
- **Intercept always available.** Even in auto mode the 1.5s window exists; a fast user can still hit "Cancel" on the intercept banner via SSE.

## Why a separate agent

Different objective function (price/terms negotiation), different prompt template, different evaluation set. Keeping it split from sourcing (initial pitches) and inbound parsing (intent classification) keeps each prompt small and each eval set focused.

## Implementation status — built

- Counter-reply generation + the auto/human decision live in `services/coordination/` + `services/inbound/handler.py`; the intercept window + auto-dispatch are driven by `apps/workers/engine.py:auto_dispatch_drafts`. Covered by `tests/test_live.py` + `tests/test_engine.py`.
- `couple_preferences` table — created in `0008`; columns: `negotiation_mode` + `auto_decisions` JSONB. (The RIDER `artist_preferences` table was dropped in `0010`.) The fee-floor / door-split / slot-tolerance tier-2 columns are **not yet added**.
- `negotiate.md` prompt template — present at `backend/prompts/negotiate.md`.
- `outbound_drafts.dispatch_deadline` — added in `0004`.

## Evaluation

- Track per round: accept rate of counter-replies, % fee retained vs initial ask, escalation-to-human rate, auto-accept false-positive rate (couple later regrets the auto-accept).
- Compare auto vs human cohorts to verify auto mode isn't losing money.
- Block prompt changes that move auto-accept false-positive rate above 5%.
