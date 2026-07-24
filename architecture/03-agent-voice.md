# Voice Agent

> **DEFERRED INDEFINITELY.** Voice / STT / TTS / voice_bridge code was removed from the codebase. There are no `services/voice*` adapters today, and the live wedding niche does not need outbound calls. (Note: **SMS** intake via Twilio *is* live — see [external-integrations.md](external-integrations.md) — but that is text messaging, not voice.) This doc is kept as a reference for if/when telephony comes back. Do not implement against it without first checking that the underlying capability is still in scope.

## Purpose

Handle outbound calls to venues — initial contact, availability checks, follow-ups — and route human transfers when needed.

## Telephony stack

- **PSTN bridge**: Twilio (or Vapi/Retell as a higher-level alternative).
- **STT**: Deepgram (low-latency streaming) or Whisper-large via Groq.
- **TTS**: ElevenLabs or Cartesia for natural voice.
- **Realtime orchestration**: LiveKit Agents framework, or a custom WebSocket bridge.

See [external-integrations.md](external-integrations.md#telephony--voice) for provider details.

## Conversation policy

LLM with function-calling, using a tight system prompt + per-call context (the event brief + prior email thread).

Tools:
```
log_availability(dates, room_count)
log_price(currency, amount, terms)
schedule_callback(when, contact)
transfer_to_human(reason)
end_call(summary)
```

## Call lifecycle

1. Workflow triggers `place_call(venue_id, event_id)` activity.
2. Telephony provider dials → audio streams over WebSocket to voice service.
3. STT → LLM → TTS loop runs with a ~700ms target latency.
4. Tools update the event record live (planner can watch call status).
5. Call ends → transcript + structured logs persisted → workflow resumes.

## Failure modes

- **IVRs / hold music**: detected via audio energy + transcription patterns; retry with backoff or queue for human.
- **Accent / noise**: confidence threshold on STT; below threshold → ask to repeat, then transfer.
- **Hallucinated pricing**: the voice agent *never* commits to price; it only logs what was *said*. Final price comes from the written proposal.

## Compliance

- Two-party consent recording where required (state/country flag on venue record).
- AI disclosure at call start if jurisdiction requires it.
- Calls always recorded for audit; recordings retained per customer's retention policy.

## Cost levers

- Streaming STT cheaper than batch when calls average <3 minutes.
- Cache the TTS rendering of static intro/outro phrases.
- Cap calls per workflow at N (configurable) before escalating to a human SDR.
