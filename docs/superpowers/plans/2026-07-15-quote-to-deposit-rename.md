# Quote → Deposit Rename + Pinned $300 Confirm-Only Gate — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the outreach paywall match the pricing page: a flat **$300 deposit** the team **confirms** (no bespoke amount), with coherent `deposit` naming end-to-end and no couple-facing "quote" language.

**Architecture:** Three moves. (1) A pure billing knob `deposit_amount_cents()` pins the amount; the confirm path stops accepting a client-supplied amount. (2) The couple-facing/team copy and the frontend fail-open default are fixed. (3) A rename sweep turns the internal `quotes` machinery (table, column, routes, schemas, tokens, screens) into `deposits`, capped by migration `0030` which does the DB rename last. Payment order is unchanged: team confirms → $300 invoice issued → couple pays → outreach unlocks.

**Tech Stack:** Python 3 / FastAPI / asyncpg / Pydantic (backend); Postgres migrations applied via `scripts.apply_migrations`; Next.js 16 / TypeScript / React (web). Backend tests = pytest; web has no JS test runner — gate on `npm run build` + `npm run lint`.

## Global Constraints

- **`backend/` and `web/` are separate git repos; the parent `nowadays_clone/` is NOT a repo.** `cd` into the right subdir before every `git` command. Root-level docs (`PRICING.md`, this plan) are not git-tracked — just save them.
- **Deposit amount:** `BILLING_DEPOSIT_CENTS`, default `30000` ($300). Read at call time (env-monkeypatchable), matching the existing tier knobs in `core/billing.py`.
- **State value strings are UNCHANGED:** `none · requested · approved · accepted · declined`. Only the *column name* `quote_status → deposit_status` and *table* `quotes → deposits` change. Do NOT rename enum values (no data migration of values, no frontend branch churn).
- **Payment order UNCHANGED:** confirm → invoice → pay → accept. The pay link still appears only after confirm.
- **Rename scope is the deposit domain only.** Sweep the specific identifiers listed per task — the table `quotes`, column `quote_status`, the token funcs, the `/api/quotes` prefix, the `Quote*` schema classes, the `Quote*` screen/API names. Do NOT blind-replace the substring "quote" — leave incidental English/price-quote usage (e.g. in `services/payments/stripe_real.py`, `services/sourcing/enrich.py`, `services/llm/claude_cli.py`, `services/identity/*`, vendor "quote" copy) untouched.
- **Env var names that touch ops config stay as-is:** `QUOTE_NOTIFY_EMAIL`, `BOOKER_TOKEN_SECRET` are NOT renamed (avoid prod/secret drift). Only the JWT-token *function names* and the couple-facing surface change.
- **Do NOT edit historical migrations** `0016`–`0029`. They created/used `quotes` correctly for their point in time; `0030` renames at the end so a fresh DB ends on `deposits`.
- **Never run tests against the live Supabase DB.** DB-gated tests run on the local/throwaway Postgres; `conftest.py` blanks remote DSNs unless `ALLOW_TESTS_AGAINST_REMOTE=1`.

---

## File Structure

**Backend (`backend/`)**
- `core/billing.py` — **modify**: add `deposit_amount_cents()`.
- `core/schemas.py` — **modify**: `QuoteDecision` drops `amount_cents`; rename `Quote*` classes → `Deposit*`; `quote_status` fields → `deposit_status`.
- `apps/api/routes/quotes.py` → **rename** `apps/api/routes/deposit.py`: pin amount in `_decide_quote`; router prefix `/api/deposit`; SQL `deposits`/`deposit_status`.
- `apps/api/quote_tokens.py` → **rename** `apps/api/deposit_tokens.py`: `mint_deposit_token` / `decode_deposit_token` / `deposit_review_link`; URL `/deposit/{token}`.
- `apps/api/routes/billing.py`, `services/billing/fees.py`, `apps/api/routes/admin.py`, `apps/api/routes/couples.py`, `apps/api/routes/coordination.py`, `apps/api/main.py`, `core/safety.py` — **modify**: imports + SQL + identifiers.
- `db/migrations/0030_rename_quotes_to_deposits.sql` — **create**.
- `scripts/reset_quote_gate.py` → **rename** `scripts/reset_deposit_gate.py`.
- `tests/*` — **modify** every suite referencing the old names.

**Web (`web/`)**
- `app/_lib/adapters.ts`, `app/_lib/api.ts`, `app/_lib/hooks.ts`, `app/_lib/derive.ts` — **modify**: names + fail-open default.
- `app/_screens/ConfirmScreen.tsx` — **modify**: `depositStatus`, gate-card copy.
- `app/_screens/QuoteRequestScreen.tsx` → **rename** `DepositRequestScreen.tsx`; `QuoteAcceptScreen.tsx` → **rename** `DepositAcceptScreen.tsx`.
- `app/_screens/PlannerApp.tsx`, `ProfileScreen.tsx`, `CoordinationScreen.tsx` — **modify**: `depositStatus` refs.
- `app/quote/[token]/page.tsx` → **move** `app/deposit/[token]/page.tsx` (drop amount field, Confirm/Decline).
- `app/quote/pay-mock/[token]/page.tsx` → **move** `app/deposit/pay-mock/[token]/page.tsx`.
- `app/admin/page.tsx` — **modify**: drop amount input on decide; `deposit_status`.
- `proxy.ts` — **modify**: public path `/quote` → `/deposit`.
- `app/pricing/page.tsx`, `terms/page.tsx`, `privacy/page.tsx`, `contact/page.tsx`, `page.tsx` — **audit** couple-facing "quote" copy.

**Docs (root, not git-tracked)**
- `PRICING.md` — **modify** §7/§10.

---

## Task 1: Pin the deposit amount (`deposit_amount_cents`)

**Files:**
- Modify: `backend/core/billing.py`
- Test: `backend/tests/test_billing_policy.py`

**Interfaces:**
- Produces: `deposit_amount_cents() -> int` — the flat deposit in cents, from `BILLING_DEPOSIT_CENTS` (default `30000`), read at call time.

- [ ] **Step 1: Write the failing test**

Add to `backend/tests/test_billing_policy.py`:

```python
def test_deposit_amount_cents_default_and_env(monkeypatch):
    from core.billing import deposit_amount_cents

    monkeypatch.delenv("BILLING_DEPOSIT_CENTS", raising=False)
    assert deposit_amount_cents() == 30_000

    monkeypatch.setenv("BILLING_DEPOSIT_CENTS", "45000")
    assert deposit_amount_cents() == 45_000

    monkeypatch.setenv("BILLING_DEPOSIT_CENTS", "not-an-int")
    assert deposit_amount_cents() == 30_000  # falls back to default
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && uv run pytest tests/test_billing_policy.py::test_deposit_amount_cents_default_and_env -v`
Expected: FAIL with `ImportError: cannot import name 'deposit_amount_cents'`

- [ ] **Step 3: Implement**

In `backend/core/billing.py`, after `package_fee_after_credit` (uses the existing `_env_int` helper already in the file):

```python
def deposit_amount_cents() -> int:
    """The flat planning deposit (PRICING.md §2), env-tunable like the tiers.
    Pinned server-side — the team confirms it, never sets it."""
    return _env_int("BILLING_DEPOSIT_CENTS", 30_000)
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && uv run pytest tests/test_billing_policy.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
cd backend && git add core/billing.py tests/test_billing_policy.py
git commit -m "feat(billing): add pinned deposit_amount_cents (BILLING_DEPOSIT_CENTS, default \$300)"
```

---

## Task 2: Confirm-only flow — server pins the amount, drops the field

Behavior change while names are still `quote*` (smaller, isolated diff before the rename). The team can no longer set a bespoke amount; approving always invoices `deposit_amount_cents()`.

**Files:**
- Modify: `backend/core/schemas.py` (the `QuoteDecision` model)
- Modify: `backend/apps/api/routes/quotes.py` (`_decide_quote` + its two callers)
- Modify: `backend/apps/api/routes/admin.py` (the `decide` route call)
- Test: `backend/tests/test_billing.py`

**Interfaces:**
- Consumes: `deposit_amount_cents()` from Task 1.
- Produces: `_decide_quote(conn, *, quote_id, decision, note, acting_user_id, email_client, payments)` — **no `amount_cents` param**. On `approve` it sets the amount to `deposit_amount_cents()`.

- [ ] **Step 1: Write the failing test**

Add to `backend/tests/test_billing.py` (follow the file's existing DB-fixture + `client` pattern; adapt the couple/quote setup helpers already used there):

```python
def test_approve_pins_deposit_amount_ignoring_client_input(client, monkeypatch):
    monkeypatch.setenv("BILLING_DEPOSIT_CENTS", "30000")
    token = _request_quote_and_get_review_token(client)  # existing helper in this suite
    # Client tries to smuggle a bespoke amount; server must ignore it.
    r = client.post(f"/api/quotes/review/{token}", json={"decision": "approve", "amount_cents": 999999})
    assert r.status_code == 200
    assert r.json()["amount_cents"] == 30000
```

If no `_request_quote_and_get_review_token` helper exists, inline the two calls the other tests in this file already use (`POST /api/quotes` as the couple, then mint the review token the same way the suite does).

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && uv run pytest tests/test_billing.py::test_approve_pins_deposit_amount_ignoring_client_input -v`
Expected: FAIL — returned `amount_cents` is `999999` (or a validation error), not `30000`.

- [ ] **Step 3: Drop `amount_cents` from the decision schema**

In `backend/core/schemas.py`, find the `QuoteDecision` model and remove its `amount_cents` field, leaving:

```python
class QuoteDecision(BaseModel):
    decision: str  # "approve" | "decline"
    note: str | None = None
```

- [ ] **Step 4: Pin the amount in `_decide_quote`**

In `backend/apps/api/routes/quotes.py`:

1. Add the import at the top: `from core.billing import deposit_amount_cents`.
2. Change the `_decide_quote` signature — remove the `amount_cents: int | None` parameter.
3. Right after `new_status = "approved" if decision == "approve" else "declined"`, add:

```python
    amount_cents = deposit_amount_cents() if new_status == "approved" else None
```

The existing `update quotes set ... amount_cents = $3 ...` and the invoice block (`row["amount_cents"] is not None`) already consume the local `amount_cents`, so no further change inside the function.

4. Update the **two callers** to stop passing `amount_cents`:
   - In the same file, the `decide_quote` route (`POST /api/quotes/review/{token}`): remove `amount_cents=payload.amount_cents,` from the `_decide_quote(...)` call.
   - In `backend/apps/api/routes/admin.py`, the `decide` route: remove `amount_cents=payload.amount_cents,` from its `_decide_quote(...)` call.

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd backend && uv run pytest tests/test_billing.py tests/test_admin.py -v`
Expected: PASS. Fix any existing test in these suites that asserted a team-set amount — update it to expect `30000` (or the env value it sets). Do NOT weaken the new pin test.

- [ ] **Step 6: Commit**

```bash
cd backend && git add core/schemas.py apps/api/routes/quotes.py apps/api/routes/admin.py tests/test_billing.py tests/test_admin.py
git commit -m "feat(billing): confirm-only deposit — server pins \$300, drops team-set amount"
```

---

## Task 3: Migration 0030 + backend rename sweep

Atomic rename: the DB rename and every backend reference move together so the suite stays green. Old names → new names below.

**Identifier map (backend):**

| Old | New |
|---|---|
| table `quotes` | table `deposits` |
| `couples.quote_status` | `couples.deposit_status` |
| file `apps/api/quote_tokens.py` | `apps/api/deposit_tokens.py` |
| `mint_quote_token` | `mint_deposit_token` |
| `decode_quote_token` | `decode_deposit_token` |
| `quote_review_link` | `deposit_review_link` |
| URL literal `/quote/{token}`, `/quote/pay-mock/` | `/deposit/{token}`, `/deposit/pay-mock/` |
| file `apps/api/routes/quotes.py` | `apps/api/routes/deposit.py` |
| router prefix `/api/quotes` | `/api/deposit` |
| `_build_quote` | `_build_deposit` |
| schema `Quote` / `QuoteCreate` / `QuoteDecision` | `Deposit` / `DepositCreate` / `DepositDecision` |
| `quotes_router` (main.py) | `deposit_router` |
| audit `quote.approved/declined/comp/resend` | `deposit.approved/declined/comp/resend` |
| `scripts/reset_quote_gate.py` | `scripts/reset_deposit_gate.py` |

Note: the token JWT claim key `qid` and env vars `QUOTE_NOTIFY_EMAIL` / `BOOKER_TOKEN_SECRET` stay (per Global Constraints).

**Files:** the migration (create) plus every file from the File Structure backend list, plus tests.

- [ ] **Step 1: Create the migration**

Create `backend/db/migrations/0030_rename_quotes_to_deposits.sql`:

```sql
-- 0030: rename the quote gate to the deposit gate (couple-facing flat $300 deposit).
-- Postgres rewrites all dependent FKs, indexes, the unique(couple_id) constraint,
-- and RLS policies to follow the rename; enum VALUES are intentionally unchanged.
alter table quotes rename to deposits;
alter table couples rename column quote_status to deposit_status;
```

- [ ] **Step 2: Rename the token module**

`git mv backend/apps/api/quote_tokens.py backend/apps/api/deposit_tokens.py`, then inside it rename `mint_quote_token → mint_deposit_token`, `decode_quote_token → decode_deposit_token`, `quote_review_link → deposit_review_link`, and change the built URL from `/quote/{token}` to `/deposit/{token}`. Update the module docstring wording (quote → deposit).

- [ ] **Step 3: Rename the routes module + pin-safe SQL**

`git mv backend/apps/api/routes/quotes.py backend/apps/api/routes/deposit.py`. In it: set `router = APIRouter(prefix="/api/deposit", tags=["deposit"])`; replace every `from apps.api.quote_tokens import ...` with `apps.api.deposit_tokens`; rename `_build_quote → _build_deposit`; change all SQL `quotes` → `deposits` and `couples.quote_status`/`quote_status` → `deposit_status`; change the mock pay URL literals `/quote/pay-mock/` → `/deposit/pay-mock/`; update `Quote`/`QuoteCreate`/`QuoteDecision` type refs → `Deposit`/`DepositCreate`/`DepositDecision`.

- [ ] **Step 4: Sweep the remaining backend consumers**

Apply the identifier map across:
- `backend/apps/api/main.py` — import + `include_router` (`quotes_router → deposit_router`, module path `apps.api.routes.deposit`).
- `backend/core/schemas.py` — rename classes `Quote → Deposit`, `QuoteCreate → DepositCreate`, `QuoteDecision → DepositDecision`; rename all `quote_status` fields → `deposit_status` (in `Couple`, `AdminCoupleRow`, `AdminCoupleDetail`, `AdminSetStatus` — keep the inline comments accurate).
- `backend/services/billing/fees.py` — import from `apps.api.deposit_tokens`; SQL `quotes q` → `deposits`, all `q.*` deposit columns keep their names (only the table changes); the `AdminSetStatus`/`quote_status` filters → `deposit_status`.
- `backend/apps/api/routes/billing.py` — import `mint_deposit_token`, `decode_deposit_token`, `link_base` from `apps.api.deposit_tokens`.
- `backend/apps/api/routes/admin.py` — imports of `_decide_quote`/`_send_decision_email`/`_build_quote` now come from `apps.api.routes.deposit` (rename to `_build_deposit`); SQL `quotes` → `deposits`, `quote_status` → `deposit_status`; response models `Quote → Deposit`; `QuoteDecision → DepositDecision`; audit `action_name` strings `quote.* → deposit.*`.
- `backend/apps/api/routes/couples.py` — `quote_status=row["quote_status"]` → `deposit_status=row["deposit_status"]`.
- `backend/apps/api/routes/coordination.py` — grep the file; update only `quotes`-table / `quote_status` refs.
- `backend/core/safety.py` — change the message string `/api/quotes/pay-mock/{token}` → `/api/deposit/pay-mock/{token}` (leave `QUOTE_NOTIFY_EMAIL` text as-is; that env var is unchanged).

- [ ] **Step 5: Rename the dev script**

`git mv backend/scripts/reset_quote_gate.py backend/scripts/reset_deposit_gate.py`; inside, SQL `quotes` → `deposits`, `quote_status` → `deposit_status`; update the docstring and the `python -m scripts.reset_deposit_gate` usage line.

- [ ] **Step 6: Sweep the tests**

Update every backend test referencing old names (endpoints `/api/quotes*` → `/api/deposit*`, table/column in raw SQL, schema imports): `tests/test_billing.py`, `test_booker.py`, `test_gatekeeper.py`, `test_observability.py`, `test_cost_cap_db.py`, `test_webhooks.py`, `test_threads.py`, `test_live.py`, `test_engine.py`, `test_admin.py`, `test_safety.py`, `test_handoff.py`. In `test_safety.py`, update the expected message substring to `/api/deposit/pay-mock`.

- [ ] **Step 7: Verify no stale references remain**

Run:
```bash
cd backend && rg -n "quote_status|from quotes|into quotes|update quotes|apps\.api\.quote_tokens|/api/quotes|_build_quote|quotes_router|reset_quote_gate|\bQuoteCreate\b|\bQuoteDecision\b" --glob '!db/migrations/00[12]*.sql'
```
Expected: **no output**. (Historical migrations `0016`–`0029` still say `quotes` — that's correct; the glob above already excludes `0001x/0002x`. If any real code line prints, fix it.)

- [ ] **Step 8: Run the backend DB suite**

Run (against local/throwaway Postgres per Global Constraints):
```bash
cd backend && uv run pytest tests/test_billing.py tests/test_admin.py tests/test_booker.py tests/test_gatekeeper.py tests/test_webhooks.py tests/test_safety.py -v
```
Expected: PASS. This exercises migration `0030` (the fixtures build a fresh DB through 0030) and the renamed routes.

- [ ] **Step 9: Apply the migration to the dev DB**

Run: `cd backend && uv run python -m scripts.apply_migrations`
Expected: `0030_rename_quotes_to_deposits` recorded in `schema_migrations`.

- [ ] **Step 10: Commit**

```bash
cd backend && git add -A
git commit -m "refactor(billing): rename quotes gate to deposits (migration 0030, routes, tokens, schemas, tests)"
```

---

## Task 4: Frontend fail-open fix (default to locked)

Independent safety fix, committed before the rename so it's isolated in history.

**Files:**
- Modify: `web/app/_lib/adapters.ts:190`
- Modify: `web/app/_screens/ConfirmScreen.tsx:101`

- [ ] **Step 1: Change the adapter default**

In `web/app/_lib/adapters.ts`, line ~190:

```ts
// was: quoteStatus: (c.quote_status ?? "accepted") as QuoteStatus,
quoteStatus: (c.quote_status ?? "none") as QuoteStatus,
```

- [ ] **Step 2: Change the screen default**

In `web/app/_screens/ConfirmScreen.tsx`, line ~101:

```ts
// was: const quoteStatus = couple?.quoteStatus ?? "accepted";
const quoteStatus = couple?.quoteStatus ?? "none";
```

- [ ] **Step 3: Verify build + lint**

Run: `cd web && npm run lint && npm run build`
Expected: clean lint; build succeeds (all routes generated, TypeScript passes).

- [ ] **Step 4: Commit**

```bash
cd web && git add app/_lib/adapters.ts app/_screens/ConfirmScreen.tsx
git commit -m "fix(billing): deposit gate fails closed — default unknown status to 'none'"
```

---

## Task 5: Frontend rename sweep + copy + confirm-only UI

**Identifier map (web):**

| Old | New |
|---|---|
| `QuoteApi` / `QuoteReviewApi` / `QuotePayApi` | `DepositApi` / `DepositReviewApi` / `DepositPayApi` |
| `RawQuote` / `RawQuoteReview` | `RawDeposit` / `RawDepositReview` |
| type `QuoteStatus` | `DepositStatus` |
| `quoteStatus` (prop/var) | `depositStatus` |
| raw field `quote_status` | `deposit_status` |
| paths `/api/quotes`, `/api/quotes/review`, `/api/quotes/pay-mock` | `/api/deposit`, `/api/deposit/review`, `/api/deposit/pay-mock` |
| `QuoteRequestScreen` / `QuoteAcceptScreen` | `DepositRequestScreen` / `DepositAcceptScreen` |
| route dir `app/quote/` | `app/deposit/` |

- [ ] **Step 1: Rename lib + screens**

- In `web/app/_lib/api.ts`: apply the map (API objects, `Raw*` types, all `/api/quotes*` path literals, admin `quote_status` → `deposit_status`, `AdminApi.decide` body no longer includes an amount).
- In `web/app/_lib/adapters.ts`: `QuoteStatus → DepositStatus`, `quoteStatus → depositStatus`, raw `quote_status → deposit_status`. (The `?? "none"` from Task 4 stays.)
- In `web/app/_lib/hooks.ts`: import `DepositApi`; keep `isDepositRequiredError` as-is; update comments; `requestQuote`/`fetchMyQuote`/`acceptQuote` may keep their names (they call `DepositApi`) — update their bodies + comments.
- In `web/app/_lib/derive.ts`, `app/_screens/PlannerApp.tsx`, `ProfileScreen.tsx`, `CoordinationScreen.tsx`: `quoteStatus → depositStatus`, screen import names.
- `git mv web/app/_screens/QuoteRequestScreen.tsx web/app/_screens/DepositRequestScreen.tsx` and `QuoteAcceptScreen.tsx → DepositAcceptScreen.tsx`; rename the exported components inside; update the dynamic imports in `ConfirmScreen.tsx`.

- [ ] **Step 2: Fix the couple-facing copy**

In `web/app/_screens/ConfirmScreen.tsx`, `DepositGateCard`, the `requested` branch — replace the "tailored quote" copy:

```tsx
// heading (pending === true):
{pending ? "Deposit requested" : "Not a fit right now"}
// title:
{pending ? "The team is confirming your wedding." : "Thanks for reaching out."}
// body:
{pending
  ? "We're reviewing your wedding now — once we confirm, your $300 deposit unlocks and Ellie starts outreach."
  : "We're not able to take this wedding on right now — reply to our email if you think that's a mistake."}
```

Keep the `none` card ("Pay your **$300 deposit** to send Ellie to work" — update the sub-line to name the amount) and the `approved` card ("Your **$300 deposit** is ready — pay to start outreach"). In `DepositRequestScreen.tsx` / `DepositAcceptScreen.tsx`, replace any "quote" wording with "deposit" and show the fixed **$300** (do not present it as a custom-priced quote).

- [ ] **Step 3: Move + simplify the review + pay pages**

- `git mv web/app/quote web/app/deposit` (moves both `[token]/page.tsx` and `pay-mock/[token]/page.tsx`).
- In `deposit/[token]/page.tsx` (the team review page): **remove the amount input**; show a fixed "$300 planning deposit"; keep **Confirm** / **Decline** + optional note; call `DepositReviewApi.decide(token, { decision, note })` (no `amount_cents`).
- In `deposit/pay-mock/[token]/page.tsx`: use `DepositPayApi.payMock`.
- In `web/app/admin/page.tsx`: remove the amount input on the decide action; `AdminApi.decide` sends `{ decision, note }`; `quote_status → deposit_status`; labels say "deposit".
- In `web/proxy.ts`: change the public-path match from `/quote` to `/deposit`.

- [ ] **Step 4: Audit marketing/legal copy**

Grep `web/app/pricing/page.tsx`, `terms/page.tsx`, `privacy/page.tsx`, `contact/page.tsx`, `page.tsx` for "quote". The pricing page already says "deposit/$300/confirmed by our team" — leave it. Change any copy that calls our deposit a "quote" to "deposit"; leave unrelated legal boilerplate.

- [ ] **Step 5: Verify no stale references remain**

Run:
```bash
cd web && rg -n "QuoteApi|QuoteReviewApi|QuotePayApi|RawQuote|QuoteStatus|quoteStatus|quote_status|/api/quotes|QuoteRequestScreen|QuoteAcceptScreen|app/quote"
```
Expected: **no output**.

- [ ] **Step 6: Verify build + lint**

Run: `cd web && npm run lint && npm run build`
Expected: clean lint; build succeeds; all routes generated (the old `/quote/*` routes are now `/deposit/*`).

- [ ] **Step 7: Commit**

```bash
cd web && git add -A
git commit -m "refactor(billing): rename quote UI to deposit, pin \$300, confirm-only team review"
```

---

## Task 6: Docs — align PRICING.md with the built behavior

**Files:**
- Modify: `PRICING.md` (root — not git-tracked; just save)

- [ ] **Step 1: Update §7 and §10**

- §7 "Deposit invoice" row: note the amount is now **pinned server-side** (`BILLING_DEPOSIT_CENTS`, default $300) and the team review page is **confirm/decline only** — no bespoke amount entry.
- §10: replace "The deposit has no env var: the team types the amount…" with the new truth: set `BILLING_DEPOSIT_CENTS=30000` (and note the team just Confirms). Keep the Stripe setup steps.

- [ ] **Step 2: Save (no commit — root is not a repo)**

Leave `web/.superpowers-fe-deposit-gate-report.md` as a historical record; do not edit it.

- [ ] **Step 3: Manual end-to-end verification (dev, mock mode)**

Follow the flow to confirm the gate matches the pricing page:
1. Log in as a fresh couple → Proposals shows **"Pay your $300 deposit"** (not a kickoff button, not "accepted").
2. Request → card reads **"Deposit requested / the team is confirming your wedding"** (no "tailored quote").
3. Open the review link (`/deposit/{token}` from the backend log) → **no amount field**, fixed $300, click **Confirm**.
4. Back in the planner → **"$300 deposit is ready"** → pay via the mock link → **Accept**.
5. "Send Ellie to work" appears; transmit succeeds. Verify the deposit's `amount_cents` is `30000` regardless of anything the reviewer could have typed.

---

## Self-Review Notes

- **Spec coverage:** amount pin (T1/T2), confirm-only (T2/T5), migration+rename backend (T3), fail-open (T4), rename frontend+copy (T5), docs (T6) — all design sections covered.
- **State strings unchanged** everywhere (Global Constraints) — no enum-value migration, no frontend branch renames beyond the `quoteStatus → depositStatus` identifier.
- **Type consistency:** `deposit_amount_cents()` (T1) is the only new symbol consumed downstream (T2); `_decide_quote` loses its `amount_cents` param consistently in both callers (T2) before the rename (T3).
- **Two repos:** every commit step `cd`s into `backend/` or `web/`; root `PRICING.md`/plan are saved, not committed.
