import type { Ticket } from "./tickets.ts";

export const journeyStages = [
  { key: "sales", title: "Sales handover", detail: "Sale information submitted" },
  { key: "queue", title: "Onboarding queue", detail: "Waiting for Operations review" },
  { key: "call", title: "Operations call", detail: "Call and handover confirmation" },
  { key: "ticket", title: "Learner ticket", detail: "Permanent learner record active" },
  { key: "access", title: "Training access", detail: "Batch and learning access" },
  { key: "collections", title: "EMI collections", detail: "Contractual payment follow-up" },
  { key: "complete", title: "Journey complete", detail: "No current operational action" },
] as const;

export type JourneyStageIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type JourneySnapshot = {
  ticketId: string;
  learnerName: string;
  reference: string;
  stage: JourneyStageIndex;
  attention?: string;
  nextAction: string;
};

/** Read-only, explainable state projection. It never creates or changes a learner record. */
export function journeyForTicket(ticket: Ticket, collectionAttention = false): JourneySnapshot {
  if (ticket.status === "dropped_off") return { ticketId: ticket.id, learnerName: ticket.studentName, reference: ticket.reference, stage: 2, attention: "Learner journey paused", nextAction: "Review the recorded drop-off outcome before taking any new action." };
  if (!ticket.onboarding.callCompleted) return { ticketId: ticket.id, learnerName: ticket.studentName, reference: ticket.reference, stage: 1, attention: ticket.onboarding.followUpAttempts ? "Follow-up needed" : undefined, nextAction: ticket.onboarding.followUpAttempts ? "Complete the next onboarding call attempt and record the outcome." : "Start the onboarding call and confirm the learner handover." };
  if (ticket.status === "pending_clarity" || ticket.onboarding.clarityRequired) return { ticketId: ticket.id, learnerName: ticket.studentName, reference: ticket.reference, stage: 2, attention: "Clarification needed", nextAction: "Resolve the recorded learner or Sales clarification." };
  if (ticket.status === "future_onboarding" || ticket.onboarding.futureBatch || !ticket.onboarding.batchId) return { ticketId: ticket.id, learnerName: ticket.studentName, reference: ticket.reference, stage: 2, attention: "Batch decision needed", nextAction: "Confirm an available batch or record the future-batch decision." };
  if (ticket.trainerCentral.status !== "enrolled") return { ticketId: ticket.id, learnerName: ticket.studentName, reference: ticket.reference, stage: 4, attention: ticket.trainerCentral.status === "failed" ? "Training access needs retry" : undefined, nextAction: "Verify the mapped batch and complete learning-access setup." };
  if (collectionAttention) return { ticketId: ticket.id, learnerName: ticket.studentName, reference: ticket.reference, stage: 5, attention: "Collection follow-up", nextAction: "Review the current EMI and record only a verified payment." };
  return { ticketId: ticket.id, learnerName: ticket.studentName, reference: ticket.reference, stage: 6, nextAction: "No learner action is currently due. Continue to monitor the permanent record." };
}
