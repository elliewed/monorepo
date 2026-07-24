# Frontend Data-Wiring Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Wire Ellie's ConfirmScreen, ProfileScreen, CoordinationScreen, and VenuePreviewScreen to the real fetched data (picks, couple, preferences, booker offer) so the planner stops rendering curated mock content next to real data.

**Architecture:** Add one pure-selector module (`app/_lib/derive.ts`) that turns fetched API shapes into the small view-models screens render; the ConfirmScreen roster and cost table both consume `chosenCandidate(...)` so they can't disagree. Two thin hooks (`useEvent`, `usePreferences` + `savePreferences`) wrap endpoints that already exist in `_lib/api.ts`. Screens read real data first and fall back to mock fixtures only on fetch error — the existing hybrid pattern is unchanged.

**Tech Stack:** Next.js 16.2.4 (App Router), React 19.2.4, TypeScript 5, Tailwind v4. All work is under `web/`.

## Global Constraints

- **No backend changes.** No endpoints, migrations, or schema edits. Only `web/` files.
- **Preserve the mock-fallback pattern.** Every read goes through `useAsync(fetcher, fallback, …)`; fallback fixtures and `DEMO_MODE` behavior stay exactly as they are.
- **Honest degradation.** When a datum has no backend source, omit it or show a neutral placeholder — never fabricate a specific fake value (no "Comped", no "$1,400 saved").
- **No new test runner.** The web app has only `dev`/`build`/`lint`/`typecheck` scripts. Verification per task is `npm run lint` + `npm run build` (authoritative — `npx tsc --noEmit` can report stale `.next/dev/types` errors per the frontend handoff). The `derive.ts` selectors are pure and unit-test-ready, but adding a runner is an explicit follow-up, not this plan.
- **Run all commands from `web/`.**
- **Git:** this project is **not currently a git repository**. Commit steps assume `git init` has been run; if it has not, treat each "Commit" step as a checkpoint and skip the `git` commands (the real per-task gate is a clean `npm run build`).

---

## File Structure

- **Create** `web/app/_lib/derive.ts` — pure selectors: `chosenCandidate`, `parseAmount`, `fmtAmount`, `titleCase`, `costRowFor`, `costRowsFromItems`, `totalFromCostRows`, `rosterFromItems`, `dateLabel`, `planSummary`, and the `CostRow` / `RosterRow` / `PlanSummary` types.
- **Modify** `web/app/_lib/hooks.ts` — add `useEvent`, `usePreferences`, `savePreferences`, `DEFAULT_AUTO_DECISIONS`.
- **Modify** `web/app/_screens/ConfirmScreen.tsx` — consume `derive.ts`; add `useCouple` + `useEvent`; wire roster, summary strip, budget %, venue prose/KVs, timeline.
- **Modify** `web/app/_screens/ProfileScreen.tsx` — Preferences + Automation persist via `usePreferences`/`savePreferences`; budget/guests from `couple`; drop fabricated figures.
- **Modify** `web/app/_screens/CoordinationScreen.tsx` — `useCouple` inside `PersonPrimary` + `CounterPanel`; `dateLabel`.
- **Modify** `web/app/_screens/VenuePreviewScreen.tsx` — read `offer.couple` / `offer.ask` instead of `COUPLE.*`.

---

### Task 1: Pure-selector module `derive.ts`

**Files:**
- Create: `web/app/_lib/derive.ts`

**Interfaces:**
- Consumes: `CoordinationItemApi`, `CoordinationCandidateApi` from `./api`; `CoupleProfile` from `./adapters`; `Collaborator`, `Rental`, `Status`, `Venue` from `../_data/mock`.
- Produces:
  - `chosenCandidate(item: CoordinationItemApi): CoordinationCandidateApi | null`
  - `parseAmount(s?: string | null): number | null`
  - `fmtAmount(n: number | null): string`
  - `titleCase(s: string): string`
  - `costRowFor(item, cand): CostRow`
  - `costRowsFromItems(items: CoordinationItemApi[]): CostRow[]`
  - `totalFromCostRows(rows: CostRow[]): number`
  - `rosterFromItems(items: CoordinationItemApi[]): RosterRow[]`
  - `dateLabel(couple: { weddingDate?: string | null } | null, fallback?: string): string`
  - `planSummary(couple: CoupleProfile | null, brief: Record<string, unknown> | null, venueName: string): PlanSummary`
  - types `CostRow { k; amount: number|null; v; note }`, `RosterRow { role; name; sub; fee; status: Status; you: boolean }`, `PlanSummary { coupleNames; guests; dateLabel; venueName; styleLabel; budgetCents: number|null }`

- [ ] **Step 1: Create the module with the full content below**

```ts
// web/app/_lib/derive.ts
// Pure, side-effect-free selectors that turn fetched API shapes into the small
// view-models the screens render. No React, no fetch — unit-test-ready.
//
// The ConfirmScreen roster and cost table BOTH derive from chosenCandidate(...)
// so they can never disagree (the drift this module fixes came from two
// independent code paths — one real cost table, one hardcoded roster).

import type { CoordinationCandidateApi, CoordinationItemApi } from "./api";
import type { CoupleProfile } from "./adapters";
import type { Collaborator, Rental, Status, Venue } from "../_data/mock";

export interface CostRow {
  k: string;
  amount: number | null; // null = rate unknown
  v: string;
  note: string;
}

export interface RosterRow {
  role: string;
  name: string;
  sub: string;
  fee: string;
  status: Status;
  you: boolean; // the venue anchor card
}

export interface PlanSummary {
  coupleNames: string;
  guests: string;
  dateLabel: string;
  venueName: string;
  styleLabel: string;
  budgetCents: number | null;
}

// venue before vendors before rentals — the order the Confirm screen lists them.
const SLOT_ORDER: Record<string, number> = { venue: 0, vendor: 1, rental: 2 };

// Pull the first "$1,234" figure out of a free-form rate/fee/payout string.
export function parseAmount(s?: string | null): number | null {
  if (!s) return null;
  const m = s.match(/\$\s?([\d,]+)/);
  return m ? parseInt(m[1].replace(/,/g, ""), 10) : null;
}

export function fmtAmount(n: number | null): string {
  return n == null ? "Rate TBD" : `$${n.toLocaleString()}`;
}

export function titleCase(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

// The pick a cost/roster line is computed from: the locked-in candidate if one
// is filled, otherwise the current top-ranked (primary) candidate.
export function chosenCandidate(item: CoordinationItemApi): CoordinationCandidateApi | null {
  const filled = item.filled_candidate_id
    ? item.candidates.find((c) => c.candidate_id === item.filled_candidate_id)
    : null;
  return filled ?? item.candidates[0] ?? null;
}

export function costRowFor(item: CoordinationItemApi, cand: CoordinationCandidateApi): CostRow {
  const name = cand.vendor?.name || "TBD";
  if (item.slot_type === "venue") {
    const v = cand.vendor as Venue;
    const amount = parseAmount(v.negotiated) ?? parseAmount(v.fee) ?? parseAmount(v.payout);
    return { k: `Venue — ${name}`, amount, v: fmtAmount(amount), note: v.payout || v.neighborhood || name };
  }
  if (item.slot_type === "vendor") {
    const c = cand.vendor as Collaborator;
    const amount = parseAmount(c.rate);
    return { k: `${titleCase(item.slot_key)} — ${name}`, amount, v: fmtAmount(amount), note: c.role || "Vendor quote" };
  }
  const r = cand.vendor as Rental;
  const amount = parseAmount(r.rate);
  return { k: `Rentals — ${name}`, amount, v: fmtAmount(amount), note: r.delivery || "Rental house" };
}

function sortedItems(items: CoordinationItemApi[]): CoordinationItemApi[] {
  return [...items].sort((a, b) => (SLOT_ORDER[a.slot_type] ?? 9) - (SLOT_ORDER[b.slot_type] ?? 9));
}

export function costRowsFromItems(items: CoordinationItemApi[]): CostRow[] {
  return sortedItems(items)
    .map((item) => {
      const cand = chosenCandidate(item);
      return cand ? costRowFor(item, cand) : null;
    })
    .filter((r): r is CostRow => r !== null);
}

export function totalFromCostRows(rows: CostRow[]): number {
  return rows.reduce((s, c) => s + (c.amount ?? 0), 0);
}

// One roster card per slot, from the SAME chosen pick the cost row uses.
export function rosterFromItems(items: CoordinationItemApi[]): RosterRow[] {
  return sortedItems(items)
    .map((item) => {
      const cand = chosenCandidate(item);
      if (!cand) return null;
      const cost = costRowFor(item, cand);
      const name = cand.vendor?.name || "TBD";
      const role =
        item.slot_type === "venue" ? "Venue" : item.slot_type === "rental" ? "Rentals" : titleCase(item.slot_key);
      const sub =
        item.slot_type === "venue"
          ? (cand.vendor as Venue).neighborhood || ""
          : item.slot_type === "vendor"
            ? (cand.vendor as Collaborator).role || ""
            : (cand.vendor as Rental).delivery || "";
      return { role, name, sub, fee: cost.v, status: cand.status, you: item.slot_type === "venue" };
    })
    .filter((r): r is RosterRow => r !== null);
}

// Short wedding-date label from the couple's ISO date, with a graceful fallback.
export function dateLabel(couple: { weddingDate?: string | null } | null, fallback = "Date TBD"): string {
  const iso = couple?.weddingDate;
  if (!iso) return fallback;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return fallback;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// First preferred amenity off the brief (e.g. "Riverside ceremony") as a style label.
function briefStyle(brief: Record<string, unknown> | null): string {
  const extras = (brief?.extras ?? {}) as Record<string, unknown>;
  const amenities = Array.isArray(extras.preferred_amenities) ? (extras.preferred_amenities as string[]) : [];
  return amenities[0] ?? "";
}

export function planSummary(
  couple: CoupleProfile | null,
  brief: Record<string, unknown> | null,
  venueName: string,
): PlanSummary {
  return {
    coupleNames: couple?.displayName || "Your wedding",
    guests: couple?.guestCount != null ? String(couple.guestCount) : "—",
    dateLabel: dateLabel(couple),
    venueName,
    styleLabel: briefStyle(brief),
    budgetCents: couple?.budgetCents ?? null,
  };
}
```

- [ ] **Step 2: Verify it type-checks and lints**

Run: `npm run lint && npm run build`
Expected: build succeeds (no errors referencing `_lib/derive.ts`). The module isn't imported yet, so this only proves it compiles.

- [ ] **Step 3: Commit**

```bash
git add web/app/_lib/derive.ts
git commit -m "feat(web): add pure derive selectors for plan view-models"
```

---

### Task 2: Hooks for event + preferences

**Files:**
- Modify: `web/app/_lib/hooks.ts`

**Interfaces:**
- Consumes: existing `useAsync`, `asyncCache`, `EventsApi`, `PreferencesApi`, `type BackendEvent`, `type NegotiationMode` (all already imported in `hooks.ts`); add `type CouplePreferencesApi` to the existing `./api` import.
- Produces:
  - `useEvent(eventId: string | null): AsyncResult<BackendEvent>`
  - `usePreferences(): AsyncResult<CouplePreferencesApi>`
  - `savePreferences(input: { negotiation_mode?: NegotiationMode; auto_decisions?: Record<string, unknown> }): Promise<CouplePreferencesApi>`
  - `DEFAULT_AUTO_DECISIONS: Record<string, unknown>` (the contract ProfileScreen reads/writes)

- [ ] **Step 1: Add `CouplePreferencesApi` to the `./api` type import**

In `web/app/_lib/hooks.ts`, the import block from `"./api"` already lists `PreferencesApi` and `type NegotiationMode`. Add `type CouplePreferencesApi,` to that same import list.

- [ ] **Step 2: Add the event hook**

Append to the Events section of `hooks.ts` (after `initializeEngine`):

```ts
// Single event (its brief) — powers the Confirm screen's date/style summary.
// Mock fallback is a minimal empty brief so the offline demo still renders.
export function useEvent(eventId: string | null) {
  return useAsync<BackendEvent>(
    () => (eventId ? EventsApi.get(eventId) : Promise.reject(new Error("no event"))),
    { id: eventId ?? "fallback", name: "", status: "draft", brief: {}, created_at: "", updated_at: "" },
    [eventId],
    eventId ? `event:${eventId}` : undefined,
  );
}
```

- [ ] **Step 3: Add the preferences defaults + hook + saver**

Replace the existing "3. Negotiation mode" section's `setNegotiationMode` block by adding the following directly beneath it (keep `setNegotiationMode` as-is):

```ts
// The Profile automation toggles + guardrails, stored in preferences.auto_decisions.
// This object is the contract ProfileScreen reads and writes.
export const DEFAULT_AUTO_DECISIONS: Record<string, unknown> = {
  accept_within_budget: true,
  decline_over_budget: true,
  auto_book_small_rentals: true,
  auto_confirm_first_choice: true,
  thread_over_5k: true,
  total_ceiling_cents: 4_800_000,
  per_vendor_max_pct: 10,
  deposit_tolerance_pct: 30,
};

function fallbackPreferences(): CouplePreferencesApi {
  return { couple_id: "fallback", negotiation_mode: "human", auto_decisions: DEFAULT_AUTO_DECISIONS };
}

export function usePreferences() {
  return useAsync(() => PreferencesApi.get(), fallbackPreferences(), [], "preferences");
}

export async function savePreferences(input: {
  negotiation_mode?: NegotiationMode;
  auto_decisions?: Record<string, unknown>;
}) {
  try {
    const updated = await PreferencesApi.put(input);
    asyncCache.set("preferences", updated);
    return updated;
  } catch {
    return { ...fallbackPreferences(), ...input } as CouplePreferencesApi;
  }
}
```

- [ ] **Step 4: Verify**

Run: `npm run lint && npm run build`
Expected: build succeeds; no unused-import or type errors in `hooks.ts`.

- [ ] **Step 5: Commit**

```bash
git add web/app/_lib/hooks.ts
git commit -m "feat(web): add useEvent + usePreferences/savePreferences hooks"
```

---

### Task 3: Wire ConfirmScreen to real data

**Files:**
- Modify: `web/app/_screens/ConfirmScreen.tsx`

**Interfaces:**
- Consumes: `chosenCandidate`, `costRowFor`, `costRowsFromItems`, `totalFromCostRows`, `rosterFromItems`, `planSummary`, types `CostRow`/`RosterRow` from `../_lib/derive`; `useCouple`, `useEvent` from `../_lib/hooks`.
- Produces: no new exports (screen-internal).

- [ ] **Step 1: Replace the local cost helpers with imports from `derive.ts`**

Delete the in-file `CostRow` interface, `parseAmount`, `fmtAmount`, `titleCase`, `SLOT_ORDER`, `costRowFor`, and `chosenCandidate` (lines ~28–78). Replace the existing `../_lib/hooks` import and add the derive import so the top of the file reads:

```ts
import {
  chosenCandidate,
  costRowFor,
  costRowsFromItems,
  rosterFromItems,
  totalFromCostRows,
  planSummary,
  type RosterRow,
} from "../_lib/derive";
import {
  initializeEngine,
  patchDraft,
  sendDraft,
  useCoaching,
  useCoordinationItem,
  useCoordinationList,
  useCouple,
  useEvent,
  useInboundReplies,
  useOutboundDrafts,
} from "../_lib/hooks";
```

- [ ] **Step 2: Add couple + event reads and derive the view-models**

Inside `ConfirmScreen`, after the existing `const equipmentMatcher = venueItem.equipment_matcher;` line, add:

```ts
  const { data: couple } = useCouple();
  const { data: event } = useEvent(eventId ?? null);
  const venuePick = chosenCandidate(venueItem);
  const venueVendor = (venuePick?.vendor as Venue) ?? venue;
  const summary = planSummary(couple, event.brief, venueVendor?.name ?? "");
  const roster: RosterRow[] = rosterFromItems(coordItems);
  const rosterByRole: Record<string, string> = Object.fromEntries(
    roster.map((r) => [r.role.toLowerCase(), r.name]),
  );
```

Then replace the existing `costs` + `total` computation (the `[...coordItems].sort(...)` block and the `total` reduce) with:

```ts
  const costs = costRowsFromItems(coordItems);
  const total = totalFromCostRows(costs);
  const budgetDollars = summary.budgetCents != null ? Math.round(summary.budgetCents / 100) : null;
```

- [ ] **Step 3: Wire the summary strip**

Replace the five `<SumItem .../>` lines in the SUMMARY STRIP section with:

```tsx
          <SumItem k="Couple" v={summary.coupleNames} sub={`${summary.guests} guests`} />
          <SumItem k="Venue" v={venueVendor?.name || "TBD"} sub={venueVendor?.neighborhood || "—"} />
          <SumItem k="Date" v={summary.dateLabel} sub={summary.styleLabel || "—"} />
          <SumItem k="Style" v={summary.styleLabel || "—"} sub="From your brief" />
          <SumItem k="Est. total" v={`$${total.toLocaleString()}`} accent sub="All-in, pre-tax" />
```

- [ ] **Step 4: Wire the venue prose + trim fabricated KVs**

Replace the hardcoded venue paragraph (the `<p>` beginning "Riverside ceremony into a covered-pavilion…") with:

```tsx
                <p className="mt-3 text-sm text-mute leading-relaxed">
                  {venueVendor?.why ||
                    `${venueVendor?.neighborhood || "Venue"} · up to ${venueVendor?.capacity ?? "—"} guests.`}
                </p>
```

Replace the KV stack (`<ConfirmKV k="All-in (final)" …>` through `<ConfirmKV k="Catering" …>`) with only the two real rows (drop the fabricated Deposit / Rain plan / Catering):

```tsx
                <ConfirmKV k="All-in (final)" v={venueVendor?.negotiated || venueVendor?.fee || "—"} accent />
                <ConfirmKV k="Capacity" v={venueVendor ? String(venueVendor.capacity) : "—"} />
```

- [ ] **Step 5: Wire the Confirmed roster from real picks**

Replace the entire contents of the `Block num="03"` grid (the six hardcoded `<LineupCard .../>` calls) with:

```tsx
              {roster.map((r) => (
                <LineupCard
                  key={`${r.role}-${r.name}`}
                  role={r.role}
                  name={r.name}
                  sub={r.sub || "—"}
                  fee={r.fee}
                  status={r.status}
                  you={r.you}
                />
              ))}
```

- [ ] **Step 6: Point the timeline "who" column at real vendor names + relabel**

Change the `Block num="04"` title prop from `title="Day-of timeline"` to `title="Suggested day-of"`. Replace the timeline array's `who` values to read from `rosterByRole` with neutral fallbacks:

```tsx
              {[
                { t: "11:00", e: "Venue gates open · setup", who: rosterByRole["venue"] || "Venue" },
                { t: "12:00", e: "Floral install — arch + tables", who: rosterByRole["florals"] || "Florals" },
                { t: "13:30", e: "Catering arrives", who: rosterByRole["catering"] || "Catering" },
                { t: "16:00", e: "First look", who: rosterByRole["photo"] || "Photography" },
                { t: "18:30", e: "Ceremony — golden hour", who: summary.coupleNames },
                { t: "19:15", e: "Cocktails", who: rosterByRole["music"] || "Music" },
                { t: "20:00", e: "Plated dinner", who: rosterByRole["catering"] || "Catering" },
              ].map((r) => (
```

- [ ] **Step 7: Wire the budget-% line**

Replace the budget sub-line in the sticky cost card (the `of your ${COUPLE.budget / 1000}K target …` line) with:

```tsx
                <div className="font-mono text-[10px] uppercase tracking-wide opacity-80 mt-2">
                  {budgetDollars
                    ? `of your $${Math.round(budgetDollars / 1000)}K target · ${Math.round((total / budgetDollars) * 100)}% allocated`
                    : "All-in, pre-tax"}
                </div>
```

- [ ] **Step 8: Remove the now-unused `COUPLE` import**

In the `../_data/mock` import, remove `COUPLE,` (the type-only imports `Collaborator`, `EquipmentRow`, `OutboundDraft`, `InboundReply`, `Rental`, `Status`, `Venue` stay). If `Collaborator`/`Rental` end up unused after the helper move, leave them — they are referenced by the derive types via casts only inside `derive.ts`, so verify against the build in Step 9 and remove any the compiler flags.

- [ ] **Step 9: Verify**

Run: `npm run lint && npm run build`
Expected: build succeeds. No `COUPLE`/`SLOT_ORDER`/`parseAmount` unused-symbol errors, no missing-import errors.

- [ ] **Step 10: Commit**

```bash
git add web/app/_screens/ConfirmScreen.tsx web/app/_lib/derive.ts
git commit -m "feat(web): ConfirmScreen roster/summary/costs from real picks"
```

---

### Task 4: Persist ProfileScreen preferences + couple-derived defaults

**Files:**
- Modify: `web/app/_screens/ProfileScreen.tsx`

**Interfaces:**
- Consumes: `usePreferences`, `savePreferences`, `DEFAULT_AUTO_DECISIONS` from `../_lib/hooks`.
- Produces: none (screen-internal).

- [ ] **Step 1: Import the preferences hook + defaults**

In `ProfileScreen.tsx`, change the `"../_lib/hooks"` import to:

```ts
import { DEFAULT_AUTO_DECISIONS, savePreferences, usePreferences, type NegotiationMode } from "../_lib/hooks";
```

- [ ] **Step 2: Replace the fabricated "Saved so far" card with honest copy**

In `BasicInfo`, replace the `<div className="bg-pine text-paper2 rounded-2xl p-6">` block (the "$1,400 … negotiated off the Cheakamus catering line") with a neutral, source-free panel:

```tsx
        <div className="bg-pine text-paper2 rounded-2xl p-6">
          <div className="font-mono text-[10px] uppercase tracking-wide opacity-80 mb-1">Negotiation</div>
          <div className="font-display text-2xl leading-tight">Ellie handles the back-and-forth</div>
          <div className="text-xs opacity-80 mt-1">Savings show on the live board as vendors reply.</div>
        </div>
```

Also soften the "Verified by Ellie" paragraph: change "Ellie has sourced 7 venues and is negotiating in the Sea-to-Sky corridor." to "Ellie is sourcing and negotiating your vendors." (removes the fabricated "7 venues / Sea-to-Sky" specifics).

- [ ] **Step 3: Drive the Prefs + Automation tabs from real preferences**

Replace the `Prefs()` and `Automation(...)` function components with versions that read/write `usePreferences()`/`savePreferences`. Replace the whole `function Prefs() { … }`:

```tsx
function Prefs({ budget, guests }: { budget: number; guests: number | null }) {
  const { data: prefs } = usePreferences();
  const ad = { ...DEFAULT_AUTO_DECISIONS, ...(prefs.auto_decisions ?? {}) };
  const ceiling = typeof ad.total_ceiling_cents === "number" ? ad.total_ceiling_cents : null;
  return (
    <>
      <section className="lg:col-span-7 space-y-6">
        <SectionLabel num="01">Defaults Ellie uses</SectionLabel>
        <div className="border border-line2 rounded-2xl divide-y divide-line overflow-hidden bg-paper">
          <PrefRow k="Budget" v={`$${Math.round(budget / 1000)}K all-in`} />
          <PrefRow k="Guest count" v={guests != null ? String(guests) : "—"} />
          <PrefRow k="Budget ceiling" v={ceiling != null ? `$${Math.round(ceiling / 100000)}K` : "—"} />
          <PrefRow k="Search radius" v={PREFERENCES.travelRadius} />
        </div>
        <p className="text-xs text-mute">Search radius is set per wedding in the Brief.</p>
      </section>
      <aside className="lg:col-span-5 space-y-6">
        <SectionLabel num="02">Auto-decisions</SectionLabel>
        <div className="space-y-2">
          {(
            [
              ["Accept quotes within budget", "accept_within_budget"],
              ["Auto-decline over total budget", "decline_over_budget"],
              ["Silently book small rentals", "auto_book_small_rentals"],
              ["Auto-confirm if 1st choice says yes", "auto_confirm_first_choice"],
              ["Open a thread for any vendor over $5K", "thread_over_5k"],
            ] as const
          ).map(([label, key]) => (
            <ToggleRow key={key} label={label} on={ad[key] === true} prefKey={key} ad={ad} />
          ))}
        </div>
      </aside>
    </>
  );
}

function ToggleRow({
  label,
  on,
  prefKey,
  ad,
}: {
  label: string;
  on: boolean;
  prefKey: string;
  ad: Record<string, unknown>;
}) {
  const [local, setLocal] = useState(on);
  const toggle = () => {
    const next = !local;
    setLocal(next);
    void savePreferences({ auto_decisions: { ...ad, [prefKey]: next } });
  };
  return (
    <button
      onClick={toggle}
      className="w-full flex items-center justify-between border border-line2 rounded-xl px-4 py-3 bg-paper text-left"
    >
      <span className="text-sm text-ink">{label}</span>
      <div className={`w-10 h-5 rounded-full ${local ? "bg-pine" : "bg-line2"} relative`}>
        <div className={`absolute top-0.5 ${local ? "right-0.5" : "left-0.5"} w-4 h-4 rounded-full bg-paper2`}></div>
      </div>
    </button>
  );
}
```

Then in the `Automation` component, replace the three hardcoded `<Tier .../>` guardrail values with values read from preferences. At the top of `Automation`, add:

```tsx
  const { data: prefs } = usePreferences();
  const ad = { ...DEFAULT_AUTO_DECISIONS, ...(prefs.auto_decisions ?? {}) };
  const ceiling = typeof ad.total_ceiling_cents === "number" ? `$${Math.round(ad.total_ceiling_cents / 100000)}K` : "—";
  const perVendor = typeof ad.per_vendor_max_pct === "number" ? `+${ad.per_vendor_max_pct}%` : "—";
  const deposit = typeof ad.deposit_tolerance_pct === "number" ? `≤ ${ad.deposit_tolerance_pct}%` : "—";
```

and replace the three `<Tier .../>` lines with:

```tsx
            <Tier k="Total ceiling" v={ceiling} />
            <Tier k="Per-vendor max" v={perVendor} />
            <Tier k="Deposit tolerance" v={deposit} />
```

- [ ] **Step 4: Pass `budget`/`guests` into the Prefs tab**

In `ProfileScreen`'s `main`, change the prefs line from `{tab === "prefs" && <Prefs />}` to:

```tsx
        {tab === "prefs" && <Prefs budget={budget} guests={guests} />}
```

- [ ] **Step 5: Verify**

Run: `npm run lint && npm run build`
Expected: build succeeds; no unused-symbol errors (`PREFERENCES` is still referenced by `travelRadius`).

- [ ] **Step 6: Commit**

```bash
git add web/app/_screens/ProfileScreen.tsx
git commit -m "feat(web): ProfileScreen preferences persist via PreferencesApi"
```

---

### Task 5: De-mock CoordinationScreen couple references

**Files:**
- Modify: `web/app/_screens/CoordinationScreen.tsx`

**Interfaces:**
- Consumes: `useCouple` from `../_lib/hooks`; `dateLabel` from `../_lib/derive`.
- Produces: none.

- [ ] **Step 1: Add imports**

Add `useCouple` to the existing `"../_lib/hooks"` import list, and add a new import:

```ts
import { dateLabel } from "../_lib/derive";
```

- [ ] **Step 2: Wire `PersonPrimary`**

At the top of `function PersonPrimary({ pick, role })`, add:

```tsx
  const { data: couple } = useCouple();
```

Change the Availability `Stat3` (line ~809) to:

```tsx
        <Stat3 k="Availability" v={pick.available ? `Open for ${dateLabel(couple)}` : "Touring — check"} small />
```

- [ ] **Step 3: Wire `CounterPanel`**

At the top of `function CounterPanel({ kind, pick, onAccept, onWalk })`, add:

```tsx
  const { data: couple } = useCouple();
```

Change the draft initial state (the `useState(\`Hi — thanks…— Ellie, for ${COUPLE.names}\`)`) to end with `${couple.displayName}` instead of `${COUPLE.names}`. Change the two `c: COUPLE.dateShort` occurrences in the `ours`/`theirs` objects to `c: dateLabel(couple)`.

- [ ] **Step 4: Remove the now-unused `COUPLE` import**

In the `"../_data/mock"` import, remove `COUPLE,` (the type imports stay).

- [ ] **Step 5: Verify**

Run: `npm run lint && npm run build`
Expected: build succeeds; no `COUPLE` unused-symbol error.

- [ ] **Step 6: Commit**

```bash
git add web/app/_screens/CoordinationScreen.tsx
git commit -m "feat(web): CoordinationScreen reads live couple, not mock"
```

---

### Task 6: De-mock VenuePreviewScreen via the booker offer

**Files:**
- Modify: `web/app/_screens/VenuePreviewScreen.tsx`

**Interfaces:**
- Consumes: existing `offer` from `useBookerOffer` (already in the file) — `offer.couple.names`, `offer.ask.date`, `offer.ask.guest_count`.
- Produces: none.

- [ ] **Step 1: Read couple/ask from `offer`**

The component already has `const { data: offer } = useBookerOffer(...)`. Add right below it:

```tsx
  const oc = offer.couple;
  const oa = offer.ask;
```

- [ ] **Step 2: Replace the four `COUPLE.*` references**

- Header strip (line ~50): `Request via Ellie · {oc.names} → {venue.name}`
- Request paragraph (line ~87): `{oc.names} — {oa.guest_count} guests, {oa.date}. Riverside ceremony into a covered-pavilion reception. Asking {ask} all-in with the rain plan included.`
- Stat (line ~91): `<Stat3b k="Date" v={oa.date} />`
- Stat (line ~92): `<Stat3b k="Guests" v={String(oa.guest_count)} />`

- [ ] **Step 3: Remove the now-unused `COUPLE` import**

In `"../_data/mock"`, drop `COUPLE,` keeping `type Venue`.

- [ ] **Step 4: Verify**

Run: `npm run lint && npm run build`
Expected: build succeeds; no `COUPLE` unused-symbol error.

- [ ] **Step 5: Commit**

```bash
git add web/app/_screens/VenuePreviewScreen.tsx
git commit -m "feat(web): VenuePreviewScreen reads booker offer, not mock"
```

---

### Task 7: Full-app verification pass

**Files:** none (verification only).

- [ ] **Step 1: Clean build + lint**

Run: `npm run lint && npm run build`
Expected: both clean.

- [ ] **Step 2: Offline `DEMO_MODE` sanity (no backend needed)**

Run: `NEXT_PUBLIC_ELLIE_DEMO=1 npm run dev`, open `/`, walk Brief → … → Proposals → Outreach. Confirm every screen renders the mock scenario with **no console errors** and the Confirm roster/cost table now agree (same vendor names in both).

- [ ] **Step 3: Live `NO_FALLBACK` pass (requires a running backend on :8000)**

Run: `NEXT_PUBLIC_ELLIE_NO_FALLBACK=1 npm run dev`. Sign in, create an event, and verify against real data:
- ConfirmScreen: roster + cost table + summary all reflect the real picks/couple (no Bearfoot/Lillooet/Cheakamus literals; `$` total matches the picks).
- ProfileScreen: toggle an Automation switch, reload — the new value persists (proves `PUT /preferences`).
- Coordination + VenuePreview: no `Maya & Daniel` / `Sep 19` mock literals leak; the live couple's name/date show.

- [ ] **Step 4: Grep for residual mock leakage**

Run: `grep -rn "COUPLE\." web/app/_screens` — expected: **only** matches inside fixtures/fallbacks, none in rendered JSX of the four touched screens.

- [ ] **Step 5: Commit (if any verification fixes were needed)**

```bash
git add -A
git commit -m "chore(web): verification fixes for data-wiring pass"
```

---

## Self-Review

**Spec coverage:**
- ConfirmScreen roster/summary/budget/timeline/prose/KVs → Task 3 ✅
- ProfileScreen Preferences + Automation persistence, couple-derived budget/guests, drop fabricated figures → Task 4 ✅
- CoordinationScreen `COUPLE.*` → Task 5 ✅; VenuePreviewScreen `COUPLE.*` → Task 6 ✅
- Shared pure-selector module → Task 1 ✅; `useEvent`/`usePreferences` → Task 2 ✅
- Mock/fallback policy preserved (every hook still uses `useAsync(fetcher, fallback)`) ✅
- Verification (build + NO_FALLBACK + DEMO_MODE) → Task 7 ✅
- **Spec deviation (flagged):** the spec's "contact card shows the real auth email" is **descoped to a follow-up** — reading the auth email needs Supabase-session plumbing the spec itself lists under follow-ups. Task 4 instead removes the fabricated contact specifics/"$1,400 saved" (honest-degradation rule) and leaves `fromCity`/`vibe`/contact methods as documented backend follow-ups. Confirm this is acceptable at execution start.

**Placeholder scan:** no TBD/TODO; every code step shows complete content.

**Type consistency:** `chosenCandidate`/`costRowFor`/`rosterFromItems`/`planSummary`/`dateLabel` signatures match between Task 1 (definitions) and Tasks 3/5 (call sites). `DEFAULT_AUTO_DECISIONS` keys defined in Task 2 are the exact keys read in Task 4 (`accept_within_budget`, `decline_over_budget`, `auto_book_small_rentals`, `auto_confirm_first_choice`, `thread_over_5k`, `total_ceiling_cents`, `per_vendor_max_pct`, `deposit_tolerance_pct`).
