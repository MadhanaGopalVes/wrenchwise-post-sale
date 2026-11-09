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
    nova("Sales handover", "Why is that check before Operations starts?", "Why is that check before Operations starts?", "curious"),
    wise("Sales handover", "It gives Operations one structured handover to review instead of recreating Sales information.", "The handover keeps the commercial information captured by Sales available for Operations review. Operations can identify anything that needs clarification before the onboarding call.", "talking"),
    nova("Sales handover", "So the next stop is the queue, not a learner record?", "So the next stop is the queue, not a learner record?", "react"),
  ],
  1: [
    wise("Onboarding queue", "This is pre-ticket Operations work.", "The assigned Operations Associate, or Operations leadership, reviews the Sales handover and records the onboarding call here. The permanent ticket does not exist yet."),
    nova("Onboarding queue", "What if the learner needs another call?", "What if the learner needs another call?", "curious"),
    wise("Onboarding queue", "A pending call needs a follow-up date; pending and unreachable records stay in this queue.", "A pending call must include a follow-up date. Pending and unreachable calls stay in the onboarding queue with their attempted-contact activity rather than becoming tickets.", "pointing"),
    nova("Onboarding queue", "Who can act when the assigned associate is unavailable?", "Who can act when the assigned associate is unavailable?", "curious"),
    wise("Onboarding queue", "Operations leadership can review the assigned handover too.", "The queue is pre-ticket Operations work. Its recorded status, notes, and follow-up information show what the next Operations user needs to do.", "talking"),
    nova("Onboarding queue", "And a completed call moves us to the confirmation step?", "And a completed call moves us to the confirmation step?", "react"),
  ],
  2: [
    wise("Operations call", "Operations saves the call outcome, call time, notes, and the four handover confirmations.", "Operations records the call status, time, notes, and confirmations for learner identity, agreement, readiness conversation, and delivery handover."),
    nova("Operations call", "When is conversion actually allowed?", "When is conversion actually allowed?", "curious"),
    wise("Operations call", "Only a completed call with all four confirmations can convert.", "Only an in-progress handover with a completed call and every confirmation checked can create the permanent learner ticket. Other outcomes remain in the queue.", "pointing"),
    nova("Operations call", "Which confirmations make the handover complete?", "Which confirmations make the handover complete?", "curious"),
    wise("Operations call", "The call records learner identity, agreement, readiness conversation, and delivery handover.", "These confirmations are recorded with the call outcome, time, and notes. They form the completed handover that the ticket conversion rule requires.", "talking"),
    nova("Operations call", "So an incomplete confirmation is not silently converted?", "So an incomplete confirmation is not silently converted?", "react"),
  ],
  3: [
    wise("Learner ticket", "Conversion creates the permanent learner record.", "The system creates a learner ticket with a ticket reference, student ID, immutable Sales facts, the assigned Operations owner, and an activity history."),
    nova("Learner ticket", "Can Operations still record onboarding details on the ticket?", "Can Operations still record onboarding details on the ticket?", "react"),
    wise("Learner ticket", "Yes. Ticket onboarding records batch, follow-ups, clarity, and future-batch decisions separately.", "On the ticket, Operations can record batch assignment, follow-up attempts, clarification, and a future-batch hold. Those values derive New, Onboarded, Future Onboarding, or Pending Clarity status.", "pointing"),
    nova("Learner ticket", "Does that change the Sales agreement?", "Does that change the Sales agreement?", "curious"),
    wise("Learner ticket", "No. The permanent ticket preserves the Sales facts and tracks Operations work separately.", "The ticket is the record for authorized Operations activity, learning access, communication, and collections while retaining the original Sales context and activity history.", "talking"),
    nova("Learner ticket", "Then batch assignment is what connects this learner to training?", "Then batch assignment is what connects this learner to training?", "react"),
  ],
  4: [
    wise("Training access", "TrainerCentral access starts only after Operations assigns an active batch for the sold programme.", "Operations must assign an active batch that belongs to the learner's programme. That batch also needs a mapped TrainerCentral course."),
    nova("Training access", "How does the portal avoid duplicate invitations?", "How does the portal avoid duplicate invitations?", "react"),
    wise("Training access", "It checks course membership by the learner's exact email before inviting.", "The portal checks the existing TrainerCentral course membership by exact learner email. Enrolled means membership was verified; invited and failed remain separate states for follow-up or retry.", "pointing"),
    nova("Training access", "Why is the batch checked before the invitation?", "Why is the batch checked before the invitation?", "curious"),
    wise("Training access", "The active batch identifies the sold programme and its mapped TrainerCentral course.", "Operations uses a programme-compatible active batch and its course mapping before access can be granted. An invitation is not treated as verified enrollment.", "talking"),
    nova("Training access", "So a failed invitation stays visible for Operations follow-up?", "So a failed invitation stays visible for Operations follow-up?", "react"),
  ],
  5: [
    wise("EMI collections", "Collections are a separate ledger workflow, not a ticket-status change.", "Sales Initial Payment is recorded separately from the remaining contractual EMI schedule. The schedule and verified receipts are shown side by side."),
    nova("EMI collections", "What happens when an actual receipt differs from the agreed EMI?", "What happens when an actual receipt differs from the agreed EMI?", "react"),
    wise("EMI collections", "Operations records a verified receipt against the current contractual EMI and explains any difference.", "A receipt needs a valid amount and date, and a remark when it differs from the agreed EMI. The append-only ledger updates actual collections without rewriting a later contractual EMI.", "pointing"),
    nova("EMI collections", "Does recording a receipt change the learner ticket status?", "Does recording a receipt change the learner ticket status?", "curious"),
    wise("EMI collections", "No. Collections uses its own ledger and stays separate from ticket and learning status.", "The portal keeps the Initial Payment separate from the remaining EMI schedule. It calculates actual collections from verified ledger entries while retaining the agreed contractual amount.", "talking"),
    nova("EMI collections", "What should Operations do when the amount is different?", "What should Operations do when the amount is different?", "react"),
  ],
  6: [
    { speaker: "wise", characterState: { wise: "celebrate", nova: "celebrate" }, heading: "Journey complete", caption: "This is a monitoring state, not course or payment completion.", speech: "The journey view reaches this monitoring state when onboarding is complete, a batch is assigned, TrainerCentral is enrolled, and no collection attention is being projected. It does not close the learner ticket or prove course completion." },
    nova("Journey complete", "The permanent record remains available when a real new action appears.", "The permanent record remains available for authorized Operations work, communication, learning follow-up, and collections. The next action determines whether it returns to active work.", "celebrate"),
    wise("Journey complete", "That is why this final plaza is a monitoring point, not an archive.", "The journey view helps an employee understand the sequence, but the learner ticket remains the operational record whenever a genuine new action is due.", "talking"),
    nova("Journey complete", "So completion does not mean the course or every payment is complete?", "So completion does not mean the course or every payment is complete?", "curious"),
    wise("Journey complete", "Correct. It means the journey projection has no current operational action to highlight.", "A later operational need returns the learner to the relevant work area. The ticket is never silently closed by this training view.", "pointing"),
    nova("Journey complete", "I understand: follow the record and handle the next real action in its correct workflow.", "I understand: follow the record and handle the next real action in its correct workflow.", "celebrate"),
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
