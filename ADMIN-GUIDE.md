# Admin guide — running the Ellie console

The operator runbook for `/admin`. The on-screen version lives behind the **How to
admin** button in the console header (`web/app/admin/AdminHelp.tsx`) — this file is the
canonical one and additionally covers access, the CLI escape hatches, and where the
code lives.

Keep the two in sync. If the deposit lifecycle changes, the status list here, the list
in `AdminHelp.tsx`, `_VALID_QUOTE_STATUS` in
[`backend/apps/api/routes/admin.py`](backend/apps/api/routes/admin.py), and the CHECK
constraint in `backend/db/migrations/0017_quote_accept.sql` all have to move together.

---

## What the console is for

Every couple who signs up shows up in the table. The job is one decision: **who gets
quoted, and for how much.** Everything else on the
screen exists to repair that decision when it goes wrong.

You set the price here. The console is the **only** surface that can — the emailed
review link can decline but never approve, so every number that reaches a couple was
typed by a logged-in admin and is attributable in the audit trail.

## Getting in

`/admin` is gated by `AdminGate`, which asks the backend `GET /api/admin/me`. Admin
status comes from either:

- an **active** row in the `admins` table (migration 0022) — authoritative; or
- the caller's verified email appearing in `ADMIN_EMAILS`, **and only while the
  `admins` table is completely empty**. It is a bootstrap for the very first
  operator, not a standing grant: once anyone holds a row, the table is the
  whole answer and the env allowlist stops applying to everyone.

Grant further admins from the console (`POST /api/admin/admins`) or with
`scripts/add_admin.py`; revoke with `POST /api/admin/admins/{user_id}/revoke`,
which sets `active=false`. Both DB lookups fail closed — a database error denies
rather than falling back to the env list, so a transient outage cannot hand
access back to someone you disabled.

Non-admins get `{is_admin: false}` and are routed to `/plan` rather than a 403. Every
`/api/admin/*` route is separately protected by `require_admin` — the frontend gate is
convenience, not security.

---

## The daily loop

1. Open the **Requested** tab. Those are couples waiting on you; nothing clears them
   automatically.
2. Click a row. Read their brief and their message in the drawer.
3. Type the **Total** and the **Non-refundable** portion, in dollars. Their stated
   budget is shown next to the boxes — it is the only sizing signal we hold.
4. **Confirm & send invoice**, or **Decline**. Write the note first if you want it
   included in their email.
5. Sweep the **Approved** tab for anyone who has sat unpaid for a few days →
   **Resend email**.

---

## The five statuses

`couples.deposit_status` has exactly five legal values. There are no others — the
backend returns 422 for anything outside this set, and the DB has a matching CHECK.
The tabs filter by them; the badge on each row shows the current one.

| Value | Label in the UI | Who sets it | What it means |
|---|---|---|---|
| `none` | No request | default | Never asked for a consultation. No `deposits` row. Nothing owed. |
| `requested` | Requested | the couple | Booked a consultation from the planner. **This is your inbox.** |
| `approved` | Approved | you | You quoted them; the invoice was emailed. Waiting on them. |
| `accepted` | Accepted | the couple | Paid **and** accepted. Terminal-good — the planner is unlocked. |
| `declined` | Declined | you | You turned them down and they were emailed. Reversible. |

Normal order is `none → requested → approved → accepted`, but nothing enforces it. You
can confirm a couple who never asked (the console creates the deposit row and resolves
their email from Supabase Auth), and **Set status** moves anyone anywhere.

There is a second, narrower status on the `deposits` row itself — same values minus
`none`, since "no deposit" isn't a state a deposit row can be in. `Set status` writes
`couples.deposit_status` always and mirrors onto `deposits.status` when the value is
legal there.

### What unlocks the planner

`deposit_status` feeds the pre-planner gate in `web/app/_lib/gate.ts`, controlled by
`NEXT_PUBLIC_ELLIE_PLANNER_GATE`:

- `off` (default) — no pre-planner gate; the consultation gate only appears at the
  Estimates CTA.
- `booked` — needs `requested`, `approved`, or `accepted`.
- `paid` — needs `accepted`.

---

## What each control does

| Control | Effect |
|---|---|
| **Confirm & send invoice** | Approves the quote at the amounts you typed and emails the invoice. Status → `approved`. If no request exists, creates the row first and resolves the couple's email from their login. **Also releases the couple's Estimates figures** — the drawer renders the full estimate above the price boxes, so approving from it counts as the 0056 review. Decline does not touch the seal. |
| **Decline** | Declines and emails them. Status → `declined`. Reversible — they can re-request, and you can confirm later. |
| **Comp · mark paid** | Stamps `paid_at` without charging. For friends, comps, or e-transfers. Idempotent. **Does not unlock them by itself** — they still tap Accept. |
| **Resend email** | Re-sends the current quote/invoice email, best-effort. No-op while the quote is undecided. |
| **Set status → Apply** | Direct status write. **No email, no invoice, no payment, no refund.** The repair tool. |
| **Estimates preview** | The figures the seal is holding back, derived in the drawer by the same code path the couple's Estimates step runs (`GET /api/admin/couples/{id}/estimates` + `derive.ts`): every sourced slot as a line — bands with provenance badges (Quoted / Published / Estimated), greyed rows for slots with no figure yet (the couple's table omits those) — and the total range. Read it before it goes out — it is exactly what they'll see. |
| **Clear estimates / Re-seal** | Releases (or re-hides) the couple's Estimates figures — migration 0056. **Confirm & send invoice clears automatically**, so the manual button is for the cases approval can't express: clearing a couple you aren't quoting, and re-sealing after a brief change that moves the date, region or guest count (that re-derives every slot and invalidates the earlier read). |
| **Note to the couple** | Optional free text carried into the confirm/decline email. Prefilled from the existing quote's `team_note`. |
| **Why (required)** | Only appears when the non-refundable share crosses 50%. Free text, stored in the audit row. Without it the server refuses the quote — see below. |
| **Activity** | The audit trail for this couple, newest first, from `agent_actions`. |

---

## Pricing guardrails — what the server will refuse

There is no pinned amount any more, so four rules stand between a slipped digit and a
live invoice. All four are enforced in the backend; the console's inline hints are a
courtesy, not the gate.

| If you… | You get | Fix |
|---|---|---|
| Type a total above **$15,000** (or a negative one) | 422, naming the bound | Check for a missing or extra zero. There is no lower bound — a small total goes through — so this only fires over the ceiling. If a quote genuinely needs to exceed $15,000, the ceiling has to move in `core/billing.py` — that is a code change and a decision, not a workaround. |
| Type a non-refundable portion larger than the total | 422 | They are two separate figures, not "total" and "remainder". |
| Make **more than half** the quote non-refundable | 422 `nonrefundable_ack_required` | Fill in **Why**. The quote then goes through unchanged. |
| Change the amount after the invoice has sent | 409 | Amounts are frozen once billed. Decline, then re-quote. |

**The warning is not a suggestion.** A quote of $6,000 with $6,000 non-refundable is
in-band and internally consistent — nothing else in the system can tell it apart from a
typo, which is exactly why it asks you. Answering it is allowed and sometimes correct;
the reason you type is stored in Activity so the split is explainable later. What you
cannot do is click past it silently.

---

## Worth knowing

- **`Set status` sends nothing.** Setting someone to `accepted` by hand unlocks them
  having never been charged. That's the intended escape hatch, not a bug — just know
  it's what you're doing.
- **`accepted` ≠ paid.** It means paid *and* accepted. The **Paid** column in the table
  is the money question; read that one when you care about the cash.
- **Confirming a vendor never bills the couple.** They paid the whole quote before
  outreach started. A confirmation only releases that vendor's contact details.
- **Comp doesn't unlock.** It clears the payment. Acceptance is still the couple's action.
- **Everything is audited.** Every mutating endpoint writes an `agent_actions` row in the
  same transaction. When you're unsure what happened to a couple, read Activity *before*
  changing anything.
- **The table is a live read.** If the header says "Can't reach the server", nothing you
  click will save. Don't retry blindly.

---

## Repair playbook

| Situation | Do this |
|---|---|
| Confirmed the wrong couple | Set status → **No request** → Apply. Relocks them; the quote row survives. To remove it entirely, run the reset script below. |
| Quoted the wrong amount, invoice already sent | **Decline**, then quote again. In-place edits are refused (409) because the sent invoice would not change with it. |
| Invoice never arrived | **Resend email.** If it still doesn't land, check the Email line in the drawer — it comes from their Supabase login. |
| Paid by e-transfer / comped | **Comp · mark paid**, then tell them to hit Accept in their planner. |
| Couple stuck unable to enter the planner | Check `deposit_status` against the gate mode above. `NEXT_PUBLIC_ELLIE_PLANNER_GATE` is build-time, so a gate change needs a redeploy. |
| Need a truly clean slate | `uv run python -m scripts.reset_deposit_gate` — deletes the `deposits` row and resets `deposit_status` to `none`. |
| Inspect a couple's gate state from the CLI | `uv run python -m scripts.unlock_planner_card` — prints user, gate, deposit status, names. |

Both scripts live in `backend/scripts/` and are run from `backend/`.

---

## Where the code is

| Piece | Path |
|---|---|
| Console UI | [`web/app/admin/(console)/page.tsx`](web/app/admin/(console)/page.tsx) |
| On-screen runbook | [`web/app/admin/AdminHelp.tsx`](web/app/admin/AdminHelp.tsx) |
| Access gate | [`web/app/admin/AdminGate.tsx`](web/app/admin/AdminGate.tsx) |
| Admin endpoints | [`backend/apps/api/routes/admin.py`](backend/apps/api/routes/admin.py) |
| Couple-facing deposit flow | [`backend/apps/api/routes/deposit.py`](backend/apps/api/routes/deposit.py) |
| Pricing policy + guardrails | [`backend/core/billing.py`](backend/core/billing.py) — bounds, `validate_quote`, `quote_warnings` |
| The fee model, in prose | [`PRICING.md`](PRICING.md) — the billing source of truth |
| Status CHECK constraint | `backend/db/migrations/0017_quote_accept.sql` |
| Rename quotes → deposits | `backend/db/migrations/0030_rename_quotes_to_deposits.sql` |
| Non-refundable column | `backend/db/migrations/0040_deposit_custom_quote.sql` |

Naming note: the backend JSON still nests the deposit record under the key `quote`
(pre-0030 name). The UI reads it as-is — see `AdminCoupleRowApi.quote` in
`web/app/_lib/api.ts`.
