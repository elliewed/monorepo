# Public landing page at `/`, app moved to `/plan`

**Date:** 2026-06-24
**Scope:** `web/` frontend only. No backend changes.

## Goal

Make the root URL `/` a **public marketing landing** modeled on the demo's first
page (the `PlanLandingScreen` hero). The landing has two CTAs:

- **Try it out** → the external demo deployment, new tab.
- **Log in** → the real app (which now lives at `/plan`, auth-gated).

Also restyle `/login` and `/signup` into the warm-editorial Ellie aesthetic so
the landing → auth → app flow is visually cohesive.

## Decisions (locked with the user)

1. **Separate route** — `/` is always the public landing; the app moves to
   `/plan`. Logged-in users can revisit the landing.
2. **Try it out** → `https://elliewed-demo.vercel.app/` in a **new tab**
   (`target="_blank" rel="noopener noreferrer"`), read from
   `NEXT_PUBLIC_DEMO_URL` with that URL as the fallback.
3. **Restyle** `/login` + `/signup` to match (logic unchanged).
4. **Try it out** is the prominent/primary CTA; **Log in** is secondary.

## Changes

| # | File | Change |
|---|---|---|
| 1 | `app/(main)/page.tsx` → `app/_screens/PlannerApp.tsx` | Move the app shell. `_screens/` is one level under `app/`, same depth as `(main)/`, so every `../_components`/`../_lib`/`../_screens` import keeps resolving with **zero edits**. Rename the default fn `ElliePage` → `PlannerApp`. |
| 2 | `app/(main)/plan/page.tsx` (new) | `export { default } from "@/app/_screens/PlannerApp";` — app now serves at `/plan`, still wrapped by `(main)/layout.tsx` (ConnectionBanner + cream bg). |
| 3 | `app/page.tsx` (new) | Public landing. Server component. Mirrors `PlanLandingScreen` (venue backdrop + cream scrim, `Ellie.` wordmark + "Your planner" pill, Cormorant hero, subhead, 3-card how-it-works strip). No "Demo" badge. Two CTAs (`<a>`/`<Link>`, NOT `Btn` which renders a `<button>`). Minimal footer (Terms / Privacy / Log in). |
| 4 | `proxy.ts` | Add `"/"` to `PUBLIC_ROUTES`. `/plan` + everything else stay gated. |
| 5 | `app/login/page.tsx` | Restyle to brand tokens; default `next` `/` → `/plan`; copy de-Nowadays'd. All auth logic (email + phone-OTP, Supabase calls, error handling, toggle) unchanged. |
| 6 | `app/signup/page.tsx` | Same restyle + default `next` `/` → `/plan`. Logic unchanged. |
| 7 | `app/auth/callback/route.ts` | Default `next` `/` → `/plan`. |

## Blast radius / safety

- In-app "home" is internal state (`setView("events")`), not a `/` navigation.
- No hardcoded `href="/"` / `push("/")` in `app/`.
- `signOut()` already redirects to `/login` — unchanged.
- The landing sits outside `(main)`, so it does NOT inherit the
  `ConnectionBanner` — correct for a marketing page. It inherits the root
  layout's canvas + fonts.

## Not in scope

App internal behavior, backend, the demo deployment, `reset-password` styling.

## Verification

`web/` has no JS test runner. Gate on `npm run build` + `npm run lint`, plus a
manual click: `/` renders the landing logged-out; **Try it out** opens the demo
in a new tab; **Log in** → `/login?next=/plan` → app at `/plan`.
