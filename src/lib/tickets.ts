import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";

import { isWrenchWiseEmail, listUsers, type LocalUser } from "./auth.ts";
import { batchTrainerCentralCourseIds, listBatches } from "./batches.ts";
import { database } from "./database.ts";
import { getProgram, programs, resolveProgramKey } from "./programs.ts";
import { getSharedOperationsInboxMessages, getZohoReplies, sendZohoEmail, sendZohoEmailAs, type ZohoInboxMessage } from "./zoho.ts";
import { grantTrainerCentralAccess } from "./trainercentral.ts";
import { canEditOperationsTicket } from "./roles.ts";
import { validateLearnerOutcome, type DropOffReason } from "./learner-records.ts";
import { isSlaDue, isSlaEscalated, listSlaPolicies } from "./sla-policies.ts";
import { claimSlaAlert, enqueueEmailJob, persistOperationsRecords } from "./operations-core.ts";

const ticketsFile = `${process.cwd()}/.data/tickets.json`;

export type TicketStatus = "new" | "onboarded" | "future_onboarding" | "pending_clarity" | "dropped_off";
export type TicketQueue = "live" | "monitoring";
export type TicketComment = { id: string; body: string; createdAt: string; createdBy: string; createdByRole: LocalUser["role"] };
export type TicketActivity = { id: string; type: "submitted" | "comment" | "assignment" | "communication" | "status" | "onboarding" | "trainercentral" | "work_item" | "sla" | "collection"; body: string; createdAt: string; actor: string };
export type TicketWorkItem = { id: string; title: string; type: "sales_clarification" | "operations_follow_up" | "collections_follow_up"; ownerEmail: string; dueAt?: string; dueOn?: string; status: "open" | "completed"; createdAt: string; createdBy: string; completedAt?: string; completedBy?: string };

/** Work ownership follows the selected team; collections is handled by the Operations team in the current role model. */
export function isWorkItemTeamMember(type: TicketWorkItem["type"], role: LocalUser["role"]) {
  if (type === "sales_clarification") return ["sales_manager", "sales_associate", "sales"].includes(role);
  return ["ops_manager", "ops_associate", "operations"].includes(role);
}
export type TicketOnboarding = { callCompleted: boolean; callOutcome: string; followUpAttempts: number; batchId: string; batchAssignment: string; futureBatch: boolean; clarityRequired: boolean; notes: string; updatedAt?: string; updatedBy?: string };
export type TrainerCentralEnrollmentStatus = "not_enrolled" | "invited" | "enrolled" | "partially_enrolled" | "failed";
export type TrainerCentralEnrollment = { status: TrainerCentralEnrollmentStatus; batchId: string; courseId: string; memberId?: string; userId?: string; updatedAt?: string; error?: string };
export type TicketCommunication = { id: string; direction: "outbound" | "inbound"; status: "draft" | "pending_connection" | "sending" | "sent" | "received" | "failed"; toAddress: string; fromAddress?: string; subject: string; bodyHtml: string; bodyText: string; attachmentNames: string[]; createdAt: string; actor: string; externalMessageId?: string; threadId?: string; sendAttemptId?: string; error?: string; origin?: "mail_centre"; mailCentreSendId?: string; ccAddresses?: string[]; bccAddresses?: string[] };
export type TicketPaymentPlan = { kind: "full_payment" | "emi" | "pay_after_placement"; monthlyInstallmentPaise?: number; tenureMonths?: number; startsOn?: string; scheduledTotalPaise?: number };
export type HistoricMigrationContext = { reviewId: string; sourceBatchName: string; paymentPlan: "EMI" | "Full payment" | "Pay after placement"; monthlyEmiPaise?: number; sourceSaleDate?: string };
export type SharedInboxItem = { id: string; messageId: string; fromAddress: string; toAddress: string; subject: string; bodyHtml: string; receivedAt: string; hasAttachment: boolean; ticketId?: string; assignedTo?: string; matchStatus: "matched" | "needs_matching" | "ignored"; matchReason: string };

export type Ticket = {
  id: string;
  reference: string;
  studentId: string;
  status: TicketStatus;
  createdAt: string;
  createdBy: string;
  salesOwnerEmail: string;
  historicSalesOwner?: { fullName: string; email: string; role: "former_sales" | "historic_sales"; departedAt?: string };
  opsOwnerEmail?: string;
  onboardingSlaAlertedAt?: string;
  slaAlerts?: Record<string, string>;
  studentName: string;
  email: string;
  phone: string;
  program: string;
  programKey: string;
  programFeePaise: number;
  discountPaise: number;
  agreedPricePaise: number;
  initialPaymentPaise: number;
  paymentId: string;
  paymentCommitment: string;
  paymentPlan?: TicketPaymentPlan;
  /** Historic source facts are retained so Operations can complete a partial migration safely. */
  historicMigration?: HistoricMigrationContext;
  specialInstructions: string;
  trainerExpectations: string;
  batchTiming: string;
  prerequisiteConfirmation: string;
  nextAction: string;
  onboarding: TicketOnboarding;
  trainerCentral: TrainerCentralEnrollment;
  trainerCentralEnrollments?: TrainerCentralEnrollment[];
  comments: TicketComment[];
  activity: TicketActivity[];
  communications: TicketCommunication[];
  workItems?: TicketWorkItem[];
  dropOffReason?: DropOffReason;
  dropOffDate?: string;
  dropOffNotes?: string;
  revision?: number;
  /** Test-only records are removed from every operational projection but retained for append-only audit safety. */
  archivedAt?: string;
  archivedReason?: "test_data";
};

export const approvedTestTicketIds = [
  "WW-20261016-895B24",
  "WW-20261102-2A24BD",
  "WW-20261021-9356F5",
  "WW-20261021-E46310",
  "WW-20260923-6D8DBC",
] as const;

/** The initial payment is an immutable sale-time ledger payment, not an EMI. */
export function initialPaymentLedgerDetails() {
  return {
    paymentMethod: "Sales intake",
    entryType: "payment",
    note: "Initial amount recorded at sale.",
  } as const;
}

function normaliseTicket(ticket: Ticket) {
  const programKey = resolveProgramKey(ticket.programKey, ticket.program);
  const program = getProgram(programKey) ?? programs.find((item) => item.name === ticket.program);
  const programFeePaise = ticket.programFeePaise ?? program?.feePaise ?? ticket.agreedPricePaise;
  return {
    ...ticket,
    status: ticket.status === ("submitted" as TicketStatus) ? "new" : ticket.status,
    reference: ticket.reference ?? `WW-${ticket.id.replace(/^WW-/, "").slice(0, 6)}-${ticket.id.slice(-4)}`,
    studentId: ticket.studentId ?? `LEGACY-${ticket.id}`,
    salesOwnerEmail: ticket.salesOwnerEmail ?? ticket.createdBy,
    onboardingSlaAlertedAt: ticket.onboardingSlaAlertedAt,
    slaAlerts: ticket.slaAlerts ?? {},
    programKey,
    programFeePaise,
    discountPaise: ticket.discountPaise ?? Math.max(0, programFeePaise - ticket.agreedPricePaise),
    comments: ticket.comments ?? [],
    activity: deduplicateActivity(ticket.activity ?? [{ id: `legacy-${ticket.id}`, type: "submitted" as const, body: "Sale submitted", createdAt: ticket.createdAt, actor: ticket.createdBy }]),
    communications: deduplicateCommunications(ticket.communications ?? []),
    workItems: ticket.workItems ?? [],
    revision: ticket.revision ?? 0,
    onboarding: ticket.onboarding ? { ...ticket.onboarding, batchId: ticket.onboarding.batchId ?? "" } : { callCompleted: false, callOutcome: "", followUpAttempts: 0, batchId: "", batchAssignment: "", futureBatch: false, clarityRequired: false, notes: "" },
    trainerCentral: ticket.trainerCentral ?? { status: "not_enrolled", batchId: "", courseId: "" },
    trainerCentralEnrollments: ticket.trainerCentralEnrollments,
  };
}

/** Keeps older one-course tickets readable while bundle batches track each course separately. */
export function ticketTrainerCentralEnrollments(ticket: Pick<Ticket, "trainerCentral" | "trainerCentralEnrollments">, courseIds: string[] = []) {
  const existing = ticket.trainerCentralEnrollments?.length ? ticket.trainerCentralEnrollments : [ticket.trainerCentral];
  const targets = [...new Set(courseIds.filter(Boolean))];
  if (!targets.length) return existing;
  return targets.map((courseId) => existing.find((entry) => entry.courseId === courseId) ?? { status: "not_enrolled" as const, batchId: ticket.trainerCentral.batchId, courseId });
}

export function trainerCentralOverallStatus(enrollments: TrainerCentralEnrollment[]): TrainerCentralEnrollmentStatus {
  const mapped = enrollments.filter((entry) => entry.courseId);
  if (!mapped.length) return "not_enrolled";
  if (mapped.every((entry) => entry.status === "enrolled")) return "enrolled";
  if (mapped.some((entry) => entry.status === "enrolled")) return "partially_enrolled";
  if (mapped.some((entry) => entry.status === "failed")) return "failed";
  if (mapped.some((entry) => entry.status === "invited")) return "invited";
  return "not_enrolled";
}

function applyTrainerCentralEnrollments(ticket: Ticket, enrollments: TrainerCentralEnrollment[]) {
  const primary = enrollments[0] ?? { status: "not_enrolled" as const, batchId: ticket.onboarding.batchId, courseId: "" };
  ticket.trainerCentralEnrollments = enrollments;
  ticket.trainerCentral = { ...primary, status: trainerCentralOverallStatus(enrollments) };
}

/** Reconciles changed batch mappings without creating a second learner or commercial record. */
export function reconcileTicketTrainerCentralMapping(ticket: Ticket, batchId: string, courseIds: string[], actor: string, updatedAt = new Date().toISOString()) {
  const targetCourseIds = [...new Set(courseIds.filter(Boolean))];
  const current = ticketTrainerCentralEnrollments(ticket);
  if (current.length === targetCourseIds.length && current.every((entry, index) => entry.courseId === targetCourseIds[index])) return false;
  const next = targetCourseIds.map((courseId) => {
    const existing = current.find((entry) => entry.courseId === courseId);
    return existing ? { ...existing, batchId } : { status: "not_enrolled" as const, batchId, courseId, updatedAt };
  });
  applyTrainerCentralEnrollments(ticket, next);
  ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "trainercentral", body: `TrainerCentral course mapping changed. Access is now tracked for ${targetCourseIds.length} mapped course${targetCourseIds.length === 1 ? "" : "s"}.`, createdAt: updatedAt, actor });
  return true;
}

/** Removes only identical sync duplicates; all distinct operational history is retained. */
function deduplicateActivity(activity: TicketActivity[]) {
  const seen = new Set<string>();
  return activity.filter((item) => {
    const key = `${item.type}\u0000${item.body}\u0000${item.createdAt}\u0000${item.actor}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function deduplicateCommunications(communications: TicketCommunication[]) {
  const externalIds = new Set<string>();
  return communications.filter((item) => {
    if (!item.externalMessageId) return true;
    if (externalIds.has(item.externalMessageId)) return false;
    externalIds.add(item.externalMessageId);
    return true;
  });
}

export async function readTickets(options?: { includeArchived?: boolean }): Promise<Ticket[]> {
  const sql = database();
  if (sql) {
    const rows = await sql`SELECT payload, revision FROM tickets ORDER BY created_at DESC`;
    const tickets = rows.map((row) => normaliseTicket({ ...(typeof row.payload === "string" ? JSON.parse(row.payload) : row.payload as Ticket), revision: Number(row.revision ?? 0) }));
    return options?.includeArchived ? tickets : tickets.filter((ticket) => !ticket.archivedAt);
  }
  try {
    const tickets = (JSON.parse(await readFile(ticketsFile, "utf8")) as Ticket[]).map(normaliseTicket);
    return options?.includeArchived ? tickets : tickets.filter((ticket) => !ticket.archivedAt);
  } catch {
    return [];
  }
}

export async function saveTicket(ticket: Ticket) {
  const sql = database();
  if (sql) {
    const nextRevision = (ticket.revision ?? 0) + 1;
    const payload = { ...ticket, revision: nextRevision };
    const rows = await sql`UPDATE tickets SET email = ${ticket.email}, phone = ${ticket.phone}, sales_owner_email = ${ticket.salesOwnerEmail}, ops_owner_email = ${ticket.opsOwnerEmail || null}, payment_id = ${ticket.paymentId || null}, payload = ${JSON.stringify(payload)}::jsonb, revision = revision + 1 WHERE id = ${ticket.id} AND revision = ${ticket.revision ?? 0} RETURNING revision`;
    if (!rows.length) throw new Error("This learner record was updated by another user. Reload it before making another change.");
    ticket.revision = Number(rows[0].revision);
    await persistOperationsRecords(ticket);
    return;
  }
  const tickets = await readTickets({ includeArchived: true });
  await writeFile(ticketsFile, JSON.stringify(tickets.map((item) => item.id === ticket.id ? ticket : item), null, 2), { mode: 0o600 });
}

let sharedInboxSchema: Promise<void> | undefined;
async function ensureSharedInboxSchema() {
  const sql = database();
  if (!sql) return;
  sharedInboxSchema ??= sql`CREATE TABLE IF NOT EXISTS shared_inbox_messages (
    id TEXT PRIMARY KEY,
    zoho_message_id TEXT NOT NULL UNIQUE,
    from_address TEXT NOT NULL,
    to_address TEXT NOT NULL,
    subject TEXT NOT NULL,
    body_html TEXT NOT NULL,
    received_at TIMESTAMPTZ NOT NULL,
    has_attachment BOOLEAN NOT NULL DEFAULT false,
    ticket_id TEXT REFERENCES tickets(id),
    assigned_to TEXT REFERENCES users(email),
    match_status TEXT NOT NULL CHECK (match_status IN ('matched', 'needs_matching', 'ignored')),
    match_reason TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    matched_at TIMESTAMPTZ
  )`.then(() => undefined);
  await sharedInboxSchema;
}

function mailboxAddress(value: string) {
  const bracketed = value.match(/<([^>]+)>/);
  return (bracketed?.[1] ?? value).trim().toLowerCase();
}

function inboundCommunication(message: ZohoInboxMessage): TicketCommunication {
  const bodyHtml = cleanEmailHtml(message.bodyHtml);
  return { id: randomBytes(5).toString("hex"), direction: "inbound", status: "received", fromAddress: mailboxAddress(message.fromAddress), toAddress: mailboxAddress(message.toAddress), subject: message.subject, bodyHtml, bodyText: emailText(bodyHtml), attachmentNames: message.hasAttachment ? ["Attachment available in Zoho Mail"] : [], createdAt: message.receivedAt, actor: mailboxAddress(message.fromAddress), externalMessageId: message.messageId, threadId: message.threadId };
}

export function matchSharedOperationsMessage(tickets: Ticket[], message: Pick<ZohoInboxMessage, "fromAddress" | "subject">) {
  const from = mailboxAddress(message.fromAddress);
  const subject = message.subject.toLowerCase();
  const referenceMatches = tickets.filter((ticket) => subject.includes(ticket.reference.toLowerCase()));
  if (referenceMatches.length === 1) {
    const ticket = referenceMatches[0];
    return mailboxAddress(ticket.email) === from
      ? { ticket, status: "matched" as const, reason: "Matched by ticket reference and registered learner email." }
      : { status: "needs_matching" as const, reason: "Ticket reference was present, but the sender is not the learner's registered email." };
  }
  if (referenceMatches.length > 1) return { status: "needs_matching" as const, reason: "More than one ticket reference matched this message." };
  const emailMatches = tickets.filter((ticket) => mailboxAddress(ticket.email) === from);
  if (emailMatches.length === 1) return { ticket: emailMatches[0], status: "matched" as const, reason: "Matched by the learner's registered email." };
  if (emailMatches.length > 1) return { status: "needs_matching" as const, reason: "This registered email belongs to more than one ticket; select the correct ticket." };
  return { status: "needs_matching" as const, reason: "No ticket matches the sender's registered email or ticket reference." };
}

async function persistSharedInboxMessage(message: ZohoInboxMessage, match: ReturnType<typeof matchSharedOperationsMessage> | { status: "ignored"; reason: string }) {
  const sql = database();
  if (!sql) return false;
  await ensureSharedInboxSchema();
  const status = match.status;
  const ticketId = "ticket" in match ? match.ticket?.id ?? null : null;
  const assignedTo = "ticket" in match ? match.ticket?.opsOwnerEmail ?? null : null;
  const rows = await sql`INSERT INTO shared_inbox_messages (id, zoho_message_id, from_address, to_address, subject, body_html, received_at, has_attachment, ticket_id, assigned_to, match_status, match_reason, matched_at)
    VALUES (${`INB-${randomBytes(7).toString("hex").toUpperCase()}`}, ${message.messageId}, ${mailboxAddress(message.fromAddress)}, ${mailboxAddress(message.toAddress)}, ${message.subject}, ${cleanEmailHtml(message.bodyHtml)}, ${message.receivedAt}, ${message.hasAttachment}, ${ticketId}, ${assignedTo}, ${status}, ${match.reason}, ${status === "matched" ? new Date().toISOString() : null})
    ON CONFLICT (zoho_message_id) DO NOTHING RETURNING id`;
  return rows.length === 1;
}

export async function listSharedInboxMessages() {
  const sql = database();
  if (!sql) return [] as SharedInboxItem[];
  await ensureSharedInboxSchema();
  const rows = await sql`SELECT id, zoho_message_id, from_address, to_address, subject, body_html, received_at, has_attachment, ticket_id, assigned_to, match_status, match_reason FROM shared_inbox_messages ORDER BY received_at DESC LIMIT 100`;
  return rows.map((row) => ({ id: String(row.id), messageId: String(row.zoho_message_id), fromAddress: String(row.from_address), toAddress: String(row.to_address), subject: String(row.subject), bodyHtml: String(row.body_html), receivedAt: String(row.received_at), hasAttachment: Boolean(row.has_attachment), ticketId: row.ticket_id ? String(row.ticket_id) : undefined, assignedTo: row.assigned_to ? String(row.assigned_to) : undefined, matchStatus: row.match_status as SharedInboxItem["matchStatus"], matchReason: String(row.match_reason) }));
}

async function reconcileSharedOperationsMessages(messages: ZohoInboxMessage[]) {
  const sql = database();
  if (!sql) return { added: 0, matched: 0, needsMatching: 0, skipped: 0 };
  await ensureSharedInboxSchema();
  const [tickets, users] = await Promise.all([readTickets(), listUsers()]);
  const internalAddresses = new Set(users.map((user) => user.email.toLowerCase()));
  let matched = 0; let needsMatching = 0; let skipped = 0;
  for (const message of messages) {
    if (internalAddresses.has(mailboxAddress(message.fromAddress))) {
      await persistSharedInboxMessage(message, { status: "ignored", reason: "Internal company message; not treated as learner communication." });
      skipped += 1;
      continue;
    }
    const match = matchSharedOperationsMessage(tickets, message);
    const claimed = await persistSharedInboxMessage(message, match);
    if (!claimed) { skipped += 1; continue; }
    if (match.status !== "matched" || !("ticket" in match) || !match.ticket) { needsMatching += 1; continue; }
    const ticket = match.ticket;
    if (!ticket.communications.some((item) => item.externalMessageId === message.messageId)) {
      ticket.communications.push(inboundCommunication(message));
      ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "communication", body: `Learner email received through operations@wrench-wise.com${ticket.opsOwnerEmail ? ` and routed to ${ticket.opsOwnerEmail}` : "; ticket is unassigned"}.`, createdAt: message.receivedAt, actor: mailboxAddress(message.fromAddress) });
      await saveTicket(ticket);
    }
    if (ticket.opsOwnerEmail) {
      await sendZohoEmail({ toAddress: ticket.opsOwnerEmail, subject: `Customer reply: ${ticket.reference}`, bodyHtml: `<p>A learner reply was received at <strong>operations@wrench-wise.com</strong> and added to ticket <strong>${ticket.reference}</strong>.</p><p><strong>${ticket.studentName}</strong><br/>${ticket.email}</p><p><a href="${process.env.APP_URL ?? "http://localhost:3000"}/tickets/${encodeURIComponent(ticket.id)}">Open ticket</a></p>`, files: [] }).catch(() => undefined);
    }
    matched += 1;
  }
  return { added: messages.length, matched, needsMatching, skipped };
}

/** Persists one authenticated Zoho Mail webhook event without making another Zoho API call. */
export async function ingestSharedOperationsInboxMessage(message: ZohoInboxMessage) {
  return reconcileSharedOperationsMessages([message]);
}

/** Manual fallback when a webhook was delayed or unavailable. */
export async function syncSharedOperationsInbox() {
  const sql = database();
  if (!sql) return { added: 0, matched: 0, needsMatching: 0, skipped: 0 };
  await ensureSharedInboxSchema();
  const knownRows = await sql`SELECT zoho_message_id FROM shared_inbox_messages`;
  const messages = await getSharedOperationsInboxMessages(new Set(knownRows.map((row) => String(row.zoho_message_id))));
  return reconcileSharedOperationsMessages(messages);
}

export async function manuallyMatchSharedInboxMessage(messageId: string, ticketId: string, user: LocalUser) {
  if (!['admin', 'ops_manager', 'operations'].includes(user.role)) throw new Error("Only the Administrator or Operations Manager can match shared inbox messages.");
  const sql = database();
  if (!sql) throw new Error("Shared inbox matching requires the Neon database.");
  await ensureSharedInboxSchema();
  const [row] = await sql`SELECT zoho_message_id, from_address, to_address, subject, body_html, received_at, has_attachment, match_status FROM shared_inbox_messages WHERE zoho_message_id = ${messageId}`;
  if (!row) throw new Error("Shared inbox message not found.");
  if (String(row.match_status) === "matched") throw new Error("This message is already matched to a ticket.");
  const ticket = (await readTickets()).find((item) => item.id === ticketId);
  if (!ticket) throw new Error("Select a valid ticket.");
  const message: ZohoInboxMessage = { messageId: String(row.zoho_message_id), fromAddress: String(row.from_address), toAddress: String(row.to_address), subject: String(row.subject), bodyHtml: String(row.body_html), receivedAt: String(row.received_at), hasAttachment: Boolean(row.has_attachment), folderId: "shared" };
  if (!ticket.communications.some((item) => item.externalMessageId === message.messageId)) {
    ticket.communications.push(inboundCommunication(message));
    ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "communication", body: `Shared Operations inbox email matched manually by ${user.email}.`, createdAt: new Date().toISOString(), actor: user.email });
    await saveTicket(ticket);
  }
  await sql`UPDATE shared_inbox_messages SET ticket_id = ${ticket.id}, assigned_to = ${ticket.opsOwnerEmail || null}, match_status = 'matched', match_reason = ${`Matched manually by ${user.email}.`}, matched_at = now() WHERE zoho_message_id = ${message.messageId}`;
}

function text(value: unknown, label: string, required = true) {
  const result = String(value ?? "").trim();
  if (required && !result) throw new Error(`${label} is required.`);
  return result;
}

function rupeesToPaise(value: unknown, label: string, required = true) {
  const raw = text(value, label, required);
  if (!raw && !required) return 0;
  const amount = Number(raw);
  if (!Number.isFinite(amount) || amount < 0) throw new Error(`${label} must be a valid non-negative amount.`);
  return Math.round(amount * 100);
}

export function parseSale(input: Record<string, unknown>) {
  const programKey = text(input.programKey, "Program");
  const program = getProgram(programKey);
  if (!program) throw new Error("Select a valid program.");
  const email = text(input.email, "Email").toLowerCase();
  if (!email.includes("@") || email.length > 200) throw new Error("Email must be valid.");
  const phone = text(input.phone, "Phone number");
  if (phone.replace(/\D/g, "").length < 7) throw new Error("Phone number must contain at least 7 digits.");
  const agreedPricePaise = rupeesToPaise(input.agreedPrice, "Agreed price");
  const initialPaymentPaise = rupeesToPaise(input.initialPayment, "Initial payment", false);
  const paymentPlanType = text(input.paymentPlanType, "Payment plan");
  const paymentPlan = paymentPlanType === "emi"
    ? { kind: "emi" as const, monthlyInstallmentPaise: 0, tenureMonths: Number(text(input.emiTenure, "EMI tenure")), startsOn: text(input.emiStartsOn, "EMI start month"), scheduledTotalPaise: 0 }
    : paymentPlanType === "full_payment" ? { kind: "full_payment" as const } : undefined;
  if (!paymentPlan) throw new Error("Select Full payment or EMI.");
  if (paymentPlan.kind === "emi") {
    if (!Number.isInteger(paymentPlan.tenureMonths) || paymentPlan.tenureMonths < 1 || paymentPlan.tenureMonths > 120) throw new Error("EMI tenure must be between 1 and 120 months.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(paymentPlan.startsOn)) throw new Error("Select the first EMI month.");
    const remainingPaise = agreedPricePaise - initialPaymentPaise;
    if (remainingPaise <= 0) throw new Error("An EMI plan needs a remaining balance after the initial payment.");
    paymentPlan.monthlyInstallmentPaise = Math.floor(remainingPaise / paymentPlan.tenureMonths);
    paymentPlan.scheduledTotalPaise = remainingPaise;
  } else if (initialPaymentPaise > agreedPricePaise) throw new Error("Initial payment cannot exceed the agreed fee.");
  return {
    studentName: text(input.studentName, "Student name"), email, phone,
    programKey, program: program.name,
    programFeePaise: program.feePaise,
    agreedPricePaise,
    discountPaise: program.feePaise - agreedPricePaise,
    initialPaymentPaise,
    paymentId: text(input.paymentId, "Payment ID", false),
    paymentCommitment: paymentPlan.kind === "emi" ? `EMI ₹${(paymentPlan.monthlyInstallmentPaise / 100).toLocaleString("en-IN")} × ${paymentPlan.tenureMonths} (final EMI agreed at sale)` : "Full payment",
    paymentPlan,
    specialInstructions: text(input.specialInstructions, "Special instructions", false),
    trainerExpectations: text(input.trainerExpectations, "Trainer expectations", false),
    batchTiming: text(input.batchTiming, "Batch / timing expectations"),
    prerequisiteConfirmation: text(input.prerequisiteConfirmation, "Prerequisite confirmation"),
  };
}

/** Chooses the least-loaded available Associate; ties are deterministic to keep routing fair and auditable. */
export function selectOperationsOwner(tickets: Ticket[], associates: Pick<LocalUser, "email" | "active">[]) {
  const candidates = associates.filter((person) => person.active).map((person) => ({
    ...person,
    liveWork: tickets.filter((ticket) => ticket.opsOwnerEmail?.toLowerCase() === person.email.toLowerCase() && ticketQueue(ticket) === "live").length,
    totalWork: tickets.filter((ticket) => ticket.opsOwnerEmail?.toLowerCase() === person.email.toLowerCase()).length,
  }));
  return candidates.sort((left, right) => left.liveWork - right.liveWork || left.totalWork - right.totalWork || left.email.localeCompare(right.email))[0];
}

export async function createTicket(input: Record<string, unknown>, createdBy: string, assignedOpsEmail?: string, readinessSnapshot?: Record<string, string | string[]>) {
  const sale = parseSale(input);
  if (sale.agreedPricePaise >= sale.programFeePaise) throw new Error("Agreed fee must be lower than the program fee.");
  const tickets = await readTickets();
  if (sale.paymentId && tickets.some((ticket) => ticket.paymentId === sale.paymentId)) {
    throw new Error("That payment ID is already recorded.");
  }
  const opsOwnerEmail = assignedOpsEmail ?? selectOperationsOwner(tickets, (await listUsers()).filter((user) => user.role === "ops_associate"))?.email;
  const date = new Date().toISOString();
  const id = `WW-${date.slice(0, 10).replaceAll("-", "")}-${randomBytes(3).toString("hex").toUpperCase()}`;
  const reference = `WW-${date.slice(2, 10).replaceAll("-", "")}-${randomBytes(2).toString("hex").toUpperCase()}`;
  const studentId = `WW-STU-${date.slice(0, 10).replaceAll("-", "")}-${randomBytes(3).toString("hex").toUpperCase()}`;
  const activity: TicketActivity[] = [{ id: randomBytes(5).toString("hex"), type: "submitted", body: "Sale submitted", createdAt: date, actor: createdBy }];
  if (opsOwnerEmail) activity.push({ id: randomBytes(5).toString("hex"), type: "assignment", body: `Assigned to Operations Associate ${opsOwnerEmail}`, createdAt: date, actor: createdBy });
  const readinessNote = readinessSnapshot && Object.keys(readinessSnapshot).length ? Object.entries(readinessSnapshot).map(([question, answer]) => `${question.replace(/^readiness_/, "").replaceAll("_", " ")}: ${Array.isArray(answer) ? answer.join(", ") : answer}`).join("; ") : "";
  const ticket: Ticket = { ...sale, id, reference, studentId, status: "new", createdAt: date, createdBy, salesOwnerEmail: createdBy, opsOwnerEmail, nextAction: "Validate sale details", specialInstructions: [sale.specialInstructions, readinessNote ? `Sales readiness snapshot: ${readinessNote}` : ""].filter(Boolean).join("\n\n"), comments: [], activity, communications: [], workItems: [], onboarding: { callCompleted: false, callOutcome: "", followUpAttempts: 0, batchId: "", batchAssignment: "", futureBatch: false, clarityRequired: false, notes: "" }, trainerCentral: { status: "not_enrolled", batchId: "", courseId: "" } };
  const sql = database();
  if (sql) {
    await sql.transaction((tx) => {
      const queries = [tx`INSERT INTO tickets (id, student_id, status, created_at, email, phone, sales_owner_email, ops_owner_email, payment_id, payload) VALUES (${ticket.id}, ${ticket.studentId}, ${ticket.status}, ${ticket.createdAt}, ${ticket.email}, ${ticket.phone}, ${ticket.salesOwnerEmail}, ${ticket.opsOwnerEmail || null}, ${ticket.paymentId || null}, ${JSON.stringify(ticket)}::jsonb)`];
      if (ticket.paymentPlan?.kind === "emi") queries.push(tx`INSERT INTO payment_plans (id, ticket_id, version, agreed_total_paise, scheduled_total_paise, monthly_installment_paise, tenure_months, starts_on, source, note, created_by) VALUES (${`PLAN-${randomBytes(6).toString("hex").toUpperCase()}`}, ${ticket.id}, 1, ${ticket.agreedPricePaise}, ${ticket.paymentPlan.scheduledTotalPaise!}, ${ticket.paymentPlan.monthlyInstallmentPaise!}, ${ticket.paymentPlan.tenureMonths!}, ${ticket.paymentPlan.startsOn!}, 'sales_initial', 'Plan captured at sale as the agreed contractual schedule.', ${createdBy})`);
      if (ticket.initialPaymentPaise > 0) {
        const ledger = initialPaymentLedgerDetails();
        queries.push(tx`INSERT INTO payment_ledger_entries (id, ticket_id, installment_key, amount_paise, paid_on, payment_reference, payment_method, entry_type, note, created_by) VALUES (${`LED-${randomBytes(6).toString("hex").toUpperCase()}`}, ${ticket.id}, 'initial', ${ticket.initialPaymentPaise}, ${ticket.createdAt.slice(0, 10)}, ${ticket.paymentId || null}, ${ledger.paymentMethod}, ${ledger.entryType}, ${ledger.note}, ${createdBy})`);
      }
      return queries;
    });
    await notifyTicketCreated(ticket);
    return ticket;
  }
  // ponytail: local files remain only for offline development; deployed environments must set DATABASE_URL.
  await mkdir(`${process.cwd()}/.data`, { recursive: true });
  await writeFile(ticketsFile, JSON.stringify([ticket, ...tickets], null, 2), { mode: 0o600 });
  await notifyTicketCreated(ticket);
  return ticket;
}

async function notifyTicketCreated(ticket: Ticket) {
  try {
    const messageId = await sendZohoEmail({
      toAddress: "operations@wrench-wise.com",
      subject: `New sale ticket ${ticket.reference}`,
      bodyHtml: `<p>A new closed sale was submitted.</p><p><strong>${ticket.reference}</strong> — ${ticket.studentName}<br/>${ticket.email}<br/>${ticket.program}</p>`,
      files: [],
    });
    ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "communication", body: "Operations mailbox notified", createdAt: new Date().toISOString(), actor: ticket.createdBy });
    ticket.communications.push({ id: randomBytes(5).toString("hex"), direction: "outbound", status: "sent", fromAddress: "operations@wrench-wise.com", toAddress: "operations@wrench-wise.com", subject: `New sale ticket ${ticket.reference}`, bodyHtml: "", bodyText: "New sale ticket notification", attachmentNames: [], createdAt: new Date().toISOString(), actor: "system", externalMessageId: messageId });
  } catch {
    await enqueueEmailJob({ ticketId: ticket.id, toAddress: "operations@wrench-wise.com", subject: `New sale ticket ${ticket.reference}`, bodyHtml: `<p>A new closed sale was submitted.</p><p><strong>${ticket.reference}</strong> — ${ticket.studentName}<br/>${ticket.email}<br/>${ticket.program}</p>`, dedupeKey: `sale-notice:${ticket.id}` });
    ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "communication", body: "Operations mailbox notification pending", createdAt: new Date().toISOString(), actor: ticket.createdBy });
  }
  if (ticket.opsOwnerEmail) await notifyAssignment(ticket, ticket.opsOwnerEmail).catch((error) => {
    ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "communication", body: `Assignment notification failed: ${error instanceof Error ? error.message : "Zoho Mail error"}`, createdAt: new Date().toISOString(), actor: "system" });
  });
  await saveTicket(ticket);
}

async function notifyAssignment(ticket: Ticket, assigneeEmail: string) {
  const subject = `Ticket assigned: ${ticket.reference}`;
  const bodyHtml = `<p>${ticket.reference} has been assigned to you.</p><p><strong>${ticket.studentName}</strong><br/>${ticket.program}</p><p><a href="${process.env.APP_URL ?? "http://localhost:3000"}/tickets/${encodeURIComponent(ticket.id)}">Open ticket</a></p>`;
  try {
    await sendZohoEmail({ toAddress: assigneeEmail, subject, bodyHtml, files: [] });
    ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "communication", body: `Assignment notification sent to ${assigneeEmail}`, createdAt: new Date().toISOString(), actor: "system" });
  } catch {
    await enqueueEmailJob({ ticketId: ticket.id, toAddress: assigneeEmail, subject, bodyHtml, dedupeKey: `assignment:${ticket.id}:${assigneeEmail}` });
    ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "communication", body: `Assignment notification queued for retry to ${assigneeEmail}`, createdAt: new Date().toISOString(), actor: "system" });
  }
}

export async function listTickets() {
  return readTickets();
}

export async function getTicket(id: string) {
  return (await readTickets()).find((item) => item.id === id) ?? null;
}

/** Retires only the approved development test records from all portal queues and reports. */
export async function archiveApprovedTestTickets(actor: LocalUser) {
  if (!['admin', 'ops_manager'].includes(actor.role)) throw new Error("Only the Administrator or Operations Manager can remove approved test records.");
  const allowed = new Set<string>(approvedTestTicketIds);
  const tickets = await readTickets({ includeArchived: true });
  const archived: string[] = [];
  for (const ticket of tickets) {
    if (!allowed.has(ticket.id) || ticket.archivedAt) continue;
    ticket.archivedAt = new Date().toISOString();
    ticket.archivedReason = "test_data";
    ticket.opsOwnerEmail = undefined;
    ticket.activity.push({ id: `test-retired-${randomBytes(5).toString("hex")}`, type: "status", body: "Development test learner retired from all operational queues and reports.", createdAt: ticket.archivedAt, actor: actor.email });
    await saveTicket(ticket);
    archived.push(ticket.id);
  }
  return archived;
}

/** A learner is waiting when their latest recorded ticket email has not received an Operations reply. */
export function isCustomerWaiting(ticket: Ticket) {
  const latest = [...ticket.communications].sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0];
  return latest?.direction === "inbound" && latest.status === "received";
}

export async function reassignOpsTicketsForRemoval(email: string, actor: string) {
  const from = email.toLowerCase();
  const tickets = await readTickets();
  const assigned = tickets.filter((ticket) => ticket.opsOwnerEmail === from);
  if (!assigned.length) return;
  const replacement = selectOperationsOwner(tickets.filter((ticket) => ticket.opsOwnerEmail !== from), (await listUsers()).filter((user) => user.role === "ops_associate" && user.email !== from));
  if (!replacement) {
    for (const ticket of assigned) {
      ticket.opsOwnerEmail = undefined;
      ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "assignment", body: "Operations owner access removed; learner left unassigned for Operations Manager allocation.", createdAt: new Date().toISOString(), actor });
      await saveTicket(ticket);
    }
    return;
  }
  for (const ticket of assigned) {
    ticket.opsOwnerEmail = replacement.email;
    ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "assignment", body: `Reassigned to Operations Associate ${replacement.email}`, createdAt: new Date().toISOString(), actor });
    await notifyAssignment(ticket, replacement.email).catch((error) => ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "communication", body: `Assignment notification failed: ${error instanceof Error ? error.message : "Zoho Mail error"}`, createdAt: new Date().toISOString(), actor: "system" }));
    await saveTicket(ticket);
  }
}

export async function assignTicket(id: string, assigneeEmail: string, user: LocalUser) {
  if (!["admin", "ops_manager", "operations"].includes(user.role)) throw new Error("Only the Administrator or Operations Manager can reassign tickets.");
  const ticket = (await readTickets()).find((item) => item.id === id);
  const assignee = (await listUsers()).find((candidate) => candidate.email === assigneeEmail.toLowerCase() && candidate.role === "ops_associate" && candidate.active);
  if (!ticket) throw new Error("Ticket not found.");
  if (!assignee) throw new Error("Select an active Operations Associate.");
  if (ticket.opsOwnerEmail === assignee.email) return;
  ticket.opsOwnerEmail = assignee.email;
  ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "assignment", body: `Reassigned to Operations Associate ${assignee.email}`, createdAt: new Date().toISOString(), actor: user.email });
  await saveTicket(ticket);
  await notifyAssignment(ticket, assignee.email).then(() => saveTicket(ticket)).catch(async (error) => {
    ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "communication", body: `Assignment notification failed: ${error instanceof Error ? error.message : "Zoho Mail error"}`, createdAt: new Date().toISOString(), actor: "system" });
    await saveTicket(ticket);
  });
}

export function isOnboardingSlaBreached(createdAt: string, onboardingStarted: boolean, now = Date.now()) {
  return !onboardingStarted && now - new Date(createdAt).getTime() >= 4 * 60 * 60 * 1000;
}

type SlaPolicyKey = "onboarding_start" | "learner_reply" | "lms_access";
type SlaAlertLevel = "target" | "escalation";

/**
 * SLA checks can run during a page refresh. Keep their audit event idempotent
 * even when the database-backed claim table is unavailable in local mode.
 * The legacy target marker is retained for tickets saved before level-specific
 * markers were introduced.
 */
export function hasRecordedSlaAlert(ticket: Pick<Ticket, "slaAlerts" | "activity">, policyKey: SlaPolicyKey, policyLabel: string, level: SlaAlertLevel) {
  const levelKey = `${policyKey}:${level}`;
  if (ticket.slaAlerts?.[levelKey]) return true;
  if (level === "target" && ticket.slaAlerts?.[policyKey]) return true;
  const label = `${policyLabel} ${level === "target" ? "target" : "escalation"} recorded`;
  return ticket.activity.some((item) => item.type === "sla" && item.body.startsWith(label));
}

export async function checkOnboardingSla() {
  const users = await listUsers();
  const manager = users.find((candidate) => candidate.role === "ops_manager" && candidate.active);
  const admin = users.find((candidate) => candidate.role === "admin" && candidate.active);
  if (!manager) return { alerted: 0, skipped: 0 };
  const policies = await listSlaPolicies();
  let alerted = 0;
  let skipped = 0;
  const alert = async (ticket: Ticket, policyKey: SlaPolicyKey, since: string, detail: string) => {
    const policy = policies.find((candidate) => candidate.key === policyKey);
    if (!policy?.active) return;
    const levels: ("target" | "escalation")[] = isSlaDue(since, policy) ? ["target"] : [];
    if (isSlaEscalated(since, policy)) levels.push("escalation");
    for (const level of levels) {
      if (hasRecordedSlaAlert(ticket, policyKey, policy.label, level)) {
        skipped += 1;
        continue;
      }
      if (!(await claimSlaAlert(ticket.id, policyKey, level))) {
        skipped += 1;
        continue;
      }
      const recipient = level === "target" ? ticket.opsOwnerEmail ?? manager.email : ticket.opsOwnerEmail === manager.email ? admin?.email ?? manager.email : manager.email;
      const now = new Date().toISOString();
      ticket.slaAlerts ??= {};
      ticket.slaAlerts[`${policyKey}:${level}`] = now;
      // Preserve the original field for pre-existing consumers and migration safety.
      if (level === "target") ticket.slaAlerts[policyKey] = now;
      if (policyKey === "onboarding_start" && level === "target") ticket.onboardingSlaAlertedAt = now;
      ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "sla", body: `${policy.label} ${level === "target" ? "target" : "escalation"} recorded for ${recipient} after ${level === "target" ? policy.targetMinutes : policy.escalationMinutes} minutes.`, createdAt: now, actor: "system" });
      await saveTicket(ticket);
      await enqueueEmailJob({ ticketId: ticket.id, toAddress: recipient, subject: `SLA ${level === "target" ? "alert" : "escalation"}: ${policy.label} ${ticket.reference}`, bodyHtml: `<p>${detail}</p><p><strong>${ticket.reference}</strong> — ${ticket.studentName}<br/>Assigned associate: ${ticket.opsOwnerEmail ?? "Unassigned"}</p><p>Configured ${level === "target" ? "target" : "escalation"}: ${level === "target" ? policy.targetMinutes : policy.escalationMinutes} minutes.</p><p><a href="${process.env.APP_URL ?? "http://localhost:3000"}/tickets/${encodeURIComponent(ticket.id)}">Open learner record</a></p>`, dedupeKey: `sla:${ticket.id}:${policyKey}:${level}` });
      alerted += 1;
    }
  };
  for (const ticket of await readTickets()) {
    const onboardingStarted = Boolean(ticket.onboarding.updatedAt) || ticket.activity.some((item) => item.type === "onboarding");
    if (!onboardingStarted && !["onboarded", "future_onboarding", "dropped_off"].includes(ticket.status)) await alert(ticket, "onboarding_start", ticket.createdAt, "Onboarding has not been initiated within its configured target.");
    const latestInbound = ticket.communications.filter((item) => item.direction === "inbound" && item.status === "received").sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0];
    if (latestInbound && isCustomerWaiting(ticket)) await alert(ticket, "learner_reply", latestInbound.createdAt, "A learner reply is waiting without an Operations response.");
    if (ticket.status !== "dropped_off" && ticket.onboarding.batchId && ticket.trainerCentral.status !== "enrolled") await alert(ticket, "lms_access", ticket.onboarding.updatedAt ?? ticket.createdAt, "TrainerCentral access remains pending after batch assignment.");
  }
  return { alerted, skipped };
}

const statusLabels: Record<TicketStatus, string> = { new: "New", onboarded: "Onboarded", future_onboarding: "Future Onboarding", pending_clarity: "Pending Clarity", dropped_off: "Dropped off" };

export function ticketStatusLabel(status: TicketStatus) { return statusLabels[status]; }

export async function updateTicketStatus(id: string, status: TicketStatus, user: LocalUser, dropOff?: { reason: string; date: string; notes: string }) {
  if (!["admin", "ops_manager", "ops_associate", "operations"].includes(user.role)) throw new Error("Only Operations can update ticket status.");
  const tickets = await readTickets();
  const ticket = tickets.find((item) => item.id === id);
  if (!ticket) throw new Error("Ticket not found.");
  if (user.role === "ops_associate" && ticket.opsOwnerEmail !== user.email) throw new Error("You can only update tickets assigned to you.");
  if (ticket.status === status && status !== "dropped_off") return;
  if (status === "dropped_off") {
    const outcome = validateLearnerOutcome({ status: "dropped_off", dropOffReason: dropOff?.reason as DropOffReason, dropOffDate: dropOff?.date, notes: dropOff?.notes });
    ticket.dropOffReason = outcome.dropOffReason;
    ticket.dropOffDate = outcome.dropOffDate;
    ticket.dropOffNotes = outcome.notes?.trim() || undefined;
  } else {
    ticket.dropOffReason = undefined;
    ticket.dropOffDate = undefined;
    ticket.dropOffNotes = undefined;
  }
  const nextAction: Record<TicketStatus, string> = { new: "Validate sale details", onboarded: "Monitor learner progress", future_onboarding: "Confirm future batch allocation", pending_clarity: "Resolve sales or customer clarification", dropped_off: "Keep the historic record available" };
  const now = new Date().toISOString();
  ticket.status = status;
  ticket.nextAction = nextAction[status];
  ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "status", body: status === "dropped_off" ? `Learner marked as dropped off: ${ticket.dropOffReason?.replaceAll("_", " ") ?? "reason recorded"}${ticket.dropOffDate ? ` on ${ticket.dropOffDate}` : ""}.` : `Status changed to ${statusLabels[status]}`, createdAt: now, actor: user.email });
  const sql = database();
  if (sql) {
    const outcome = status === "dropped_off" ? "dropped_off" : status === "future_onboarding" ? "future_onboarding" : status === "new" ? "not_started" : "active";
    await sql`INSERT INTO learner_outcomes (ticket_id, status, drop_off_reason, drop_off_date, notes, updated_by, updated_at) VALUES (${ticket.id}, ${outcome}, ${ticket.dropOffReason ?? null}, ${ticket.dropOffDate ?? null}, ${ticket.dropOffNotes ?? null}, ${user.email}, ${now}) ON CONFLICT (ticket_id) DO UPDATE SET status = EXCLUDED.status, drop_off_reason = EXCLUDED.drop_off_reason, drop_off_date = EXCLUDED.drop_off_date, notes = EXCLUDED.notes, updated_by = EXCLUDED.updated_by, updated_at = EXCLUDED.updated_at`;
  }
  await saveTicket(ticket);
}

/** Historic releases may be completed by Operations after the ticket exists; each update is audited. */
export async function updateHistoricLearnerContact(id: string, input: { studentName: string; email: string; phone: string }, user: LocalUser) {
  if (!['admin', 'ops_manager', 'ops_associate', 'operations'].includes(user.role)) throw new Error('Only Operations can complete a historic learner record.');
  const ticket = await getTicket(id);
  if (!ticket?.historicMigration) throw new Error('This is not a historic learner record.');
  if (user.role === 'ops_associate' && ticket.opsOwnerEmail?.toLowerCase() !== user.email.toLowerCase()) throw new Error('You can only complete records assigned to you.');
  const studentName = input.studentName.trim();
  const email = input.email.trim().toLowerCase();
  const phone = input.phone.trim();
  if (!studentName) throw new Error('Enter the learner name.');
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Enter a valid learner email address.');
  if (phone.replace(/\D/g, '').length < 7) throw new Error('Phone number must contain at least 7 digits.');
  const changed = ticket.studentName !== studentName || ticket.email !== email || ticket.phone !== phone;
  if (!changed) return;
  ticket.studentName = studentName;
  ticket.email = email;
  ticket.phone = phone;
  ticket.activity.push({ id: randomBytes(5).toString('hex'), type: 'status', body: 'Historic learner contact details completed.', createdAt: new Date().toISOString(), actor: user.email });
  await saveTicket(ticket);
}

export function historicCompletionNeeds(ticket: Ticket) {
  const historic = ticket.historicMigration;
  if (!historic) return [] as Array<{ label: string; action: string; href: string }>;
  if (ticket.status === "dropped_off") return [] as Array<{ label: string; action: string; href: string }>;
  const needs: Array<{ label: string; action: string; href: string }> = [];
  if (!ticket.phone || ticket.phone === 'Pending confirmation' || ticket.phone === 'Not imported') needs.push({ label: 'Confirm the learner phone number.', action: 'Update contact', href: '#historic-contact' });
  if (!ticket.onboarding.batchId) needs.push(ticket.status === "future_onboarding" ? { label: 'Confirm the future batch allocation before learning access is granted.', action: 'Open onboarding', href: '?tab=onboarding' } : { label: `Map the historic batch “${historic.sourceBatchName || 'not recorded'}” to an active portal batch.`, action: 'Open onboarding', href: `?tab=onboarding` });
  if (historic.paymentPlan === 'EMI' && ticket.paymentPlan?.kind !== 'emi') needs.push(ticket.status === "future_onboarding" ? { label: 'Confirm the monthly EMI amount, tenure, and first EMI month before collections begin.', action: 'Set EMI schedule', href: '?tab=collections' } : { label: `Set the EMI tenure and first EMI month. Monthly EMI captured: ₹${((historic.monthlyEmiPaise ?? 0) / 100).toLocaleString('en-IN')}.`, action: 'Set EMI schedule', href: '?tab=collections' });
  if (!ticket.onboarding.callCompleted) needs.push({ label: 'Record the onboarding and delivery outcome.', action: 'Open onboarding', href: '?tab=onboarding' });
  if (ticket.onboarding.batchId && ticket.trainerCentral.status !== 'enrolled') needs.push({ label: 'Confirm TrainerCentral access after the batch is mapped.', action: 'Open learning access', href: '?tab=trainercentral' });
  return needs;
}

export function deriveOnboardingStatus(input: Pick<TicketOnboarding, "callCompleted" | "batchAssignment" | "futureBatch" | "clarityRequired">): TicketStatus {
  if (input.clarityRequired) return "pending_clarity";
  if (input.callCompleted && input.futureBatch) return "future_onboarding";
  if (input.callCompleted && input.batchAssignment.trim()) return "onboarded";
  return "new";
}

export async function updateOnboarding(id: string, input: Omit<TicketOnboarding, "updatedAt" | "updatedBy">, user: LocalUser) {
  if (!["admin", "ops_manager", "ops_associate", "operations"].includes(user.role)) throw new Error("Only Operations can update onboarding.");
  const tickets = await readTickets();
  const ticket = tickets.find((item) => item.id === id);
  if (!ticket) throw new Error("Ticket not found.");
  if (user.role === "ops_associate" && ticket.opsOwnerEmail !== user.email) throw new Error("You can only update onboarding for tickets assigned to you.");
  const batch = input.batchId ? (await listBatches(ticket.programKey)).find((item) => item.id === input.batchId) : undefined;
  if (input.batchId && !batch && input.batchId !== ticket.onboarding.batchId) throw new Error("Select an available batch for this program.");
  input.batchAssignment = batch ? `${batch.name} · ${batch.mode === "online" ? "Online" : "Offline"} · ${batch.schedule === "morning" ? "Morning" : "Evening"}` : input.batchId === ticket.onboarding.batchId ? ticket.onboarding.batchAssignment : "";
  if (!Number.isInteger(input.followUpAttempts) || input.followUpAttempts < 0 || input.followUpAttempts > 100) throw new Error("Follow-up attempts must be between 0 and 100.");
  if (input.batchAssignment.length > 200 || input.callOutcome.length > 500 || input.notes.length > 5_000) throw new Error("Onboarding details are too long.");
  const now = new Date().toISOString();
  const nextStatus = deriveOnboardingStatus(input);
  if (ticket.onboarding.batchId !== input.batchId) {
    applyTrainerCentralEnrollments(ticket, batchTrainerCentralCourseIds(batch ?? { trainerCentralCourseId: "", trainerCentralCourseIds: [] }).map((courseId) => ({ status: "not_enrolled", batchId: input.batchId, courseId, updatedAt: now })));
    ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "trainercentral", body: input.batchId ? "TrainerCentral access pending for the newly assigned batch" : "TrainerCentral access cleared because the batch was removed", createdAt: now, actor: user.email });
  }
  ticket.onboarding = { ...input, updatedAt: now, updatedBy: user.email };
  ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "onboarding", body: `Onboarding updated: ${input.callCompleted ? "call completed" : "call pending"}${input.batchAssignment ? ` · batch ${input.batchAssignment}` : ""}`, createdAt: now, actor: user.email });
  if (ticket.status !== nextStatus) {
    ticket.status = nextStatus;
    ticket.nextAction = nextStatus === "onboarded" ? "Monitor learner progress" : nextStatus === "future_onboarding" ? "Confirm future batch allocation" : nextStatus === "pending_clarity" ? "Resolve sales or customer clarification" : "Validate sale details";
    ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "status", body: `Status changed to ${statusLabels[nextStatus]}`, createdAt: now, actor: user.email });
  }
  await saveTicket(ticket);
}

export async function enrollTicketInTrainerCentral(id: string, user: LocalUser, courseId?: string) {
  if (!["admin", "ops_manager", "ops_associate", "operations"].includes(user.role)) throw new Error("Only Operations can grant TrainerCentral access.");
  const tickets = await readTickets();
  const ticket = tickets.find((item) => item.id === id);
  if (!ticket) throw new Error("Ticket not found.");
  if (user.role === "ops_associate" && ticket.opsOwnerEmail !== user.email) throw new Error("You can only enroll learners assigned to you.");
  if (!ticket.onboarding.batchId) throw new Error("Assign the learner to a batch before granting TrainerCentral access.");
  const batch = (await listBatches(undefined, true)).find((item) => item.id === ticket.onboarding.batchId);
  if (!batch) throw new Error("The assigned batch no longer exists.");
  const courseIds = batchTrainerCentralCourseIds(batch);
  if (!courseIds.length) throw new Error("Ask the Administrator to map this batch to TrainerCentral courses.");
  if (courseId && !courseIds.includes(courseId)) throw new Error("That course is not mapped to the learner’s batch.");
  const now = new Date().toISOString();
  const enrollments = ticketTrainerCentralEnrollments(ticket, courseIds).map((entry) => ({ ...entry, batchId: batch.id }));
  const targetCourseIds = courseId ? [courseId] : courseIds.filter((id) => enrollments.find((entry) => entry.courseId === id)?.status !== "enrolled");
  for (const targetCourseId of targetCourseIds) {
    const index = enrollments.findIndex((entry) => entry.courseId === targetCourseId);
    try {
      const result = await grantTrainerCentralAccess({ courseId: targetCourseId, email: ticket.email, studentName: ticket.studentName });
      enrollments[index] = { status: result.status, batchId: batch.id, courseId: targetCourseId, memberId: result.memberId, userId: result.userId, updatedAt: now };
      ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "trainercentral", body: result.alreadyEnrolled ? `TrainerCentral access already active for course ${targetCourseId}` : result.status === "enrolled" ? `TrainerCentral access granted for course ${targetCourseId}` : `TrainerCentral invitation sent for course ${targetCourseId}; membership verification pending`, createdAt: now, actor: user.email });
    } catch (error) {
      const message = error instanceof Error ? error.message : "TrainerCentral enrollment failed.";
      enrollments[index] = { status: "failed", batchId: batch.id, courseId: targetCourseId, updatedAt: now, error: message };
      ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "trainercentral", body: `TrainerCentral access failed for course ${targetCourseId}: ${message}`, createdAt: now, actor: user.email });
    }
  }
  applyTrainerCentralEnrollments(ticket, enrollments);
  await saveTicket(ticket);
  return ticket.trainerCentral.status;
}

export function canViewTicket(ticket: Ticket, user: LocalUser) {
  if (["admin", "sales_manager", "ops_manager", "operations", "management"].includes(user.role)) return true;
  // Associates work only on learner records assigned to them. This prevents a
  // guessed ticket URL from exposing another learner's contact and payment data.
  if (user.role === "ops_associate") return ticket.opsOwnerEmail?.toLowerCase() === user.email.toLowerCase();
  if (user.role === "sales_associate" || user.role === "sales") return ticket.salesOwnerEmail.toLowerCase() === user.email.toLowerCase();
  return false;
}

/** A learner record is never closed. Queue membership is derived from the next operational action. */
export function ticketQueue(ticket: Ticket): TicketQueue {
  // Historic drop-offs remain a permanent audit record, but never create live work.
  if (ticket.status === "dropped_off") return "monitoring";
  if (isCustomerWaiting(ticket)) return "live";
  if (!ticket.opsOwnerEmail || ticket.status === "new" || ticket.status === "pending_clarity") return "live";
  if (ticket.status === "onboarded" && ticket.trainerCentral.status !== "enrolled") return "live";
  return "monitoring";
}

export function canCommentTicket(ticket: Ticket, user: LocalUser) {
  if (["admin", "sales_manager", "ops_manager", "operations"].includes(user.role)) return true;
  if (user.role === "sales_associate" || user.role === "sales") return ticket.salesOwnerEmail === user.email;
  return user.role === "ops_associate" && ticket.opsOwnerEmail === user.email;
}

export function canManageTicketCommunication(ticket: Ticket, user: LocalUser) {
  return canEditOperationsTicket(user.role, user.email, ticket.opsOwnerEmail);
}

/** A group mail is still one separate learner communication per selected ticket. */
export const maximumMailCentreRecipients = 50;

export function groupEmailRecipients(tickets: Ticket[], ticketIds: string[], user: LocalUser) {
  const uniqueIds = [...new Set(ticketIds.filter(Boolean))];
  if (!uniqueIds.length) throw new Error("Choose at least one learner.");
  if (uniqueIds.length > maximumMailCentreRecipients) throw new Error(`Send to no more than ${maximumMailCentreRecipients} learners at a time.`);
  const selected = uniqueIds.map((id) => tickets.find((ticket) => ticket.id === id));
  if (selected.some((ticket) => !ticket || !canManageTicketCommunication(ticket, user))) {
    throw new Error("One or more selected learners are outside your Operations email scope.");
  }
  return selected as Ticket[];
}

export type MailCentreRecipient = { id: string; name: string; email: string; studentId: string; reference: string; batch: string; program: string };

function mailCentreRecipient(ticket: Ticket): MailCentreRecipient {
  return { id: ticket.id, name: ticket.studentName, email: ticket.email, studentId: ticket.studentId, reference: ticket.reference, batch: ticket.onboarding.batchAssignment, program: ticket.program };
}

/** Recipient search remains server-side and only returns learner facts the sender may email. */
export async function searchMailCentreRecipients(input: { query?: string; batch?: string; program?: string; page?: number; pageSize?: number }, user: LocalUser) {
  const query = input.query?.trim().toLowerCase() ?? "";
  const batch = input.batch?.trim() ?? "";
  const program = input.program?.trim() ?? "";
  const page = Math.max(0, Math.floor(input.page ?? 0));
  const pageSize = Math.min(maximumMailCentreRecipients, Math.max(1, Math.floor(input.pageSize ?? 12)));
  const matches = (ticket: Ticket) => canManageTicketCommunication(ticket, user)
    && (!query || [ticket.studentName, ticket.email, ticket.studentId, ticket.reference].some((value) => value.toLowerCase().includes(query)))
    && (!batch || ticket.onboarding.batchAssignment === batch)
    && (!program || ticket.program === program);
  const tickets = (await readTickets()).filter(matches);
  const offset = page * pageSize;
  return { recipients: tickets.slice(offset, offset + pageSize).map(mailCentreRecipient), total: tickets.length, hasMore: offset + pageSize < tickets.length };
}

export type MailCentreDelivery = MailCentreRecipient & { communicationId: string; sendId: string; subject: string; sender: string; createdAt: string; status: TicketCommunication["status"]; error?: string; attachmentNames: string[]; bodyHtml: string };

/** Mail Centre retains only its own outbound records; ticket mail remains in the learner workspace. */
export async function listMailCentreDeliveries(user: LocalUser, limit = 60): Promise<MailCentreDelivery[]> {
  const deliveries = (await readTickets()).filter((ticket) => canManageTicketCommunication(ticket, user)).flatMap((ticket) => ticket.communications
    .filter((communication) => communication.direction === "outbound" && communication.origin === "mail_centre")
    .map((communication) => ({ ...mailCentreRecipient(ticket), communicationId: communication.id, sendId: communication.mailCentreSendId ?? communication.id, subject: communication.subject, sender: communication.fromAddress ?? communication.actor, createdAt: communication.createdAt, status: communication.status, error: communication.error, attachmentNames: communication.attachmentNames, bodyHtml: communication.bodyHtml })));
  return deliveries.sort((left, right) => right.createdAt.localeCompare(left.createdAt)).slice(0, limit);
}

export function canViewTicketCommunication(user: LocalUser) {
  return ["admin", "ops_manager", "ops_associate", "operations"].includes(user.role);
}

function cleanEmailHtml(value: string) {
  return value
    .replace(/<\/?(script|style|iframe|object|embed|form|input|button)[^>]*>/gi, "")
    .replace(/\son\w+\s*=\s*(['"]).*?\1/gi, "")
    .replace(/\s(href|src)\s*=\s*(['"])\s*javascript:.*?\2/gi, "")
    .trim()
    .slice(0, 50_000);
}

function emailText(html: string) {
  return html.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim();
}

const localSendAttempts = new Set<string>();
let sendAttemptSchema: Promise<void> | undefined;
async function claimSendAttempt(sendAttemptId: string, ticketId: string) {
  const sql = database();
  if (sql) {
    sendAttemptSchema ??= sql`CREATE TABLE IF NOT EXISTS communication_send_attempts (attempt_id TEXT PRIMARY KEY, ticket_id TEXT NOT NULL REFERENCES tickets(id), created_at TIMESTAMPTZ NOT NULL DEFAULT now())`.then(() => undefined);
    await sendAttemptSchema;
    const rows = await sql`INSERT INTO communication_send_attempts (attempt_id, ticket_id) VALUES (${sendAttemptId}, ${ticketId}) ON CONFLICT DO NOTHING RETURNING attempt_id`;
    return rows.length === 1;
  }
  if (localSendAttempts.has(sendAttemptId)) return false;
  localSendAttempts.add(sendAttemptId);
  return true;
}

export function communicationSubject(reference: string, subject: string) {
  const clean = subject.trim();
  return clean.toLowerCase().includes(reference.toLowerCase()) ? clean : `[${reference}] ${clean}`;
}

function signature(user: LocalUser) {
  const role = user.role === "ops_associate" ? "Operations Associate" : "Operations";
  return `<p>Regards,<br/><strong>${user.fullName}</strong><br/>${role}<br/>WrenchWise</p>`;
}

const maximumAttachmentCount = 5;
const maximumAttachmentBytes = 10 * 1024 * 1024;
const approvedAttachmentExtensions = new Set(["pdf", "doc", "docx", "xls", "xlsx", "png", "jpg", "jpeg", "txt", "csv"]);
const inlineImageToken = /data-ww-inline\s*=\s*(["'])(\d+)\1/gi;

function hasBytes(bytes: Uint8Array, expected: number[]) {
  return expected.every((value, index) => bytes[index] === value);
}

function hasOfficeMarker(bytes: Uint8Array, marker: "word/" | "xl/") {
  return Buffer.from(bytes).toString("latin1").includes(marker);
}

export function isApprovedAttachment(name: string, bytes: Uint8Array) {
  const extension = name.split(".").pop()?.toLowerCase() ?? "";
  if (!approvedAttachmentExtensions.has(extension) || !bytes.length) return false;
  if (extension === "pdf") return Buffer.from(bytes.subarray(0, 5)).toString("ascii") === "%PDF-";
  if (extension === "png") return hasBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (extension === "jpg" || extension === "jpeg") return hasBytes(bytes, [0xff, 0xd8, 0xff]);
  if (extension === "doc") return hasBytes(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  if (extension === "docx" || extension === "xlsx") return hasBytes(bytes, [0x50, 0x4b, 0x03, 0x04]) && hasOfficeMarker(bytes, extension === "docx" ? "word/" : "xl/");
  return !bytes.subarray(0, 4096).includes(0);
}

async function validateAttachments(files: File[]) {
  if (files.length > maximumAttachmentCount) throw new Error("Attach no more than five files.");
  for (const file of files) {
    if (file.size > maximumAttachmentBytes) throw new Error(`${file.name} is larger than 10 MB.`);
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!isApprovedAttachment(file.name, bytes)) throw new Error(`${file.name} is not an approved file type or does not match its file signature.`);
  }
}

function validateInlineImages(bodyHtml: string, files: File[]) {
  if (files.some((file) => !["image/png", "image/jpeg"].includes(file.type))) throw new Error("Only PNG and JPG images can be embedded in the email body.");
  const indexes = [...bodyHtml.matchAll(inlineImageToken)].map((match) => Number(match[2]));
  if (indexes.length !== files.length || new Set(indexes).size !== files.length || indexes.some((index) => index < 0 || index >= files.length)) {
    throw new Error("Choose the inline images again before sending this email.");
  }
}

export async function validateCommunicationFiles(bodyHtml: string, files: File[], inlineImages: File[] = []) {
  await validateAttachments([...files, ...inlineImages]);
  validateInlineImages(bodyHtml, inlineImages);
}

export async function sendCommunication(input: { ticketId: string; toAddress: string; subject: string; bodyHtml: string; files: File[]; inlineImages?: File[]; sendAttemptId: string; origin?: "mail_centre"; mailCentreSendId?: string; bodyAlreadySigned?: boolean; ccAddresses?: string[]; bccAddresses?: string[] }, user: LocalUser) {
  const tickets = await readTickets();
  const ticket = tickets.find((item) => item.id === input.ticketId);
  if (!ticket || !canManageTicketCommunication(ticket, user)) throw new Error("Only the assigned Operations team can send ticket email.");
  const toAddress = input.toAddress.trim().toLowerCase();
  const ccAddresses = [...new Set((input.ccAddresses ?? []).map((address) => address.trim().toLowerCase()).filter(Boolean))];
  const bccAddresses = [...new Set((input.bccAddresses ?? []).map((address) => address.trim().toLowerCase()).filter(Boolean))];
  const subject = communicationSubject(ticket.reference, input.subject);
  const bodyHtml = `${cleanEmailHtml(input.bodyHtml)}${input.bodyAlreadySigned ? "" : signature(user)}`;
  if (!toAddress.includes("@") || !subject || !emailText(bodyHtml)) throw new Error("Recipient, subject, and email body are required.");
  if ([...ccAddresses, ...bccAddresses].some((address) => !isWrenchWiseEmail(address))) throw new Error("Cc and Bcc recipients must use an active WrenchWise company email address.");
  if (!/^[a-f0-9-]{12,80}$/i.test(input.sendAttemptId)) throw new Error("Invalid send request. Refresh the ticket and try again.");
  const inlineImages = input.inlineImages ?? [];
  await validateCommunicationFiles(bodyHtml, input.files, inlineImages);
  if (!(await claimSendAttempt(input.sendAttemptId, ticket.id))) throw new Error("This email is already being sent. Check the timeline before retrying.");
  const now = new Date().toISOString();
  const communication: TicketCommunication = { id: randomBytes(5).toString("hex"), direction: "outbound", status: "sending", fromAddress: user.email, toAddress, subject, bodyHtml, bodyText: emailText(bodyHtml), attachmentNames: [...input.files, ...inlineImages].map((file) => file.name), createdAt: now, actor: user.email, sendAttemptId: input.sendAttemptId, origin: input.origin, mailCentreSendId: input.mailCentreSendId, ccAddresses, bccAddresses };
  ticket.communications.push(communication);
  await saveTicket(ticket);
  try {
    const replyToMessageId = ticket.communications.slice(0, -1).reverse().find((message) => message.direction === "inbound" && message.toAddress.toLowerCase() === user.email.toLowerCase() && message.externalMessageId)?.externalMessageId;
    const sent = await sendZohoEmailAs(user.email, { toAddress, subject, bodyHtml, files: input.files, inlineImages, replyToMessageId, ccAddresses, bccAddresses });
    communication.status = "sent";
    communication.externalMessageId = sent.messageId;
    communication.threadId = sent.threadId;
    ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "communication", body: `Email sent from ${user.email} to ${toAddress}`, createdAt: new Date().toISOString(), actor: user.email });
    await saveTicket(ticket);
  } catch (error) {
    communication.status = "failed";
    communication.error = error instanceof Error ? error.message : "Zoho Mail send failed.";
    ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "communication", body: `Email failed from ${user.email}: ${communication.error}`, createdAt: new Date().toISOString(), actor: user.email });
    await saveTicket(ticket);
    throw error;
  }
}

export function ticketReplyMailboxes(ticket: Ticket) {
  return [...new Set([ticket.opsOwnerEmail, ...ticket.communications.filter((message) => message.direction === "outbound" && message.status === "sent").map((message) => message.fromAddress)].filter((email): email is string => Boolean(email)).map((email) => email.toLowerCase()))];
}

async function syncTicket(ticket: Ticket) {
  let added = 0;
  const failures: string[] = [];
  // Zoho can surface the same learner reply in more than one authorized
  // Operations mailbox. Its message ID is therefore ticket-wide, not mailbox-wide.
  const knownMessageIds = new Set(ticket.communications.flatMap((message) => message.externalMessageId ? [message.externalMessageId] : []));
  for (const mailbox of ticketReplyMailboxes(ticket)) {
  const known = new Set(knownMessageIds);
  let replies;
  try { replies = await getZohoReplies(mailbox, ticket.reference, ticket.email, known); }
  catch { failures.push(mailbox); continue; }
  for (const reply of replies) {
    if (knownMessageIds.has(reply.messageId)) continue;
    const bodyHtml = cleanEmailHtml(reply.bodyHtml);
    ticket.communications.push({ id: randomBytes(5).toString("hex"), direction: "inbound", status: "received", fromAddress: reply.fromAddress, toAddress: reply.toAddress, subject: reply.subject, bodyHtml, bodyText: emailText(bodyHtml), attachmentNames: reply.hasAttachment ? ["Attachment available in Zoho Mail"] : [], createdAt: reply.receivedAt, actor: reply.fromAddress, externalMessageId: reply.messageId, threadId: reply.threadId });
    ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "communication", body: `Learner reply received by ${mailbox}`, createdAt: reply.receivedAt, actor: reply.fromAddress });
    knownMessageIds.add(reply.messageId);
    added += 1;
  }
  }
  if (added) await saveTicket(ticket);
  if (failures.length) throw new Error(`Unable to refresh replies for ${failures.join(", ")}. Check the mailbox connection and retry.`);
  return added;
}

export async function syncTicketReplies(id: string, user: LocalUser) {
  if (!["admin", "ops_manager", "ops_associate", "operations"].includes(user.role)) throw new Error("Only Operations can refresh learner replies.");
  const ticket = (await readTickets()).find((item) => item.id === id);
  if (!ticket) throw new Error("Ticket not found.");
  if (user.role === "ops_associate" && ticket.opsOwnerEmail !== user.email) throw new Error("You can only refresh replies for tickets assigned to you.");
  return syncTicket(ticket);
}

export async function syncAllTicketReplies() {
  let added = 0; let failures = 0;
  for (const ticket of await readTickets()) {
    if (!ticketReplyMailboxes(ticket).length) continue;
    try { added += await syncTicket(ticket); } catch { failures += 1; }
  }
  return { added, failures };
}

export async function communicationHealth() {
  const tickets = await readTickets();
  const messages = tickets.flatMap((ticket) => ticket.communications);
  const latestInbound = messages.filter((message) => message.direction === "inbound").sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]?.createdAt;
  return { failed: messages.filter((message) => message.status === "failed").length, latestInbound };
}

/** Routes internal comments only to the person who has an action; it never emails the learner. */
export async function addComment(id: string, body: string, user: LocalUser, requestSalesAction = false) {
  if (user.role === "management") throw new Error("Management access is read-only.");
  const tickets = await readTickets();
  const ticket = tickets.find((item) => item.id === id);
  if (!ticket || !canCommentTicket(ticket, user)) throw new Error("You can only comment on tickets assigned to you.");
  const cleanBody = body.trim();
  if (!cleanBody) throw new Error("Comment cannot be empty.");
  const now = new Date().toISOString();
  ticket.comments.push({ id: randomBytes(5).toString("hex"), body: cleanBody, createdAt: now, createdBy: user.email, createdByRole: user.role });
  ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "comment", body: cleanBody, createdAt: now, actor: user.email });
  await saveTicket(ticket);
  const salesComment = ["sales", "sales_associate", "sales_manager"].includes(user.role);
  const recipients = salesComment
    ? [ticket.opsOwnerEmail ?? (await listUsers()).find((candidate) => candidate.role === "ops_manager")?.email].filter(Boolean) as string[]
    : requestSalesAction && ["admin", "ops_manager", "ops_associate", "operations"].includes(user.role) ? [ticket.salesOwnerEmail] : [];
  if (requestSalesAction && recipients.length) ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "work_item", body: `Sales action requested from ${ticket.salesOwnerEmail}: ${cleanBody}`, createdAt: now, actor: user.email });
  for (const recipient of recipients) {
    try {
      await sendZohoEmail({ toAddress: recipient, subject: `Action requested: ${ticket.reference}`, bodyHtml: `<p><strong>${user.email}</strong> added a comment to <strong>${ticket.reference}</strong>.</p><blockquote>${cleanBody.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</blockquote><p><a href="${process.env.APP_URL ?? "http://localhost:3000"}/tickets/${encodeURIComponent(ticket.id)}">Open learner record</a></p>`, files: [] });
      ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "communication", body: `Internal comment notification sent to ${recipient}.`, createdAt: new Date().toISOString(), actor: "system" });
    } catch {
      await enqueueEmailJob({ ticketId: ticket.id, toAddress: recipient, subject: `Action requested: ${ticket.reference}`, bodyHtml: `<p><strong>${user.email}</strong> added a comment to <strong>${ticket.reference}</strong>.</p><blockquote>${cleanBody.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</blockquote><p><a href="${process.env.APP_URL ?? "http://localhost:3000"}/tickets/${encodeURIComponent(ticket.id)}">Open learner record</a></p>`, dedupeKey: `comment:${ticket.id}:${recipient}:${now}` });
      ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "communication", body: `Internal comment notification could not be sent to ${recipient}.`, createdAt: new Date().toISOString(), actor: "system" });
    }
  }
  if (recipients.length) await saveTicket(ticket);
}

/** Creates an accountable internal action without splitting the learner's permanent record into another ticket. */
export async function createWorkItem(id: string, input: { title: string; type: TicketWorkItem["type"]; ownerEmail: string; dueAt?: string }, user: LocalUser) {
  const ticket = (await readTickets()).find((item) => item.id === id);
  if (!ticket || !canCommentTicket(ticket, user)) throw new Error("You cannot create work for this learner record.");
  const title = input.title.trim();
  const ownerEmail = input.ownerEmail.trim().toLowerCase();
  if (!title || title.length > 240) throw new Error("Work item title is required and must be under 240 characters.");
  if (!["sales_clarification", "operations_follow_up", "collections_follow_up"].includes(input.type)) throw new Error("Select a valid work type.");
  const owner = (await listUsers()).find((candidate) => candidate.active && candidate.email === ownerEmail);
  if (!owner) throw new Error("Assign this work item to an active team member.");
  if (!isWorkItemTeamMember(input.type, owner.role)) throw new Error("Choose an active member of the selected team.");
  if (input.dueAt && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input.dueAt)) throw new Error("Use a valid due date and time.");
  const now = new Date().toISOString();
  const item: TicketWorkItem = { id: `WORK-${randomBytes(5).toString("hex").toUpperCase()}`, title, type: input.type, ownerEmail, dueAt: input.dueAt || undefined, status: "open", createdAt: now, createdBy: user.email };
  (ticket.workItems ??= []).push(item);
  ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "work_item", body: `Work item assigned to ${ownerEmail}: ${title}`, createdAt: now, actor: user.email });
  await saveTicket(ticket);
  const subject = `Work item: ${ticket.reference}`;
  const dueLabel = item.dueAt ? new Date(item.dueAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "No due time set";
  const bodyHtml = `<p>You have a new internal work item for <strong>${ticket.reference}</strong>.</p><p>${title}<br/>Due: ${dueLabel}</p><p><a href="${process.env.APP_URL ?? "http://localhost:3000"}/tickets/${encodeURIComponent(ticket.id)}">Open learner record</a></p>`;
  try { await sendZohoEmail({ toAddress: ownerEmail, subject, bodyHtml, files: [] }); }
  catch { await enqueueEmailJob({ ticketId: ticket.id, toAddress: ownerEmail, subject, bodyHtml, dedupeKey: `work-item:${item.id}` }); }
}

export async function completeWorkItem(ticketId: string, workItemId: string, user: LocalUser) {
  const ticket = (await readTickets()).find((item) => item.id === ticketId);
  const item = ticket?.workItems?.find((candidate) => candidate.id === workItemId);
  if (!ticket || !item) throw new Error("Work item not found.");
  const manager = ["admin", "ops_manager", "operations"].includes(user.role);
  if (!manager && item.ownerEmail !== user.email) throw new Error("Only the assigned owner or Operations Manager can complete this work item.");
  if (item.status === "completed") return;
  const now = new Date().toISOString();
  item.status = "completed"; item.completedAt = now; item.completedBy = user.email;
  ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "work_item", body: `Work item completed: ${item.title}`, createdAt: now, actor: user.email });
  await saveTicket(ticket);
}

export async function searchTickets(query: string, user: LocalUser) {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  const phoneNeedle = needle.replace(/\D/g, "");
  return (await readTickets()).filter((ticket) => canViewTicket(ticket, user) && (ticket.reference.toLowerCase().includes(needle) || ticket.id.toLowerCase().includes(needle) || ticket.studentId.toLowerCase().includes(needle) || ticket.studentName.toLowerCase().includes(needle) || ticket.email.toLowerCase().includes(needle) || (phoneNeedle.length > 0 && ticket.phone.replace(/\D/g, "").includes(phoneNeedle))));
}
