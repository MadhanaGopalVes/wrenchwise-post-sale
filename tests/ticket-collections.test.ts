import assert from "node:assert/strict";
import test from "node:test";

import { buildCollectionSchedule, validateRevisedEmiPlan } from "../src/lib/ticket-collections.ts";
import type { Ticket } from "../src/lib/tickets.ts";

const ticket = { id: "WW-1", createdAt: "2026-04-01T00:00:00.000Z", agreedPricePaise: 65_000_00, initialPaymentPaise: 5_000_00, paymentPlan: { kind: "emi", monthlyInstallmentPaise: 10_000_00, tenureMonths: 6, startsOn: "2026-04-01" } } as Ticket;

test("EMI shortfalls carry into the next month and prepayments reduce it", () => {
  const shortfall = buildCollectionSchedule(ticket, { monthlyAmount: 10_000_00, tenure: 6, startsOn: "2026-04-01" }, [
    { amount: 10_000_00, paidOn: "2026-04-03", installmentKey: "emi-1", note: "" },
    { amount: 7_000_00, paidOn: "2026-05-03", installmentKey: "emi-2", note: "partial" },
  ]);
  assert.equal(shortfall.find((item) => item.key === "emi-3")?.amountPaise, 13_000_00);

  const prepaid = buildCollectionSchedule(ticket, { monthlyAmount: 10_000_00, tenure: 6, startsOn: "2026-04-01" }, [
    { amount: 10_000_00, paidOn: "2026-04-03", installmentKey: "emi-1", note: "" },
    { amount: 20_000_00, paidOn: "2026-05-03", installmentKey: "emi-2", note: "pre-closure" },
  ]);
  assert.equal(prepaid.find((item) => item.key === "emi-3")?.amountPaise, 0);
});

test("revised EMI plans must reconcile to the current remaining balance", () => {
  assert.doesNotThrow(() => validateRevisedEmiPlan({ monthlyAmountPaise: 10_000_00, tenureMonths: 3, startsOn: "2026-07-01", remainingPaise: 30_000_00 }));
  assert.throws(() => validateRevisedEmiPlan({ monthlyAmountPaise: 9_000_00, tenureMonths: 3, startsOn: "2026-07-01", remainingPaise: 30_000_00 }), /exactly equal/);
});
