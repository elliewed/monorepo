# Booker "Let's talk" → notify the couple

**Date:** 2026-07-11
**Status:** Approved (design), pending implementation
**Replaces:** the mock-calendar slot-booking behavior of `POST /b/{token}/talk`

## Problem

The vendor portal's "Let's talk" action books a 15-minute "Booking call" through the
calendar adapter. The calendar adapter is mock-only (`services/calendar/google.py` is a
`NotImplementedError` stub; `CALENDAR_MODE` must stay `mock` in prod), so vendors pick
from fake availability and no real invite is ever sent. The action should instead tell
the couple the vendor wants to talk, and give them what they need to reach out.

## Decisions (made with the user)

1. **Channel:** in-app (thread message + status + SSE) **plus** a best-effort email to
   the couple.
2. **Vendor form:** optional free-text note ("what to discuss") and optional preferred
   contact (phone/email). Replaces the slot picker entirely.
3. **Approach:** repurpose the existing `/talk` endpoint; delete `/slots` and the
   calendar dependency from the booker route module. Do **not** route through the
   `handle_inbound` state machine — its intents are offer-shaped and "wants to talk"
   carries no negotiation semantics.

## Backend changes — `backend/apps/api/routes/booker.py`

### `POST /b/{token}/talk`

- **Request body:** `{ note?: string, contact?: string }` (both optional, free text).
- **Response:** `{ thread_id, status: "talk_requested" }`.
- **In one transaction:**
  - `outreach_threads.status → 'needs_info'` (unchanged from today).
  - Insert inbound `outreach_messages` row: `channel='booker_portal'`,
    `status_signal='talk'`, body = the vendor's note, or
    `"Wants to talk about the request."` when no note; payload
    `{"note": ..., "contact": ...}` (nulls omitted).
  - `notify_event(conn, event_id, "status", {thread_id, new_status: "needs_info"})`
    (unchanged).
  - **New:** write an `agent_actions` audit row in the same transaction via
    `write_agent_action(...)` from `apps/api/routes/_helpers.py` (agent_name
    `"booker_portal"`, action_name `"talk"`, input = the request payload + thread_id).
    The old endpoint skipped this; CLAUDE.md requires it for every mutating endpoint,
    so the rewrite brings `/talk` into compliance.
- **After commit (best-effort, never fails the request):**
  - Resolve the couple's email via `identity.get_email(event.user_id)` — same pattern
    as `apps/api/routes/admin.py` quote-email backfill.
  - Send via `asend(email_client, ...)` in try/except, mirroring
    `_send_decision_email` in `apps/api/routes/quotes.py`.
  - Subject: `"<Vendor name> wants to talk about your wedding"`.
  - Body: vendor name, the note (if any), preferred contact (if any), and a prompt to
    reach out / open the planner. No signed links; plain informational email.
  - Missing couple email → log and skip; DB writes are the durable record.
- New dependencies for the route: `get_email`, `get_identity`. Remove `get_calendar`.

### `GET /b/{token}/slots`

Deleted. No other caller exists (frontend `BookerApi.slots` is removed in the same
change).

## Frontend changes — `web/`

- **`app/b/[token]/page.tsx` `TalkForm`:** remove the slots fetch and picker. New form
  under the same "talk" accent: textarea "What would you like to discuss?" (optional) +
  input "Best way to reach you (phone or email)" (optional). Submit calls
  `BookerApi.talk(token, { note, contact })`. Success flips the page to the existing
  done-state with copy "Request sent." (sub-copy already reads "The planner has been
  notified.").
- **`app/_lib/api.ts`:** `BookerApi.talk` signature becomes
  `(token, input: { note?: string; contact?: string })`; delete `BookerApi.slots`.
- **`app/_screens/VenuePreviewScreen.tsx`:** update the mock `TalkForm` so the
  planner-side portal preview mirrors the real form (visual only, no API).

## Docs

- `architecture/14-ellie-frontend-api-contract.md`: update the `/talk` row (new body /
  response), delete the `/slots` row.

## Error handling

- Email send failure or missing couple email: logged, swallowed; endpoint still
  returns success (the in-app notification is the source of truth).
- Empty form submit is valid — generic message body is used.

## Testing — `backend/tests/test_booker.py`

- Rewrite `test_talk_creates_calendar_event` → `test_talk_notifies_couple`: POST with
  note + contact asserts (a) thread status `needs_info`, (b) inbound message row with
  `status_signal='talk'` and payload carrying note/contact, (c) the mock email client
  recorded a send to the couple's (mock-identity) address.
- Add: talk with no couple email resolvable → 200, no email sent.
- Add: talk with empty body `{}` → 200, generic message body.
- Delete `test_slots_returns_suggestions`.
- Frontend gate: `npm run build` + `npm run lint` (no JS test runner in `web/`).

## Out of scope

- Changing the planner-side thread-status mapping (`needs_info → "counter"` chip in
  `app/_lib/adapters.ts` predates this change).
- Any real calendar integration.
- SMS/other channels to the couple.
