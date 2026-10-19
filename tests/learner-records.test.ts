import assert from "node:assert/strict";
import test from "node:test";

import { collectionSummary, validateLearnerOutcome, validatePaymentLedgerEntry, validatePaymentPlan } from "../src/lib/learner-records.ts";

test("EMI plans require structured money, tenure, and valid dates", () => {
  assert.equal(validatePaymentPlan({ agreedTotalPaise: 70_000_00, monthlyInstallmentPaise: 10_000_00, tenureMonths: 7, startsOn: "2026-11-01", source: "sales_initial" }).tenureMonths, 7);
  assert.throws(() => validatePaymentPlan({ agreedTotalPaise: 1, monthlyInstallmentPaise: 0, tenureMonths: 1, source: "sales_initial" }), /greater than zero/);
  assert.throws(() => validatePaymentPlan({ agreedTotalPaise: 1, monthlyInstallmentPaise: 1, tenureMonths: 0, source: "sales_initial" }), /between 1 and 120/);
});

test("payments remain append-only values and expose collection pending", () => {
  assert.equal(validatePaymentLedgerEntry({ amountPaise: 5_000_00, paidOn: "2026-10-20", entryType: "payment" }).amountPaise, 5_000_00);
  assert.throws(() => validatePaymentLedgerEntry({ amountPaise: -1, paidOn: "2026-10-20", entryType: "payment" }), /whole number of paise/);
  assert.deepEqual(collectionSummary(70_000_00, [{ amountPaise: 5_000_00 }, { amountPaise: 10_000_00 }]), { collectedPaise: 15_000_00, pendingPaise: 55_000_00 });
});

test("drop-off records require an approved reason and date", () => {
  assert.equal(validateLearnerOutcome({ status: "active" }).status, "active");
  assert.equal(validateLearnerOutcome({ status: "dropped_off", dropOffReason: "payment_issue", dropOffDate: "2026-10-20" }).status, "dropped_off");
  assert.throws(() => validateLearnerOutcome({ status: "dropped_off", dropOffDate: "2026-10-20" }), /approved drop-off reason/);
});
