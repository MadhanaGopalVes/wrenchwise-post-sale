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

## Operational evidence map

The guided narration is training copy only. It must describe the implemented
workflow below and must not infer a policy from the fictional sample learner.

| Journey stage | Operational activity and owner | Required information / system action | Completion and dependency | Evidence |
| --- | --- | --- | --- | --- |
| Sales handover | Authorized Sales user submits a closed-sale handover. | Learner name, valid email, phone, programme, agreed fee, payment commitment, delivery context, and required EMI details where applicable. The server validates the sale, creates a `ready` onboarding record, and selects an active Operations Associate when available. | A ready onboarding record exists; it is not yet a learner ticket. | `src/app/sales/SaleForm.tsx`, `src/app/sales/actions.ts`, `src/lib/onboarding-queue.ts`, `src/lib/tickets.ts` (`parseSale`) |
| Onboarding queue | Assigned Operations Associate, Operations Manager, or Administrator reviews the pre-ticket handover. | Sales handover, readiness snapshot, call status, notes, and follow-up date for a pending call. Pending and unreachable records remain in the queue and record an attempt. | A completed call is required before conversion can be considered. | `src/lib/onboarding-queue.ts`, `src/app/onboarding-queue/actions.ts` |
| Operations call | Authorized Operations user records the handover call. | Call status/time/notes plus learner, agreement, readiness, and delivery confirmations. | Only `in_progress` + `completed` + all four confirmations creates the learner ticket. | `src/lib/onboarding-queue-rules.ts`, `src/lib/onboarding-queue.ts` |
| Learner ticket | The converted record becomes the permanent Operations record. | Ticket reference, student ID, immutable Sales facts, owner, activity, onboarding, learning, communication, and collection records. | Ticket onboarding independently derives New, Onboarded, Future Onboarding, or Pending Clarity; batch assignment is the next learning dependency. | `src/lib/tickets.ts` (`createTicket`, `updateOnboarding`, `deriveOnboardingStatus`) |
| Training access | Authorized Operations user grants TrainerCentral access. | Active programme-compatible batch, mapped TrainerCentral course, and learner email. The system checks existing membership before an invitation. | `enrolled` means membership is verified; `invited` and `failed` remain separate follow-up states. | `src/lib/tickets.ts` (`enrollTicketInTrainerCentral`), `src/lib/trainercentral.ts`, `docs/RULES.md` |
| EMI collections | Authorized Operations user records a collection. | Active collection schedule, current contractual EMI, valid amount/date, and a remark when actual differs from agreed. | A ledger entry updates actual receipts only; it never changes a later agreed EMI. This is separate from ticket and LMS status. | `src/lib/ticket-collections.ts`, `docs/RULES.md`, `docs/ARCHITECTURE.md` |
| Journey complete | Read-only Journey projection shows no current operational action. | The projection sees a non-dropped-off ticket with onboarding complete, a batch, verified TrainerCentral enrollment, and no supplied collection attention. | This is monitoring, not ticket closure, course completion, or payment completion. A later real action returns the ticket to active work. | `src/lib/journey-playground.ts`, `src/lib/tickets.ts` (`ticketQueue`) |

### Evidence note

`docs/PRODUCT.md` and the opening sales-intake rules in `docs/RULES.md` still
say that Sales creates a ticket directly. The current Sales action and
queue-first implementation create an onboarding record first. Journey narration
follows the current server-side flow and the queue-specific architecture
documentation until those broader documents are reconciled.

The supplied GLBs contain authored upper-leg, upper-arm, torso, head, and
gesture tracks. The scene uses those clips and applies a speed-synchronised
skeletal overlay to the remaining pelvis, shoulder, hip, lower-leg, foot, and
neck joints during walking. This keeps the root on the route while articulated
legs and feet complete each stride.

## Audio delivery

`src/app/api/journey/narration/route.ts` is an authenticated, backend-only
provider seam. It currently returns browser fallback because no provider has
been approved/configured. Do not add provider keys to client code. A future
adapter must keep secrets server-side and return only a short-lived audio URL.

The current browser fallback supports play, pause, replay, mute, captions, and
speed. It selects a mature English voice candidate for Wise and a distinct,
youthful English voice candidate for Nova when the device provides them; a
single system voice remains a device limitation until a cloud provider is
approved. Captions always remain available if narration fails or is muted. The
comic speech cloud displays only the active speaker and is repositioned for
Wise or Nova while its compact audio controls stay outside the cloud body.

## Visual world and narrator

The training world keeps its station positions, stage sequence, and progress
behaviour. Each station has a stable destination ID, building ID, front
entrance, name-sign reference, interaction positions for Wise and Nova, and
arrival state. A front travel lane provides explicit waypoint detours between
those anchors so characters do not cross station footprints. Vegetation is
kept on the outer rear island and filtered against sampled route, entrance,
sign, and interaction exclusion zones. Its presentation uses rounded terrain,
organic vegetation, smooth destination buildings, a guidance path, and
depth-aware lighting.
The upper-centre narrator is a responsive comic cloud with Wise's avatar,
caption, and compact audio controls; it stays independent from the backend
narration delivery mechanism.

The Journey Playground uses the full content width for the world. The former
right-side training information panel is intentionally removed; the stage rail,
caption controls, and application navigation remain. `Journey_World.blend`
keeps the same seven route anchors but gives every destination its own authored
building composition: reception, onboarding hub, call centre, support desk,
academy, collections hall, and completion plaza. Each has an integrated
front-facing sign, entrance, and independent Wise/Nova interaction anchors.

The manifest accepts common animation names and falls back safely when a clip
is absent or a production GLB cannot be loaded.

## Asset recovery

The authored environment is the primary scene. If its GLB fails to fetch or
parse, an asset boundary keeps the route, seven station buildings, terrain,
water, and perimeter vegetation visible through the existing procedural world.
If a production character fails, that character alone returns to its existing
generic GLB; the other character and the journey interface remain available.
The browser console records the failed asset and loader error for diagnosis.
A final scene boundary uses only Three.js primitives when any other scene
component throws, preventing a blank canvas while preserving the stage route
and current station.

## Blender-authored production assets

The editable Blender sources are `assets/blender/source/Wise.blend`,
`assets/blender/source/Nova.blend`, and `assets/blender/source/Journey_World.blend`.
Their runtime exports remain modular: the two character GLBs stay in
`public/assets/characters/`, while the environment is
`public/assets/environment/journey-world.glb`. The original character files are
retained under `assets/blender/backups/` before replacement.

`public/assets/3d/journey-layout.json` records the unchanged seven-stage route,
front entrances, independent Wise/Nova interaction anchors, and vegetation
exclusion zones. `animation-manifest.json` records the authored in-place action
library. Three.js controls world position and arrival choreography; Blender
clips control the articulated character body.
