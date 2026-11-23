import { randomBytes } from "node:crypto";

import ExcelJS from "exceljs";
import { batchTrainerCentralCourseIds, listBatches } from "./batches.ts";
import { database } from "./database.ts";
import { importHistoricData, type HistoricCollection, type HistoricImport, type HistoricLearner } from "./historic-import.ts";
import { getProgram, resolveProgramKey } from "./programs.ts";
import { listUsers } from "./auth.ts";
import { listFormerStaff } from "./former-staff.ts";
import { resolveHistoricSalesOwner } from "./historic-import.ts";
import { getTicket, saveTicket, type Ticket, type TrainerCentralEnrollment } from "./tickets.ts";

export type ReviewPayment = { label: string; dueAmount: string; receivedAmount: string; status: "pending" | "paid" | "part_paid"; paidOn: string; collectionMonth?: string; paymentReference: string; note: string };
export type ReviewDraft = { studentId: string; learnerName: string; email: string; phone: string; programme: string; batchName: string; saleDate: string; agreedFee: string; paymentPlan: "EMI" | "Full payment" | "Pay after placement"; initialPayment: ReviewPayment; monthlyEmi: string; emiTenureMonths: string; emiStartsOn: string; onboardingStatus: "Not started" | "Pending" | "Onboarded"; onboardingCompletedDate: string; trainerCentralAccess: "Not granted" | "Invited" | "Granted"; lifecycle: "Active" | "Future onboarding" | "Dropped off"; dropOffReason: string; dropOffDate: string; originalSalesEmail: string; operationsOwnerEmail: string; notes: string; payments: ReviewPayment[]; validationIssues: string[] };
export type ReviewRecord = { id: string; sourceFilename: string; sourceRow: number; state: "draft" | "needs_clarification" | "ready" | "created" | "discarded"; draft: ReviewDraft; createdAt: string; updatedAt: string; finalTicketId?: string };
export type HistoricTicketReleaseRun = { id: string; status: "running" | "completed"; targetCount: number; createdCount: number; failedCount: number; pendingCount: number; processingCount: number; remaining: number; failures: Array<{ reviewId: string; error: string }> };

const blankPayment = (label = "EMI installment"): ReviewPayment => ({ label, dueAmount: "", receivedAmount: "", status: "pending", paidOn: "", collectionMonth: "", paymentReference: "", note: "" });
const historicProgrammeAliases: Record<string, string> = {
  "artificial intelligence & machine learning": "aiml",
  "ai/ml": "aiml",
  "ai-powered full stack development": "full-stack",
  "generative ai & agentic ai": "genai-agentic",
  "ai-powered software engineering & dsa": "software-engineering-dsa",
  "foundations of computational mechanics": "computational-mechanics",
};
function historicProgrammeKey(programme: string) {
  return resolveProgramKey(undefined, programme) === "legacy" ? (historicProgrammeAliases[programme.trim().toLowerCase()] ?? "legacy") : resolveProgramKey(undefined, programme);
}
export function blankHistoricReviewDraft(): ReviewDraft {
  return { studentId: "", learnerName: "", email: "", phone: "", programme: "", batchName: "", saleDate: "", agreedFee: "", paymentPlan: "Full payment", initialPayment: blankPayment("Initial payment"), monthlyEmi: "", emiTenureMonths: "", emiStartsOn: "", onboardingStatus: "Not started", onboardingCompletedDate: "", trainerCentralAccess: "Not granted", lifecycle: "Active", dropOffReason: "", dropOffDate: "", originalSalesEmail: "", operationsOwnerEmail: "", notes: "", payments: [], validationIssues: [] };
}
const text = (value: ExcelJS.CellValue | undefined) => value === null || value === undefined ? "" : value instanceof Date ? value.toISOString().slice(0, 10) : typeof value === "object" && "text" in value ? String(value.text ?? "") : String(value).trim();
const field = (row: ExcelJS.Row, headers: Map<string, number>, name: string) => text(row.getCell(headers.get(name.toLowerCase()) ?? 0).value);
const firstField = (row: ExcelJS.Row, headers: Map<string, number>, names: string[]) => names.map((name) => field(row, headers, name)).find(Boolean) ?? "";

/** Historic spreadsheets commonly use DD-MM-YYYY; normalize before a value can reach a DATE column. */
export function normalizeHistoricDate(value: string) {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed) && !Number.isNaN(Date.parse(`${trimmed}T00:00:00Z`))) return trimmed;
  const match = trimmed.match(/^(\d{2})-(\d{2}|[A-Za-z]{3})-(\d{4})$/);
  const months: Record<string, string> = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06", jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12" };
  const month = match ? (months[match[2].toLowerCase()] ?? match[2]) : undefined;
  const normalized = match && month ? `${match[3]}-${month}-${match[1]}` : "";
  return normalized && !Number.isNaN(Date.parse(`${normalized}T00:00:00Z`)) ? normalized : "";
}

function normalizePayment(value: Partial<ReviewPayment> | undefined, label: string): ReviewPayment {
  return { ...blankPayment(label), ...value, label: value?.label || label, paidOn: normalizeHistoricDate(value?.paidOn || ""), collectionMonth: normalizeHistoricDate(value?.collectionMonth || "") || (normalizeHistoricDate(value?.paidOn || "") ? `${normalizeHistoricDate(value?.paidOn || "").slice(0, 7)}-01` : "") };
}

export function normalizeHistoricReviewDraft(value: Partial<ReviewDraft> & { payments?: ReviewPayment[]; initialPayment?: ReviewPayment }): ReviewDraft {
  const legacyPayments = Array.isArray(value.payments) ? value.payments : [];
  const legacyInitial = legacyPayments.find((payment) => /initial/i.test(payment.label || ""));
  return {
    ...blankHistoricReviewDraft(), ...value,
    saleDate: normalizeHistoricDate(value.saleDate || ""), emiStartsOn: normalizeHistoricDate(value.emiStartsOn || ""), onboardingCompletedDate: normalizeHistoricDate(value.onboardingCompletedDate || ""), dropOffDate: normalizeHistoricDate(value.dropOffDate || ""),
    initialPayment: normalizePayment(value.initialPayment || legacyInitial, "Initial payment"),
    payments: legacyPayments.filter((payment) => payment !== legacyInitial).map((payment) => normalizePayment(payment, "EMI installment")),
    validationIssues: Array.isArray(value.validationIssues) ? value.validationIssues.map(String).filter(Boolean) : [],
  };
}

/** Shared validation used before a historic record can become a permanent learner ticket. */
export function historicReviewDraftValidationError(value: ReviewDraft) {
  const d = normalizeHistoricReviewDraft(value);
  if (![d.studentId, d.learnerName, d.email, d.programme, d.saleDate, d.agreedFee, d.originalSalesEmail].every((field) => field.trim()) || (d.lifecycle !== "Dropped off" && !d.batchName.trim())) return "Complete the learner profile before creating the permanent record.";
  if (!/^\S+@\S+\.\S+$/.test(d.email)) return "Enter a valid learner email address.";
  const toPaise = (amount: string) => Math.round(Number(amount.replace(/[₹,\s]/g, "")) * 100);
  const agreedFeePaise = toPaise(d.agreedFee);
  if (!Number.isFinite(agreedFeePaise) || agreedFeePaise <= 0) return "Enter a valid agreed fee.";
  const initial = normalizePayment(d.initialPayment, "Initial payment");
  const payments = d.payments.filter((payment) => payment.receivedAmount.trim()).map((payment) => normalizePayment(payment, "EMI installment"));
  if (initial.receivedAmount.trim() && (!initial.paidOn || !Number.isFinite(toPaise(initial.receivedAmount)) || toPaise(initial.receivedAmount) <= 0)) return "The initial payment needs a date and positive received amount.";
  if (payments.some((payment) => !payment.paidOn || !Number.isFinite(toPaise(payment.receivedAmount)) || toPaise(payment.receivedAmount) <= 0)) return "Every recorded payment needs a date and positive received amount.";
  const initialPaymentPaise = initial.receivedAmount.trim() ? toPaise(initial.receivedAmount) : 0;
  if (initialPaymentPaise > agreedFeePaise || initialPaymentPaise + payments.reduce((total, payment) => total + toPaise(payment.receivedAmount), 0) > agreedFeePaise) return "Initial and historic EMI payments cannot exceed the agreed fee.";
  if (d.paymentPlan === "EMI") {
    const monthlyEmiPaise = toPaise(d.monthlyEmi); const tenure = Number(d.emiTenureMonths);
    if (!Number.isFinite(monthlyEmiPaise) || monthlyEmiPaise <= 0 || !Number.isInteger(tenure) || tenure < 1 || tenure > 120 || !/^\d{4}-\d{2}-\d{2}$/.test(d.emiStartsOn) || monthlyEmiPaise * (tenure - 1) >= agreedFeePaise - initialPaymentPaise) return "Complete a valid EMI amount, tenure, and first EMI month.";
  }
  if (d.paymentPlan === "Pay after placement" && initialPaymentPaise !== 100_000) return "Pay after placement learners must record the current ₹1,000 initial payment only.";
  if (d.paymentPlan === "Pay after placement" && payments.length) return "Pay after placement learners retain only the initial payment; remove historic EMI collections.";
  if (d.lifecycle === "Dropped off" && (!d.dropOffReason || !d.dropOffDate)) return "Add the drop-off reason and date for a dropped-off learner.";
  return undefined;
}

/** The release gate deliberately contains only the facts needed for a usable permanent ticket. */
export function historicTicketReleaseError(value: ReviewDraft) {
  const d = normalizeHistoricReviewDraft(value);
  const isDroppedOff = d.lifecycle === "Dropped off";
  const isFutureOnboarding = d.lifecycle === "Future onboarding";
  if (![d.learnerName, d.email, d.programme, d.agreedFee].every((field) => field.trim())) return "Add the learner name, email, programme, and agreed course fee before creating the ticket.";
  if (!isDroppedOff && !isFutureOnboarding && !d.batchName.trim()) return "Add the historic batch before creating the ticket.";
  if (!/^\S+@\S+\.\S+$/.test(d.email)) return "Enter a valid learner email address.";
  const toPaise = (amount: string) => Math.round(Number(amount.replace(/[₹,\s]/g, "")) * 100);
  if (!Number.isFinite(toPaise(d.agreedFee)) || toPaise(d.agreedFee) <= 0) return "Enter a valid agreed fee.";
  const hasHistoricEmiPayments = d.payments.some((payment) => payment.receivedAmount.trim());
  const monthlyEmiPaise = toPaise(d.monthlyEmi);
  const tenure = Number(d.emiTenureMonths);
  const completeEmiSchedule = Number.isFinite(monthlyEmiPaise) && monthlyEmiPaise > 0 && Number.isInteger(tenure) && tenure >= 1 && tenure <= 120 && /^\d{4}-\d{2}-\d{2}$/.test(d.emiStartsOn);
  if (isDroppedOff) {
    if (!d.dropOffReason || !d.dropOffDate) return "Add the drop-off reason and date before creating this historical record.";
  } else if (d.paymentPlan === "EMI" && !isFutureOnboarding && (!Number.isFinite(monthlyEmiPaise) || monthlyEmiPaise <= 0)) return "Enter the agreed monthly EMI amount before creating the ticket.";
  if (isFutureOnboarding && (d.onboardingStatus !== "Onboarded" || !d.onboardingCompletedDate)) return "Future onboarding learners need a completed onboarding status and date.";
  if (hasHistoricEmiPayments && !completeEmiSchedule) return "Historic EMI collections need the monthly EMI, tenure, and first EMI month so they can be retained against the correct installments.";
  if (!getProgram(historicProgrammeKey(d.programme))) return "Select a WrenchWise programme or bundle.";
  return undefined;
}
function emiInstallmentKey(collectionMonth: string, startsOn: string, tenure: number) {
  const [collectionYear, collectionMonthNumber] = collectionMonth.slice(0, 7).split("-").map(Number);
  const [startYear, startMonthNumber] = startsOn.slice(0, 7).split("-").map(Number);
  const monthOffset = (collectionYear - startYear) * 12 + collectionMonthNumber - startMonthNumber;
  return `emi-${Math.max(1, Math.min(tenure, monthOffset + 1))}`;
}
type HistoricPaymentLink = { installmentKey: string; amountPaise: number; paidOn: string; paymentReference?: string; note: string };
type ExistingHistoricLedgerRow = { id: unknown; amount_paise: unknown; paid_on: unknown; payment_reference: unknown; installment_key: unknown; entry_type?: unknown; note?: unknown };
type ActivePlanRow = { agreed_total_paise: unknown; scheduled_total_paise: unknown; monthly_installment_paise: unknown; tenure_months: unknown; starts_on: unknown };
export function historicPaymentLinks(draft: ReviewDraft, initialAmountPaise: number, tenureMonths: number): HistoricPaymentLink[] {
  const initial = normalizePayment(draft.initialPayment, "Initial payment");
  const links: HistoricPaymentLink[] = initialAmountPaise > 0 && initial.paidOn ? [{ installmentKey: "initial", amountPaise: initialAmountPaise, paidOn: initial.paidOn, paymentReference: initial.paymentReference || undefined, note: initial.note || "Initial payment from historic review." }] : [];
  for (const payment of draft.payments.filter((item) => item.receivedAmount.trim())) {
    const normalized = normalizePayment(payment, "EMI installment");
    const amountPaise = Math.round(Number(normalized.receivedAmount.replace(/[₹,\s]/g, "")) * 100);
    if (!normalized.paidOn || !Number.isFinite(amountPaise) || amountPaise <= 0) throw new Error("Every historic EMI payment needs a date and positive amount before repair.");
    const collectionMonth = normalized.collectionMonth || `${normalized.paidOn.slice(0, 7)}-01`;
    links.push({ installmentKey: emiInstallmentKey(collectionMonth, draft.emiStartsOn, tenureMonths), amountPaise, paidOn: normalized.paidOn, paymentReference: normalized.paymentReference || undefined, note: normalized.note || `Historic EMI payment for ${collectionMonth}.` });
  }
  return links;
}
function dateOnly(value: unknown) {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const textValue = String(value ?? "").trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(textValue)) return textValue.slice(0, 10);
  const parsed = new Date(textValue);
  return Number.isNaN(parsed.valueOf()) ? "" : parsed.toISOString().slice(0, 10);
}
export function matchesHistoricPaymentLink(candidate: ExistingHistoricLedgerRow, link: HistoricPaymentLink) {
  if (Number(candidate.amount_paise) !== link.amountPaise || dateOnly(candidate.paid_on) !== link.paidOn) return false;
  const candidateReference = String(candidate.payment_reference ?? "").trim().toLowerCase();
  const linkReference = link.paymentReference?.trim().toLowerCase() ?? "";
  return !candidateReference || !linkReference || candidateReference === linkReference;
}
function isHistoricReviewRestoration(candidate: ExistingHistoricLedgerRow, link: HistoricPaymentLink) {
  return String(candidate.entry_type ?? "") === "historic_import" && String(candidate.note ?? "") === link.note && String(candidate.installment_key ?? "") === link.installmentKey && matchesHistoricPaymentLink(candidate, link);
}
export function duplicateHistoricRestorationIds(rows: ExistingHistoricLedgerRow[], link: HistoricPaymentLink, retainedId: string) {
  return rows.filter((row) => String(row.id) !== retainedId && isHistoricReviewRestoration(row, link)).map((row) => String(row.id));
}
export function hasSameHistoricEmiPlan(current: ActivePlanRow | undefined, expected: { agreedTotalPaise: number; scheduledTotalPaise: number; monthlyEmiPaise: number; tenureMonths: number; startsOn: string }) {
  if (!current) return false;
  return Number(current.agreed_total_paise) === expected.agreedTotalPaise && Number(current.scheduled_total_paise) === expected.scheduledTotalPaise && Number(current.monthly_installment_paise) === expected.monthlyEmiPaise && Number(current.tenure_months) === expected.tenureMonths && dateOnly(current.starts_on) === expected.startsOn;
}
/** Links prior historic ledger rows to their true installment without changing an amount, date, or reference. */
async function reconcileHistoricLedger(ticketId: string, links: HistoricPaymentLink[], actor: string) {
  const sql = database(); if (!sql) throw new Error("Historic payment reconciliation requires the Neon database connection.");
  const rows = await sql`SELECT id, amount_paise, paid_on, payment_reference, installment_key, entry_type, note FROM payment_ledger_entries WHERE ticket_id = ${ticketId} ORDER BY paid_on, created_at`;
  const used = new Set<string>(); let mapped = 0; let inserted = 0; let adjusted = 0;
  for (const link of links) {
    const matches = rows.filter((candidate) => !used.has(String(candidate.id)) && (candidate.installment_key === link.installmentKey || !candidate.installment_key) && matchesHistoricPaymentLink(candidate as ExistingHistoricLedgerRow, link));
    const row = matches.find((candidate) => !isHistoricReviewRestoration(candidate as ExistingHistoricLedgerRow, link)) ?? matches[0];
    if (row) {
      const retainedId = String(row.id); used.add(retainedId);
      if (String(row.installment_key ?? "") !== link.installmentKey) { await sql`UPDATE payment_ledger_entries SET installment_key = ${link.installmentKey} WHERE id = ${retainedId} AND ticket_id = ${ticketId} AND installment_key IS NULL`; mapped += 1; }
      for (const duplicateId of duplicateHistoricRestorationIds(matches as ExistingHistoricLedgerRow[], link, retainedId)) {
        const note = `Automated reconciliation reversed duplicate historic review entry ${duplicateId}.`;
        const alreadyReversed = rows.some((candidate) => String(candidate.entry_type ?? "") === "adjustment" && String(candidate.note ?? "") === note);
        if (!alreadyReversed) {
          await sql`INSERT INTO payment_ledger_entries (id, ticket_id, installment_key, amount_paise, paid_on, payment_reference, payment_method, entry_type, note, created_by) VALUES (${`LED-${randomBytes(6).toString("hex").toUpperCase()}`}, ${ticketId}, ${link.installmentKey}, ${-link.amountPaise}, ${link.paidOn}, ${null}, 'System reconciliation', 'adjustment', ${note}, ${actor})`;
          adjusted += 1;
        }
      }
      continue;
    }
    await sql`INSERT INTO payment_ledger_entries (id, ticket_id, installment_key, amount_paise, paid_on, payment_reference, payment_method, entry_type, note, created_by) VALUES (${`LED-${randomBytes(6).toString("hex").toUpperCase()}`}, ${ticketId}, ${link.installmentKey}, ${link.amountPaise}, ${link.paidOn}, ${link.paymentReference || null}, 'Historic review', 'historic_import', ${link.note}, ${actor})`;
    inserted += 1;
  }
  return { mapped, inserted, adjusted };
}
const decode = (row: { id: unknown; source_filename: unknown; source_row: unknown; state: unknown; draft: unknown; created_at: unknown; updated_at: unknown; final_ticket_id: unknown }): ReviewRecord => ({ id: String(row.id), sourceFilename: String(row.source_filename), sourceRow: Number(row.source_row), state: row.state as ReviewRecord["state"], draft: normalizeHistoricReviewDraft((typeof row.draft === "string" ? JSON.parse(row.draft) : row.draft) as Partial<ReviewDraft>), createdAt: String(row.created_at), updatedAt: String(row.updated_at), finalTicketId: row.final_ticket_id ? String(row.final_ticket_id) : undefined });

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
    const paymentPlan = field(row, headers, "Payment plan") === "EMI" ? "EMI" : field(row, headers, "Payment plan") === "Pay after placement" ? "Pay after placement" : "Full payment";
    const draft: ReviewDraft = { ...blankHistoricReviewDraft(), studentId: field(row, headers, "Student ID"), learnerName: field(row, headers, "Learner name"), email: field(row, headers, "Company email").toLowerCase(), phone: firstField(row, headers, ["Phone number", "Phone", "Mobile number", "Contact number"]), programme: field(row, headers, "Programme"), batchName: field(row, headers, "Batch name"), saleDate: normalizeHistoricDate(field(row, headers, "Sale date")), agreedFee: field(row, headers, "Agreed course fee (INR)"), paymentPlan, initialPayment: { ...blankPayment("Initial payment"), receivedAmount: initial, status: initial ? "paid" : "pending", paidOn: initial ? normalizeHistoricDate(field(row, headers, "Sale date")) : "" }, monthlyEmi: field(row, headers, "Monthly EMI (INR)"), emiTenureMonths: field(row, headers, "EMI tenure (months)"), emiStartsOn: normalizeHistoricDate(field(row, headers, "EMI starts")), onboardingStatus: (field(row, headers, "Onboarding status") as ReviewDraft["onboardingStatus"]) || "Not started", onboardingCompletedDate: normalizeHistoricDate(field(row, headers, "Onboarding completed date")), trainerCentralAccess: (field(row, headers, "TrainerCentral access") as ReviewDraft["trainerCentralAccess"]) || "Not granted", lifecycle: (field(row, headers, "Learner lifecycle") as ReviewDraft["lifecycle"]) || "Active", dropOffReason: field(row, headers, "Drop-off reason"), dropOffDate: normalizeHistoricDate(field(row, headers, "Drop-off date")), originalSalesEmail: field(row, headers, "Sales Agent email").toLowerCase(), operationsOwnerEmail: field(row, headers, "Operations Owner email").toLowerCase(), notes: field(row, headers, "Notes") };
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

export async function saveHistoricReviewRecord(id: string, draft: ReviewDraft, state: ReviewRecord["state"], actor: string): Promise<ReviewRecord["state"]> {
  const sql = database(); if (!sql) throw new Error("Historic review requires the Neon database connection.");
  if (!["draft", "needs_clarification", "ready"].includes(state)) throw new Error("Choose a valid review state.");
  const normalized = normalizeHistoricReviewDraft(draft);
  const nextState = state === "needs_clarification" && !historicTicketReleaseError(normalized) ? "ready" : state;
  await sql`UPDATE historic_review_records SET draft = ${JSON.stringify(normalized)}::jsonb, state = ${nextState}, updated_at = now() WHERE id = ${id} AND final_ticket_id IS NULL`;
  await sql`INSERT INTO historic_review_events (id, review_id, event_type, body, actor) VALUES (${"HRE-" + randomBytes(6).toString("hex").toUpperCase()}, ${id}, 'saved', 'Historic learner review saved.', ${actor})`;
  return nextState;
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
  const normalized = normalizeHistoricReviewDraft(draft);
  const programKey = resolveProgramKey(undefined, normalized.programme);
  const program = getProgram(programKey); if (!program) throw new Error("Select a WrenchWise programme or bundle.");
  const batch = (await listBatches(programKey, true)).find((item) => item.name.toLowerCase() === normalized.batchName.trim().toLowerCase());
  if (!batch) throw new Error("Select an existing batch that belongs to the selected programme or bundle.");
  const email = normalized.email.trim().toLowerCase();
  if (!normalized.studentId.trim() || !normalized.learnerName.trim() || !email.includes("@")) throw new Error("Student ID, learner name, and a valid email are required.");
  if (ticket.studentId !== normalized.studentId.trim()) throw new Error("Student ID cannot be changed after the permanent learner record is created.");
  const toPaise = (value: string) => Math.round(Number(value.replace(/[₹,\s]/g, "")) * 100);
  const initialPaymentPaise = toPaise(normalized.initialPayment.receivedAmount || "0");
  const monthlyEmiPaise = normalized.paymentPlan === "EMI" ? toPaise(normalized.monthlyEmi) : 0;
  const tenureMonths = normalized.paymentPlan === "EMI" ? Number(normalized.emiTenureMonths) : 0;
  if (!Number.isFinite(initialPaymentPaise) || initialPaymentPaise < 0 || initialPaymentPaise > ticket.agreedPricePaise) throw new Error("Enter a valid initial payment that does not exceed the agreed fee.");
  if (normalized.paymentPlan === "EMI" && (!Number.isFinite(monthlyEmiPaise) || monthlyEmiPaise <= 0 || !Number.isInteger(tenureMonths) || tenureMonths < 1 || tenureMonths > 120 || !normalizeHistoricDate(normalized.emiStartsOn) || monthlyEmiPaise * (tenureMonths - 1) >= ticket.agreedPricePaise - initialPaymentPaise)) throw new Error("Complete a valid EMI amount, tenure, and first EMI month.");
  ticket.studentName = normalized.learnerName.trim();
  ticket.email = email;
  ticket.programKey = programKey;
  ticket.program = program.name;
  ticket.programFeePaise = program.feePaise;
  ticket.discountPaise = Math.max(0, program.feePaise - ticket.agreedPricePaise);
  ticket.opsOwnerEmail = normalized.operationsOwnerEmail.trim().toLowerCase() || undefined;
  ticket.specialInstructions = normalized.notes.trim();
  ticket.initialPaymentPaise = initialPaymentPaise;
  ticket.onboarding.batchId = batch.id;
  ticket.onboarding.batchAssignment = batch.name;
  ticket.onboarding.callCompleted = normalized.onboardingStatus === "Onboarded";
  ticket.onboarding.updatedAt = normalized.onboardingCompletedDate || ticket.onboarding.updatedAt;
  ticket.onboarding.updatedBy = actor;
  ticket.onboarding.futureBatch = normalized.lifecycle === "Future onboarding";
  const trainerCentralStatus: TrainerCentralEnrollment["status"] = normalized.trainerCentralAccess === "Granted" ? "enrolled" : normalized.trainerCentralAccess === "Invited" ? "invited" : "not_enrolled";
  const trainerCentralEnrollments: TrainerCentralEnrollment[] = batchTrainerCentralCourseIds(batch).map((courseId) => ({ status: trainerCentralStatus, batchId: batch.id, courseId, updatedAt: new Date().toISOString() }));
  ticket.trainerCentral = { ...trainerCentralEnrollments[0], status: trainerCentralStatus };
  ticket.trainerCentralEnrollments = trainerCentralEnrollments;
  ticket.status = normalized.lifecycle === "Dropped off" ? "dropped_off" : normalized.lifecycle === "Future onboarding" ? "future_onboarding" : normalized.onboardingStatus === "Onboarded" ? "onboarded" : "new";
  ticket.dropOffReason = normalized.lifecycle === "Dropped off" ? normalized.dropOffReason as Ticket["dropOffReason"] : undefined;
  ticket.dropOffDate = normalized.lifecycle === "Dropped off" ? normalized.dropOffDate || undefined : undefined;
  ticket.dropOffNotes = normalized.lifecycle === "Dropped off" ? normalized.notes || undefined : undefined;
  if (normalized.paymentPlan === "EMI") {
    ticket.paymentPlan = { kind: "emi", monthlyInstallmentPaise: monthlyEmiPaise, tenureMonths, startsOn: normalized.emiStartsOn, scheduledTotalPaise: ticket.agreedPricePaise - initialPaymentPaise };
    ticket.paymentCommitment = `EMI ₹${(monthlyEmiPaise / 100).toLocaleString("en-IN")} × ${tenureMonths}`;
    const current = await sql`SELECT version, agreed_total_paise, scheduled_total_paise, monthly_installment_paise, tenure_months, starts_on FROM payment_plans WHERE ticket_id = ${ticket.id} AND superseded_at IS NULL ORDER BY version DESC LIMIT 1`;
    const expectedPlan = { agreedTotalPaise: ticket.agreedPricePaise, scheduledTotalPaise: ticket.agreedPricePaise - initialPaymentPaise, monthlyEmiPaise, tenureMonths, startsOn: normalized.emiStartsOn };
    if (!hasSameHistoricEmiPlan(current[0] as ActivePlanRow | undefined, expectedPlan)) {
      const version = Number(current[0]?.version ?? 0) + 1;
      await sql.transaction((tx) => [
        tx`UPDATE payment_plans SET superseded_at = now(), superseded_by = ${actor} WHERE ticket_id = ${ticket.id} AND superseded_at IS NULL`,
        tx`INSERT INTO payment_plans (id, ticket_id, version, agreed_total_paise, scheduled_total_paise, monthly_installment_paise, tenure_months, starts_on, source, note, created_by) VALUES (${`PLAN-${randomBytes(6).toString("hex").toUpperCase()}`}, ${ticket.id}, ${version}, ${ticket.agreedPricePaise}, ${ticket.agreedPricePaise - initialPaymentPaise}, ${monthlyEmiPaise}, ${tenureMonths}, ${normalized.emiStartsOn}, 'operations_revision', 'Historic payment setup corrected from the reviewed source record.', ${actor})`,
      ]);
    }
  }
  if (normalized.paymentPlan === "Full payment") {
    ticket.paymentPlan = { kind: "full_payment" };
    ticket.paymentCommitment = "Full payment";
  }
  if (normalized.paymentPlan === "Pay after placement") {
    ticket.paymentPlan = { kind: "pay_after_placement" };
    ticket.paymentCommitment = "Pay after placement · ₹1,000 initial payment recorded; no EMI is due while in progress";
  }
  const reconciliation = normalized.paymentPlan === "EMI" ? await reconcileHistoricLedger(ticket.id, historicPaymentLinks(normalized, initialPaymentPaise, tenureMonths), actor) : { mapped: 0, inserted: 0, adjusted: 0 };
  const outcome = ticket.status === "dropped_off" ? "dropped_off" : ticket.status === "future_onboarding" ? "future_onboarding" : normalized.onboardingStatus === "Not started" ? "not_started" : "active";
  await sql`UPDATE learner_outcomes SET status = ${outcome}, drop_off_reason = ${ticket.status === "dropped_off" ? normalized.dropOffReason || "other" : null}, drop_off_date = ${ticket.status === "dropped_off" ? normalized.dropOffDate || normalized.saleDate : null}, notes = ${normalized.notes}, updated_by = ${actor}, updated_at = now() WHERE ticket_id = ${ticket.id}`;
  ticket.activity.push({ id: "historic-profile-" + randomBytes(5).toString("hex"), type: "status", body: `Historic learner profile and payment schedule corrected. ${reconciliation.mapped} historic payment${reconciliation.mapped === 1 ? "" : "s"} linked to the correct installment; ${reconciliation.inserted} missing historic payment${reconciliation.inserted === 1 ? "" : "s"} restored; ${reconciliation.adjusted} duplicate system payment${reconciliation.adjusted === 1 ? "" : "s"} reversed by an audited adjustment.`, createdAt: new Date().toISOString(), actor });
  await saveTicket(ticket);
  await sql`UPDATE historic_review_records SET draft = ${JSON.stringify(normalized)}::jsonb, updated_at = now() WHERE id = ${id}`;
  await sql`INSERT INTO historic_review_events (id, review_id, event_type, body, actor) VALUES (${"HRE-" + randomBytes(6).toString("hex").toUpperCase()}, ${id}, 'profile_corrected', ${`Created learner profile and payment schedule corrected; ${reconciliation.mapped} ledger links applied, ${reconciliation.inserted} missing historic payment entries restored, and ${reconciliation.adjusted} duplicate system entries reversed.`}, ${actor})`;
  return ticket.id;
}

export async function createHistoricReviewTicket(id: string, actor: string) {
  const sql = database(); if (!sql) throw new Error("Historic review requires the Neon database connection.");
  const rows = await sql`SELECT id, source_filename, source_row, state, draft, created_at, updated_at, final_ticket_id FROM historic_review_records WHERE id = ${id}`;
  const record = rows[0] ? decode(rows[0] as Parameters<typeof decode>[0]) : undefined; if (!record) throw new Error("Review record not found."); if (record.finalTicketId) return record.finalTicketId;
  // Historic records are released directly as permanent learner tickets. Only the
  // core identity and commercial facts are required; Operations finishes the rest
  // in the ticket without manufacturing a schedule or changing the historic ledger.
  const d = { ...normalizeHistoricReviewDraft(record.draft), operationsOwnerEmail: "" };
  const releaseError = historicTicketReleaseError(d); if (releaseError) throw new Error(releaseError);
  const toPaise = (value: string) => Math.round(Number(value.replace(/[₹,\s]/g, "")) * 100);
  const programKey = historicProgrammeKey(d.programme);
  const program = getProgram(programKey); if (!program) throw new Error("Select a WrenchWise programme or bundle.");
  const existing = d.studentId.trim() ? await sql`SELECT id FROM tickets WHERE student_id = ${d.studentId.trim()} LIMIT 1` : [];
  if (existing[0]?.id) {
    const ticketId = String(existing[0].id);
    await sql`UPDATE historic_review_records SET state = 'created', final_ticket_id = ${ticketId}, updated_at = now() WHERE id = ${id} AND final_ticket_id IS NULL`;
    return ticketId;
  }
  const batches = await listBatches(programKey, true);
  const batch = batches.find((item) => item.name.toLowerCase() === d.batchName.trim().toLowerCase());
  const initial = normalizePayment(d.initialPayment, "Initial payment");
  const isEmi = d.paymentPlan === "EMI";
  const isPayAfterPlacement = d.paymentPlan === "Pay after placement";
  const isDroppedOff = d.lifecycle === "Dropped off";
  const isFutureOnboarding = d.lifecycle === "Future onboarding";
  const monthlyEmiPaise = isEmi ? toPaise(d.monthlyEmi) : 0;
  const emiTenureMonths = isEmi ? Number(d.emiTenureMonths) : 0;
  const validInitial = initial.receivedAmount.trim() && initial.paidOn && Number.isFinite(toPaise(initial.receivedAmount)) && toPaise(initial.receivedAmount) > 0 && toPaise(initial.receivedAmount) <= toPaise(d.agreedFee);
  const initialPaymentPaise = validInitial ? toPaise(initial.receivedAmount) : 0;
  const completeEmiSchedule = isEmi && Number.isInteger(emiTenureMonths) && emiTenureMonths >= 1 && emiTenureMonths <= 120 && /^\d{4}-\d{2}-\d{2}$/.test(d.emiStartsOn) && monthlyEmiPaise * (emiTenureMonths - 1) < toPaise(d.agreedFee) - initialPaymentPaise;
  const paymentLinks = completeEmiSchedule ? historicPaymentLinks(d, initialPaymentPaise, emiTenureMonths) : validInitial ? historicPaymentLinks({ ...d, payments: [] }, initialPaymentPaise, 1) : [];
  const ticketId = `HIST-${randomBytes(8).toString("hex").toUpperCase()}`;
  const status = isDroppedOff ? "dropped_off" : isFutureOnboarding ? "future_onboarding" : d.onboardingStatus === "Onboarded" && batch ? "onboarded" : "new";
  const createdAt = d.saleDate ? `${d.saleDate}T00:00:00.000Z` : new Date().toISOString();
  const ticket: Ticket = {
    id: ticketId, reference: `WW-HIST-${d.studentId.trim() || record.id}`, studentId: d.studentId.trim() || `LEGACY-${record.id}`, status, createdAt, createdBy: actor, salesOwnerEmail: actor, opsOwnerEmail: undefined,
    studentName: d.learnerName.trim(), email: d.email.trim().toLowerCase(), phone: d.phone.trim() || "Pending confirmation", program: program.name, programKey, programFeePaise: program.feePaise, discountPaise: Math.max(0, program.feePaise - toPaise(d.agreedFee)), agreedPricePaise: toPaise(d.agreedFee), initialPaymentPaise,
    paymentId: initial.paymentReference || "", paymentPlan: completeEmiSchedule ? { kind: "emi", monthlyInstallmentPaise: monthlyEmiPaise, tenureMonths: emiTenureMonths, startsOn: d.emiStartsOn, scheduledTotalPaise: toPaise(d.agreedFee) - initialPaymentPaise } : isPayAfterPlacement ? { kind: "pay_after_placement" } : undefined,
    paymentCommitment: isDroppedOff ? "Dropped off · historic payment record retained" : completeEmiSchedule ? `EMI ₹${(monthlyEmiPaise / 100).toLocaleString("en-IN")} × ${emiTenureMonths}` : isEmi ? "EMI commitment confirmed; monthly amount, tenure, and first month pending confirmation" : isPayAfterPlacement ? "Pay after placement" : "Full payment",
    specialInstructions: d.notes, trainerExpectations: "", batchTiming: isDroppedOff ? "Not applicable — learner dropped off" : batch ? batch.name : isFutureOnboarding ? "Batch confirmation pending" : `Historic batch: ${d.batchName}`, prerequisiteConfirmation: "Historic migration", nextAction: isDroppedOff ? "Historic drop-off retained" : isFutureOnboarding ? "Confirm future batch allocation" : "Complete historic learner record",
    historicMigration: { reviewId: record.id, sourceBatchName: d.batchName, paymentPlan: d.paymentPlan, monthlyEmiPaise: isEmi ? monthlyEmiPaise : undefined, sourceSaleDate: d.saleDate || undefined }, dropOffReason: isDroppedOff ? d.dropOffReason as Ticket["dropOffReason"] : undefined, dropOffDate: isDroppedOff ? d.dropOffDate || undefined : undefined, dropOffNotes: isDroppedOff ? d.notes || undefined : undefined,
    onboarding: { callCompleted: d.onboardingStatus === "Onboarded", callOutcome: "Historic migration", followUpAttempts: 0, batchId: batch?.id ?? "", batchAssignment: batch?.name ?? "", futureBatch: isFutureOnboarding, clarityRequired: false, notes: d.notes, updatedAt: d.onboardingCompletedDate || undefined, updatedBy: actor },
    trainerCentral: { status: d.trainerCentralAccess === "Granted" && batch ? "enrolled" : d.trainerCentralAccess === "Invited" && batch ? "invited" : "not_enrolled", batchId: batch?.id ?? "", courseId: batch ? batchTrainerCentralCourseIds(batch)[0] ?? "" : "" }, trainerCentralEnrollments: batch ? batchTrainerCentralCourseIds(batch).map((courseId) => ({ status: d.trainerCentralAccess === "Granted" ? "enrolled" : d.trainerCentralAccess === "Invited" ? "invited" : "not_enrolled", batchId: batch.id, courseId })) : [], comments: [], communications: [], activity: [{ id: `historic-release-${record.id}`, type: "submitted", body: "Historic learner released as a permanent unassigned ticket. Complete remaining details from the Historic completion strip.", createdAt: new Date().toISOString(), actor }],
  };
  await sql.transaction((tx) => {
    const queries = [
      tx`INSERT INTO tickets (id, student_id, status, created_at, email, phone, sales_owner_email, ops_owner_email, payment_id, payload) VALUES (${ticket.id}, ${ticket.studentId}, ${ticket.status}, ${ticket.createdAt}, ${ticket.email}, ${ticket.phone}, ${ticket.salesOwnerEmail}, ${null}, ${ticket.paymentId || null}, ${JSON.stringify(ticket)}::jsonb)`,
      tx`INSERT INTO learner_outcomes (ticket_id, status, drop_off_reason, drop_off_date, notes, updated_by, updated_at) VALUES (${ticket.id}, ${ticket.status === 'dropped_off' ? 'dropped_off' : ticket.status === 'future_onboarding' ? 'future_onboarding' : d.onboardingStatus === 'Not started' ? 'not_started' : 'active'}, ${d.lifecycle === 'Dropped off' ? d.dropOffReason || null : null}, ${d.lifecycle === 'Dropped off' ? d.dropOffDate || null : null}, ${d.notes}, ${actor}, now())`,
    ];
    if (completeEmiSchedule) queries.push(tx`INSERT INTO payment_plans (id, ticket_id, version, agreed_total_paise, scheduled_total_paise, monthly_installment_paise, tenure_months, starts_on, source, note, created_by) VALUES (${`PLAN-${randomBytes(6).toString("hex").toUpperCase()}`}, ${ticket.id}, 1, ${ticket.agreedPricePaise}, ${ticket.agreedPricePaise - initialPaymentPaise}, ${monthlyEmiPaise}, ${emiTenureMonths}, ${d.emiStartsOn}, 'historic_import', 'Historic schedule released from source review.', ${actor})`);
    for (const payment of paymentLinks) queries.push(tx`INSERT INTO payment_ledger_entries (id, ticket_id, installment_key, amount_paise, paid_on, payment_reference, payment_method, entry_type, note, created_by) VALUES (${`LED-${randomBytes(6).toString("hex").toUpperCase()}`}, ${ticket.id}, ${payment.installmentKey}, ${payment.amountPaise}, ${payment.paidOn}, ${payment.paymentReference || null}, 'Historic import', 'historic_import', ${payment.note}, ${actor})`);
    queries.push(tx`UPDATE historic_review_records SET state = 'created', final_ticket_id = ${ticket.id}, updated_at = now() WHERE id = ${id} AND final_ticket_id IS NULL`);
    return queries;
  });
  return ticket.id;
}

/** Validates the baseline facts required to release a permanent historic learner ticket. */
export async function validateDraftHistoricReviewRecords(actor: string, limit = 25, target: "draft" | "needs_clarification" = "draft") {
  const sql = database(); if (!sql) throw new Error("Historic review requires the Neon database connection.");
  // A recheck scans every held row in one bounded request. It must not keep
  // selecting the same unresolved first page and leave later learners stale.
  const safeLimit = Math.max(1, Math.min(250, Math.floor(limit)));
  const rows = await sql`SELECT id, source_filename, source_row, state, draft, created_at, updated_at, final_ticket_id FROM historic_review_records WHERE state = ${target} AND final_ticket_id IS NULL ORDER BY source_filename, source_row, created_at LIMIT ${safeLimit}`;
  const issues: Array<{ id: string; learnerName: string; error: string }> = [];
  let validated = 0;
  for (const row of rows) {
    const record = decode(row as Parameters<typeof decode>[0]);
    const d = normalizeHistoricReviewDraft(record.draft);
    const error = historicTicketReleaseError(d);
    if (error) {
      const issue = error;
      issues.push({ id: record.id, learnerName: d.learnerName || record.id, error: issue });
      await sql`UPDATE historic_review_records SET state = 'needs_clarification', draft = ${JSON.stringify({ ...d, validationIssues: [issue] })}::jsonb, updated_at = now() WHERE id = ${record.id} AND state = ${target} AND final_ticket_id IS NULL`;
      await sql`INSERT INTO historic_review_events (id, review_id, event_type, body, actor) VALUES (${"HRE-" + randomBytes(6).toString("hex").toUpperCase()}, ${record.id}, 'validation_needs_clarification', ${`Bulk validation requires correction: ${issue}`}, ${actor})`;
      continue;
    }
    await sql`UPDATE historic_review_records SET state = 'ready', draft = ${JSON.stringify({ ...d, validationIssues: [] })}::jsonb, updated_at = now() WHERE id = ${record.id} AND state = ${target} AND final_ticket_id IS NULL`;
    await sql`INSERT INTO historic_review_events (id, review_id, event_type, body, actor) VALUES (${"HRE-" + randomBytes(6).toString("hex").toUpperCase()}, ${record.id}, 'validated', 'Historic learner passed bulk validation and is ready for permanent ticket creation.', ${actor})`;
    validated += 1;
  }
  const remaining = await sql`SELECT count(*)::int AS count FROM historic_review_records WHERE state = ${target} AND final_ticket_id IS NULL`;
  return { validated, issues, remaining: Number(remaining[0]?.count ?? 0) };
}

async function releaseRunSummary(id: string): Promise<HistoricTicketReleaseRun | undefined> {
  const sql = database(); if (!sql) throw new Error("Historic review requires the Neon database connection.");
  const runRows = await sql`SELECT id, status, target_count FROM historic_ticket_release_runs WHERE id = ${id}`;
  if (!runRows[0]) return undefined;
  const stateRows = await sql`SELECT state, count(*)::int AS count FROM historic_ticket_release_items WHERE run_id = ${id} GROUP BY state`;
  const counts = Object.fromEntries(stateRows.map((row) => [String(row.state), Number(row.count)]));
  const createdCount = counts.created ?? 0;
  const failedCount = counts.failed ?? 0;
  const pendingCount = counts.pending ?? 0;
  const processingCount = counts.processing ?? 0;
  const remaining = pendingCount + processingCount;
  const status = remaining ? "running" : "completed";
  await sql`UPDATE historic_ticket_release_runs SET status = ${status}, created_count = ${createdCount}, failed_count = ${failedCount}, completed_at = CASE WHEN ${status} = 'completed' THEN COALESCE(completed_at, now()) ELSE NULL END WHERE id = ${id}`;
  const failures = await sql`SELECT review_id, error FROM historic_ticket_release_items WHERE run_id = ${id} AND state = 'failed' ORDER BY updated_at DESC LIMIT 10`;
  return { id, status, targetCount: Number(runRows[0].target_count), createdCount, failedCount, pendingCount, processingCount, remaining, failures: failures.map((row) => ({ reviewId: String(row.review_id), error: String(row.error || "Ticket creation needs review.") })) };
}

export async function getHistoricTicketReleaseRun() {
  const sql = database(); if (!sql) throw new Error("Historic review requires the Neon database connection.");
  const rows = await sql`SELECT id FROM historic_ticket_release_runs ORDER BY created_at DESC LIMIT 1`;
  return rows[0] ? releaseRunSummary(String(rows[0].id)) : undefined;
}

/** Stores release progress in Neon so a browser refresh cannot lose the release work. */
export async function startHistoricTicketRelease(actor: string) {
  const sql = database(); if (!sql) throw new Error("Historic review requires the Neon database connection.");
  const active = await sql`SELECT id FROM historic_ticket_release_runs WHERE status = 'running' ORDER BY created_at DESC LIMIT 1`;
  if (active[0]) return (await releaseRunSummary(String(active[0].id)))!;
  const id = `HRR-${randomBytes(8).toString("hex").toUpperCase()}`;
  await sql.transaction((tx) => [
    tx`INSERT INTO historic_ticket_release_runs (id, status, requested_by, target_count) SELECT ${id}, 'running', ${actor}, count(*)::int FROM historic_review_records WHERE state = 'ready' AND final_ticket_id IS NULL`,
    tx`INSERT INTO historic_ticket_release_items (run_id, review_id, state) SELECT ${id}, id, 'pending' FROM historic_review_records WHERE state = 'ready' AND final_ticket_id IS NULL`,
  ]);
  return (await releaseRunSummary(id))!;
}

/** Processes ten independently claimed records. A later request safely resumes an interrupted run. */
export async function processHistoricTicketRelease(id: string, actor: string, limit = 10) {
  const sql = database(); if (!sql) throw new Error("Historic review requires the Neon database connection.");
  const existing = await releaseRunSummary(id);
  if (!existing) throw new Error("Historic ticket release not found.");
  if (existing.status === "completed") return existing;
  const safeLimit = Math.max(1, Math.min(10, Math.floor(limit)));
  const claimed = await sql`WITH selected AS (
    SELECT review_id FROM historic_ticket_release_items
    WHERE run_id = ${id} AND (state = 'pending' OR (state = 'processing' AND lease_expires_at < now()))
    ORDER BY created_at
    LIMIT ${safeLimit}
    FOR UPDATE SKIP LOCKED
  )
  UPDATE historic_ticket_release_items AS item
  SET state = 'processing', attempts = item.attempts + 1, lease_expires_at = now() + interval '2 minutes', error = NULL, updated_at = now()
  FROM selected
  WHERE item.run_id = ${id} AND item.review_id = selected.review_id
  RETURNING item.review_id`;
  for (const item of claimed) {
    const reviewId = String(item.review_id);
    try {
      const ticketId = await createHistoricReviewTicket(reviewId, actor);
      await sql`UPDATE historic_ticket_release_items SET state = 'created', ticket_id = ${ticketId}, lease_expires_at = NULL, updated_at = now() WHERE run_id = ${id} AND review_id = ${reviewId}`;
    } catch (error) {
      const message = error instanceof Error ? error.message.slice(0, 500) : "Ticket creation needs review.";
      await sql`UPDATE historic_ticket_release_items SET state = 'failed', error = ${message}, lease_expires_at = NULL, updated_at = now() WHERE run_id = ${id} AND review_id = ${reviewId}`;
    }
  }
  return (await releaseRunSummary(id))!;
}
