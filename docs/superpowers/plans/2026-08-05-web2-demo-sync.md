# Porting `web/` main → `web_2/` demo

**Date:** 2026-08-05
**Goal:** bring the standalone mockup (`web_2/`, branch `demo`) up to the current
planner in `web/` (branch `main`) — every design change and every feature —
**without giving it a backend**. `web_2` stays a frontend-only demo whose data
comes from `app/_mock/`.

---

## 1. Where the two clones actually stand

Both are clones of `github.com/elliewed/frontend`. The demo branch was re-cut
from main around 2026-07-19 and mock-converted; main has moved on through
2026-08-04. Tracked files: **web 101 · web_2 57**.

The critical finding, established by hashing every `web_2` file against every
main commit: **the demo has almost no fork.** Of the 27 shared files that
differ, **21 are byte-identical to an older commit of main** — they are simply
stale, and a straight copy-forward is a correct merge. Only **6 files carry a
real demo-specific edit**.

| Bucket | Count | Treatment |
|---|---|---|
| A. Stale, zero demo delta | 21 | `cp` from `web/` verbatim |
| B. Missing on demo, needed | 7 | `cp` from `web/` verbatim |
| C. Genuine demo fork | 6 | copy + re-apply a named delta |
| D. Demo-only, keep as-is | 5 | untouched |
| E. Out of scope (this pass) | 16 | not ported — see §6 |

That ratio is what makes this tractable: **the port is mostly file copies, and
the real engineering is extending the mock backend** so the copied code has data
to read.

### Line-ending note
`web/` checks out LF, `web_2/` CRLF. Git normalises on hash so the committed
blobs match; `diff` must be run with `--strip-trailing-cr` or every file reads
as 100% changed. Copy with LF and let `web_2`'s checkout settings handle it.

---

## 2. What actually changed on main

### 2.1 A full visual re-identity (this is the big one)

`app/globals.css` was retinted from **pine/cream + Cormorant Garamond** to
**warm-rose/mauve + Fraunces over DM Sans**. Crucially the token *names* were
kept — `pine` is now the mauve `#7C5866`, `clay` the rose `#C98A8A` — so ~2,000
utility classes across fourteen screens retint at once. `--font-mono` was
repointed at DM Sans, converting ~350 letter-spaced eyebrow labels without
touching a screen. A `--radius-*` scale was added (10/14/18/20/24px) because the
design rounds everything.

**Consequence:** most of the redesign lands the moment `globals.css` and
`app/layout.tsx` (which must load Fraunces + DM Sans) are copied. It is not a
per-screen repaint.

### 2.2 New shared primitives
`primitives.tsx` grew 361 → 633 lines: `StepMasthead`, `MauvePanel`,
`FigureTile`, `ScoreTile`, `StepFooter`, `ConnectedVendorCard`, plus a restyle
of `StatusPill`/`Btn` to the pill-and-blush treatment. Five screens now open
with `StepMasthead`.

### 2.3 New features
| Feature | Surface | Backend surface it needs |
|---|---|---|
| **Browse the full vendor pool** | `VendorPoolDrawer` (new, 406 L), `usePool`/`addPoolCandidate`, `PoolApi` | `GET/POST /api/events/{id}/coordination/{item}/pool[/{vendorId}]` |
| **Empty-track gate** | `CoordinationScreen` + `TabbedCoordination` — "Look again / Widen radius / Skip for now" when a track scores nothing | `empty_diagnosis` on a coordination item; `brief.skipped_tracks` |
| **Couple↔vendor threads** | `ThreadsPanel` (new, 286 L), `sendThreadReply` | thread `created_at`/`updated_at`, nullable `body` redaction, reply returns `{message, message_id}` |
| **Flow-state persistence** | `flow.ts` (new, 192 L), `saveFlowState` — resume where you left off instead of guessing from the URL | `brief.flow_state` survives a PATCH |
| **Priced estimates** | `derive.ts` `EstimateTotal`/`CostRow`, `ConfirmScreen` rebuild | `pricing {unit,min_cents,max_cents,source,proof_url}` per vendor |
| **Score evidence** | `scores.ts` (new), `ScorePanel` | breakdown `price_estimate_cents`, `price_envelope_cents`, `distance_miles`, `radius_mi`, `preferred_matched` |
| **Money panel on tracker** | `DashboardScreen` | per-vendor `contact_email`/`contact_phone` unlocking on that vendor's own confirmation |
| **Deposit lock hardening** | `GatekeeperScreen` | `locked: boolean` on the gatekeeper response (drafts emptied server-side while locked) |
| **Parallel/sequential pitches** | `GatekeeperScreen` | `outreach_mode` on a draft |
| **Dialog a11y** | `a11y.ts` (new) — Escape-to-close + focus management for every slide-over | — |
| **`dessert` split from catering** | `catalog.ts`, `hooks.ts` `Kind` | seed vendors of `vendor_type: "dessert"` |
| **Room-block opt-in** | `flow.ts` `defaultRosterFor` | `needs_room_block` on the couple |

### 2.4 Deliberately **not** ported (per scope decision)
The public marketing site (`app/page.tsx` 698 L, `/pricing`, `/contact`,
`/terms`, `/privacy`), the `/plan/[[...slug]]` route restructure, the admin
console, and the standalone `/b/`, `/deposit/`, `/stay/` token pages. The demo
keeps the planner at `/`, keeps its catch-all redirect in `proxy.ts`, and keeps
`BookerDock` as the way to act as a vendor.

---

## 3. The demo seam — what must survive the port

These are the only places `web_2` may differ from `web/`. Everything else is a
sync bug.

| File | Delta | Keep? |
|---|---|---|
| `lib/api.ts` | dispatches into `app/_mock/server.ts` instead of `fetch` | **yes** — plus add `ApiError` + `isNotFound` (§4.3) |
| `lib/session.ts` | `signOut()` = reset the mock store | yes |
| `app/_mock/{server,store,vendors}.ts` | the in-memory backend | yes — and extend (§4.4) |
| `app/_lib/sse.ts` | subscribes to the mock event bus, not `EventSource` | yes — plus one union member |
| `app/_lib/api.ts` | one hunk: `bookerFetch` routes through the seam so `/b/{token}` doesn't escape to the Next dev server | yes |
| `app/_components/StripeCardForm.tsx` | stub; no `@stripe/*` dependency | yes |
| `app/_components/BookerDock.tsx` | demo-only "reply as a vendor" dock | yes |
| `app/(main)/page.tsx` | planner at `/` | yes |
| `proxy.ts`, `next.config.ts`, `package.json` | no Supabase/Sentry/Stripe | yes |

### Shrink the seam while we're here
`app/_screens/PlannerApp.tsx` (1007 L, changes constantly) differs from main by
**one import line** — `signOut` from `@/lib/supabase-browser` vs `@/lib/session`.
Add `web_2/lib/supabase-browser.ts` as a two-line shim re-exporting `signOut`
from `session.ts`, headed by a comment saying exactly why it is named that. That
takes PlannerApp from "hand-merge every sync" to "copy verbatim", and leaves
`BookerDock` as its only remaining delta.

---

## 4. Work packages

### WP-1 — Copy-forward (mechanical, no judgement)
Copy verbatim from `web/` to `web_2/`. All 21 verified as having no demo delta.

```
app/globals.css
app/_components/Icon.tsx
app/_components/primitives.tsx
app/_components/DepositGate.tsx
app/_data/types.ts
app/_data/catalog.ts
app/_lib/adapters.ts
app/_lib/derive.ts
app/_lib/gate.ts
app/_lib/hooks.ts
app/_screens/ConfirmScreen.tsx
app/_screens/CoordinationScreen.tsx
app/_screens/DashboardScreen.tsx
app/_screens/DayOfScreen.tsx
app/_screens/DepositAcceptScreen.tsx
app/_screens/GatekeeperScreen.tsx
app/_screens/IntakeScreen.tsx
app/_screens/ProfileScreen.tsx
app/_screens/TabbedCoordination.tsx
app/_screens/VenuePreviewScreen.tsx
```
…and add the 7 that don't exist on the demo yet:
```
app/_lib/a11y.ts
app/_lib/flow.ts
app/_lib/scores.ts
app/_components/ThreadsPanel.tsx
app/_components/VendorPoolDrawer.tsx
app/_components/SiteHeader.tsx     ← only for DEMO_URL, which SiteFooter reads
app/_components/SiteFooter.tsx     ← only for CONTACT_EMAIL, read by DepositGate
                                      + DepositAcceptScreen. Neither renders in
                                      the demo; copied so those imports resolve
                                      verbatim. Both depend on next/link alone.
```

It will **not typecheck** at the end of WP-1. That is expected — WP-2/3 supply
the missing symbols.

### WP-2 — Reconcile the forked files
- **`app/layout.tsx`** — copy from `web/`, then delete the `await headers()`
  call and its comment. That exists to force a dynamic render so Next stamps a
  CSP nonce; the demo has no CSP (`next.config.ts` is empty), so it would only
  cost the static prerender. Keep the Fraunces + DM Sans font loading — the
  retinted `globals.css` reads `--font-fraunces-src` / `--font-dmsans-src` and
  the whole redesign is unstyled without them.
- **`app/(main)/layout.tsx`** — take main's version but drop `AdminBounce`
  (no admin in the demo). **Do** mount `<ConnectionBanner />`: the component is
  already in `web_2` and already byte-current, but nothing renders it, so a mock
  route that throws currently fails silently.
- **`app/_screens/PlannerApp.tsx`** — add the `lib/supabase-browser.ts` shim
  (§3), then copy verbatim, then re-add the two `BookerDock` lines (the
  `dynamic()` import and `{sent && !previewVenue && <BookerDock />}`).
- **`app/_lib/api.ts`** — copy from `web/`, then restore the demo `bookerFetch`
  body (`return apiFetch<T>(path, init)`) and its comment.
- **`app/_lib/sse.ts`** — keep the demo file. Add the synthetic
  `| { type: "reconnected"; data: Record<string, never> }` union member so the
  type matches main. Nothing emits it in the demo (there is no socket to drop);
  consumers ignore the argument and refetch regardless.

### WP-3 — Seam: `lib/api.ts`
The copied code imports `ApiError` (VendorPoolDrawer, CoordinationScreen) and
`isNotFound` (hooks, PlannerApp) from `@/lib/api`. Neither exists on the demo.

- Port `ApiError` and `isNotFound` from `web/lib/api.ts` verbatim.
- Make `MockApiError` (in `app/_mock/store.ts`) **extend `ApiError`** rather than
  `Error`. Its message format is already `API {status}: {"detail":...}`, which is
  what callers substring-match for backend error codes (`deposit_required`,
  `card_required`, `active_event_exists`), so nothing downstream changes — but
  `isNotFound(e)` starts working, which is what makes a deleted event render as
  gone instead of raising the connection banner.
- Do **not** port `redirectToLogin` — only `sse.ts` uses it, and the demo's
  `sse.ts` stays forked.

### WP-4 — Extend the mock backend (the actual engineering)
Every item below is data the copied code now reads and the mock does not yet
emit. Verified absent by grep against `app/_mock/{store,vendors}.ts`.

1. **`pricing` on every vendor** — `{unit, min_cents, max_cents, source,
   proof_url}` per `VendorPricing` in `_data/types.ts`. Units by kind: `flat`
   for venue/photo/music/officiant, `per_person` for catering/dessert,
   `per_night` for hotel, `per_item` for stationery/rental. Derive the band from
   each seed vendor's existing `fee_min_cents`/`fee_max_cents`; set `source` to
   `published` on seed and flip it to `quoted` when a booker counters. This is
   what drives the whole Estimates rebuild — without it every cost row reads
   "not yet priced".
2. **Score breakdown extras** in `scoreVendors()` —
   `price_estimate_cents`, `price_envelope_cents`, `distance_miles`, `radius_mi`,
   `preferred_matched[]`. All four are already computed inside that function and
   thrown away; surface them on the breakdown. Also rename the component keys to
   the scorer vocabulary `scores.ts` reads (`price_fit`, `distance_fit`,
   `date_availability`, `preferred_overlap`, `capacity_fit`) — the current
   `budget`/`distance`/`availability`/`fit` keys would render as de-snaked
   fallback labels.
3. **`empty_diagnosis`** on a coordination item, populated only when
   `candidates` is empty: `{reason, in_range, total_listed, radius_mi,
   suggested_radius_mi, at_suggested}`. The mock scorer already applies a radius
   gate and a venue capacity gate, so it can tell `out_of_range` from
   `filtered_out` from `none_anywhere` honestly. `at_suggested` = re-run the
   count at the widened radius.
4. **Pool routes** — `GET /api/events/{id}/coordination/{item}/pool` returning
   `{total, group_counts, mutable, items[]}` where each item is `{vendor, score,
   breakdown, offerings, on_shortlist, shortlist_rank, group}` and `group` is
   `fits | out_of_area | unpriced`. Same scorer as the shortlist, **unclipped and
   undiversified**. Plus `POST .../pool/{vendorId}` taking `{rank}` and inserting
   a lead at that rank (never "booked" — see `PoolApi.add`).
5. **`brief.flow_state` and `brief.skipped_tracks`** must survive the event
   PATCH and come back on read. `flow_state` is a *top-level* brief field, not
   under `extras` — the shallow-merge semantics are the whole point, so mirror
   that.
6. **Gatekeeper `locked: boolean`** — true while the deposit is unsatisfied, and
   when true `drafts` comes back **empty** while `summary.drafts_queued` keeps
   the real count. The screen renders "n waiting, locked" off exactly that split.
7. **`outreach_mode: "sequential" | "parallel" | null`** on each draft.
8. **Threads** — add `created_at`/`updated_at` to a thread; make an inbound
   message's `body` come back `null` until that vendor is contact-unlocked
   (`ThreadsPanel` renders a locked placeholder and must never be handed real
   text); change the reply route to return `{message, message_id}`.
9. **Per-vendor contact unlock** — `contact_email`/`contact_phone` appear on a
   candidate on **its own** confirmation, not on the first confirmation anywhere.
10. **`needs_room_block`** on the couple (drives whether `hotel` joins the
    default roster).
11. **`dessert` vendor kind** — `catalog.ts` splits it out of catering with its
    own track and fee unit. Add 2–3 `vendor_type: "dessert"` seed vendors in
    `vendors.ts`, or the track sources empty and immediately trips the new
    empty-track gate.

### WP-5 — Verify
1. `npx tsc --noEmit` — must be clean. **Baseline confirmed clean before any
   change**, so any error is ours.
2. `npm run lint`, then `npm run build`.
3. `npm run dev` and walk the whole flow end to end: Brief → Venue → Vendors →
   Styling → Rentals → Estimates → Outreach → Tracker → Day-of. Specifically
   confirm: the retint is live (mauve/rose, Fraunces headings, rounded corners);
   `StepMasthead` heads each step; the pool drawer opens and adds a lead; a
   deliberately-narrow radius trips the empty-track gate; Estimates shows priced
   rows, not "not yet priced"; ThreadsPanel opens and replies; BookerDock still
   drives the tracker.
4. **Network tab must show zero requests to `localhost:8000` or any API host.**
   That is the demo's one invariant — `lib/api.ts` is the only seam, and
   anything escaping it is a bug.

---

## 5. Order and parallelism

```
WP-1 (copy)  ──┬─→ WP-2 (forked files) ──┐
               └─→ WP-3 (lib/api.ts)  ───┼─→ WP-5 (verify)
WP-4 (mock backend)  ──────────────────  ┘
```
WP-4 is independent of WP-1/2/3 — it is authored against the `web/` type
definitions, which are fixed and readable now. It is also the largest package,
so it starts in parallel rather than waiting.

## 5a. Outcome — executed 2026-08-05

Done. `tsc --noEmit` clean, `eslint` 0 errors (4 pre-existing warnings),
`next build` green, dev server serves `/` with zero runtime errors. All 27
copied files verified byte-identical to `web/`; the four reconciled files carry
only their named delta (15 / 7 / 13 / 3 changed lines).

Three things the plan got wrong or did not anticipate:

1. **`radius_mi` is actually `radius_miles`.** §4.4 item 2 named the field wrong.
   `RawScoreBreakdown` in `web/app/_lib/adapters.ts:78` declares `radius_miles`.
   The implementation followed the type, not the plan.
2. **A circular import broke the build, and only the build.** WP-3 put `ApiError`
   in `lib/api.ts` and WP-4 made `MockApiError extend` it — closing
   `lib/api → _mock/server → _mock/store → lib/api`. A class `extends` is
   evaluated at module-evaluation time, so the cycle resolved to a temporal-dead-
   zone crash (`Cannot access 'ApiError' before initialization`) during
   `next build`'s prerender. **`tsc` was clean throughout** — this class of bug
   is invisible to the typechecker, so the build is not an optional gate.
   Fixed by parking the class in a leaf module, `lib/api-error.ts`, which
   `lib/api.ts` re-exports so every `from "@/lib/api"` consumer is unchanged.
3. **Skipping the marketing pages left three live dead links.** `ProfileScreen`
   links `/pricing`; `OnboardingScreen` links `/terms` and `/privacy`. The
   catch-all in `proxy.ts` sent them to `/` in the same tab — a full reload that
   silently resets the in-memory wedding to its seed mid-walkthrough. Fixed in
   `proxy.ts` (already demo-only) by 307-ing those paths to
   `https://elliewed.com`, so both screens stay byte-identical to `web/`.

### Open, not fixed — both are bugs on `main`, not port regressions
- **`app/(main)/layout.tsx` forces the retired palette.** It sets
  `html, body { background: #f0ebe1 !important; color: #21241d }` — the pine-era
  cream and ink. Verified in the served HTML while the whole CSS bundle uses
  `#fbf7f2` / `#3b2b33`. `.planner-root` sets its own background so the app
  surface is right, but overscroll shows the old cream against the new. Fix in
  `web/` first, then sync down, so the two clones don't diverge.
- **Four unused font families ship on every demo page load.** Cormorant Garamond,
  Newsreader, Hanken Grotesk and Spline Sans Mono are retired from the theme;
  `web/` still loads them for its auth pages, which the demo does not have.
  Dropping them costs one more forked file.

## 6. Explicitly out of scope
Marketing site · `/plan/[[...slug]]` routing · admin console · `/b/[token]`,
`/deposit/[token]`, `/stay/[token]` standalone pages · Supabase auth pages ·
Sentry · Stripe · CI workflow · `vercel.json` · `DEPLOY.md`.
