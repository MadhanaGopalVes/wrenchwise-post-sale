# Journey Playground character and narration integration

## Character manifest

`src/lib/journey-characters.ts` is the only place that declares the final
character paths, temporary rigs, placeholder portraits, scale, and preferred
animation names.

| Character | Final production file | Current safe fallback | Placeholder portrait |
| --- | --- | --- | --- |
| Wise | `public/assets/characters/wise.glb` | `public/journey-assets/guide.glb` | `public/assets/characters/wise-placeholder.png` |
| Nova | `public/assets/characters/nova.glb` | `public/journey-assets/learner.glb` | `public/assets/characters/nova-placeholder.png` |

Drop the final rigged GLB files in the stated locations. The Journey scene
checks for them at runtime and uses them when present; the scene architecture,
stages, island, stations, and path do not need changes.

The temporary rig overlay is a visual placeholder only. It is removed
automatically when its production GLB is available. The supplied approved
reference sheet is retained at `public/assets/references/wise-nova-approved.png`.

## Dialogue and reactions

`src/lib/journey-dialogue.ts` owns each stage's caption, speech text, language,
speed, speaker, and independent Wise/Nova animation states. React UI components
do not own narration copy.

## Audio delivery

`src/app/api/journey/narration/route.ts` is an authenticated, backend-only
provider seam. It currently returns browser fallback because no provider has
been approved/configured. Do not add provider keys to client code. A future
adapter must keep secrets server-side and return only a short-lived audio URL.

The current browser fallback supports play, pause, replay, mute, captions, and
speed. Captions always remain available if narration fails or is muted.

## Missing production assets

The following are not blockers for the current experience, but are needed to
reach the final 3D character quality:

- `wise.glb`: rigged Wise model with idle, walk, talk, listen, point, and
  celebrate clips.
- `nova.glb`: rigged Nova model with idle, walk, talk, listen, think/react,
  and celebrate clips.

The manifest accepts common animation names and falls back safely when a clip
is absent.
