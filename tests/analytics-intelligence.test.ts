import assert from "node:assert/strict";
import test from "node:test";

import { getAnalyticsInsights, matchesAnalyticsInsight } from "../src/lib/analytics-intelligence.ts";
import type { AnalyticsRecord } from "../src/lib/analytics.ts";

const record = (overrides: Partial<AnalyticsRecord> = {}): AnalyticsRecord => ({
  ticketId: "ticket-1", reference: "WW-1", studentId: "WW001", learnerName: "Learner", email: "learner@example.com", saleDate: "2026-10-01", programme: "AIML", programmeKey: "aiml", batchId: "", batchName: "Unassigned", salesAgentEmail: "sales@example.com", salesAgentName: "Sales", operationsOwnerEmail: "", operationsOwnerName: "Unassigned", ticketStatus: "new", lifecycle: "active", onboardingStatus: "not_started", trainerCentralStatus: "not_enrolled", paymentPlan: "EMI", emiTenureMonths: 6, agreedFeePaise: 100000, collectedPaise: 20000, pendingPaise: 80000, collectionStatus: "part_paid", openTicket: true, dropOffReason: "", dropOffDate: "", ...overrides,
});

test("analytics intelligence isolates each operational exception", () => {
  const assignedAndEnrolled = record({ ticketId: "ticket-2", operationsOwnerEmail: "ops@example.com", onboardingStatus: "onboarded", batchId: "batch-1", batchName: "October", trainerCentralStatus: "enrolled", openTicket: false, pendingPaise: 0, collectedPaise: 100000, collectionStatus: "completed" });
  const insights = getAnalyticsInsights([record(), assignedAndEnrolled]);

  assert.equal(insights.find((insight) => insight.id === "unassigned")?.count, 1);
  assert.equal(insights.find((insight) => insight.id === "onboarding")?.count, 1);
  assert.equal(insights.find((insight) => insight.id === "lms")?.count, 0);
  assert.equal(insights.find((insight) => insight.id === "collections")?.count, 1);
  assert.equal(matchesAnalyticsInsight(assignedAndEnrolled, "collections"), false);
});
