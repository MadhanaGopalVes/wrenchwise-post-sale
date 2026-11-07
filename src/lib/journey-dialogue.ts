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
    wise("Sales handover", "Sales submits the structured closed-sale handover.", "Sales records the learner identity, programme, agreed fee, initial payment, remaining payment commitment, readiness context, and delivery expectations."),
    nova("Sales handover", "Does that create a learner ticket immediately?", "Does that create a learner ticket immediately?", "curious"),
    wise("Sales handover", "No. Server validation creates a ready onboarding handover first.", "No. The server validates the sale and creates a ready onboarding-queue record. It assigns an active Operations Associate when one is available. A learner ticket comes later.", "pointing"),
  ],
  1: [
    wise("Onboarding queue", "This is pre-ticket Operations work.", "The assigned Operations Associate, or Operations leadership, reviews the Sales handover and records the onboarding call here. The permanent ticket does not exist yet."),
    nova("Onboarding queue", "What if the learner needs another call?", "What if the learner needs another call?", "curious"),
    wise("Onboarding queue", "A pending call needs a follow-up date; pending and unreachable records stay in this queue.", "A pending call must include a follow-up date. Pending and unreachable calls stay in the onboarding queue with their attempted-contact activity rather than becoming tickets.", "pointing"),
  ],
  2: [
    wise("Operations call", "Operations saves the call outcome, call time, notes, and the four handover confirmations.", "Operations records the call status, time, notes, and confirmations for learner identity, agreement, readiness conversation, and delivery handover."),
    nova("Operations call", "When is conversion actually allowed?", "When is conversion actually allowed?", "curious"),
    wise("Operations call", "Only a completed call with all four confirmations can convert.", "Only an in-progress handover with a completed call and every confirmation checked can create the permanent learner ticket. Other outcomes remain in the queue.", "pointing"),
  ],
  3: [
    wise("Learner ticket", "Conversion creates the permanent learner record.", "The system creates a learner ticket with a ticket reference, student ID, immutable Sales facts, the assigned Operations owner, and an activity history."),
    nova("Learner ticket", "Can Operations still record onboarding details on the ticket?", "Can Operations still record onboarding details on the ticket?", "react"),
    wise("Learner ticket", "Yes. Ticket onboarding records batch, follow-ups, clarity, and future-batch decisions separately.", "On the ticket, Operations can record batch assignment, follow-up attempts, clarification, and a future-batch hold. Those values derive New, Onboarded, Future Onboarding, or Pending Clarity status.", "pointing"),
  ],
  4: [
    wise("Training access", "TrainerCentral access starts only after Operations assigns an active batch for the sold programme.", "Operations must assign an active batch that belongs to the learner's programme. That batch also needs a mapped TrainerCentral course."),
    nova("Training access", "How does the portal avoid duplicate invitations?", "How does the portal avoid duplicate invitations?", "react"),
    wise("Training access", "It checks course membership by the learner's exact email before inviting.", "The portal checks the existing TrainerCentral course membership by exact learner email. Enrolled means membership was verified; invited and failed remain separate states for follow-up or retry.", "pointing"),
  ],
  5: [
    wise("EMI collections", "Collections are a separate ledger workflow, not a ticket-status change.", "Sales Initial Payment is recorded separately from the remaining contractual EMI schedule. The schedule and verified receipts are shown side by side."),
    nova("EMI collections", "What happens when an actual receipt differs from the agreed EMI?", "What happens when an actual receipt differs from the agreed EMI?", "react"),
    wise("EMI collections", "Operations records a verified receipt against the current contractual EMI and explains any difference.", "A receipt needs a valid amount and date, and a remark when it differs from the agreed EMI. The append-only ledger updates actual collections without rewriting a later contractual EMI.", "pointing"),
  ],
  6: [
    { speaker: "wise", characterState: { wise: "celebrate", nova: "celebrate" }, heading: "Journey complete", caption: "This is a monitoring state, not course or payment completion.", speech: "The journey view reaches this monitoring state when onboarding is complete, a batch is assigned, TrainerCentral is enrolled, and no collection attention is being projected. It does not close the learner ticket or prove course completion." },
    nova("Journey complete", "The permanent record remains available when a real new action appears.", "The permanent record remains available for authorized Operations work, communication, learning follow-up, and collections. The next action determines whether it returns to active work.", "celebrate"),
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
