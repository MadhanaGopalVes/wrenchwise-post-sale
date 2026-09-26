import assert from "node:assert/strict";
import test from "node:test";

import { parseSale } from "../src/lib/tickets.ts";

test("sales intake stores rupee amounts as paise", () => {
  const sale = parseSale({
    studentName: "Asha Rao", email: "asha@example.com", phone: "9876543210", programKey: "aiml",
    agreedPrice: "25000", initialPayment: "5000", paymentCommitment: "₹5,000 monthly",
    batchTiming: "Weekday evening", prerequisiteConfirmation: "Confirmed",
  });
  assert.equal(sale.agreedPricePaise, 2_500_000);
  assert.equal(sale.initialPaymentPaise, 500_000);
  assert.equal(sale.programFeePaise, 15_000_000);
  assert.equal(sale.discountPaise, 12_500_000);
});

test("sales intake rejects incomplete trust-boundary input", () => {
  assert.throws(() => parseSale({ email: "valid@example.com", phone: "9876543210", programKey: "aiml", agreedPrice: "10000" }), /Student name is required/);
});
