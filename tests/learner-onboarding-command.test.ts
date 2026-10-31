import assert from "node:assert/strict";
import test from "node:test";

import { getLearnerOnboardingSummary, matchesLearnerCommandFocus } from "../src/lib/learner-onboarding-command.ts";
import type { AnalyticsRecord } from "../src/lib/analytics.ts";

const record = (overrides: Partial<AnalyticsRecord> = {}): AnalyticsRecord => ({
  ticketId: "ticket-1", reference: "WW-1", studentId: "WW001", learnerName: "Learner", email: "learner@example.com", saleDate: "2026-10-01", programme: "AIML", programmeKey: "aiml", batchId: "batch-1", batchName: "October", salesAgentEmail: "sales@example.com", salesAgentName: "Sales", operationsOwnerEmail: "ops@example.com", operationsOwnerName: "Anita", ticketStatus: "new", lifecycle: "active", onboardingStatus: "not_started", trainerCentralStatus: "not_enrolled", paymentPlan: "EMI", emiTenureMonths: 6, agreedFeePaise: 100000, collectedPaise: 20000, pendingPaise: 80000, collectionStatus: "part_paid", openTicket: true, dropOffReason: "", dropOffDate: "", learnerWaiting: false, reopened: false, learningRisk: "unavailable", ...overrides,
});

test("learner command uses active records and reports action without inventing learning data", () => {
  const onboarded = record({ ticketId: "ticket-2", learnerName: "Ready", onboardingStatus: "onboarded", trainerCentralStatus: "enrolled", openTicket: false, learningRisk: "on_track" });
  const dropped = record({ ticketId: "ticket-3", learnerName: "Dropped", lifecycle: "dropped_off", learnerWaiting: true, operationsOwnerEmail: "" });
  const summary = getLearnerOnboardingSummary([record({ learnerWaiting: true, operationsOwnerEmail: "" }), onboarded, dropped]);

  assert.equal(summary.activeLearners, 2);
  assert.equal(summary.onboardedLearners, 1);
  assert.equal(summary.learnersWaiting, 1);
  assert.equal(summary.learningSynced, 1);
  assert.equal(summary.unassignedLearners, 1);
  assert.equal(summary.actions[0]?.focus, "waiting");
});

test("learner command identifies access gaps only after a batch is assigned", () => {
  const noBatch = record({ batchId: "", batchName: "Unassigned", trainerCentralStatus: "not_enrolled" });
  const accessGap = record({ ticketId: "ticket-2", trainerCentralStatus: "invited" });
  assert.equal(matchesLearnerCommandFocus(noBatch, "access"), false);
  assert.equal(matchesLearnerCommandFocus(accessGap, "access"), true);
});
