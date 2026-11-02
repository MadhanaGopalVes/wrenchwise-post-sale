import assert from "node:assert/strict";
import test from "node:test";

import { deriveOnboardingStatus, initialPaymentLedgerDetails, parseSale } from "../src/lib/tickets.ts";

test("sales intake stores rupee amounts as paise", () => {
  const sale = parseSale({
    studentName: "Asha Rao", email: "asha@example.com", phone: "9876543210", programKey: "aiml",
    agreedPrice: "25000", initialPayment: "5000", paymentPlanType: "full_payment",
    batchTiming: "Weekday evening", prerequisiteConfirmation: "Confirmed",
  });
  assert.equal(sale.agreedPricePaise, 2_500_000);
  assert.equal(sale.initialPaymentPaise, 500_000);
  assert.equal(sale.programFeePaise, 15_000_000);
  assert.equal(sale.discountPaise, 12_500_000);
});

test("initial payment ledger records use the permitted payment entry type", () => {
  assert.deepEqual(initialPaymentLedgerDetails(), {
    paymentMethod: "Sales intake",
    entryType: "payment",
    note: "Initial amount recorded at sale.",
  });
});

test("sales intake accepts the approved AIML and Generative AI bundle as one learner entitlement", () => {
  const sale = parseSale({ studentName: "Bundle Learner", email: "bundle@example.com", phone: "9876543210", programKey: "aiml-genai-agentic-bundle", agreedPrice: "180000", initialPayment: "10000", paymentPlanType: "full_payment", batchTiming: "Weekend", prerequisiteConfirmation: "Confirmed" });
  assert.equal(sale.programKey, "aiml-genai-agentic-bundle");
  assert.equal(sale.program, "AIML + Generative AI & Agentic AI Bundle");
});

test("sales intake calculates EMI from the agreement, initial payment, and tenure", () => {
  const sale = parseSale({ studentName: "Asha Rao", email: "asha@example.com", phone: "9876543210", programKey: "aiml", agreedPrice: "25000", initialPayment: "5000", paymentPlanType: "emi", emiTenure: "3", emiStartsOn: "2026-04-01", batchTiming: "Weekday evening", prerequisiteConfirmation: "Confirmed" });
  assert.equal(sale.paymentPlan.kind, "emi");
  assert.equal(sale.paymentPlan.monthlyInstallmentPaise, 666_666);
});

test("sales intake rejects incomplete trust-boundary input", () => {
  assert.throws(() => parseSale({ email: "valid@example.com", phone: "9876543210", programKey: "aiml", agreedPrice: "10000", paymentPlanType: "full_payment" }), /Student name is required/);
});

test("onboarding details derive the requested ticket statuses", () => {
  assert.equal(deriveOnboardingStatus({ callCompleted: false, batchAssignment: "", futureBatch: false, clarityRequired: false }), "new");
  assert.equal(deriveOnboardingStatus({ callCompleted: true, batchAssignment: "Batch 12", futureBatch: false, clarityRequired: false }), "onboarded");
  assert.equal(deriveOnboardingStatus({ callCompleted: true, batchAssignment: "", futureBatch: true, clarityRequired: false }), "future_onboarding");
  assert.equal(deriveOnboardingStatus({ callCompleted: true, batchAssignment: "", futureBatch: false, clarityRequired: true }), "pending_clarity");
});
