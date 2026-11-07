import type { JourneyStageIndex } from "./journey-playground";
import type { JourneyCharacter, JourneyCharacterState } from "./journey-characters";

export type JourneyDialogue = {
  stage: JourneyStageIndex;
  speaker: JourneyCharacter;
  characterState: Record<JourneyCharacter, JourneyCharacterState>;
  heading: string;
  caption: string;
  speech: string;
  language: "en-IN";
  speed: number;
};

/** Content stays data-driven so stage copy, reactions, and future cloud voices do not live in UI components. */
export const guidedJourneyDialogue: Record<JourneyStageIndex, JourneyDialogue> = {
  0: { stage: 0, speaker: "wise", characterState: { wise: "pointing", nova: "listening" }, heading: "Sales handover", caption: "Sales records the agreed course, payment plan, and learner contact details before Operations begins work.", speech: "Welcome to the guided WrenchWise journey. Sales records the agreed course, payment plan, and learner contact details here. This gives Operations one accountable handover to review.", language: "en-IN", speed: .88 },
  1: { stage: 1, speaker: "wise", characterState: { wise: "talking", nova: "listening" }, heading: "Onboarding queue", caption: "The learner waits safely in the Operations queue until the first onboarding call is recorded.", speech: "The learner is now waiting in the onboarding queue. An Operations teammate makes the first call and records what happened. Nothing moves forward only because someone opened the record.", language: "en-IN", speed: .88 },
  2: { stage: 2, speaker: "wise", characterState: { wise: "pointing", nova: "listening" }, heading: "Operations call", caption: "The guide checks the handover, records the outcome, and schedules a follow-up when necessary.", speech: "This is the Operations call. Confirm the learner handover, record the call outcome, and set a follow-up when another attempt is needed. A completed call with all required checks creates the permanent learner ticket.", language: "en-IN", speed: .88 },
  3: { stage: 3, speaker: "wise", characterState: { wise: "talking", nova: "listening" }, heading: "Learner ticket", caption: "The complete handover becomes one permanent operational record for the learner.", speech: "The handover is complete. The permanent learner ticket is now active and becomes the single place for Operations activity. It keeps onboarding, learning access, collections, and communication connected.", language: "en-IN", speed: .88 },
  4: { stage: 4, speaker: "wise", characterState: { wise: "pointing", nova: "listening" }, heading: "Training access", caption: "Operations confirms the learner's batch and learning access without changing the commercial agreement.", speech: "Next comes training access. Operations confirms the batch and makes sure the learner can access their learning experience. The commercial agreement remains separate from this delivery step.", language: "en-IN", speed: .88 },
  5: { stage: 5, speaker: "wise", characterState: { wise: "talking", nova: "listening" }, heading: "EMI collections", caption: "The agreed payment schedule remains fixed while only verified receipts are recorded in the payment ledger.", speech: "This is EMI collections. The agreed monthly schedule stays fixed while verified receipts are recorded in the learner ledger. If a payment is short or extra, the portal shows the difference without silently changing the agreement.", language: "en-IN", speed: .88 },
  6: { stage: 6, speaker: "wise", characterState: { wise: "celebrate", nova: "celebrate" }, heading: "Journey complete", caption: "No immediate operational action is due; the permanent learner record remains available for future support.", speech: "The learner has no current operational action due. The ticket remains available for future support, delivery, communication, or collection activity. That completes this guided example.", language: "en-IN", speed: .88 },
};

export function dialogueForJourneyStage(stage: JourneyStageIndex) {
  return guidedJourneyDialogue[stage];
}
