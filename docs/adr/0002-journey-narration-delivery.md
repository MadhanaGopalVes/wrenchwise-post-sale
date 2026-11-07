# 0002: Journey narration delivery

Date: 2026-11-07

## Decision

The Journey Playground uses a backend-only narration adapter boundary. Until an
approved cloud TTS provider is configured, the browser Speech Synthesis API is
the active audio fallback and captions remain independently controllable.

## Context

The training-only Journey Playground needs controllable, stage-specific
narration without exposing provider credentials or making a learner wait for
audio to finish. The portal does not currently have an approved cloud TTS
provider or credentials.

## Alternatives considered

1. Put a provider key and SDK in the browser. Rejected because it exposes a
   credential and prevents secure provider changes.
2. Require a cloud provider before showing the journey. Rejected because the
   visual journey and accessible captions must work during setup and provider
   outages.
3. Use a backend adapter boundary with browser speech fallback. Chosen.

## Consequences

- `POST /api/journey/narration` requires an authenticated Operations user.
- A future provider is added only in server code and returns a short-lived
  audio URL; its key remains in environment configuration.
- Captions, mute, pause, replay, and playback speed remain usable without any
  cloud configuration.
- No learner, payment, or communication data is submitted by the guided
  training scenario.
