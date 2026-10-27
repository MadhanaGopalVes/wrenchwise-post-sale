import { randomBytes } from "node:crypto";

import ExcelJS from "exceljs";
import { listBatches } from "./batches.ts";
import { database } from "./database.ts";
import { importHistoricData, type HistoricCollection, type HistoricImport, type HistoricLearner } from "./historic-import.ts";
import { getProgram, resolveProgramKey } from "./programs.ts";
import { getTicket, saveTicket } from "./tickets.ts";

export type ReviewPayment = { label: string; dueAmount: string; receivedAmount: string; status: "pending" | "paid" | "part_paid"; paidOn: string; paymentReference: string; note: string };
export type ReviewDraft = { studentId: string; learnerName: string; email: string; programme: string; batchName: string; saleDate: string; agreedFee: string; paymentPlan: "EMI" | "Full payment"; monthlyEmi: string; emiTenureMonths: string; emiStartsOn: string; originalSalesEmail: string; operationsOwnerEmail: string; notes: string; payments: ReviewPayment[] };
export type ReviewRecord = { id: string; sourceFilename: string; sourceRow: number; state: "draft" | "needs_clarification" | "ready" | "created" | "discarded"; draft: ReviewDraft; createdAt: string; updatedAt: string; finalTicketId?: string };

const blankPayment = (): ReviewPayment => ({ label: "Initial payment", dueAmount: "", receivedAmount: "", status: "pending", paidOn: "", paymentReference: "", note: "" });
export function blankHistoricReviewDraft(): ReviewDraft {
  return { studentId: "", learnerName: "", email: "", programme: "", batchName: "", saleDate: "", agreedFee: "", paymentPlan: "Full payment", monthlyEmi: "", emiTenureMonths: "", emiStartsOn: "", originalSalesEmail: "", operationsOwnerEmail: "", notes: "", payments: [blankPayment()] };
}
const text = (value: ExcelJS.CellValue | undefined) => value === null || value === undefined ? "" : value instanceof Date ? value.toISOString().slice(0, 10) : typeof value === "object" && "text" in value ? String(value.text ?? "") : String(value).trim();
const field = (row: ExcelJS.Row, headers: Map<string, number>, name: string) => text(row.getCell(headers.get(name.toLowerCase()) ?? 0).value);
const decode = (row: { id: unknown; source_filename: unknown; source_row: unknown; state: unknown; draft: unknown; created_at: unknown; updated_at: unknown; final_ticket_id: unknown }): ReviewRecord => ({ id: String(row.id), sourceFilename: String(row.source_filename), sourceRow: Number(row.source_row), state: row.state as ReviewRecord["state"], draft: (typeof row.draft === "string" ? JSON.parse(row.draft) : row.draft) as ReviewDraft, createdAt: String(row.created_at), updatedAt: String(row.updated_at), finalTicketId: row.final_ticket_id ? String(row.final_ticket_id) : undefined });

export async function listHistoricReviewRecords() {
  const sql = database(); if (!sql) return [] as ReviewRecord[];
  try { return (await sql`SELECT id, source_filename, source_row, state, draft, created_at, updated_at, final_ticket_id FROM historic_review_records WHERE state <> 'discarded' ORDER BY updated_at DESC`).map((row) => decode(row as Parameters<typeof decode>[0])); }
  catch (error) { if (typeof error === "object" && error !== null && "code" in error && String(error.code) === "42P01") return []; throw error; }
}

export async function stageHistoricWorkbook(buffer: Buffer, sourceFilename: string, actor: string) {
  const sql = database(); if (!sql) throw new Error("Historic review requires the Neon database connection.");
  const workbook = new ExcelJS.Workbook(); await workbook.xlsx.load(buffer as never);
  const sheet = workbook.getWorksheet("Learners"); if (!sheet) throw new Error("The workbook needs a Learners worksheet.");
  const headers = new Map<string, number>(); sheet.getRow(3).eachCell((cell, column) => headers.set(text(cell.value).toLowerCase(), column));
  if (!headers.has("student id") && !headers.has("learner name")) throw new Error("Use the approved historic Learners sheet.");
  let count = 0;
  for (let sourceRow = 4; sourceRow <= sheet.rowCount; sourceRow += 1) {
    const row = sheet.getRow(sourceRow); const values = Array.isArray(row.values) ? row.values : []; if (!values.some((cell) => text(cell as ExcelJS.CellValue).trim())) continue;
    const initial = field(row, headers, "Initial amount paid (INR)");
    const draft: ReviewDraft = { studentId: field(row, headers, "Student ID"), learnerName: field(row, headers, "Learner name"), email: field(row, headers, "Company email").toLowerCase(), programme: field(row, headers, "Programme"), batchName: field(row, headers, "Batch name"), saleDate: field(row, headers, "Sale date"), agreedFee: field(row, headers, "Agreed course fee (INR)"), paymentPlan: field(row, headers, "Payment plan") === "EMI" ? "EMI" : "Full payment", monthlyEmi: field(row, headers, "Monthly EMI (INR)"), emiTenureMonths: field(row, headers, "EMI tenure (months)"), emiStartsOn: field(row, headers, "EMI starts"), originalSalesEmail: field(row, headers, "Sales Agent email").toLowerCase(), operationsOwnerEmail: field(row, headers, "Operations Owner email").toLowerCase(), notes: field(row, headers, "Notes"), payments: [{ ...blankPayment(), receivedAmount: initial, status: initial ? "paid" : "pending", paidOn: initial ? field(row, headers, "Sale date") : "" }] };
    const id = "HR-" + randomBytes(7).toString("hex").toUpperCase();
    await sql`INSERT INTO historic_review_records (id, source_filename, source_row, state, draft, created_by) VALUES (${id}, ${sourceFilename}, ${sourceRow}, 'draft', ${JSON.stringify(draft)}::jsonb, ${actor})`;
    await sql`INSERT INTO historic_review_events (id, review_id, event_type, body, actor) VALUES (${"HRE-" + randomBytes(6).toString("hex").toUpperCase()}, ${id}, 'staged', 'Historic learner row staged for review.', ${actor})`;
    count += 1;
  }
  return count;
}

/** Starts one manual historic record in the same auditable staging workflow as spreadsheet rows. */
export async function createManualHistoricReviewRecord(actor: string) {
  const sql = database(); if (!sql) throw new Error("Historic review requires the Neon database connection.");
  const id = "HR-" + randomBytes(7).toString("hex").toUpperCase();
  await sql`INSERT INTO historic_review_records (id, source_filename, source_row, state, draft, created_by) VALUES (${id}, 'Manual historic learner', 0, 'draft', ${JSON.stringify(blankHistoricReviewDraft())}::jsonb, ${actor})`;
  await sql`INSERT INTO historic_review_events (id, review_id, event_type, body, actor) VALUES (${"HRE-" + randomBytes(6).toString("hex").toUpperCase()}, ${id}, 'manual_started', 'Manual historic learner record started.', ${actor})`;
  return id;
}

export async function saveHistoricReviewRecord(id: string, draft: ReviewDraft, state: ReviewRecord["state"], actor: string) {
  const sql = database(); if (!sql) throw new Error("Historic review requires the Neon database connection.");
  if (!["draft", "needs_clarification", "ready"].includes(state)) throw new Error("Choose a valid review state.");
  await sql`UPDATE historic_review_records SET draft = ${JSON.stringify(draft)}::jsonb, state = ${state}, updated_at = now() WHERE id = ${id} AND final_ticket_id IS NULL`;
  await sql`INSERT INTO historic_review_events (id, review_id, event_type, body, actor) VALUES (${"HRE-" + randomBytes(6).toString("hex").toUpperCase()}, ${id}, 'saved', 'Historic learner review saved.', ${actor})`;
}

/** Removes an uncreated staging record from the desk while retaining its audit trail. */
export async function discardHistoricReviewRecord(id: string, actor: string) {
  const sql = database(); if (!sql) throw new Error("Historic review requires the Neon database connection.");
  const rows = await sql`UPDATE historic_review_records SET state = 'discarded', updated_at = now() WHERE id = ${id} AND final_ticket_id IS NULL AND state <> 'discarded' RETURNING id`;
  if (!rows.length) throw new Error("Only uncreated staged learner records can be deleted.");
  await sql`INSERT INTO historic_review_events (id, review_id, event_type, body, actor) VALUES (${"HRE-" + randomBytes(6).toString("hex").toUpperCase()}, ${id}, 'discarded', 'Staged learner record deleted from the review desk.', ${actor})`;
}

/** Corrects learner profile fields only. Payment history remains append-only in the ledger. */
export async function updateCreatedHistoricLearner(id: string, draft: ReviewDraft, actor: string) {
  const sql = database(); if (!sql) throw new Error("Historic review requires the Neon database connection.");
  const rows = await sql`SELECT final_ticket_id FROM historic_review_records WHERE id = ${id}`;
  const ticketId = rows[0]?.final_ticket_id ? String(rows[0].final_ticket_id) : "";
  if (!ticketId) throw new Error("This staged learner has not been created yet.");
  const ticket = await getTicket(ticketId); if (!ticket) throw new Error("Learner ticket was not found.");
  const programKey = resolveProgramKey(undefined, draft.programme);
  const program = getProgram(programKey); if (!program) throw new Error("Select a WrenchWise programme or bundle.");
  const batch = (await listBatches(programKey, true)).find((item) => item.name.toLowerCase() === draft.batchName.trim().toLowerCase());
  if (!batch) throw new Error("Select an existing batch that belongs to the selected programme or bundle.");
  const email = draft.email.trim().toLowerCase();
  if (!draft.studentId.trim() || !draft.learnerName.trim() || !email.includes("@")) throw new Error("Student ID, learner name, and a valid email are required.");
  if (ticket.studentId !== draft.studentId.trim()) throw new Error("Student ID cannot be changed after the permanent learner record is created.");
  ticket.studentName = draft.learnerName.trim();
  ticket.email = email;
  ticket.programKey = programKey;
  ticket.program = program.name;
  ticket.programFeePaise = program.feePaise;
  ticket.discountPaise = Math.max(0, program.feePaise - ticket.agreedPricePaise);
  ticket.opsOwnerEmail = draft.operationsOwnerEmail.trim().toLowerCase() || undefined;
  ticket.specialInstructions = draft.notes.trim();
  ticket.onboarding.batchId = batch.id;
  ticket.onboarding.batchAssignment = batch.name;
  if (ticket.trainerCentral.status === "not_enrolled") {
    ticket.trainerCentral = { ...ticket.trainerCentral, batchId: batch.id, courseId: batch.trainerCentralCourseId };
  }
  ticket.activity.push({ id: "historic-profile-" + randomBytes(5).toString("hex"), type: "status", body: "Historic learner profile corrected through Data Import. Financial ledger entries were not changed.", createdAt: new Date().toISOString(), actor });
  await saveTicket(ticket);
  await sql`UPDATE historic_review_records SET draft = ${JSON.stringify(draft)}::jsonb, updated_at = now() WHERE id = ${id}`;
  await sql`INSERT INTO historic_review_events (id, review_id, event_type, body, actor) VALUES (${"HRE-" + randomBytes(6).toString("hex").toUpperCase()}, ${id}, 'profile_corrected', 'Created learner profile corrected; payment ledger unchanged.', ${actor})`;
}

export async function createHistoricReviewTicket(id: string, actor: string) {
  const sql = database(); if (!sql) throw new Error("Historic review requires the Neon database connection.");
  const rows = await sql`SELECT id, source_filename, source_row, state, draft, created_at, updated_at, final_ticket_id FROM historic_review_records WHERE id = ${id}`;
  const record = rows[0] ? decode(rows[0] as Parameters<typeof decode>[0]) : undefined; if (!record) throw new Error("Review record not found."); if (record.finalTicketId) return record.finalTicketId;
  const d = record.draft; if (![d.studentId, d.learnerName, d.email, d.programme, d.batchName, d.saleDate, d.agreedFee, d.originalSalesEmail].every((value) => value.trim())) throw new Error("Complete the learner profile before creating the permanent record.");
  const toPaise = (value: string) => Math.round(Number(value.replace(/[₹,\s]/g, "")) * 100);
  if (!Number.isFinite(toPaise(d.agreedFee)) || toPaise(d.agreedFee) <= 0) throw new Error("Enter a valid agreed fee.");
  const payments = d.payments.filter((payment) => payment.receivedAmount.trim());
  if (payments.some((payment) => !payment.paidOn || !Number.isFinite(toPaise(payment.receivedAmount)) || toPaise(payment.receivedAmount) <= 0)) throw new Error("Every recorded payment needs a date and positive received amount.");
  const isEmi = d.paymentPlan === "EMI";
  const monthlyEmiPaise = isEmi ? toPaise(d.monthlyEmi) : 0;
  const emiTenureMonths = isEmi ? Number(d.emiTenureMonths) : 0;
  if (isEmi && (!Number.isFinite(monthlyEmiPaise) || monthlyEmiPaise <= 0 || !Number.isInteger(emiTenureMonths) || emiTenureMonths < 1 || emiTenureMonths > 120 || !/^\d{4}-\d{2}-\d{2}$/.test(d.emiStartsOn))) throw new Error("Complete the EMI amount, tenure, and first EMI month.");
  const learner: HistoricLearner = { studentId: d.studentId, learnerName: d.learnerName, email: d.email, programme: d.programme, batchName: d.batchName, salesAgentEmail: d.originalSalesEmail, operationsOwnerEmail: d.operationsOwnerEmail, saleDate: d.saleDate, agreedFeePaise: toPaise(d.agreedFee), paymentPlan: isEmi ? "EMI" : "Full payment", initialAmountPaise: 0, monthlyEmiPaise, emiTenureMonths, emiStartsOn: isEmi ? d.emiStartsOn : undefined, onboardingStatus: "Not started", trainerCentralAccess: "Not granted", lifecycle: "Active", notes: d.notes };
  const collections: HistoricCollection[] = payments.map((payment) => ({ studentId: d.studentId, collectionMonth: payment.paidOn.slice(0, 7) + "-01", paidOn: payment.paidOn, amountPaise: toPaise(payment.receivedAmount), status: payment.status === "part_paid" ? "Part paid" : "Paid", paymentReference: payment.paymentReference || undefined, notes: payment.note || payment.label }));
  const result = await importHistoricData({ learners: [learner], collections, issues: [] } as HistoricImport, "review-" + record.sourceFilename, actor);
  const ticketId = result.ticketIds[d.studentId]; await sql`UPDATE historic_review_records SET state = 'created', final_ticket_id = ${ticketId}, updated_at = now() WHERE id = ${id}`;
  return ticketId;
}
