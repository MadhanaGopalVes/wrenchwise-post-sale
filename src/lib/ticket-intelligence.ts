import { isCustomerWaiting, isOnboardingSlaBreached, type Ticket } from "./tickets.ts";

export type TicketSignal = { tone: "urgent" | "attention" | "ready"; label: string };
export type TicketIntelligence = { nextAction: string; explanation: string; href: string; signals: TicketSignal[] };

/** Produces a transparent next action from the ticket's existing operational record. */
export function buildTicketIntelligence(ticket: Ticket, now = Date.now()): TicketIntelligence {
  const onboardingStarted = Boolean(ticket.onboarding.updatedAt) || ticket.activity.some((item) => item.type === "onboarding");
  const overdue = !["onboarded", "future_onboarding", "dropped_off"].includes(ticket.status) && isOnboardingSlaBreached(ticket.createdAt, onboardingStarted, now);
  const waiting = isCustomerWaiting(ticket);
  const batchAssigned = Boolean(ticket.onboarding.batchId);
  const lmsPending = ticket.status !== "dropped_off" && batchAssigned && ticket.trainerCentral.status !== "enrolled";
  const signals: TicketSignal[] = [];

  if (!ticket.opsOwnerEmail) signals.push({ tone: "urgent", label: "Unassigned" });
  if (overdue) signals.push({ tone: "urgent", label: "Onboarding overdue" });
  if (waiting) signals.push({ tone: "attention", label: "Learner waiting" });
  if (ticket.status === "pending_clarity") signals.push({ tone: "attention", label: "Clarity required" });
  if (lmsPending) signals.push({ tone: "attention", label: "LMS access pending" });
  if (!signals.length) signals.push({ tone: "ready", label: "On track" });

  if (!ticket.opsOwnerEmail) return { nextAction: "Assign an Operations Associate", explanation: "The ticket has no Operations owner. Assignment is required before an associate can work onboarding.", href: "#details", signals };
  if (overdue) return { nextAction: "Start onboarding now", explanation: "The four-hour onboarding window has passed without an onboarding update.", href: "#onboarding", signals };
  if (waiting) return { nextAction: "Reply to the learner", explanation: "The latest customer communication needs an Operations response.", href: "#communication", signals };
  if (ticket.status === "pending_clarity") return { nextAction: "Resolve the pending clarity", explanation: "The ticket is paused until the sales or learner question is resolved.", href: "#onboarding", signals };
  if (!onboardingStarted) return { nextAction: "Begin the onboarding call", explanation: "Record the first learner contact and its outcome in the onboarding workspace.", href: "#onboarding", signals };
  if (!batchAssigned) return { nextAction: "Assign an active batch", explanation: "Onboarding is underway, but the learner has not yet been allocated to a programme batch.", href: "#onboarding", signals };
  if (lmsPending) return { nextAction: ticket.trainerCentral.status === "failed" ? "Retry TrainerCentral access" : ticket.trainerCentral.status === "invited" ? "Verify TrainerCentral invitation" : "Grant TrainerCentral access", explanation: ticket.trainerCentral.status === "invited" ? "The invitation has already been sent. Verify membership before taking any further access action." : "A batch is assigned, but learner access to the mapped course is not active yet.", href: "#lms", signals };
  return { nextAction: "Monitor learner progress", explanation: "Ownership, onboarding, batch allocation, and TrainerCentral access are in place.", href: "#activity", signals };
}
