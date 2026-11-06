import test from "node:test";
import assert from "node:assert/strict";
import { journeyForTicket } from "../src/lib/journey-playground.ts";
import { narrationForJourney } from "../src/lib/journey-narration.ts";
import type { Ticket } from "../src/lib/tickets.ts";

function ticket(overrides: Partial<Ticket> = {}): Ticket {
  return { id: "T-1", reference: "WW-1", studentId: "S-1", status: "new", createdAt: "2026-01-01", createdBy: "admin@wrench-wise.com", salesOwnerEmail: "sales@wrench-wise.com", studentName: "Learner", email: "learner@example.com", phone: "9000000000", program: "AI/ML", programKey: "ai-ml", programFeePaise: 10000, discountPaise: 0, agreedPricePaise: 10000, initialPaymentPaise: 0, paymentId: "PAY-1", paymentCommitment: "EMI", specialInstructions: "", trainerExpectations: "", batchTiming: "", prerequisiteConfirmation: "", nextAction: "", onboarding: { callCompleted: false, callOutcome: "", followUpAttempts: 0, batchId: "", batchAssignment: "", futureBatch: false, clarityRequired: false, notes: "" }, trainerCentral: { status: "not_enrolled", batchId: "", courseId: "" }, comments: [], activity: [], communications: [], ...overrides };
}

test("journey holds an uncalled learner at onboarding queue", () => assert.equal(journeyForTicket(ticket()).stage, 1));
test("journey shows training access after a confirmed batched call", () => assert.equal(journeyForTicket(ticket({ onboarding: { callCompleted: true, callOutcome: "done", followUpAttempts: 0, batchId: "B-1", batchAssignment: "Morning", futureBatch: false, clarityRequired: false, notes: "" }, trainerCentral: { status: "invited", batchId: "B-1", courseId: "C-1" } })).stage, 4));
test("journey shows collections only after training access and a real collection attention state", () => assert.equal(journeyForTicket(ticket({ onboarding: { callCompleted: true, callOutcome: "done", followUpAttempts: 0, batchId: "B-1", batchAssignment: "Morning", futureBatch: false, clarityRequired: false, notes: "" }, trainerCentral: { status: "enrolled", batchId: "B-1", courseId: "C-1" } }), true).stage, 5));
test("guided narration explains the selected stage without using learner data", () => {
  const narration = narrationForJourney({ ticketId: "", learnerName: "Sample", reference: "Training", stage: 5, nextAction: "" }, true);
  assert.match(narration.speech, /verified (payments|receipts)/i);
  assert.doesNotMatch(narration.speech, /Sample/);
});
test("live narration prioritises the authorised learner's recorded attention", () => {
  const narration = narrationForJourney({ ticketId: "T-1", learnerName: "Learner", reference: "WW-1", stage: 2, attention: "Clarification needed", nextAction: "Resolve the recorded learner clarification." }, false);
  assert.match(narration.speech, /Clarification needed/);
  assert.match(narration.caption, /Resolve the recorded learner clarification/);
});
