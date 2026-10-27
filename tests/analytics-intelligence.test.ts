import assert from "node:assert/strict";
import test from "node:test";

import { getAnalyticsInsights, matchesAnalyticsInsight } from "../src/lib/analytics-intelligence.ts";
import { collectionAttention, dropOffInsights, operationsQuality } from "../src/lib/analytics-boards.ts";
import { getCommandBriefing, matchesCommandFocus } from "../src/lib/analytics-command.ts";
import type { AnalyticsRecord } from "../src/lib/analytics.ts";

const record = (overrides: Partial<AnalyticsRecord> = {}): AnalyticsRecord => ({
  ticketId: "ticket-1", reference: "WW-1", studentId: "WW001", learnerName: "Learner", email: "learner@example.com", saleDate: "2026-10-01", programme: "AIML", programmeKey: "aiml", batchId: "", batchName: "Unassigned", salesAgentEmail: "sales@example.com", salesAgentName: "Sales", operationsOwnerEmail: "", operationsOwnerName: "Unassigned", ticketStatus: "new", lifecycle: "active", onboardingStatus: "not_started", trainerCentralStatus: "not_enrolled", paymentPlan: "EMI", emiTenureMonths: 6, agreedFeePaise: 100000, collectedPaise: 20000, pendingPaise: 80000, collectionStatus: "part_paid", openTicket: true, dropOffReason: "", dropOffDate: "", learnerWaiting: false, reopened: false, ...overrides,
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

test("analytics boards group collection risk, drop-offs, and recorded quality measures", () => {
  const active = record({ operationsOwnerName: "Anita", operationsOwnerEmail: "anita@example.com", learnerWaiting: true, firstResponseMinutes: 45 });
  const dropped = record({ ticketId: "ticket-3", lifecycle: "dropped_off", dropOffReason: "Fee affordability", pendingPaise: 0, operationsOwnerName: "Anita", operationsOwnerEmail: "anita@example.com", reopened: true });
  assert.deepEqual(collectionAttention([active, dropped], "programme").map((item) => item.learners), [1]);
  assert.equal(dropOffInsights([active, dropped])[0]?.reason, "Fee affordability");
  assert.deepEqual(operationsQuality([active, dropped])[0], { name: "Anita", learners: 2, onboarded: 0, lmsActive: 0, waiting: 1, reopened: 1, firstResponseMinutes: 45 });
});

test("command briefing keeps risks explainable and drills into their real learners", () => {
  const waiting = record({ learnerWaiting: true, operationsOwnerEmail: "ops@example.com", operationsOwnerName: "Anita" });
  const accessGap = record({ ticketId: "ticket-2", batchId: "batch-1", batchName: "October", onboardingStatus: "onboarded", trainerCentralStatus: "invited", operationsOwnerEmail: "ops@example.com", operationsOwnerName: "Anita" });
  const briefing = getCommandBriefing([waiting, accessGap], new Date("2026-10-08T00:00:00Z"));

  assert.equal(briefing.waiting, 1);
  assert.equal(briefing.lmsGaps, 1);
  assert.equal(briefing.collectionExposurePaise, 160000);
  assert.equal(briefing.priority.focus, "waiting");
  assert.equal(matchesCommandFocus(waiting, "waiting"), true);
  assert.equal(matchesCommandFocus(accessGap, "lms"), true);
});
