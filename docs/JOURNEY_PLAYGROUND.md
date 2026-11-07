# Journey Playground character and narration integration

## Character manifest

`src/lib/journey-characters.ts` is the only place that declares the final
character paths, temporary rigs, placeholder portraits, target world heights,
and preferred animation names. The scene measures each loaded GLB bounding box
at runtime, grounds its feet, and scales Wise to 1.28 times the destination
station height while Nova remains 87% of Wise's height.

| Character | Final production file | Current safe fallback | Placeholder portrait |
| --- | --- | --- | --- |
| Wise | `public/assets/characters/wise.glb` | `public/journey-assets/guide.glb` | `public/assets/characters/wise-placeholder.png` |
| Nova | `public/assets/characters/nova.glb` | `public/journey-assets/learner.glb` | `public/assets/characters/nova-placeholder.png` |

The supplied rigged GLB files are in the stated locations. The Journey scene
checks for them at runtime and uses them when present; the scene architecture,
stages, island, stations, and path do not need changes.

The temporary rig overlay is a visual placeholder only. It is removed
automatically when its production GLB is available. The supplied approved
reference sheet is retained at `public/assets/references/wise-nova-approved.png`.

## Dialogue and reactions

`src/lib/journey-dialogue.ts` owns each stage's ordered dialogue queue. Each
line supplies the active speaker, caption, speech text, language, speed, and
independent Wise/Nova animation states. The next line starts only after the
active audio reports completion; stage travel begins only when that queue is
complete. React UI components do not own narration copy.

The supplied GLBs contain authored upper-leg, upper-arm, torso, head, and
gesture tracks. The scene uses those clips and applies a small lower-leg/foot
skeletal overlay during walking because those lower joints are present in the
skeleton but have no authored Walk tracks.

## Audio delivery

`src/app/api/journey/narration/route.ts` is an authenticated, backend-only
provider seam. It currently returns browser fallback because no provider has
been approved/configured. Do not add provider keys to client code. A future
adapter must keep secrets server-side and return only a short-lived audio URL.

The current browser fallback supports play, pause, replay, mute, captions, and
speed. Captions always remain available if narration fails or is muted. The
comic speech cloud displays only the active speaker and is repositioned for
Wise or Nova while its compact audio controls stay outside the cloud body.

## Visual world and narrator

The training world keeps its station positions, journey curve, navigation, and
progress behaviour. Its presentation uses rounded terrain, organic vegetation,
smooth destination buildings, a curved guidance path, and depth-aware lighting.
The upper-centre narrator is a responsive comic cloud with Wise's avatar,
caption, and compact audio controls; it stays independent from the backend
narration delivery mechanism.

The manifest accepts common animation names and falls back safely when a clip
is absent or a production GLB cannot be loaded.
