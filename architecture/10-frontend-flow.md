# Frontend Flow

How the `web/` Next.js app is structured and how a user moves through it. Pairs with [14-ellie-frontend-api-contract.md](14-ellie-frontend-api-contract.md) (the endpoints each screen calls) and [01-core-stack.md](01-core-stack.md) (stack + data layer).

## App shape

Everything authed lives under a single route group `app/(main)/` rendered at `/`. The page is a **client-driven step machine**, not separate routes — `ElliePage` (`app/(main)/page.tsx`) holds the view/step state and swaps screens. The only other routes are the auth pages (`/login`, `/signup`, `/reset-password`) and the public booker portal `/b/{token}`.

```
app/
  (main)/page.tsx        ElliePage — events list ↔ planner ↔ live (step machine)
  (main)/layout.tsx      warm-canvas wrapper
  _screens/              PlanLandingScreen, EventsListScreen, IntakeScreen,
                         CoordinationScreen, ConfirmScreen, GatekeeperScreen,
                         DashboardScreen, ProfileScreen, VenuePreviewScreen
  _components/           Icon, primitives (Btn, StatusPill, LoadingBlock, …),
                         MapPicker (+ MapPickerInner, ssr:false), VenueMap
  _lib/                  api.ts (typed client) · hooks.ts (useAsync + per-resource)
                         adapters.ts (snake→camel) · sse.ts (EventSource)
  login|signup|…         Supabase auth pages
  b/[token]/             public booker portal
proxy.ts                 Next 16 middleware — gates / for anonymous users
```

## Top-level navigation

The landing is the **events list**. From there you start a new event or open an existing one; opening enters the wizard (or jumps straight to the locked live dashboard if outreach already went out).

```mermaid
stateDiagram-v2
    [*] --> EventsList
    EventsList --> Wizard: New event (startNew)
    EventsList --> Wizard: Open draft/sourcing event
    EventsList --> Live: Open sent event (locked)
    Wizard --> EventsList: logo / "All events"
    Live --> EventsList: logo / "All events"
    Wizard --> Live: transmit (one-way, locks)
    Live --> [*]
```

`SENT_STATUSES = {negotiating, live, contracted, completed, cancelled}` (mirrors the backend, which sets `events.status='live'` on transmit). Opening an event whose status is in that set lands on the **locked** live dashboard.

## The 7-step planner

```mermaid
flowchart LR
    Brief["Brief<br/>(intake)"] --> Venue["Venue"]
    Venue --> Vendors["Vendors<br/>(per roster kind)"]
    Vendors --> Styling["Styling<br/>(cake/beauty/stationery)"]
    Styling --> Conf["Confirm<br/>(Estimates)"]
    Conf --> Review["Review<br/>(Outreach)"]
    Review --> Gate["Gatekeeper"]
    Gate -->|"Approve & transmit 🔒"| Live["Live<br/>(Tracker, locked)"]
```

- `StepId = "brief" | "venue" | "vendors" | "styling" | "confirm" | "review" | "live"`; tab labels are Details · Venues · Vendors · Styling · Estimates · Outreach · Tracker. (The Gatekeeper review is reached from the Review/Confirm steps before transmit.)
- **Venue / Vendors / Styling** are coordination screens (`CoordinationScreen`) — each renders 1 primary + 3 backups for its track from `GET /api/events/{id}/coordination` and supports swap/accept/walk. Vendors & Styling walk one vendor kind per sub-step (catering, photo, florals, music, officiant on Vendors; cake, beauty, stationery on Styling), driven by the couple's picked `vendor_roster`. A track with 0 candidates (radius excluded everything) shows an empty state, not a crash.

## Post-transmit lock

Clicking **"Approve all & transmit"** on the Gatekeeper calls `POST /…/gatekeeper/transmit` and sets `sent`. Once sent, the flow is pinned to the live dashboard:

```mermaid
flowchart TD
    G["Gatekeeper · Approve & transmit"] --> T["transmitGatekeeper(eventId)"]
    T --> S["sent = true · step = live"]
    S --> Lock{{"locked"}}
    Lock --> a["step tabs disabled"]
    Lock --> b["prev/next arrows hidden"]
    Lock --> c["Footer + 'Book a show' no-op back"]
    Lock --> d["Dashboard back → 'All events' only"]
    Lock --> e["'Sent — locked' pill in nav"]
    Lock --> exit["only exit: logo / All events → events list"]
```

`goPrev`/`goToStep` no-op when `sent`; navigation back to the brief, picks, or gatekeeper is impossible. The lock persists across sessions because it's re-derived from the event's status on reopen.

## Location & radius (map picker)

The Brief's location field and the Profile's "Home base" both use `MapPicker`. Leaflet needs `window`, so the actual map (`MapPickerInner`) is loaded via `next/dynamic({ ssr: false })`; the wrapper (search box + radius chips) renders normally.

```mermaid
sequenceDiagram
    participant U as User
    participant MP as MapPicker
    participant API as /api/geocode

    U->>MP: type zip/place + Search
    MP->>API: GET /api/geocode?q=
    API-->>MP: GeoPoint {lat,lng,label}
    MP-->>U: recenter pin + radius ring
    U->>MP: click / drag pin
    MP->>API: GET /api/geocode/reverse?lat=&lng=
    API-->>MP: {label}
    MP-->>U: update origin label
```

The chosen origin + radius flow into `createEvent` as `region` (label, back-compat) + `extras.origin {lat,lng,label}` + `extras.radius_mi`. Defaults to the couple's saved home base (`useCouple().home_lat/...`); "Anywhere" is a sentinel large radius. The backend distance-gates the venue, vendors, and rentals from this origin — see [02 §Travel-radius matching](02-agent-venue-sourcing.md).

## Data layer

`useAsync(fetcher, fallback, deps, cacheKey?)` in `_lib/hooks.ts` backs every read:

- Starts in a loading state (`ready=false`) and renders a `LoadingBlock` — never flashes mock data.
- A process-wide cache keyed by `cacheKey` serves revisits synchronously; the effect still refetches to stay fresh.
- The `fallback` is used **only** on fetch error (backend down), so the app degrades to sample data rather than crashing. Set `NEXT_PUBLIC_ELLIE_NO_FALLBACK=1` to surface errors instead.
- The loading-phase value is a **stable** reference (pinned via a one-time `useState`), so screens that sync derived state at render-time (`if (item !== lastItem) setState(...)`) converge instead of looping.

`adapters.ts` maps the backend's snake_case `Vendor`/`Couple`/snapshot shapes (money in cents, evidence derived from scorer breakdowns) into the camelCase shapes the screens were built against, so no screen code depends on the wire format. The live dashboard additionally subscribes via `sse.ts` (`EventSource` → `GET /…/stream`).
