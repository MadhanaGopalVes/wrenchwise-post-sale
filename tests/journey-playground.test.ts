import test from "node:test";
import assert from "node:assert/strict";
import { journeyForTicket } from "../src/lib/journey-playground.ts";
import { narrationDwellMs, narrationForJourney } from "../src/lib/journey-narration.ts";
import { animationForCharacter, journeyCharacterManifest } from "../src/lib/journey-characters.ts";
import { dialogueForJourneyStage } from "../src/lib/journey-dialogue.ts";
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
test("narration fallback allows a readable caption dwell and has a safe upper bound", () => {
  assert.equal(narrationDwellMs("Short explanation."), 8000);
  assert.equal(narrationDwellMs(new Array(100).fill("word").join(" ")), 22000);
});
test("Wise and Nova keep a production asset path while retaining the known-good temporary GLB fallback", () => {
  assert.equal(journeyCharacterManifest.wise.productionPath, "/assets/characters/wise.glb");
  assert.equal(journeyCharacterManifest.nova.productionPath, "/assets/characters/nova.glb");
  assert.equal(journeyCharacterManifest.wise.fallbackPath, "/journey-assets/guide.glb");
  assert.equal(journeyCharacterManifest.nova.fallbackPath, "/journey-assets/learner.glb");
});
test("dialogue config drives Wise and Nova independently for every stage", () => {
  const first = dialogueForJourneyStage(0);
  const last = dialogueForJourneyStage(6);
  assert.equal(first.speaker, "wise");
  assert.equal(first.characterState.nova, "listening");
  assert.equal(last.characterState.wise, "celebrate");
  assert.equal(last.characterState.nova, "celebrate");
  assert.equal(animationForCharacter(journeyCharacterManifest.wise, "talking", { "emote-yes": {} }), "emote-yes");
});
test("live narration prioritises the authorised learner's recorded attention", () => {
  const narration = narrationForJourney({ ticketId: "T-1", learnerName: "Learner", reference: "WW-1", stage: 2, attention: "Clarification needed", nextAction: "Resolve the recorded learner clarification." }, false);
  assert.match(narration.speech, /Clarification needed/);
  assert.match(narration.caption, /Resolve the recorded learner clarification/);
});
