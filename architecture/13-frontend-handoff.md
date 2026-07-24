# 13 — Frontend Handoff (continue the web app)

> ⚠️ **Historical snapshot (RIDER era).** Dated point-in-time handoff from before the wedding pivot; it describes the **RIDER** music-booking frontend. The specifics below are stale: the app is now the **7-step Ellie planner** (Brief · Venue · Vendors · Styling · Confirm · Review · Live), `RiderPage`→`ElliePage`, `ArtistApi`/`useArtist`→`CoupleApi`/`useCouple`, the flag is `NEXT_PUBLIC_ELLIE_NO_FALLBACK`, and there are no instruments/marketer/backline/band-member screens. For the current frontend see [10-frontend-flow.md](10-frontend-flow.md) and the code under `web/app/`.

> Written 2026-06-06. **Self-contained brief for a fresh session picking up
> frontend work** on `nowadays_clone/web`. You don't need the rest of the
> conversation. Backend context (if you need it): [12-backend-handoff.md](12-backend-handoff.md).

## TL;DR

The frontend is a **Next.js 16 client-side SPA** for RIDER (artist gig-booking).
It is **~85% wired to the live FastAPI backend** through a hooks layer that calls
a fully-typed API client and **falls back to mock fixtures on any fetch failure**.
A newcomer's job is mostly **UI completeness + closing the last wiring gaps**, not
building the API plumbing (that exists). The public **booker portal page is built**
(`app/b/[token]/page.tsx`). There are **no missing backend endpoints** in the client.

## Stack & how to run

- **Next.js 16.2.4** (App Router; middleware is `proxy.ts`, *not* `middleware.ts`),
  **React 19.2.4**, **Tailwind v4** (`@tailwindcss/postcss`), `@supabase/ssr`,
  `lucide-react` icons, `leaflet`/`react-leaflet` for the map picker.
- ⚠️ **Next 16 has breaking changes** — read `node_modules/next/dist/docs/` before
  writing code; don't assume Next 13/14/15 idioms.

```bash
cd web
npm install
cp .env.local.example .env.local      # fill in the values below
npm run dev                            # :3000 (Turbopack)
npm run build                          # type-checks the app (authoritative)
npx tsc --noEmit                       # may show stale .next/dev/types errors; prefer `npm run build`
npm run lint
```

`.env.local` needs:
```
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000   # the FastAPI backend
NEXT_PUBLIC_SUPABASE_URL=<supabase project url>  # auth
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key>
```
The **backend must be running on :8000** for live data. For auth you need a
Supabase project; without it, `proxy.ts` lets requests through and `/login`
renders a "missing env" message. The backend dev bypass (`AUTH_DISABLED=true`)
does **not** apply to the frontend — the SPA still attaches a Supabase JWT.

## Architecture map

```
app/
  layout.tsx, globals.css            root layout + Tailwind v4 theme
  (main)/page.tsx                    THE APP — a client step-router SPA (see below)
  (main)/layout.tsx                  authed shell (dark background)
  _screens/*.tsx                     the 8-step flow + profile + booker preview
  _components/                       Icon.tsx, primitives.tsx, MapPicker(+Inner).tsx
  _lib/
    api.ts                           ★ fully-typed domain API client (all endpoints)
    hooks.ts                         ★ hybrid data layer: live API + mock fallback
    adapters.ts                      Raw* backend types → view models (RawOfferPage, etc.)
    sse.ts                           EventSource client for the live dashboard
  _data/mock.ts                      shared TS types + fallback fixtures
  b/[token]/page.tsx                 ✅ public booker portal page (token-auth, no JWT)
  login|signup|reset-password/       Supabase auth
  auth/callback/route.ts             OAuth code exchange
proxy.ts                             Next 16 middleware — auth gate (public: /login,/signup,/reset-password,/auth/callback,/b/*)
lib/                                 supabase-browser.ts, supabase-server.ts, api.ts (apiFetch wrapper)
```

### The SPA (`app/(main)/page.tsx`)
A single authenticated route renders one of `_screens/*` based on a `StepId`
state machine: **Brief → The Room → Instruments → Marketer → Backline → Confirm
→ Gatekeeper → Live** (Instruments dropped when the brief has no lineup), plus an
EventsList landing view, a Profile slide-over, and the VenuePreview. Events are
**live** (`EventsApi`/`useArtist`); once an event's status is in `SENT_STATUSES`
(`negotiating|live|contracted|completed|cancelled`) the flow **locks to the live
dashboard** (no editing the brief/picks).

### The two `api.ts` files (don't confuse them)
- `lib/api.ts` — low-level `apiFetch()` that attaches the **Supabase JWT** + base URL.
- `app/_lib/api.ts` — the **domain client** (`ArtistApi`, `EventsApi`,
  `CoordinationApi`, `GatekeeperApi`, `DraftsApi`, `DashboardApi`, `ThreadsApi`,
  `BookerApi`, …). It uses `apiFetch` for authed calls and a separate
  `bookerFetch()` (no JWT) for the public `/b/{token}` booker endpoints.

### The hybrid pattern (important)
Every hook in `app/_lib/hooks.ts` calls the live API and **falls back to a mock
fixture from `app/_data/mock.ts` on failure** (404 / network / unimplemented).
This makes the app "just work" offline but **can mask backend errors**. To force
real data and surface failures while you verify wiring, set:
```
NEXT_PUBLIC_RIDER_NO_FALLBACK=1
```
Strict writes have **no fallback**: `createEvent()` and `initializeEngine()`.

## Current wiring state (per screen)

`_data/mock` imports across screens are **type-only** (`Venue`, `Status`, etc.);
the **fixtures** live only in the hooks' fallback paths.

| Screen | State | Notes |
|---|---|---|
| EventsList | LIVE | `useEvents()` → `EventsApi.list()` |
| Intake (Brief) | LIVE write | `createEvent()` strict; instrument picker catalog is hybrid |
| Coordination (Room/Marketer/Backline) | HYBRID | `useCoordinationItem()` + swap/accept/walk; real candidates or mock picks |
| Instruments | HYBRID | reuses Coordination per musician slot |
| Confirm | HYBRID | **cost table is hardcoded**; equipment matcher fetched but not shown |
| Gatekeeper | LIVE | `useGatekeeper()`, `patchDraft()`, `transmitGatekeeper()` |
| Dashboard (Live) | LIVE | `useLiveSnapshot()` + SSE (`sse.ts`); accept/walk/dispatch/parseInbound |
| Profile | HYBRID | artist/gear live; **band members not displayed**; preferences only set mode |
| VenuePreview (in-app sim) | HYBRID | mocked preview inside the authed app |
| **`/b/[token]` (public)** | ✅ LIVE | self-contained page → `BookerApi` (hold/confirm/counter/talk/slots) |

## Remaining frontend work (prioritized)

### A. Close the wiring gaps
1. **Confirm cost table** (`_screens/ConfirmScreen.tsx`) — replace the hardcoded
   costs with totals computed from the real picks (`useCoordinationItem()` per
   slot: venue payout, musician/marketer/rental rates). Handle missing rates.
2. **Profile → band members** (`_screens/ProfileScreen.tsx`) — `useBand()` /
   `addBandMember()` / `removeBandMember()` exist but aren't surfaced; add the UI.
3. **Preferences full update** (`ProfileScreen` automation tab) — currently only
   `setNegotiationMode()`; wire `PreferencesApi.put()` (fee range, capacity,
   blackout dates).
4. **Equipment matcher display** (`ConfirmScreen`) — `equipmentMatcher` is fetched
   but never rendered; show the owned / in-house / auto-rented split before transmit.
5. **GeocodeApi → MapPicker** (`_components/MapPicker.tsx`) — `GeocodeApi.search()`/
   `reverse()` are defined but unused; wire zip/place autocomplete + click→label.

### B. Robustness
6. **SSE reconnect** (`_lib/sse.ts`) — `onerror` silently closes; add exponential
   backoff reconnect so the live dashboard recovers from a dropped stream.
7. **Verify every screen against the live backend with `NEXT_PUBLIC_RIDER_NO_FALLBACK=1`**
   — the mock fallback hides real failures; do a pass with it on and fix what breaks.
8. **Edit-brief affordance** (`ConfirmScreen`) — allow returning to Intake to
   `EventsApi.patch()` the brief before transmit (flow currently locks early).

### C. Polish
9. Real **avatar image** via `ArtistApi.avatar()` (initials work today).
10. Icon gaps: `app/_components/Icon.tsx` maps a fixed set of kebab names and
    falls back to a help-circle for unmapped ones (e.g. `phone`, `git-merge`,
    `check-check`). Add lucide imports to the `ICONS` map when you need them.
11. Negotiation **history** view on the dashboard (`NEGOTIATION_LOG` fixture is
    unused; real events arrive via SSE).

### D. Bigger
12. Decide the long-term role of `_data/mock.ts` fixtures — keep as offline/demo
    fallback, or remove once the backend is reliably available in all envs.

## Conventions
- **Theme** (brutalist dark; classes in `globals.css`): `bg-ink`, `text-acid`,
  `text-mute2`, `border-line`/`border-line2`, `font-display` (headings),
  `font-mono` (labels), accents `amber`/`fuchsia-400`/`sky-400`.
- **Components:** reuse `Icon` (`name=` kebab) and `primitives.tsx` (`Btn`, etc.).
- **Client vs server:** screens are `"use client"`. The booker page is a client
  component using `useParams()` for the token + `BookerApi` (no Supabase session).
- **Project root** `nowadays_clone/CLAUDE.md` has repo-wide guidance (note: its
  "what exists" section is stale; trust this doc + the code).

## Gotchas
- After changing **backend** `.env`, the backend must be **restarted** (it doesn't
  hot-reload env) — otherwise the SPA sees stale behavior (e.g. mock storage).
- For the **booker link** to open the page, the backend needs
  `BOOKER_LINK_BASE=http://localhost:3000` (set) and the **web app running on :3000**.
- `npx tsc --noEmit` can report errors in stale `.next/dev/types/*`; `rm -rf .next`
  or just use `npm run build` for an authoritative typecheck.
- The booker page already exists — do **not** recreate `app/b/[token]/page.tsx`
  (an older audit listed it as a TODO; it's done).
