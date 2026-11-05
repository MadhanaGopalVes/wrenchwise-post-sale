import assert from "node:assert/strict";
import test from "node:test";

import { getOperationsReport } from "../src/lib/operations-reporting.ts";

test("operations reporting keeps contractual targets separate from recorded collections", () => {
  const records = [{ ticketId: "ticket-1", learnerName: "Asha", programme: "AI/ML", operationsOwnerEmail: "", operationsOwnerName: "Unassigned", lifecycle: "active", openTicket: true, onboardingStatus: "onboarded", batchId: "batch-1", trainerCentralStatus: "enrolled" }] as never[];
  const collections = { installments: [{ ticketId: "ticket-1", installmentKey: "emi-1", dueOn: "2026-11-01", agreedPaise: 10_000_00, receivedPaise: 7_000_00 }], receipts: [{ ticketId: "ticket-1", installmentKey: "emi-1", paidOn: "2026-11-12", amountPaise: 7_000_00 }], exceptions: [] } as never;
  const report = getOperationsReport(records, collections, "2026-11");
  assert.equal(report.targetPaise, 10_000_00);
  assert.equal(report.actualPaise, 7_000_00);
  assert.equal(report.shortfallPaise, 3_000_00);
  assert.equal(report.trend.at(-1)?.targetPaise, 10_000_00);
  assert.equal(report.trend.at(-1)?.actualPaise, 7_000_00);
});
