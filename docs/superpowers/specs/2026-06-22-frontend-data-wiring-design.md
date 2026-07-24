# Frontend Data-Wiring — Close the "Feels Like a Demo" Gaps

> Spec — 2026-06-22. Scope: `web/` (Next.js 16 Ellie planner). No backend changes.
> Approved approach: **shared pure-selector module** (Approach A).

## 1. Problem

Several Ellie screens render **hardcoded mock content next to real, fetched data**, which makes
the product read as a demo even when it's pointed at a live backend. The starkest case is
[ConfirmScreen.tsx](../../../web/app/_screens/ConfirmScreen.tsx): its **cost table is already computed
from the real coordination picks** (`useCoordinationList`), but the **"Confirmed roster" block
directly below it is 100% hardcoded** (Bearfoot, Lillooet Florals, Sea-to-Sky Sound, …). Same event,
two code paths — one real, one fake — shown side by side.

The mock fallback layer (`_lib/hooks.ts`) and `DEMO_MODE` are intentional and stay. The problem is
content that is hardcoded *inline in screens* rather than read from the API with a mock **fallback**.

## 2. Goal & non-goals

**Goal:** every screen reads the signed-in couple's real data (their names, budget, date, picks)
first, falling back to mock fixtures only on fetch failure — consistent with the existing hybrid
pattern. When a datum has no backend source, degrade honestly (omit or neutral placeholder), never
fabricate a specific fake value.

**Non-goals:** no backend endpoints, migrations, or schema changes; no new vendor data; no redesign
of the screens' visual language; no change to the mock-fallback / `DEMO_MODE` behavior.

## 3. Scope (the "full sweep")

1. **ConfirmScreen** — roster, summary strip, budget-% line, day-of "who" column, venue prose/KVs.
2. **ProfileScreen** — Preferences + Automation tabs persist via `PreferencesApi`; identity already wired.
3. **CoordinationScreen / VenuePreviewScreen** — replace residual `COUPLE.*` constants with the live couple.

## 4. Available-data map

What the backend actually exposes (verified against `_lib/api.ts` + `_lib/adapters.ts`), and the plan
per hardcoded item:

| Hardcoded item | Real source | Plan |
|---|---|---|
| Confirmed roster (ConfirmScreen Block 03) | `useCoordinationList()` items → chosen candidate | Derive from the chosen pick per slot |
| Summary strip: couple / guests | `useCouple()` `displayName` / `guestCount` | Wire |
| Summary strip: date | `useCouple().weddingDate` ?? brief `target_date` | Wire |
| Summary strip: ceremony time / style | brief `extras.preferred_amenities` (style only) | Style from amenities; ceremony time has **no field** → drop the fixed "6:30 PM" |
| Budget-% line | `useCouple().budgetCents` | Wire |
| Venue prose paragraph | vendor `why` / `description` (via `vendorToVenue`) | Replace fabricated text with real description + neutral fallback (neighborhood + capacity) |
| Deposit / rain / catering KVs | vendor `attributes` | Show only if present; otherwise omit (no fake "Comped") |
| Day-of timeline "who" column | roster vendor names | Map who-column to real picks; relabel block "Suggested day-of"; drop rows whose vendor isn't picked |
| Prefs/Automation toggles + guardrails | `PreferencesApi` `auto_decisions` dict | Read + persist (get/put) |
| Prefs "defaults" (budget / guests) | `useCouple()` `budgetCents` / `guestCount` | Wire |
| Saved-so-far "$1,400" | none | Drop (no source) — flagged follow-up |
| Contact methods (phone/email/digest) | auth email only | Show real email; rest flagged follow-up |
| `COUPLE.fromCity` / `COUPLE.vibe` | none (not in `RawCouple`) | Keep mock fallback; flagged backend follow-up |

## 5. Architecture — shared pure-selector module

Add `web/app/_lib/derive.ts`: a set of **pure, side-effect-free functions** that turn fetched API
shapes into the small view-models screens render. Pure functions because the roster and the cost
table must agree by construction (the drift this spec fixes came from two independent code paths),
and because pure functions are unit-testable in isolation.

Functions (signatures indicative; finalized during implementation):

```ts
// The pick a slot's cost/roster line is computed from: the locked-in candidate
// if filled, else the current rank-1 (primary).
function chosenCandidate(item: CoordinationItemApi): CoordinationCandidateApi | null

// First "$1,234" figure out of a free-form rate/fee/payout string → number | null.
function parseAmount(s?: string | null): number | null

// One cost line per slot (existing ConfirmScreen logic, moved here).
function costRowFor(item, cand): CostRow            // { k, amount, v, note }
function costRowsFromItems(items: CoordinationItemApi[]): CostRow[]

// One roster card per slot, derived from the SAME chosen pick the cost row uses,
// so roster and cost table can never disagree.
function rosterFromItems(items: CoordinationItemApi[]): RosterRow[]
//   RosterRow = { role, name, sub, fee, status }

// Summary-strip view-model from couple + event brief.
function planSummary(couple: CoupleProfile | null, brief: Record<string, unknown> | null): {
  coupleNames, guests, dateLabel, venueName, styleLabel, budgetCents
}
```

The existing `parseAmount` / `costRowFor` / `chosenCandidate` helpers in `ConfirmScreen.tsx` **move
into** `derive.ts` (no behavior change) and the screen imports them. `rosterFromItems` reuses the
same `chosenCandidate` + amount parsing, replacing the hardcoded `<LineupCard>` list.

Two new hooks in `_lib/hooks.ts` over endpoints that **already exist** in `_lib/api.ts`:

- `useEvent(eventId)` — wraps `getEvent`, gives ConfirmScreen the brief (date/style). Mock fallback = a minimal brief.
- `usePreferences()` + `savePreferences(input)` — wrap `PreferencesApi.get` / `.put`. Mock fallback = current `PREFERENCES` constant mapped into the `auto_decisions` shape.

## 6. Per-screen changes

**ConfirmScreen** ([_screens/ConfirmScreen.tsx](../../../web/app/_screens/ConfirmScreen.tsx))
- Add `useCouple()` + `useEvent(eventId)`.
- Replace the hardcoded `<LineupCard>` roster with `rosterFromItems(coordItems).map(...)`.
- Summary strip + budget-% from `planSummary(couple, brief)`; drop fixed "6:30 PM" / "2026 · golden hour".
- Venue prose ← vendor `why`/description with neutral fallback; render deposit/rain/catering KVs only when the attribute exists.
- Day-of timeline: keep static times, map "who" to roster names, relabel "Suggested day-of".
- Move cost helpers into `derive.ts`; cost table now calls `costRowsFromItems`.

**ProfileScreen** ([_screens/ProfileScreen.tsx](../../../web/app/_screens/ProfileScreen.tsx))
- `Prefs` + `Automation` read from `usePreferences()`; toggles/guardrails persist via `savePreferences` (writes `auto_decisions`).
- Budget / guest defaults from `useCouple()`; `setNegotiationMode` stays as-is.
- Drop the fabricated "$1,400 saved"; contact card shows the real auth email; `fromCity`/`vibe` keep fallback (follow-up).

**CoordinationScreen / VenuePreviewScreen**
- Replace `COUPLE.*` in counter-draft text + availability/label strings with the live couple (passed down or via `useCouple()`); derive the counter figure from the candidate's fee instead of the hardcoded "$35,400".

## 7. Mock / fallback policy

Unchanged. Every new read goes through `useAsync(fetcher, fallback, …)`: real data first, mock
fixture only on fetch error, instant fallback under `DEMO_MODE`. No screen loses its offline behavior.

## 8. Testing & verification

The web app has **no JS test runner** (only `build` / `lint` / `typecheck`). Gate for this pass:

1. `npm run typecheck` (tsc) and `npm run build` clean.
2. Manual pass with `NEXT_PUBLIC_ELLIE_NO_FALLBACK=1` against a running backend: confirm ConfirmScreen
   roster/summary/costs all reflect the real picks (no Bearfoot/Lillooet), Profile prefs persist across
   reload, no `COUPLE.*` leakage on Coordination/VenuePreview.
3. `DEMO_MODE` sanity check: with no backend, screens still render the mock scenario.

The `derive.ts` selectors are pure and structured for unit tests; **adding a runner (e.g. vitest) is an
optional follow-up**, not part of this pass (avoids unrequested tooling scope).

## 9. Out of scope — backend follow-ups (flagged, not built)

- Couple `from_city` / `vibe` fields on `RawCouple` (today only in the booker offer).
- A real "savings" figure (sum of negotiated deltas).
- A structured day-of timeline source.
- A ceremony-time field on the event brief.
- Stored contact preferences (phone/digest).

## 10. Risk / honest caveats

- Wiring the roster to real picks makes the Confirm screen **less visually rich pre-outreach** — every
  slot shows its rank-1 pick as "drafted/planning" rather than the curated mix of confirmed/hold/drafted.
  This is the correct, honest state; the richness returns as real replies land on the live board.
- Against the current **fake seed vendors** (`@example.com` Whistler set), the now-real roster will show
  those seed names. That's expected and is the separate "real vendor sourcing" track, not this pass.
