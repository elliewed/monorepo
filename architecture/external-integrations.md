# External Integrations

> Single source of truth for every third-party provider. Other architecture docs reference this file rather than duplicating provider choices.
>
> The live niche is **wedding** (*Ellie*). **Active** integrations: email (Resend send / Postmark inbound), LLM (Anthropic), geocoding + map tiles (OSM Nominatim / CARTO), object storage (Cloudflare R2), embeddings (Voyage), and **SMS (Twilio)** for the booking-intake flow. Everything else below (voice, payments, flights, hotels, calendar, e-signature, document parsing) is **deferred** — adapters may exist as mocks/stubs but are not wired into the live product.

## Providers by capability

### Email — **primary integration for v0**
- **Send**: Resend (transactional, high deliverability). Adapter: `services/email/`.
- **Inbound parsing**: Postmark inbound webhooks. Adapter: `services/email_inbound/`. Verified by signature header (`POSTMARK_INBOUND_SECRET`). Delivery callbacks via `RESEND_WEBHOOK_SECRET`.
- **Why split**: deliverability matters more on send; inbound is a cheap webhook receiver.

### Messaging / SMS — **active (booking intake)**
- **Twilio** — inbound/outbound SMS for the conversational booking-intake flow. Adapter: `services/messaging/` (`MESSAGING_MODE=mock|real`); inbound webhook at `POST /webhooks/sms/inbound`; intake state machine in `services/intake/`. This is **SMS only** — no programmable voice.

### Telephony / Voice — **deferred indefinitely**
Voice / STT / TTS / voice_bridge code was removed; the wedding niche doesn't need outbound calls. No voice adapters exist in the codebase today. If/when revived, the historical stack:
- **PSTN**: Twilio Programmable Voice.
- **Higher-level voice agent platforms**: Vapi, Retell, Bland.
- **STT**: Deepgram. **TTS**: ElevenLabs or Cartesia. **Realtime**: LiveKit Agents.

See [03-agent-voice.md](03-agent-voice.md) for the original spec.

### Payments
- **Stripe**:
  - Checkout / Payment Element for attendee registration
  - Connect for paying out to venues / vendors
  - Invoicing for B2B customer billing

### Flights & travel
- **Duffel** — modern API, NDC-friendly, good for booking + estimation.
- **Amadeus Self-Service** — broader inventory, more enterprise.
- **Kiwi Tequila** — cheaper estimator data.

### Hotels
- **HotelBeds** — bedbank, broad inventory.
- **Expedia Rapid (EPS)** — alternative bedbank.
- **Direct GDS** (Sabre / Amadeus) — required for IATA-negotiated rates.

### Calendar
- **Google Calendar API** (OAuth) — most customers.
- **Microsoft Graph** (calendar.read/write) — enterprise.

### E-signature
- **DocuSign** or **Dropbox Sign** (formerly HelloSign) — venue contracts.

### Vendor sourcing — **active (manual ops trigger)**
Adapter: `services/sourcing/` (`SOURCING_MODE=mock|real`). Populates the `vendors`
table with real rows for a region; write-only (the matcher is untouched). Triggered
by `scripts/source_vendors.py` — there is no automatic/per-brief trigger yet.
- **Discovery**: OpenStreetMap **Overpass** (keyless; tag→`vendor_type` map) +
  **Yelp Fusion** (`YELP_API_KEY`, category search). `mock` returns a canned offline set.
- **Enrichment**: one **Anthropic** call (via `services/llm`) infers fee band + style
  credits; `services/geocoding` back-fills coords; email is scraped from the vendor site.
- **Contactability**: a vendor is `listed=true` only with a `booker_email`; phone-only
  vendors are stored `listed=false` (future: route via the live Twilio SMS intake).

### Maps / Geo — **active (radius matching)**
Adapter: `services/geocoding/` (`GEOCODING_MODE=mock|real`). Powers the map picker's zip/place search + click→label, and back-fills the radius-matching origin (see [02 §Travel-radius matching](02-agent-venue-sourcing.md)).
- **Geocoding**: OpenStreetMap **Nominatim** (`real`) — no API key; requires a descriptive `GEOCODING_USER_AGENT` per OSM policy. **Mock** is an offline built-in zip/city table (NYC boroughs, LA, a few majors) — $0, deterministic, default.
- **Map tiles**: **CARTO `dark_all`** raster tiles (keyless, attribution required) rendered via Leaflet — matches the brutalist dark theme. No Mapbox/Google token needed either way.
- **Distance**: computed in-process with a plain haversine (`services/matching/geo.py`); the DB side does only a lat/lng bounding-box prefilter (btree index, no PostGIS).
- **Upgrade path**: swap the adapter to a paid geocoder (Mapbox/Google Places) only if Nominatim's 1 req/s policy becomes a bottleneck; nothing else changes.

### LLM providers
- **Anthropic Claude** (Sonnet/Opus) — primary for reasoning, drafting, structured output.
- **OpenAI GPT-4-class** — fallback + vision when needed.
- **Groq** — cheap fast inference for non-critical paths (reply classification).
- Route through a thin abstraction layer so models can be swapped per task.

### Document parsing
- **Unstructured.io** or **LlamaParse** — PDF/DOCX layout extraction.
- **Reducto** as a higher-quality paid alternative for messy estimates.

### Vector search
- **pgvector** on the main Postgres for simplicity.
- **Pinecone** if scale outgrows pgvector latency targets.

### Observability
- **OpenTelemetry** → **Grafana Cloud** or **Datadog** for traces/metrics.
- **Langfuse** or **Helicone** for LLM-specific tracing and cost tracking.
- **Sentry** for app errors.

## Integration patterns

- **All providers wrapped in internal adapter modules** (`services/email/`, `services/geocoding/`, etc. — Protocol + mock + real) — never call vendor SDKs from business logic.
- **Webhook receivers** authenticated by signature header; idempotency keyed on provider event ID.
- **Secrets** in cloud KMS / Doppler / 1Password Secrets Automation — never in env files in repos.
- **Rate limits** enforced per provider via Redis token buckets.
- **Cost ceilings**: per-customer monthly cap on LLM + telephony spend, surfaced in admin dashboard.

## Provider risk notes

| Provider | Risk | Mitigation |
|---|---|---|
| Anthropic | Rate limits during traffic spikes; pricing changes | Adapter abstracts the provider; OpenAI/Groq keys hot even when unused |
| Resend | Deliverability degradation, IP reputation | Postmark as warm secondary; per-domain DKIM/SPF maintained from day one |
| Postmark | Inbound webhook delivery loss | Idempotent dedupe via `In-Reply-To` lookup + dashboard sandbox path lets users replay anything dropped |
| Cloudflare R2 | Bucket misconfiguration → public exposure | Default-deny bucket policy; everything served via short-lived presigned URLs |
| OSM Nominatim | 1 req/s usage policy; no SLA | Server-side + cacheable; `mock` mode for dev/tests; swap to paid geocoder if it bottlenecks |
| Stripe | (when wired) Connect approval delays | n/a for v0; flagged when payouts land |
| ~~ElevenLabs / Vapi / Retell / HotelBeds / Duffel~~ | Voice + travel deferred per niche pivot | n/a until voice or the corporate-events vertical comes back. (Twilio **SMS** is active for intake; Twilio **Voice** is deferred.) |
