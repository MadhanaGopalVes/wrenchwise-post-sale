import assert from "node:assert/strict";
import test from "node:test";

import { rankCommandCards, relatedOpenTickets, ticketBriefing } from "../src/lib/operations-command.ts";
import { ticketQueue, type Ticket } from "../src/lib/tickets.ts";

const ticket = (overrides: Partial<Ticket> = {}): Ticket => ({
  id: "ticket-1", reference: "WW-1", studentId: "WW001", status: "new", createdAt: "2026-01-01T00:00:00.000Z", createdBy: "sales@example.com", salesOwnerEmail: "sales@example.com", studentName: "Learner", email: "learner@example.com", phone: "9999999999", program: "AIML", programKey: "aiml", programFeePaise: 100000, discountPaise: 0, agreedPricePaise: 100000, initialPaymentPaise: 20000, paymentId: "", paymentCommitment: "EMI ₹8,000 × 10", specialInstructions: "", trainerExpectations: "", batchTiming: "", prerequisiteConfirmation: "", nextAction: "", onboarding: { callCompleted: false, callOutcome: "", followUpAttempts: 0, batchId: "", batchAssignment: "", futureBatch: false, clarityRequired: false, notes: "" }, trainerCentral: { status: "not_enrolled", batchId: "", courseId: "" }, comments: [], activity: [], communications: [], ...overrides,
});

test("command center ranks learner replies above normal onboarding and detects related records", () => {
  const waiting = ticket({ id: "ticket-2", reference: "WW-2", communications: [{ id: "mail", direction: "inbound", status: "received", toAddress: "operations@wrench-wise.com", fromAddress: "learner@example.com", subject: "Help", bodyHtml: "", bodyText: "", attachmentNames: [], createdAt: "2026-01-02T00:00:00.000Z", actor: "learner@example.com" }] });
  const cards = rankCommandCards([ticket(), waiting], new Map(), Date.parse("2026-01-02T01:00:00.000Z"));
  assert.equal(cards[0]?.id, "ticket-2");
  assert.equal(ticketBriefing(waiting).recommendedAction, "Reply to learner");
  assert.deepEqual(relatedOpenTickets(ticket(), [ticket(), waiting]).map((item) => item.id), ["ticket-2"]);
});

test("a permanent learner record returns to the live queue when the learner replies", () => {
  const completed = ticket({ status: "onboarded", opsOwnerEmail: "ops@example.com", trainerCentral: { status: "enrolled", batchId: "B1", courseId: "C1" } });
  assert.equal(ticketQueue(completed), "monitoring");
  completed.communications.push({ id: "inbound", direction: "inbound", status: "received", fromAddress: completed.email, toAddress: "operations@example.com", subject: "Need help", bodyHtml: "", bodyText: "Need help", attachmentNames: [], createdAt: "2026-02-01T00:00:00.000Z", actor: completed.email });
  assert.equal(ticketQueue(completed), "live");
});
