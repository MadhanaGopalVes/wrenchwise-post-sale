import assert from "node:assert/strict";
import test from "node:test";

import { activeEmiInstallmentKey, buildCollectionSchedule, calculateEmiCollectionPosition, dateOnly, includeTicketInitialPayment, validateRevisedEmiPlan } from "../src/lib/ticket-collections.ts";
import type { Ticket } from "../src/lib/tickets.ts";

const ticket = { id: "WW-1", createdAt: "2026-04-01T00:00:00.000Z", agreedPricePaise: 65_000_00, initialPaymentPaise: 5_000_00, paymentPlan: { kind: "emi", monthlyInstallmentPaise: 10_000_00, tenureMonths: 6, startsOn: "2026-04-01" } } as Ticket;

test("Collections preserves Neon DATE values instead of rendering invalid dates", () => {
  assert.equal(dateOnly(new Date("2026-06-05T00:00:00.000Z")), "2026-06-05");
});

test("a confirmed sales initial payment appears once when legacy ledger history is incomplete", () => {
  const effectiveLedger = includeTicketInitialPayment(ticket, [{ amount: 10_000_00, paidOn: "2026-04-05", installmentKey: "emi-1", note: "EMI receipt" }]);
  const schedule = buildCollectionSchedule(ticket, { monthlyAmount: 10_000_00, tenure: 6, startsOn: "2026-04-01", scheduledTotal: 60_000_00 }, effectiveLedger);
  assert.equal(schedule.find((item) => item.key === "initial")?.receivedPaise, 5_000_00);
  assert.equal(effectiveLedger.filter((entry) => entry.installmentKey === "initial").length, 1);

  const existingInitial = includeTicketInitialPayment(ticket, [{ amount: 5_000_00, paidOn: "2026-04-01", installmentKey: "initial", note: "Recorded at sales" }]);
  assert.equal(existingInitial.length, 1);
});

test("EMI payments stay against their agreed month without changing later EMIs", () => {
  const shortfall = buildCollectionSchedule(ticket, { monthlyAmount: 10_000_00, tenure: 6, startsOn: "2026-04-01", scheduledTotal: 60_000_00 }, [
    { amount: 10_000_00, paidOn: "2026-04-03", installmentKey: "emi-1", note: "" },
    { amount: 7_000_00, paidOn: "2026-05-03", installmentKey: "emi-2", note: "partial" },
  ]);
  assert.equal(shortfall.find((item) => item.key === "emi-2")?.variancePaise, -3_000_00);
  assert.equal(shortfall.find((item) => item.key === "emi-3")?.amountPaise, 10_000_00);

  const prepaid = buildCollectionSchedule(ticket, { monthlyAmount: 10_000_00, tenure: 6, startsOn: "2026-04-01", scheduledTotal: 60_000_00 }, [
    { amount: 10_000_00, paidOn: "2026-04-03", installmentKey: "emi-1", note: "" },
    { amount: 20_000_00, paidOn: "2026-05-03", installmentKey: "emi-2", note: "pre-closure" },
  ]);
  assert.equal(prepaid.find((item) => item.key === "emi-2")?.variancePaise, 10_000_00);
  assert.equal(prepaid.find((item) => item.key === "emi-3")?.amountPaise, 10_000_00);
});

test("collection totals compare fixed agreed EMIs with actual receipts without revising the schedule", () => {
  const schedule = buildCollectionSchedule(ticket, { monthlyAmount: 10_000_00, tenure: 6, startsOn: "2026-04-01", scheduledTotal: 60_000_00 }, [
    { amount: 9_000_00, paidOn: "2026-04-03", installmentKey: "emi-1", note: "partial" },
    { amount: 11_000_00, paidOn: "2026-05-03", installmentKey: "emi-2", note: "extra" },
  ]);
  const position = calculateEmiCollectionPosition(schedule);
  assert.equal(schedule.find((item) => item.key === "emi-1")?.amountPaise, 10_000_00);
  assert.equal(schedule.find((item) => item.key === "emi-2")?.amountPaise, 10_000_00);
  assert.equal(position.emiAgreedTotalPaise, 60_000_00);
  assert.equal(position.emiCollectedPaise, 20_000_00);
  assert.equal(position.emiBalancePaise, 40_000_00);
});

test("new collection activity uses the current contractual EMI rather than an old shortfall", () => {
  const schedule = buildCollectionSchedule(ticket, { monthlyAmount: 10_000_00, tenure: 6, startsOn: "2026-04-01", scheduledTotal: 60_000_00 }, []);
  assert.equal(activeEmiInstallmentKey(schedule), "emi-6");
});

test("custom-tenure EMI plans calculate the final agreed installment from the plan balance", () => {
  assert.doesNotThrow(() => validateRevisedEmiPlan({ monthlyAmountPaise: 10_000_00, tenureMonths: 3, startsOn: "2026-07-01", remainingPaise: 30_000_00 }));
  assert.doesNotThrow(() => validateRevisedEmiPlan({ monthlyAmountPaise: 8_571_43, tenureMonths: 7, startsOn: "2026-07-01", remainingPaise: 60_000_00 }));
  assert.throws(() => validateRevisedEmiPlan({ monthlyAmountPaise: 15_000_00, tenureMonths: 3, startsOn: "2026-07-01", remainingPaise: 30_000_00 }), /too high/);
});

test("the final EMI absorbs paise rounding for custom month counts", () => {
  const schedule = buildCollectionSchedule(ticket, { monthlyAmount: 8_571_43, tenure: 7, startsOn: "2026-04-01", scheduledTotal: 60_000_00 }, []);
  assert.equal(schedule.at(-1)?.baseAmountPaise, 8_571_42);
  assert.equal(schedule.filter((item) => item.key.startsWith("emi-")).reduce((sum, item) => sum + item.baseAmountPaise, 0), 60_000_00);
});

test("PAP learners defer schedules while dropped-off learners retain historic EMI records", () => {
  const pap = { ...ticket, paymentPlan: { kind: "pay_after_placement" as const } } as Ticket;
  assert.deepEqual(buildCollectionSchedule(pap, undefined, [] ).map((item) => item.key), ["initial"]);
  const droppedOff = { ...ticket, status: "dropped_off" as const } as Ticket;
  assert.deepEqual(buildCollectionSchedule(droppedOff, { monthlyAmount: 10_000_00, tenure: 6, startsOn: "2026-04-01", scheduledTotal: 60_000_00 }, [{ amount: 10_000_00, paidOn: "2026-04-03", installmentKey: "emi-1", note: "Historic EMI" }]).map((item) => item.key), ["initial", "emi-1", "emi-2", "emi-3", "emi-4", "emi-5", "emi-6"]);
});
