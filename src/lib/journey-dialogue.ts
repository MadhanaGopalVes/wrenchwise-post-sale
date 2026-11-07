import type { JourneyStageIndex } from "./journey-playground";
import type { JourneyCharacter, JourneyCharacterState } from "./journey-characters";

export type JourneyDialogue = {
  stage: JourneyStageIndex;
  line: number;
  speaker: JourneyCharacter;
  characterState: Record<JourneyCharacter, JourneyCharacterState>;
  heading: string;
  caption: string;
  speech: string;
  language: "en-IN";
  speed: number;
};

export type JourneyDialogueSequence = {
  stage: JourneyStageIndex;
  lines: readonly JourneyDialogue[];
};

type DialogueLine = Omit<JourneyDialogue, "stage" | "line" | "language" | "speed">;

const wise = (heading: string, caption: string, speech: string, action: JourneyCharacterState = "talking"): DialogueLine => ({ speaker: "wise", characterState: { wise: action, nova: "listening" }, heading, caption, speech });
const nova = (heading: string, caption: string, speech: string, action: JourneyCharacterState = "talking"): DialogueLine => ({ speaker: "nova", characterState: { wise: "listening", nova: action }, heading, caption, speech });

/** Ordered choreography and copy. Only one line can be active at a time. */
const stageLines: Record<JourneyStageIndex, readonly DialogueLine[]> = {
  0: [
    wise("Sales handover", "Welcome. We begin with a clear handover from Sales.", "Welcome to the guided WrenchWise journey. We begin with a clear handover from Sales."),
    nova("Sales handover", "So Operations receives the learner details before work starts?", "So Operations receives the learner details before work starts?", "curious"),
    wise("Sales handover", "Exactly. Course, contact, and agreement details travel together.", "Exactly. The course, learner contact, and payment agreement travel together so Operations has one accountable starting point.", "pointing"),
  ],
  1: [
    wise("Onboarding queue", "The learner now waits safely for an Operations call.", "The learner now waits safely in the onboarding queue for an Operations call."),
    nova("Onboarding queue", "Opening the record alone does not move it forward.", "Opening the record alone does not move it forward. The call outcome must be recorded.", "react"),
    wise("Onboarding queue", "Correct. The queue protects the learner until the first call is captured.", "Correct. The queue protects the learner until the first call and any required follow-up are captured.", "pointing"),
  ],
  2: [
    wise("Operations call", "This is where the handover is confirmed with the learner.", "This is the Operations call. Confirm the learner handover and record the call outcome."),
    nova("Operations call", "What happens if another attempt is needed?", "What happens if another attempt is needed?", "curious"),
    wise("Operations call", "Set a follow-up. Completion with all checks creates the permanent ticket.", "Set a follow-up for another attempt. A completed call with all required checks creates the permanent learner ticket.", "pointing"),
  ],
  3: [
    wise("Learner ticket", "The handover has become one permanent Operations record.", "The handover is complete. The permanent learner ticket is now active."),
    nova("Learner ticket", "One record connects the learner's Operations work.", "One record connects the learner's Operations activity without mixing the underlying statuses.", "react"),
    wise("Learner ticket", "Exactly. Onboarding, learning, collections, and messages stay connected here.", "Exactly. Onboarding, learning access, collections, and communication remain connected from this permanent record.", "pointing"),
  ],
  4: [
    wise("Training access", "Operations confirms the right batch and learning access.", "Next comes training access. Operations confirms the batch and the learner's learning access."),
    nova("Training access", "The commercial agreement remains separate from delivery access.", "The commercial agreement remains separate from delivery access.", "react"),
    wise("Training access", "Right. The learner can start learning without rewriting the agreement.", "Right. The learner can start learning while the commercial agreement remains protected.", "pointing"),
  ],
  5: [
    wise("EMI collections", "Only verified receipts are recorded against the agreed EMI schedule.", "This is EMI collections. The agreed monthly schedule stays fixed while verified receipts are recorded."),
    nova("EMI collections", "A short or extra receipt shows the difference without changing the agreement.", "A short or extra receipt shows the difference without silently changing the agreement.", "react"),
    wise("EMI collections", "Exactly. The ledger keeps both the agreement and real collections visible.", "Exactly. The ledger keeps both the contractual commitment and real collections visible.", "pointing"),
  ],
  6: [
    { speaker: "wise", characterState: { wise: "celebrate", nova: "celebrate" }, heading: "Journey complete", caption: "There is no immediate action due, but the learner record remains ready.", speech: "The learner has no current operational action due, but the permanent record remains ready for future work." },
    nova("Journey complete", "The journey is complete, with support available whenever it is needed.", "The journey is complete, with support available whenever it is needed.", "celebrate"),
  ],
};

function stageSequence(stage: JourneyStageIndex): JourneyDialogueSequence {
  return {
    stage,
    lines: stageLines[stage].map((line, index) => ({ stage, line: index, language: "en-IN", speed: .88, ...line })),
  };
}

export const guidedJourneyDialogue: Record<JourneyStageIndex, JourneyDialogueSequence> = {
  0: stageSequence(0),
  1: stageSequence(1),
  2: stageSequence(2),
  3: stageSequence(3),
  4: stageSequence(4),
  5: stageSequence(5),
  6: stageSequence(6),
};

export function dialogueQueueForJourneyStage(stage: JourneyStageIndex) {
  return guidedJourneyDialogue[stage].lines;
}

export function dialogueForJourneyStage(stage: JourneyStageIndex, line = 0) {
  const queue = dialogueQueueForJourneyStage(stage);
  return queue[Math.min(Math.max(line, 0), queue.length - 1)];
}
