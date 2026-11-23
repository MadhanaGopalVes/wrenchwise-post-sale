import { randomBytes } from "node:crypto";

import ExcelJS from "exceljs";

import { listUsers, type LocalUser } from "./auth.ts";
import { batchTrainerCentralCourseIds, listBatches, type Batch } from "./batches.ts";
import { database } from "./database.ts";
import { listFormerStaff, type FormerStaffMember } from "./former-staff.ts";
import { dropOffReasons, type DropOffReason, type LearnerOutcomeStatus } from "./learner-records.ts";
import { getProgram, resolveProgramKey } from "./programs.ts";
import type { Ticket, TicketStatus } from "./tickets.ts";

export const learnerHeaders = [
  "Student ID", "Learner name", "Company email", "Programme", "Batch name", "Sales Agent email", "Operations Owner email", "Sale date", "Agreed course fee (INR)", "Payment plan", "Initial amount paid (INR)", "Monthly EMI (INR)", "EMI tenure (months)", "EMI starts", "Total collected till date (INR)", "Current balance pending (INR)", "Onboarding status", "Onboarding completed date", "TrainerCentral access", "Learner lifecycle", "Drop-off reason", "Drop-off date", "Notes",
] as const;

export const collectionHeaders = ["Student ID", "Collection month", "Paid on", "Amount collected (INR)", "Collection status", "Payment reference", "Notes"] as const;

export type ImportIssue = { sheet: "Learners" | "Collections"; row: number; field: string; message: string };
export type HistoricLearner = {
  studentId: string; learnerName: string; email: string; programme: string; batchName: string; salesAgentEmail: string; operationsOwnerEmail: string;
  saleDate: string; agreedFeePaise: number; paymentPlan: "EMI" | "Full payment" | "Pay after placement"; initialAmountPaise: number; initialPaymentDate?: string; initialPaymentReference?: string; initialPaymentNote?: string; monthlyEmiPaise: number; emiTenureMonths: number; emiStartsOn?: string;
  onboardingStatus: "Not started" | "Pending" | "Onboarded"; onboardingCompletedDate?: string; trainerCentralAccess: "Not granted" | "Invited" | "Granted";
  lifecycle: "Active" | "Future onboarding" | "Dropped off"; dropOffReason?: DropOffReason; dropOffDate?: string; notes: string;
};
export type HistoricCollection = { studentId: string; collectionMonth: string; paidOn?: string; amountPaise?: number; status: "Paid" | "Part paid" | "Pending" | "Waived"; paymentReference?: string; installmentKey?: string; notes: string };
export type HistoricImport = { learners: HistoricLearner[]; collections: HistoricCollection[]; issues: ImportIssue[] };
export type HistoricImportPreview = { valid: boolean; learnerCount: number; collectionCount: number; paidCollectionCount: number; pendingCollectionCount: number; issues: ImportIssue[] };
export type HistoricImportHistory = { imports: Array<{ id: string; sourceFilename: string; learnerCount: number; collectionCount: number; importedBy: string; importedAt: string }>; migrationRequired: boolean };

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const datePattern = /^(\d{2})-([A-Za-z]{3})-(\d{4})$/;
const monthNumbers: Record<string, string> = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06", jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12" };
const historicProgramAliases: Record<string, string> = {
  "artificial intelligence & machine learning": "aiml",
  "ai-powered full stack development": "full-stack",
  "generative ai & agentic ai": "genai-agentic",
  "ai-powered software engineering & dsa": "software-engineering-dsa",
  "foundations of computational mechanics: fluid & thermal systems": "computational-mechanics",
};

function historicProgramKey(programme: string) {
  return historicProgramAliases[programme.trim().toLowerCase()] ?? resolveProgramKey(undefined, programme);
}

function cellText(value: ExcelJS.CellValue | undefined) {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "object" && "text" in value) return String(value.text ?? "").trim();
  if (typeof value === "object" && "result" in value) return cellText(value.result as ExcelJS.CellValue);
  return String(value).trim();
}

function rowValues(sheet: ExcelJS.Worksheet, rowNumber: number) {
  return Array.from({ length: sheet.columnCount }, (_, index) => cellText(sheet.getRow(rowNumber).getCell(index + 1).value));
}

function requiredText(value: string, sheet: ImportIssue["sheet"], row: number, field: string, issues: ImportIssue[]) {
  const trimmed = value.trim();
  if (!trimmed) issues.push({ sheet, row, field, message: `${field} is required.` });
  return trimmed;
}

function dateOnly(value: string, sheet: ImportIssue["sheet"], row: number, field: string, issues: ImportIssue[], required = false) {
  const trimmed = value.trim();
  if (!trimmed) {
    if (required) issues.push({ sheet, row, field, message: `${field} is required.` });
    return undefined;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed) && !Number.isNaN(Date.parse(`${trimmed}T00:00:00Z`))) return trimmed;
  const match = trimmed.match(datePattern);
  const month = match ? monthNumbers[match[2].toLowerCase()] : undefined;
  if (match && month) return `${match[3]}-${month}-${match[1]}`;
  issues.push({ sheet, row, field, message: `Use ${field} as DD-MMM-YYYY, for example 05-Oct-2026.` });
  return undefined;
}

function monthOnly(value: string, sheet: ImportIssue["sheet"], row: number, field: string, issues: ImportIssue[], required = false) {
  const trimmed = value.trim();
  if (!trimmed) {
    if (required) issues.push({ sheet, row, field, message: `${field} is required.` });
    return undefined;
  }
  const match = trimmed.match(/^([A-Za-z]{3})\s+(\d{4})$/);
  const month = match ? monthNumbers[match[1].toLowerCase()] : undefined;
  if (match && month) return `${match[2]}-${month}-01`;
  issues.push({ sheet, row, field, message: `Use ${field} as MMM YYYY, for example Oct 2026.` });
  return undefined;
}

function money(value: string, sheet: ImportIssue["sheet"], row: number, field: string, issues: ImportIssue[], required = false) {
  const trimmed = value.replace(/[₹,\s]/g, "").trim();
  if (!trimmed) {
    if (required) issues.push({ sheet, row, field, message: `${field} is required.` });
    return undefined;
  }
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    issues.push({ sheet, row, field, message: `${field} must be a valid non-negative INR amount.` });
    return undefined;
  }
  return Math.round(Number(trimmed) * 100);
}

function headerMap(sheet: ExcelJS.Worksheet, expected: readonly string[], sheetName: ImportIssue["sheet"], issues: ImportIssue[]) {
  const headers = rowValues(sheet, 3);
  const map = new Map(headers.map((header, index) => [header.trim().toLowerCase(), index]));
  for (const header of expected) if (!map.has(header.toLowerCase())) issues.push({ sheet: sheetName, row: 3, field: header, message: "This required template column is missing or renamed." });
  return map;
}

function value(values: string[], headers: Map<string, number>, header: string) {
  return values[headers.get(header.toLowerCase()) ?? -1] ?? "";
}

function populated(values: string[]) { return values.some((item) => item.trim()); }

export async function parseHistoricWorkbook(buffer: Buffer): Promise<HistoricImport> {
  const workbook = new ExcelJS.Workbook();
  // ExcelJS currently types Buffer against an older Node Buffer declaration; runtime accepts this byte buffer.
  await workbook.xlsx.load(buffer as never);
  const learnersSheet = workbook.getWorksheet("Learners");
  const collectionsSheet = workbook.getWorksheet("Collections");
  const issues: ImportIssue[] = [];
  if (!learnersSheet) issues.push({ sheet: "Learners", row: 1, field: "Worksheet", message: "Worksheet named Learners is required." });
  if (!collectionsSheet) issues.push({ sheet: "Collections", row: 1, field: "Worksheet", message: "Worksheet named Collections is required." });
  if (!learnersSheet || !collectionsSheet) return { learners: [], collections: [], issues };

  const learnerColumns = headerMap(learnersSheet, learnerHeaders, "Learners", issues);
  const collectionColumns = headerMap(collectionsSheet, collectionHeaders, "Collections", issues);
  if (issues.length) return { learners: [], collections: [], issues };

  const learners: HistoricLearner[] = [];
  for (let number = 4; number <= learnersSheet.rowCount; number += 1) {
    const row = rowValues(learnersSheet, number);
    if (!populated(row)) continue;
    const studentId = requiredText(value(row, learnerColumns, "Student ID"), "Learners", number, "Student ID", issues);
    const learnerName = requiredText(value(row, learnerColumns, "Learner name"), "Learners", number, "Learner name", issues);
    const email = requiredText(value(row, learnerColumns, "Company email"), "Learners", number, "Company email", issues).toLowerCase();
    if (email && !emailPattern.test(email)) issues.push({ sheet: "Learners", row: number, field: "Company email", message: "Enter a valid company email." });
    const programme = requiredText(value(row, learnerColumns, "Programme"), "Learners", number, "Programme", issues);
    const batchName = requiredText(value(row, learnerColumns, "Batch name"), "Learners", number, "Batch name", issues);
    const salesAgentEmail = requiredText(value(row, learnerColumns, "Sales Agent email"), "Learners", number, "Sales Agent email", issues).toLowerCase();
    const operationsOwnerEmail = value(row, learnerColumns, "Operations Owner email").toLowerCase();
    const saleDate = dateOnly(value(row, learnerColumns, "Sale date"), "Learners", number, "Sale date", issues, true) ?? "";
    const agreedFeePaise = money(value(row, learnerColumns, "Agreed course fee (INR)"), "Learners", number, "Agreed course fee (INR)", issues, true) ?? 0;
    const paymentPlan = value(row, learnerColumns, "Payment plan") as HistoricLearner["paymentPlan"];
    if (paymentPlan !== "EMI" && paymentPlan !== "Full payment" && paymentPlan !== "Pay after placement") issues.push({ sheet: "Learners", row: number, field: "Payment plan", message: "Use EMI, Full payment, or Pay after placement." });
    const initialAmountPaise = money(value(row, learnerColumns, "Initial amount paid (INR)"), "Learners", number, "Initial amount paid (INR)", issues, true) ?? 0;
    const monthlyEmiPaise = money(value(row, learnerColumns, "Monthly EMI (INR)"), "Learners", number, "Monthly EMI (INR)", issues, paymentPlan === "EMI") ?? 0;
    const tenureText = value(row, learnerColumns, "EMI tenure (months)");
    const emiTenureMonths = tenureText ? Number(tenureText) : 0;
    if (paymentPlan === "EMI" && (!Number.isInteger(emiTenureMonths) || emiTenureMonths < 1 || emiTenureMonths > 120)) issues.push({ sheet: "Learners", row: number, field: "EMI tenure (months)", message: "EMI tenure must be a whole number between 1 and 120." });
    const emiStartsOn = monthOnly(value(row, learnerColumns, "EMI starts"), "Learners", number, "EMI starts", issues, paymentPlan === "EMI");
    const onboardingStatus = value(row, learnerColumns, "Onboarding status") as HistoricLearner["onboardingStatus"];
    if (!(["Not started", "Pending", "Onboarded"] as const).includes(onboardingStatus)) issues.push({ sheet: "Learners", row: number, field: "Onboarding status", message: "Use Not started, Pending, or Onboarded." });
    const onboardingCompletedDate = dateOnly(value(row, learnerColumns, "Onboarding completed date"), "Learners", number, "Onboarding completed date", issues, onboardingStatus === "Onboarded");
    const trainerCentralAccess = value(row, learnerColumns, "TrainerCentral access") as HistoricLearner["trainerCentralAccess"];
    if (!(["Not granted", "Invited", "Granted"] as const).includes(trainerCentralAccess)) issues.push({ sheet: "Learners", row: number, field: "TrainerCentral access", message: "Use Not granted, Invited, or Granted." });
    const lifecycle = value(row, learnerColumns, "Learner lifecycle") as HistoricLearner["lifecycle"];
    if (!(["Active", "Future onboarding", "Dropped off"] as const).includes(lifecycle)) issues.push({ sheet: "Learners", row: number, field: "Learner lifecycle", message: "Use Active, Future onboarding, or Dropped off." });
    const reasonRaw = value(row, learnerColumns, "Drop-off reason").trim().toLowerCase().replaceAll(" ", "_").replaceAll("/", "_");
    const dropOffReason = reasonRaw as DropOffReason | "";
    const dropOffDate = dateOnly(value(row, learnerColumns, "Drop-off date"), "Learners", number, "Drop-off date", issues, lifecycle === "Dropped off");
    if (lifecycle === "Dropped off" && !dropOffReasons.includes(dropOffReason as DropOffReason)) issues.push({ sheet: "Learners", row: number, field: "Drop-off reason", message: "Use an approved drop-off reason from the template." });
    if (lifecycle !== "Dropped off" && (dropOffReason || dropOffDate)) issues.push({ sheet: "Learners", row: number, field: "Drop-off details", message: "Drop-off details are allowed only for Dropped off learners." });
    if (initialAmountPaise > agreedFeePaise) issues.push({ sheet: "Learners", row: number, field: "Initial amount paid (INR)", message: "Initial amount cannot exceed the agreed course fee." });
    if (paymentPlan === "Pay after placement" && initialAmountPaise !== 100_000) issues.push({ sheet: "Learners", row: number, field: "Initial amount paid (INR)", message: "Pay after placement learners must record the current ₹1,000 initial payment only." });
    learners.push({ studentId, learnerName, email, programme, batchName, salesAgentEmail, operationsOwnerEmail, saleDate, agreedFeePaise, paymentPlan, initialAmountPaise, monthlyEmiPaise, emiTenureMonths, emiStartsOn, onboardingStatus, onboardingCompletedDate, trainerCentralAccess, lifecycle, dropOffReason: dropOffReason || undefined, dropOffDate, notes: value(row, learnerColumns, "Notes") });
  }

  const collections: HistoricCollection[] = [];
  for (let number = 4; number <= collectionsSheet.rowCount; number += 1) {
    const row = rowValues(collectionsSheet, number);
    if (!populated(row)) continue;
    const studentId = requiredText(value(row, collectionColumns, "Student ID"), "Collections", number, "Student ID", issues);
    const collectionMonth = monthOnly(value(row, collectionColumns, "Collection month"), "Collections", number, "Collection month", issues, true) ?? "";
    const status = value(row, collectionColumns, "Collection status") as HistoricCollection["status"];
    if (!(["Paid", "Part paid", "Pending", "Waived"] as const).includes(status)) issues.push({ sheet: "Collections", row: number, field: "Collection status", message: "Use Paid, Part paid, Pending, or Waived." });
    const paidOn = dateOnly(value(row, collectionColumns, "Paid on"), "Collections", number, "Paid on", issues, status === "Paid" || status === "Part paid");
    const amountPaise = money(value(row, collectionColumns, "Amount collected (INR)"), "Collections", number, "Amount collected (INR)", issues, status === "Paid" || status === "Part paid");
    if ((status === "Pending" || status === "Waived") && amountPaise !== undefined) issues.push({ sheet: "Collections", row: number, field: "Amount collected (INR)", message: "Leave amount blank for Pending or Waived collections." });
    collections.push({ studentId, collectionMonth, paidOn, amountPaise, status, paymentReference: value(row, collectionColumns, "Payment reference") || undefined, notes: value(row, collectionColumns, "Notes") });
  }
  return { learners, collections, issues };
}

export async function validateHistoricImport(buffer: Buffer): Promise<{ parsed: HistoricImport; preview: HistoricImportPreview }> {
  const parsed = await parseHistoricWorkbook(buffer);
  const issues = [...parsed.issues];
  const [users, batches, formerStaff] = await Promise.all([listUsers(), listBatches(undefined, true), listFormerStaff()]);
  const usersByEmail = new Map(users.map((user) => [user.email.toLowerCase(), user]));
  const batchesByName = new Map(batches.map((batch) => [`${batch.programKey}|${batch.name.toLowerCase()}`, batch]));
  const ids = new Set<string>();
  const emails = new Set<string>();
  const importedIds = new Set(parsed.learners.map((learner) => learner.studentId));
  for (const learner of parsed.learners) {
    const row = findRow(parsed.learners, learner) + 4;
    if (ids.has(learner.studentId.toLowerCase())) issues.push({ sheet: "Learners", row, field: "Student ID", message: "Student ID must be unique in this workbook." });
    ids.add(learner.studentId.toLowerCase());
    if (emails.has(learner.email)) issues.push({ sheet: "Learners", row, field: "Company email", message: "Company email must be unique in this workbook." });
    emails.add(learner.email);
    const programKey = historicProgramKey(learner.programme);
    if (!getProgram(programKey)) issues.push({ sheet: "Learners", row, field: "Programme", message: "Programme does not match a WrenchWise programme." });
    if (!batchesByName.has(`${programKey}|${learner.batchName.toLowerCase()}`)) issues.push({ sheet: "Learners", row, field: "Batch name", message: "Batch name does not match an existing batch for this programme." });
    const salesOwner = resolveHistoricSalesOwner(learner.salesAgentEmail, users, formerStaff);
    if ("error" in salesOwner) issues.push({ sheet: "Learners", row, field: "Sales Agent email", message: salesOwner.error });
    if (learner.operationsOwnerEmail) validateOwner(usersByEmail, learner.operationsOwnerEmail, "Operations Owner email", row, issues, ["ops_manager", "ops_associate", "operations"]);
  }
  const references = new Set<string>();
  const paidByStudent = new Map<string, number>();
  for (const collection of parsed.collections) {
    const row = findRow(parsed.collections, collection) + 4;
    if (!importedIds.has(collection.studentId)) issues.push({ sheet: "Collections", row, field: "Student ID", message: "Student ID must exist in the uploaded Learners sheet." });
    if (collection.paymentReference) {
      const key = collection.paymentReference.toLowerCase();
      if (references.has(key)) issues.push({ sheet: "Collections", row, field: "Payment reference", message: "Payment reference must not repeat in this workbook." });
      references.add(key);
    }
    if (collection.amountPaise) paidByStudent.set(collection.studentId, (paidByStudent.get(collection.studentId) ?? 0) + collection.amountPaise);
  }
  for (const learner of parsed.learners) {
    const paid = learner.initialAmountPaise + (learner.paymentPlan === "Pay after placement" || learner.lifecycle === "Dropped off" ? 0 : (paidByStudent.get(learner.studentId) ?? 0));
    if (paid > learner.agreedFeePaise) issues.push({ sheet: "Learners", row: findRow(parsed.learners, learner) + 4, field: "Collections", message: "Initial amount plus paid collections cannot exceed the agreed course fee." });
  }
  const preview = { valid: issues.length === 0, learnerCount: parsed.learners.length, collectionCount: parsed.collections.length, paidCollectionCount: parsed.collections.filter((collection) => collection.amountPaise).length, pendingCollectionCount: parsed.collections.filter((collection) => collection.status === "Pending").length, issues };
  return { parsed: { ...parsed, issues }, preview };
}

function findRow<T>(items: T[], item: T) { return items.indexOf(item); }

type HistoricSalesOwnerResolution = { currentSalesOwnerEmail: string; historicSalesOwner?: NonNullable<Ticket["historicSalesOwner"]> } | { error: string };

export function resolveHistoricSalesOwner(salesAgentEmail: string, users: Pick<LocalUser, "email" | "fullName" | "role" | "active">[], formerStaff: FormerStaffMember[], recoveryOwnerEmail?: string): HistoricSalesOwnerResolution {
  const email = salesAgentEmail.trim().toLowerCase();
  const activeSalesOwner = users.find((user) => user.email.toLowerCase() === email && user.active && ["sales_manager", "sales_associate", "sales"].includes(user.role));
  if (activeSalesOwner) return { currentSalesOwnerEmail: activeSalesOwner.email };
  const formerSalesOwner = formerStaff.find((person) => person.email.toLowerCase() === email);
  const salesRecoveryOwner = users.find((user) => user.active && user.role === "sales_manager")
    ?? users.find((user) => user.active && user.email.toLowerCase() === recoveryOwnerEmail?.toLowerCase());
  if (formerSalesOwner && salesRecoveryOwner) return { currentSalesOwnerEmail: salesRecoveryOwner.email, historicSalesOwner: { fullName: formerSalesOwner.fullName, email: formerSalesOwner.email, role: "former_sales" as const, departedAt: formerSalesOwner.departedAt } };
  if (formerSalesOwner) return { error: "An active Sales Manager is required as the recovery owner for a former Sales member." };
  if (salesRecoveryOwner) return { currentSalesOwnerEmail: salesRecoveryOwner.email, historicSalesOwner: { fullName: "Historic Sales owner", email, role: "historic_sales" as const } };
  return { error: "An active Sales Manager is required as the recovery owner for historic Sales ownership." };
}

function validateOwner(users: Map<string, Pick<LocalUser, "active" | "role">>, email: string, field: string, row: number, issues: ImportIssue[], roles: LocalUser["role"][]) {
  const owner = users.get(email);
  if (!owner || !owner.active || !roles.includes(owner.role)) issues.push({ sheet: "Learners", row, field, message: `${field} must match an active ${roles[0].startsWith("sales") ? "Sales" : "Operations"} user in the portal.` });
}

function ticketStatusFor(learner: HistoricLearner): TicketStatus {
  if (learner.lifecycle === "Dropped off") return "dropped_off";
  if (learner.lifecycle === "Future onboarding") return "future_onboarding";
  if (learner.onboardingStatus === "Onboarded") return "onboarded";
  return "new";
}

function outcomeStatusFor(learner: HistoricLearner): LearnerOutcomeStatus {
  if (learner.lifecycle === "Future onboarding") return "future_onboarding";
  if (learner.lifecycle === "Dropped off") return "dropped_off";
  return learner.onboardingStatus === "Not started" ? "not_started" : "active";
}

export async function importHistoricData(parsed: HistoricImport, filename: string, actorEmail: string) {
  const sql = database();
  if (!sql) throw new Error("Historic imports require the Neon database connection. Add DATABASE_URL before importing.");
  const importId = `IMP-${randomBytes(5).toString("hex").toUpperCase()}`;
  const importedAt = new Date().toISOString();
  const [batches, users, formerStaff] = await Promise.all([listBatches(undefined, true), listUsers(), listFormerStaff()]);
  const batchByKey = new Map(batches.map((batch) => [`${batch.programKey}|${batch.name.toLowerCase()}`, batch]));
  const ticketByStudentId = new Map<string, string>();
  await sql.transaction((tx) => {
    const queries = [tx`INSERT INTO historic_imports (id, source_filename, learner_count, collection_count, imported_by, imported_at) VALUES (${importId}, ${filename}, ${parsed.learners.length}, ${parsed.collections.length}, ${actorEmail}, ${importedAt})`];
    for (const learner of parsed.learners) {
      const id = `HIST-${randomBytes(8).toString("hex").toUpperCase()}`;
      const programKey = historicProgramKey(learner.programme);
      const program = getProgram(programKey);
      const batch = batchByKey.get(`${programKey}|${learner.batchName.toLowerCase()}`) as Batch;
      const salesOwner = resolveHistoricSalesOwner(learner.salesAgentEmail, users, formerStaff, actorEmail);
      if ("error" in salesOwner) throw new Error(`Cannot import ${learner.studentId}: ${salesOwner.error}`);
      const ticket: Ticket = {
        id, reference: `WW-HIST-${learner.studentId}`, studentId: learner.studentId, status: ticketStatusFor(learner), createdAt: `${learner.saleDate}T00:00:00.000Z`, createdBy: actorEmail,
        salesOwnerEmail: salesOwner.currentSalesOwnerEmail, historicSalesOwner: salesOwner.historicSalesOwner, opsOwnerEmail: learner.operationsOwnerEmail || undefined, studentName: learner.learnerName, email: learner.email, phone: "Not imported", program: program?.name ?? learner.programme, programKey,
        programFeePaise: program?.feePaise ?? learner.agreedFeePaise, discountPaise: Math.max(0, (program?.feePaise ?? learner.agreedFeePaise) - learner.agreedFeePaise), agreedPricePaise: learner.agreedFeePaise, initialPaymentPaise: learner.initialAmountPaise,
        paymentId: "", paymentPlan: learner.paymentPlan === "EMI" ? { kind: "emi", monthlyInstallmentPaise: learner.monthlyEmiPaise, tenureMonths: learner.emiTenureMonths, startsOn: learner.emiStartsOn, scheduledTotalPaise: Math.max(0, learner.agreedFeePaise - learner.initialAmountPaise) } : learner.paymentPlan === "Pay after placement" ? { kind: "pay_after_placement" } : { kind: "full_payment" }, paymentCommitment: learner.lifecycle === "Dropped off" ? "Dropped off · historic payment record retained" : learner.paymentPlan === "EMI" ? `EMI ₹${(learner.monthlyEmiPaise / 100).toLocaleString("en-IN")} × ${learner.emiTenureMonths}` : learner.paymentPlan === "Pay after placement" ? "Pay after placement · ₹1,000 initial payment recorded; no EMI is due while in progress" : "Full payment", specialInstructions: learner.notes, trainerExpectations: "", batchTiming: "Historic import", prerequisiteConfirmation: "Historic import", nextAction: learner.lifecycle === "Dropped off" ? "Historic drop-off retained" : learner.onboardingStatus === "Onboarded" ? "Historic record imported" : "Continue onboarding", dropOffReason: learner.lifecycle === "Dropped off" ? learner.dropOffReason : undefined, dropOffDate: learner.lifecycle === "Dropped off" ? learner.dropOffDate : undefined, dropOffNotes: learner.lifecycle === "Dropped off" ? learner.notes || undefined : undefined,
        onboarding: { callCompleted: learner.onboardingStatus === "Onboarded", callOutcome: "Historic import", followUpAttempts: 0, batchId: batch.id, batchAssignment: batch.name, futureBatch: learner.lifecycle === "Future onboarding", clarityRequired: false, notes: learner.notes, updatedAt: learner.onboardingCompletedDate, updatedBy: actorEmail },
        trainerCentral: { status: learner.trainerCentralAccess === "Granted" ? "enrolled" : learner.trainerCentralAccess === "Invited" ? "invited" : "not_enrolled", batchId: batch.id, courseId: batchTrainerCentralCourseIds(batch)[0] ?? "" }, trainerCentralEnrollments: batchTrainerCentralCourseIds(batch).map((courseId) => ({ status: learner.trainerCentralAccess === "Granted" ? "enrolled" : learner.trainerCentralAccess === "Invited" ? "invited" : "not_enrolled", batchId: batch.id, courseId })),
        comments: [], communications: [], activity: [{ id: `import-${importId}`, type: "submitted", body: `Historic learner imported from ${filename}.${salesOwner.historicSalesOwner ? ` Original Sales owner: ${salesOwner.historicSalesOwner.fullName} (former staff); current Sales recovery owner: ${salesOwner.currentSalesOwnerEmail}.` : ""}`, createdAt: importedAt, actor: actorEmail }],
      };
      ticketByStudentId.set(learner.studentId, id);
      queries.push(tx`INSERT INTO tickets (id, student_id, status, created_at, email, phone, sales_owner_email, ops_owner_email, payment_id, payload) VALUES (${ticket.id}, ${ticket.studentId}, ${ticket.status}, ${ticket.createdAt}, ${ticket.email}, ${ticket.phone}, ${ticket.salesOwnerEmail}, ${ticket.opsOwnerEmail || null}, ${null}, ${JSON.stringify(ticket)}::jsonb)`);
      queries.push(tx`INSERT INTO learner_outcomes (ticket_id, status, drop_off_reason, drop_off_date, notes, updated_by, updated_at) VALUES (${id}, ${outcomeStatusFor(learner)}, ${learner.dropOffReason || null}, ${learner.dropOffDate || null}, ${learner.notes}, ${actorEmail}, ${importedAt})`);
      if (learner.paymentPlan === "EMI") queries.push(tx`INSERT INTO payment_plans (id, ticket_id, version, agreed_total_paise, scheduled_total_paise, monthly_installment_paise, tenure_months, starts_on, source, note, created_by) VALUES (${`PLAN-${randomBytes(6).toString("hex").toUpperCase()}`}, ${id}, 1, ${learner.agreedFeePaise}, ${Math.max(0, learner.agreedFeePaise - learner.initialAmountPaise)}, ${learner.monthlyEmiPaise}, ${learner.emiTenureMonths}, ${learner.emiStartsOn || null}, 'historic_import', ${learner.notes}, ${actorEmail})`);
      if (learner.initialAmountPaise > 0) queries.push(tx`INSERT INTO payment_ledger_entries (id, ticket_id, installment_key, amount_paise, paid_on, payment_reference, payment_method, entry_type, note, created_by) VALUES (${`LED-${randomBytes(6).toString("hex").toUpperCase()}`}, ${id}, 'initial', ${learner.initialAmountPaise}, ${learner.initialPaymentDate || learner.saleDate}, ${learner.initialPaymentReference || `INITIAL-${learner.studentId}`}, 'Historic import', 'historic_import', ${learner.initialPaymentNote || 'Initial amount imported from historic data.'}, ${actorEmail})`);
    }
    const learnerByStudentId = new Map(parsed.learners.map((learner) => [learner.studentId, learner]));
    for (const collection of parsed.collections) {
      if (!collection.amountPaise || !collection.paidOn) continue;
      const learner = learnerByStudentId.get(collection.studentId);
      // PAP is deferred until placement; dropped-off learner payments remain part of the permanent ledger.
      if (learner?.paymentPlan === "Pay after placement") continue;
      const ticketId = ticketByStudentId.get(collection.studentId);
      if (!ticketId) continue;
      queries.push(tx`INSERT INTO payment_ledger_entries (id, ticket_id, installment_key, amount_paise, paid_on, payment_reference, payment_method, entry_type, note, created_by) VALUES (${`LED-${randomBytes(6).toString("hex").toUpperCase()}`}, ${ticketId}, ${collection.installmentKey || null}, ${collection.amountPaise}, ${collection.paidOn}, ${collection.paymentReference || null}, 'Historic import', 'historic_import', ${collection.notes || `Collection month ${collection.collectionMonth}`}, ${actorEmail})`);
    }
    return queries;
  });
  return { importId, learnerCount: parsed.learners.length, collectionCount: parsed.collections.filter((collection) => collection.amountPaise).length, ticketIds: Object.fromEntries(ticketByStudentId) };
}

export async function listHistoricImports(): Promise<HistoricImportHistory> {
  const sql = database();
  if (!sql) return { imports: [], migrationRequired: false };
  try {
    const rows = await sql`SELECT id, source_filename, learner_count, collection_count, imported_by, imported_at FROM historic_imports ORDER BY imported_at DESC LIMIT 10`;
    return { imports: rows.map((row) => ({ id: String(row.id), sourceFilename: String(row.source_filename), learnerCount: Number(row.learner_count), collectionCount: Number(row.collection_count), importedBy: String(row.imported_by), importedAt: String(row.imported_at) })), migrationRequired: false };
  } catch (error) {
    const details = error instanceof Error ? error : undefined;
    const code = typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";
    if (code === "42P01" && details?.message.includes("historic_imports")) return { imports: [], migrationRequired: true };
    throw error;
  }
}
