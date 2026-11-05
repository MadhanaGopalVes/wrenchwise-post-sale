import assert from "node:assert/strict";
import test from "node:test";

import { getExecutiveBriefing } from "../src/lib/executive-briefing.ts";
import type { AnalyticsRecord } from "../src/lib/analytics.ts";
import type { CollectionCommandData } from "../src/lib/collections-command.ts";

const record = (overrides: Partial<AnalyticsRecord> = {}): AnalyticsRecord => ({
  ticketId: "A", reference: "WW-A", studentId: "WW-A", learnerName: "Anjali", email: "anjali@example.com", saleDate: "2026-10-01", programme: "AIML", programmeKey: "aiml", batchId: "batch-a", batchName: "Batch A", salesAgentEmail: "sales@example.com", salesAgentName: "Sales", operationsOwnerEmail: "ops@example.com", operationsOwnerName: "Operations", ticketStatus: "new", lifecycle: "active", onboardingStatus: "not_started", trainerCentralStatus: "not_enrolled", paymentPlan: "EMI", emiTenureMonths: 6, agreedFeePaise: 60_000_00, collectedPaise: 10_000_00, pendingPaise: 50_000_00, collectionStatus: "part_paid", openTicket: true, dropOffReason: "", dropOffDate: "", learnerWaiting: false, reopened: false, ...overrides,
});

const collections: CollectionCommandData = {
  installments: [
    { ticketId: "A", reference: "WW-A", studentId: "WW-A", learnerName: "Anjali", programme: "AIML", batchName: "Batch A", ownerEmail: "ops@example.com", ownerName: "Operations", installmentKey: "emi-1", dueOn: "2026-09-05", agreedPaise: 10_000_00, receivedPaise: 6_000_00 },
    { ticketId: "A", reference: "WW-A", studentId: "WW-A", learnerName: "Anjali", programme: "AIML", batchName: "Batch A", ownerEmail: "ops@example.com", ownerName: "Operations", installmentKey: "emi-2", dueOn: "2026-10-05", agreedPaise: 10_000_00, receivedPaise: 7_000_00 },
  ],
  receipts: [{ ticketId: "A", installmentKey: "emi-2", paidOn: "2026-10-05", amountPaise: 7_000_00 }],
  exceptions: [],
};

test("executive briefing separates contractual due from cash and gives only explainable actions", () => {
  const ownerGap = record({ ticketId: "B", learnerName: "Bala", operationsOwnerEmail: "", operationsOwnerName: "Unassigned", batchId: "", batchName: "Unassigned" });
  const enrolled = record({ ticketId: "C", learnerName: "Chitra", onboardingStatus: "onboarded", trainerCentralStatus: "enrolled", openTicket: false });
  const briefing = getExecutiveBriefing([record(), ownerGap, enrolled], collections, "2026-10");

  assert.equal(briefing.targetPaise, 10_000_00);
  assert.equal(briefing.actualPaise, 7_000_00);
  assert.equal(briefing.shortfallPaise, 3_000_00);
  assert.equal(briefing.overdueLearners, 1);
  assert.equal(briefing.ownerGaps, 1);
  assert.equal(briefing.learningAccessRate, 50);
  assert.equal(briefing.exceptions.find((item) => item.id === "overdue")?.amountPaise, 4_000_00);
  assert.equal(briefing.rows.find((item) => item.ticketId === "A")?.status, "EMI overdue");
  assert.equal(briefing.rows.find((item) => item.ticketId === "B")?.nextAction, "Assign Operations owner");
});
