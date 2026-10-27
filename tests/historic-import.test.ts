import assert from "node:assert/strict";
import test from "node:test";

import ExcelJS from "exceljs";

import { collectionHeaders, learnerHeaders, parseHistoricWorkbook, resolveHistoricSalesOwner } from "../src/lib/historic-import.ts";
import { normalizeHistoricReviewDraft } from "../src/lib/historic-review.ts";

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
