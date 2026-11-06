# Journey Playground v2 — approval plan

## Decision

Replace the current primitive 3D prototype with an original WrenchWise 3D
journey world.  It will demonstrate the learner journey without copying
Bot Crossing artwork, code, layouts, or branded assets.

The companion is a visual Operations guide, not an AI agent.  Journey stages
and narration are deterministic from the existing server-authorised ticket
state.  No learner information is sent to an AI service.

## Outcome

An authorised Admin, Operations Manager, or Operations Associate can open the
Journey Playground and see a learner character and an Operations-guide
character move through seven clearly different stations:

1. Sales handover
2. Onboarding queue
3. Operations call
4. Learner ticket
5. Training access
6. EMI collections
7. Journey complete

Guided mode uses synthetic, clearly labelled sample data.  Live mode uses only
the viewer's permitted learner records and never exposes another agent's data.

## Narration decision

Use browser `SpeechSynthesis`, initiated by the user through **Play with
narration**.  Every spoken sentence is also shown as a subtitle/caption and
can be replayed, paused, muted, or read without sound.

This is free and keeps the script in the browser.  Voice quality and the
available voices vary by browser and operating system; it is not a fixed
WrenchWise voice.  A fixed branded voice would require approved, licensed
recorded audio files or a paid TTS provider, neither of which is in this plan.

## Delivery phases

### Phase 1 — world, stations, and characters

- Replace placeholder buildings with a cohesive original low-poly scene.
- Use legally usable original or verified CC0 assets only, with an asset
  manifest and attribution/licence record where required.
- Add two visibly distinct characters: learner and Operations guide.
- Give each station a distinct visual language, camera focus, state lighting,
  and readable label.
- Keep a non-WebGL, reduced-motion 2D fallback with the same journey facts.

Acceptance: a reviewer can identify all seven stations and both roles without
reading the side panel.

### Phase 2 — choreography and spoken explanation

- Implement a small state machine: idle, walk, arrive, explain, wait, and
  follow-up.
- Move the learner and guide together from stage to stage; the guide points or
  explains at the active station.
- Add stage-specific scripts, captions, narration controls, a voice chooser
  from locally available voices, and an explicit mute preference.
- Do not use microphone input or speech recognition.

Acceptance: selecting, stepping, playing, pausing, resetting, and replaying a
stage update animation, caption, and speech consistently.

### Phase 3 — live data, permissions, and learning value

- Preserve the existing server-side role and assignment checks.
- Make live mode explain only the permitted learner's actual current stage and
  safe next action; no simulated status is written back to the ticket.
- Link to the learner ticket only where the viewer has access.
- State clearly when no live learner is available or when a stage is blocked.

Acceptance: Admin sees permitted records; an Operations Associate sees only
assigned records; unauthorised visits redirect or receive no data.

### Phase 4 — performance, accessibility, and release quality

- Lazy-load the 3D scene and assets; cap pixel ratio and avoid continuous work
  when paused or off-screen.
- Maintain a lean initial 3D asset budget (target <= 5 MB compressed) and test
  on a normal laptop viewport before adding more assets.
- Honour reduced motion, provide keyboard-equivalent controls, captions,
  meaningful labels, contrast, and the 2D fallback.
- Add stage mapping, narration-controller, role-scope, and fallback tests.
- Run formatting/type checks, the full test suite, production build, and an
  authenticated visual check as Admin and as Operations Associate.

Acceptance: production build succeeds; automated checks pass; both roles pass
the manual release checklist; no raw learner data appears in the guided demo.

## Explicit non-goals

- A pixel-for-pixel Bot Crossing clone.
- A Node companion service or local-machine file access.
- An AI agent, paid model/API, voice cloning, microphone capture, or automatic
  speech recognition.
- Any ticket, collection, or training state mutation from the animation.

## Practical fallback

If usable low-poly character assets cannot meet the asset/performance budget,
ship original stylised geometric characters with expressive animation and the
same camera, captions, narration, and station choreography.  Do not ship the
current placeholder world as the final experience.

## Verification evidence required before deployment

- Licence/asset manifest review.
- Unit tests for all seven stage scripts and state transitions.
- Role-scope tests for Admin and Operations Associate.
- Browser test of narration controls in current Chrome and Edge.
- Reduced-motion and WebGL-unavailable fallback check.
- Production `typecheck`, test suite, and build.
