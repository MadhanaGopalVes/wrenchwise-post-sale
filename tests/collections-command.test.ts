import assert from "node:assert/strict";
import test from "node:test";

import { collectionMonthSummary, type CollectionCommandData } from "../src/lib/collections-command.ts";

const data: CollectionCommandData = {
  installments: [
    { ticketId: "A", reference: "WW-A", studentId: "A-1", learnerName: "Anjali", programme: "AIML", batchName: "Batch A", ownerEmail: "ops@example.com", ownerName: "Operations", installmentKey: "emi-1", dueOn: "2026-09-05", agreedPaise: 10_000_00, receivedPaise: 6_000_00 },
    { ticketId: "A", reference: "WW-A", studentId: "A-1", learnerName: "Anjali", programme: "AIML", batchName: "Batch A", ownerEmail: "ops@example.com", ownerName: "Operations", installmentKey: "emi-2", dueOn: "2026-10-05", agreedPaise: 10_000_00, receivedPaise: 7_000_00 },
    { ticketId: "B", reference: "WW-B", studentId: "B-1", learnerName: "Bala", programme: "AIML", batchName: "Batch B", ownerEmail: "ops@example.com", ownerName: "Operations", installmentKey: "emi-1", dueOn: "2026-10-10", agreedPaise: 8_000_00, receivedPaise: 8_000_00 },
    { ticketId: "C", reference: "WW-C", studentId: "C-1", learnerName: "Chitra", programme: "GenAI", batchName: "Batch B", ownerEmail: "ops@example.com", ownerName: "Operations", installmentKey: "emi-1", dueOn: "2026-11-10", agreedPaise: 9_000_00, receivedPaise: 0 },
  ],
  receipts: [
    { ticketId: "A", installmentKey: "emi-1", paidOn: "2026-10-03", amountPaise: 2_000_00 },
    { ticketId: "A", installmentKey: "emi-2", paidOn: "2026-10-06", amountPaise: 7_000_00 },
    { ticketId: "B", installmentKey: "emi-1", paidOn: "2026-10-10", amountPaise: 8_000_00 },
    { ticketId: "C", installmentKey: "emi-1", paidOn: "2026-10-12", amountPaise: 1_000_00 },
    { ticketId: "D", installmentKey: "initial", paidOn: "2026-10-02", amountPaise: 5_000_00 },
  ],
  exceptions: [{ ticketId: "X", learnerName: "Legacy learner", reason: "EMI start date is missing." }],
};

test("monthly collection target comes only from contractual EMIs due that month", () => {
  const result = collectionMonthSummary(data, "2026-10");
  assert.equal(result.targetLearners, 2);
  assert.equal(result.emiTargetPaise, 18_000_00);
  assert.equal(result.currentMonthPendingPaise, 3_000_00);
  assert.equal(result.currentMonthMatchedPaise, 15_000_00);
});

test("late and early EMI cash are visible without changing the current month's pending target", () => {
  const result = collectionMonthSummary(data, "2026-10");
  assert.equal(result.emiReceivedPaise, 18_000_00);
  assert.equal(result.lateRecoveryPaise, 2_000_00);
  assert.equal(result.earlyEmiPaise, 1_000_00);
  assert.equal(result.earlierOverduePaise, 4_000_00);
  assert.equal(result.currentMonthPendingPaise, 3_000_00);
});

test("initial payment is reported as admission cash, never as a collection target", () => {
  const result = collectionMonthSummary(data, "2026-10");
  assert.equal(result.initialPaymentsReceivedPaise, 5_000_00);
  assert.equal(result.emiTargetPaise, 18_000_00);
  assert.equal(result.exceptions.length, 1);
});
