import { isCustomerWaiting, isOnboardingSlaBreached, type Ticket } from "./tickets.ts";

export type CommandTone = "urgent" | "attention" | "hold" | "ready";

export type CommandCard = {
  id: string;
  reference: string;
  learnerName: string;
  studentId: string;
  programme: string;
  owner: string;
  stage: string;
  tone: CommandTone;
  reason: string;
  recommendedAction: string;
  batch: string;
  trainerCentralStatus: Ticket["trainerCentral"]["status"];
  paymentCommitment: string;
  latestCommunication: string;
  communications: Array<{ direction: "inbound" | "outbound"; subject: string; createdAt: string }>;
  checklist: string[];
  elapsed: string;
  href: string;
};

function timeSince(value: string, now = Date.now()) {
  const hours = Math.max(0, Math.floor((now - new Date(value).getTime()) / 3_600_000));
  return hours < 24 ? `${hours}h in workflow` : `${Math.floor(hours / 24)}d in workflow`;
}

export function ticketBriefing(ticket: Ticket, now = Date.now()) {
  const waiting = isCustomerWaiting(ticket);
  const overdue = isOnboardingSlaBreached(ticket.createdAt, Boolean(ticket.onboarding.updatedAt), now);
  const batch = ticket.onboarding.batchAssignment || "No batch assigned";
  const lastCommunication = [...ticket.communications].sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0];
  const completed = [
    ticket.opsOwnerEmail ? "Operations owner assigned" : "",
    ticket.onboarding.callCompleted ? "Onboarding call completed" : "",
    ticket.onboarding.batchId ? "Batch assigned" : "",
    ticket.trainerCentral.status === "enrolled" ? "TrainerCentral access active" : "",
  ].filter(Boolean);
  let reason = "The learner journey is progressing normally.";
  let recommendedAction = "Monitor learner progress";
  let tone: CommandTone = "ready";
  let stage = "Onboarding";
  if (waiting) { reason = "The learner's latest message has not received an Operations reply."; recommendedAction = "Reply to learner"; tone = "urgent"; stage = "Communication"; }
  else if (overdue) { reason = "Onboarding was not started within the four-hour service target."; recommendedAction = "Start onboarding"; tone = "urgent"; stage = "Onboarding"; }
  else if (!ticket.opsOwnerEmail) { reason = "This ticket has no Operations owner."; recommendedAction = "Assign an Operations Associate"; tone = "urgent"; stage = "Assignment"; }
  else if (ticket.onboarding.clarityRequired) { reason = "A required clarification is blocking onboarding."; recommendedAction = "Resolve clarification"; tone = "attention"; stage = "Onboarding"; }
  else if (ticket.onboarding.futureBatch) { reason = "The learner is waiting for a future batch."; recommendedAction = "Confirm future batch"; tone = "hold"; stage = "Batch allocation"; }
  else if (!ticket.onboarding.batchId) { reason = "A batch is required before LMS access can be granted."; recommendedAction = "Assign a batch"; tone = "attention"; stage = "Batch allocation"; }
  else if (ticket.trainerCentral.status !== "enrolled") { reason = "The learner has a batch but TrainerCentral access is not active."; recommendedAction = "Grant TrainerCentral access"; tone = "attention"; stage = "LMS access"; }
  else if (ticket.paymentCommitment.toLowerCase().includes("emi") && ticket.initialPaymentPaise < ticket.agreedPricePaise) { reason = "The learner is on an EMI commitment and the remaining amount needs a recorded follow-up."; recommendedAction = "Review EMI commitment"; tone = "attention"; stage = "Collections"; }
  return { stage, tone, reason, recommendedAction, batch, completed, lastCommunication, elapsed: timeSince(ticket.createdAt, now) };
}

export function commandCard(ticket: Ticket, names: Map<string, string>, now = Date.now()): CommandCard {
  const briefing = ticketBriefing(ticket, now);
  return {
    id: ticket.id, reference: ticket.reference, learnerName: ticket.studentName, studentId: ticket.studentId, programme: ticket.program,
    owner: ticket.opsOwnerEmail ? names.get(ticket.opsOwnerEmail) ?? ticket.opsOwnerEmail : "Unassigned", stage: briefing.stage, tone: briefing.tone,
    reason: briefing.reason, recommendedAction: briefing.recommendedAction, batch: briefing.batch, trainerCentralStatus: ticket.trainerCentral.status,
    paymentCommitment: ticket.paymentCommitment || "Not recorded", latestCommunication: briefing.lastCommunication ? `${briefing.lastCommunication.direction === "inbound" ? "Learner" : "Operations"}: ${briefing.lastCommunication.subject}` : "No email recorded", elapsed: briefing.elapsed, href: `/tickets/${encodeURIComponent(ticket.id)}`,
    communications: ticket.communications.map((message) => ({ direction: message.direction, subject: message.subject, createdAt: message.createdAt })),
    checklist: [
      !ticket.opsOwnerEmail ? "Assign an Operations Associate" : "Confirm the Operations owner is accountable",
      !ticket.onboarding.callCompleted ? "Complete or arrange the onboarding call" : "Review the recorded call outcome",
      !ticket.onboarding.batchId && !ticket.onboarding.futureBatch ? "Assign a suitable batch" : "Confirm the batch decision",
      ticket.onboarding.batchId && ticket.trainerCentral.status !== "enrolled" ? "Grant or verify TrainerCentral access" : "Confirm learner access status",
      "Record the completed action in the ticket",
    ],
  };
}

export function rankCommandCards(tickets: Ticket[], names: Map<string, string>, now = Date.now()) {
  const priority = (ticket: Ticket) => {
    if (isCustomerWaiting(ticket)) return 100;
    if (isOnboardingSlaBreached(ticket.createdAt, Boolean(ticket.onboarding.updatedAt), now)) return 90;
    if (ticket.onboarding.batchId && ticket.trainerCentral.status !== "enrolled") return 80;
    if (ticket.paymentCommitment.toLowerCase().includes("emi") && ticket.initialPaymentPaise < ticket.agreedPricePaise) return 70;
    if (!ticket.opsOwnerEmail) return 60;
    return 0;
  };
  return tickets.map((ticket) => ({ card: commandCard(ticket, names, now), priority: priority(ticket) })).sort((left, right) => right.priority - left.priority || left.card.learnerName.localeCompare(right.card.learnerName)).map(({ card }) => card);
}

export function relatedOpenTickets(ticket: Ticket, allTickets: Ticket[]) {
  return allTickets.filter((candidate) => candidate.id !== ticket.id && candidate.status !== "onboarded" && (
    candidate.studentId.toLowerCase() === ticket.studentId.toLowerCase()
    || candidate.email.toLowerCase() === ticket.email.toLowerCase()
    || candidate.reference.toLowerCase() === ticket.reference.toLowerCase()
  ));
}
