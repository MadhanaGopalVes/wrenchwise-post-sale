import assert from "node:assert/strict";
import test from "node:test";

import ExcelJS from "exceljs";

import { collectionHeaders, learnerHeaders, parseHistoricWorkbook, resolveHistoricSalesOwner } from "../src/lib/historic-import.ts";
import { duplicateHistoricRestorationIds, hasSameHistoricEmiPlan, historicPaymentLinks, historicReviewDraftValidationError, historicTicketReleaseError, matchesHistoricPaymentLink, normalizeHistoricReviewDraft } from "../src/lib/historic-review.ts";

async function workbookBuffer() {
  const workbook = new ExcelJS.Workbook();
  const learners = workbook.addWorksheet("Learners");
  learners.getRow(3).values = [...learnerHeaders];
  learners.getRow(4).values = ["WW-2026-001", "Aarav Nair", "aarav@example.test", "Artificial Intelligence & Machine Learning", "AIML OCT", "sales@example.test", "ops@example.test", "02-Sep-2026", 85000, "EMI", 25000, 10000, 6, "Oct 2026", "", "", "Onboarded", "05-Sep-2026", "Granted", "Active", "", "", "Imported record"];
  const collections = workbook.addWorksheet("Collections");
  collections.getRow(3).values = [...collectionHeaders];
  collections.getRow(4).values = ["WW-2026-001", "Oct 2026", "05-Oct-2026", 10000, "Paid", "REF-001", "EMI collected"];
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

test("historic Excel import uses Student ID, date-only fields, and monthly collections", async () => {
  const parsed = await parseHistoricWorkbook(await workbookBuffer());
  assert.equal(parsed.issues.length, 0);
  assert.equal(parsed.learners[0].studentId, "WW-2026-001");
  assert.equal(parsed.learners[0].saleDate, "2026-09-02");
  assert.equal(parsed.learners[0].emiStartsOn, "2026-10-01");
  assert.equal(parsed.collections[0].studentId, "WW-2026-001");
  assert.equal(parsed.collections[0].paidOn, "2026-10-05");
  assert.equal(parsed.collections[0].amountPaise, 1_000_000);
});

test("historic former Sales ownership is retained while current work routes to the Sales Manager", () => {
  const users = [{ email: "manager@wrench-wise.com", fullName: "Sales Manager", role: "sales_manager" as const, active: true }];
  const formerStaff = [{ id: "FORMER-1", fullName: "Former Sales", email: "former@example.com", role: "sales" as const, departedAt: "2026-01-01", createdAt: "2026-01-01T00:00:00.000Z" }];
  const resolved = resolveHistoricSalesOwner("former@example.com", users, formerStaff);
  assert.ok(!("error" in resolved));
  if ("error" in resolved) return;
  assert.equal(resolved.currentSalesOwnerEmail, "manager@wrench-wise.com");
  assert.equal(resolved.historicSalesOwner?.fullName, "Former Sales");
  assert.equal(resolved.historicSalesOwner?.role, "former_sales");
});

test("historic release can use the active Operations Manager as a technical recovery owner after Sales access is removed", () => {
  const users = [{ email: "ops-manager@wrench-wise.com", fullName: "Operations Manager", role: "ops_manager" as const, active: true }];
  const formerStaff = [{ id: "FORMER-1", fullName: "Former Sales", email: "former@example.com", role: "sales" as const, createdAt: "2026-01-01T00:00:00.000Z" }];
  const resolved = resolveHistoricSalesOwner("former@example.com", users, formerStaff, "ops-manager@wrench-wise.com");
  assert.ok(!("error" in resolved));
  if ("error" in resolved) return;
  assert.equal(resolved.currentSalesOwnerEmail, "ops-manager@wrench-wise.com");
  assert.equal(resolved.historicSalesOwner?.email, "former@example.com");
});

test("historic review separates the initial sale payment and normalizes Indian date values", () => {
  const draft = normalizeHistoricReviewDraft({
    saleDate: "02-09-2026", emiStartsOn: "01-Oct-2026",
    payments: [
      { label: "Initial payment", dueAmount: "", receivedAmount: "5000", status: "paid", paidOn: "02-09-2026", paymentReference: "INIT-1", note: "" },
      { label: "Installment", dueAmount: "", receivedAmount: "10000", status: "paid", paidOn: "05-10-2026", paymentReference: "EMI-1", note: "" },
    ],
  });
  assert.equal(draft.saleDate, "2026-09-02");
  assert.equal(draft.emiStartsOn, "2026-10-01");
  assert.equal(draft.initialPayment.receivedAmount, "5000");
  assert.equal(draft.initialPayment.paidOn, "2026-09-02");
  assert.equal(draft.payments.length, 1);
  assert.equal(draft.payments[0].collectionMonth, "2026-10-01");
});

test("bulk historic validation keeps incomplete records in Draft", () => {
  assert.match(historicReviewDraftValidationError(normalizeHistoricReviewDraft({ learnerName: "Aarav" })) ?? "", /Complete the learner profile/);
});

test("historic baseline release does not hold a learner for secondary delivery details", () => {
  const draft = normalizeHistoricReviewDraft({ learnerName: "Aarav", email: "aarav@example.test", programme: "Artificial Intelligence & Machine Learning", batchName: "Legacy AIML", agreedFee: "60000", paymentPlan: "EMI", monthlyEmi: "10000" });
  assert.equal(historicTicketReleaseError(draft), undefined);
  assert.match(historicReviewDraftValidationError(draft) ?? "", /Complete the learner profile|EMI amount, tenure, and first EMI month/);
});

test("historic baseline release explains a missing core fact", () => {
  const draft = normalizeHistoricReviewDraft({ learnerName: "Aarav", email: "aarav@example.test", programme: "Artificial Intelligence & Machine Learning", agreedFee: "60000", paymentPlan: "EMI", monthlyEmi: "10000" });
  assert.match(historicTicketReleaseError(draft) ?? "", /historic batch/);
});

test("future onboarding and dropped-off learners bypass only inapplicable historic facts", () => {
  const core = { learnerName: "Aarav", email: "aarav@example.test", programme: "Artificial Intelligence & Machine Learning", agreedFee: "60000", paymentPlan: "EMI" as const };
  assert.equal(historicTicketReleaseError(normalizeHistoricReviewDraft({ ...core, lifecycle: "Future onboarding", onboardingStatus: "Onboarded", onboardingCompletedDate: "2026-10-01" })), undefined);
  assert.equal(historicTicketReleaseError(normalizeHistoricReviewDraft({ ...core, lifecycle: "Dropped off", dropOffReason: "personal_reason", dropOffDate: "2026-10-02" })), undefined);
  assert.match(historicTicketReleaseError(normalizeHistoricReviewDraft({ ...core, lifecycle: "Future onboarding", onboardingStatus: "Onboarded", onboardingCompletedDate: "2026-10-01", payments: [{ label: "EMI", dueAmount: "", receivedAmount: "10000", status: "paid", paidOn: "2026-10-05", paymentReference: "", note: "" }] })) ?? "", /Historic EMI collections need/);
});

test("dropped-off historic learners retain recorded EMI payments", () => {
  const draft = normalizeHistoricReviewDraft({ learnerName: "Aarav", email: "aarav@example.test", programme: "Artificial Intelligence & Machine Learning", agreedFee: "60000", paymentPlan: "EMI", monthlyEmi: "10000", emiTenureMonths: "6", emiStartsOn: "2026-06-01", lifecycle: "Dropped off", dropOffReason: "personal_reason", dropOffDate: "2026-08-01", payments: [{ label: "EMI installment", dueAmount: "", receivedAmount: "10000", status: "paid", paidOn: "2026-06-05", collectionMonth: "2026-06-01", paymentReference: "REC-1", note: "Historic receipt" }] });
  assert.equal(historicTicketReleaseError(draft), undefined);
});

test("dropped-off historic learners do not need a batch to become ready for release", () => {
  const draft = normalizeHistoricReviewDraft({ studentId: "WW-2026-DROP", learnerName: "Aarav", email: "aarav@example.test", programme: "Artificial Intelligence & Machine Learning", saleDate: "2026-06-01", agreedFee: "60000", originalSalesEmail: "sales@example.test", lifecycle: "Dropped off", dropOffReason: "personal_reason", dropOffDate: "2026-08-01" });
  assert.equal(historicReviewDraftValidationError(draft), undefined);
});

test("Pay after placement requires only the current ₹1,000 initial payment and no historic EMI rows", () => {
  const base = {
    studentId: "WW-2026-PAP", learnerName: "PAP Learner", email: "pap@example.test", programme: "Artificial Intelligence & Machine Learning", batchName: "AIML OCT", saleDate: "2026-09-02", agreedFee: "85000", originalSalesEmail: "sales@example.test", paymentPlan: "Pay after placement" as const,
    initialPayment: { label: "Initial payment", dueAmount: "", receivedAmount: "1000", status: "paid" as const, paidOn: "2026-09-02", paymentReference: "PAP-1", note: "" },
  };
  assert.equal(historicReviewDraftValidationError(normalizeHistoricReviewDraft(base)), undefined);
  assert.match(historicReviewDraftValidationError(normalizeHistoricReviewDraft({ ...base, initialPayment: { ...base.initialPayment, receivedAmount: "500" } })) ?? "", /₹1,000/);
  assert.match(historicReviewDraftValidationError(normalizeHistoricReviewDraft({ ...base, payments: [{ label: "EMI installment", dueAmount: "", receivedAmount: "1000", status: "paid", paidOn: "2026-10-05", paymentReference: "", note: "" }] })) ?? "", /retain only the initial payment/);
});

test("historic review retains validation issues for the correction list", () => {
  const draft = normalizeHistoricReviewDraft({ validationIssues: ["Select an existing batch that belongs to the selected programme or bundle."] });
  assert.deepEqual(draft.validationIssues, ["Select an existing batch that belongs to the selected programme or bundle."]);
});

test("historic review links each recorded EMI to its exact monthly installment", () => {
  const draft = normalizeHistoricReviewDraft({ paymentPlan: "EMI", emiStartsOn: "2026-06-01", payments: [
    { label: "Installment", dueAmount: "", receivedAmount: "10000", status: "paid", paidOn: "05-06-2026", collectionMonth: "2026-06-01", paymentReference: "EMI-1", note: "" },
    { label: "Installment", dueAmount: "", receivedAmount: "10000", status: "paid", paidOn: "05-07-2026", collectionMonth: "2026-07-01", paymentReference: "EMI-2", note: "" },
    { label: "Installment", dueAmount: "", receivedAmount: "9000", status: "paid", paidOn: "05-08-2026", collectionMonth: "2026-08-01", paymentReference: "EMI-3", note: "" },
  ] });
  assert.deepEqual(historicPaymentLinks(draft, 100_000, 6).map((item) => item.installmentKey), ["emi-1", "emi-2", "emi-3"]);
});

test("historic repair reuses a matching old payment even when its payment ID was not captured", () => {
  const [payment] = historicPaymentLinks(normalizeHistoricReviewDraft({ paymentPlan: "EMI", emiStartsOn: "2026-06-01", payments: [{ label: "Installment", dueAmount: "", receivedAmount: "10000", status: "paid", paidOn: "05-06-2026", collectionMonth: "2026-06-01", paymentReference: "RZP-100", note: "" }] }), 0, 6);
  assert.equal(matchesHistoricPaymentLink({ id: "LED-OLD", amount_paise: 1_000_000, paid_on: new Date("2026-06-05T00:00:00.000Z"), payment_reference: null, installment_key: null }, payment), true);
  assert.equal(matchesHistoricPaymentLink({ id: "LED-WRONG", amount_paise: 1_000_000, paid_on: "2026-06-05", payment_reference: "RZP-OTHER", installment_key: null }, payment), false);
});

test("historic repair reverses only duplicate system-restored ledger rows and leaves the original payment intact", () => {
  const [payment] = historicPaymentLinks(normalizeHistoricReviewDraft({ paymentPlan: "EMI", emiStartsOn: "2026-06-01", initialPayment: { label: "Initial payment", dueAmount: "", receivedAmount: "1000", status: "paid", paidOn: "05-06-2026", collectionMonth: "2026-06-01", paymentReference: "", note: "" } }), 100_000, 6);
  const rows = [
    { id: "LED-ORIGINAL", amount_paise: 100_000, paid_on: new Date("2026-06-05T00:00:00.000Z"), payment_reference: null, installment_key: null, entry_type: "historic_import", note: "Initial payment" },
    { id: "LED-DUPLICATE-1", amount_paise: 100_000, paid_on: new Date("2026-06-05T00:00:00.000Z"), payment_reference: null, installment_key: "initial", entry_type: "historic_import", note: "Initial payment from historic review." },
    { id: "LED-DUPLICATE-2", amount_paise: 100_000, paid_on: new Date("2026-06-05T00:00:00.000Z"), payment_reference: null, installment_key: "initial", entry_type: "historic_import", note: "Initial payment from historic review." },
  ];
  assert.deepEqual(duplicateHistoricRestorationIds(rows, payment, "LED-ORIGINAL"), ["LED-DUPLICATE-1", "LED-DUPLICATE-2"]);
});

test("historic repair does not create another payment-plan version when the active plan already matches", () => {
  assert.equal(hasSameHistoricEmiPlan({ agreed_total_paise: 6_000_000, scheduled_total_paise: 5_900_000, monthly_installment_paise: 1_000_000, tenure_months: 6, starts_on: new Date("2026-06-05T00:00:00.000Z") }, { agreedTotalPaise: 6_000_000, scheduledTotalPaise: 5_900_000, monthlyEmiPaise: 1_000_000, tenureMonths: 6, startsOn: "2026-06-05" }), true);
});
