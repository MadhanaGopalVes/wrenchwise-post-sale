import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";

import { listUsers, type LocalUser } from "./auth.ts";
import { listBatches } from "./batches.ts";
import { database } from "./database.ts";
import { getProgram, programs, resolveProgramKey } from "./programs.ts";
import { sendZohoEmail } from "./zoho.ts";

const ticketsFile = `${process.cwd()}/.data/tickets.json`;

export type TicketStatus = "new" | "onboarded" | "future_onboarding" | "pending_clarity";
export type TicketComment = { id: string; body: string; createdAt: string; createdBy: string; createdByRole: LocalUser["role"] };
export type TicketActivity = { id: string; type: "submitted" | "comment" | "assignment" | "communication" | "status" | "onboarding"; body: string; createdAt: string; actor: string };
export type TicketOnboarding = { callCompleted: boolean; callOutcome: string; followUpAttempts: number; batchId: string; batchAssignment: string; futureBatch: boolean; clarityRequired: boolean; notes: string; updatedAt?: string; updatedBy?: string };
export type TicketCommunication = { id: string; direction: "outbound" | "inbound"; status: "draft" | "pending_connection" | "sent" | "received" | "failed"; toAddress: string; subject: string; bodyHtml: string; bodyText: string; attachmentNames: string[]; createdAt: string; actor: string; externalMessageId?: string };

export type Ticket = {
  id: string;
  reference: string;
  studentId: string;
  status: TicketStatus;
  createdAt: string;
  createdBy: string;
  salesOwnerEmail: string;
  opsOwnerEmail?: string;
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
  specialInstructions: string;
  trainerExpectations: string;
  batchTiming: string;
  prerequisiteConfirmation: string;
  nextAction: string;
  onboarding: TicketOnboarding;
  comments: TicketComment[];
  activity: TicketActivity[];
  communications: TicketCommunication[];
};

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
    programKey,
    programFeePaise,
    discountPaise: ticket.discountPaise ?? Math.max(0, programFeePaise - ticket.agreedPricePaise),
    comments: ticket.comments ?? [],
    activity: ticket.activity ?? [{ id: `legacy-${ticket.id}`, type: "submitted" as const, body: "Sale submitted", createdAt: ticket.createdAt, actor: ticket.createdBy }],
    communications: ticket.communications ?? [],
    onboarding: ticket.onboarding ? { ...ticket.onboarding, batchId: ticket.onboarding.batchId ?? "" } : { callCompleted: false, callOutcome: "", followUpAttempts: 0, batchId: "", batchAssignment: "", futureBatch: false, clarityRequired: false, notes: "" },
  };
}

async function readTickets(): Promise<Ticket[]> {
  const sql = database();
  if (sql) {
    const rows = await sql`SELECT payload FROM tickets ORDER BY created_at DESC`;
    return rows.map((row) => normaliseTicket(typeof row.payload === "string" ? JSON.parse(row.payload) : row.payload as Ticket));
  }
  try {
    return (JSON.parse(await readFile(ticketsFile, "utf8")) as Ticket[]).map(normaliseTicket);
  } catch {
    return [];
  }
}

async function saveTicket(ticket: Ticket) {
  const sql = database();
  if (sql) {
    await sql`UPDATE tickets SET ops_owner_email = ${ticket.opsOwnerEmail || null}, payment_id = ${ticket.paymentId || null}, payload = ${JSON.stringify(ticket)}::jsonb WHERE id = ${ticket.id}`;
    return;
  }
  const tickets = await readTickets();
  await writeFile(ticketsFile, JSON.stringify(tickets.map((item) => item.id === ticket.id ? ticket : item), null, 2), { mode: 0o600 });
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
  return {
    studentName: text(input.studentName, "Student name"), email, phone,
    programKey, program: program.name,
    programFeePaise: program.feePaise,
    agreedPricePaise,
    discountPaise: program.feePaise - agreedPricePaise,
    initialPaymentPaise: rupeesToPaise(input.initialPayment, "Initial payment", false),
    paymentId: text(input.paymentId, "Payment ID", false),
    paymentCommitment: text(input.paymentCommitment, "Payment commitment"),
    specialInstructions: text(input.specialInstructions, "Special instructions", false),
    trainerExpectations: text(input.trainerExpectations, "Trainer expectations", false),
    batchTiming: text(input.batchTiming, "Batch / timing expectations"),
    prerequisiteConfirmation: text(input.prerequisiteConfirmation, "Prerequisite confirmation"),
  };
}

export async function createTicket(input: Record<string, unknown>, createdBy: string) {
  const sale = parseSale(input);
  if (sale.agreedPricePaise >= sale.programFeePaise) throw new Error("Agreed fee must be lower than the program fee.");
  const tickets = await readTickets();
  if (sale.paymentId && tickets.some((ticket) => ticket.paymentId === sale.paymentId)) {
    throw new Error("That payment ID is already recorded.");
  }
  const opsAssociates = (await listUsers()).filter((user) => user.role === "ops_associate");
  const assignedCount = tickets.filter((ticket) => ticket.opsOwnerEmail).length;
  const opsOwnerEmail = opsAssociates.length ? opsAssociates[assignedCount % opsAssociates.length].email : undefined;
  const date = new Date().toISOString();
  const id = `WW-${date.slice(0, 10).replaceAll("-", "")}-${randomBytes(3).toString("hex").toUpperCase()}`;
  const reference = `WW-${date.slice(2, 10).replaceAll("-", "")}-${randomBytes(2).toString("hex").toUpperCase()}`;
  const studentId = `WW-STU-${date.slice(0, 10).replaceAll("-", "")}-${randomBytes(3).toString("hex").toUpperCase()}`;
  const activity: TicketActivity[] = [{ id: randomBytes(5).toString("hex"), type: "submitted", body: "Sale submitted", createdAt: date, actor: createdBy }];
  if (opsOwnerEmail) activity.push({ id: randomBytes(5).toString("hex"), type: "assignment", body: `Assigned to Operations Associate ${opsOwnerEmail}`, createdAt: date, actor: createdBy });
  const ticket: Ticket = { ...sale, id, reference, studentId, status: "new", createdAt: date, createdBy, salesOwnerEmail: createdBy, opsOwnerEmail, nextAction: "Validate sale details", comments: [], activity, communications: [], onboarding: { callCompleted: false, callOutcome: "", followUpAttempts: 0, batchId: "", batchAssignment: "", futureBatch: false, clarityRequired: false, notes: "" } };
  const sql = database();
  if (sql) {
    await sql`INSERT INTO tickets (id, student_id, status, created_at, email, phone, sales_owner_email, ops_owner_email, payment_id, payload) VALUES (${ticket.id}, ${ticket.studentId}, ${ticket.status}, ${ticket.createdAt}, ${ticket.email}, ${ticket.phone}, ${ticket.salesOwnerEmail}, ${ticket.opsOwnerEmail || null}, ${ticket.paymentId || null}, ${JSON.stringify(ticket)}::jsonb)`;
    await notifyOperations(ticket);
    return ticket;
  }
  // ponytail: local files remain only for offline development; deployed environments must set DATABASE_URL.
  await mkdir(`${process.cwd()}/.data`, { recursive: true });
  await writeFile(ticketsFile, JSON.stringify([ticket, ...tickets], null, 2), { mode: 0o600 });
  await notifyOperations(ticket);
  return ticket;
}

async function notifyOperations(ticket: Ticket) {
  try {
    const messageId = await sendZohoEmail({
      toAddress: "operations@wrench-wise.com",
      subject: `New sale ticket ${ticket.reference}`,
      bodyHtml: `<p>A new closed sale was submitted.</p><p><strong>${ticket.reference}</strong> — ${ticket.studentName}<br/>${ticket.email}<br/>${ticket.program}</p>`,
      files: [],
    });
    ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "communication", body: "Operations mailbox notified", createdAt: new Date().toISOString(), actor: ticket.createdBy });
    ticket.communications.push({ id: randomBytes(5).toString("hex"), direction: "outbound", status: "sent", toAddress: "operations@wrench-wise.com", subject: `New sale ticket ${ticket.reference}`, bodyHtml: "", bodyText: "New sale ticket notification", attachmentNames: [], createdAt: new Date().toISOString(), actor: ticket.createdBy, externalMessageId: messageId });
  } catch {
    ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "communication", body: "Operations mailbox notification pending", createdAt: new Date().toISOString(), actor: ticket.createdBy });
  }
  await saveTicket(ticket);
}

export async function listTickets() {
  return readTickets();
}

export async function getTicket(id: string) {
  return (await readTickets()).find((item) => item.id === id) ?? null;
}

export async function reassignOpsTicketsForRemoval(email: string, actor: string) {
  const from = email.toLowerCase();
  const tickets = await readTickets();
  const assigned = tickets.filter((ticket) => ticket.opsOwnerEmail === from);
  if (!assigned.length) return;
  const replacement = (await listUsers()).find((user) => user.role === "ops_associate" && user.email !== from);
  if (!replacement) throw new Error("Create another Operations Associate before removing this user because tickets are assigned to them.");
  for (const ticket of assigned) {
    ticket.opsOwnerEmail = replacement.email;
    ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "assignment", body: `Reassigned to Operations Associate ${replacement.email}`, createdAt: new Date().toISOString(), actor });
    await saveTicket(ticket);
  }
}

const statusLabels: Record<TicketStatus, string> = { new: "New", onboarded: "Onboarded", future_onboarding: "Future Onboarding", pending_clarity: "Pending Clarity" };

export function ticketStatusLabel(status: TicketStatus) { return statusLabels[status]; }

export async function updateTicketStatus(id: string, status: TicketStatus, user: LocalUser) {
  if (!["admin", "ops_manager", "ops_associate", "operations"].includes(user.role)) throw new Error("Only Operations can update ticket status.");
  const tickets = await readTickets();
  const ticket = tickets.find((item) => item.id === id);
  if (!ticket) throw new Error("Ticket not found.");
  if (user.role === "ops_associate" && ticket.opsOwnerEmail !== user.email) throw new Error("You can only update tickets assigned to you.");
  if (ticket.status === status) return;
  const nextAction: Record<TicketStatus, string> = { new: "Validate sale details", onboarded: "Monitor learner progress", future_onboarding: "Confirm future batch allocation", pending_clarity: "Resolve sales or customer clarification" };
  const now = new Date().toISOString();
  ticket.status = status;
  ticket.nextAction = nextAction[status];
  ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "status", body: `Status changed to ${statusLabels[status]}`, createdAt: now, actor: user.email });
  await saveTicket(ticket);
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
  ticket.onboarding = { ...input, updatedAt: now, updatedBy: user.email };
  ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "onboarding", body: `Onboarding updated: ${input.callCompleted ? "call completed" : "call pending"}${input.batchAssignment ? ` · batch ${input.batchAssignment}` : ""}`, createdAt: now, actor: user.email });
  if (ticket.status !== nextStatus) {
    ticket.status = nextStatus;
    ticket.nextAction = nextStatus === "onboarded" ? "Monitor learner progress" : nextStatus === "future_onboarding" ? "Confirm future batch allocation" : nextStatus === "pending_clarity" ? "Resolve sales or customer clarification" : "Validate sale details";
    ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "status", body: `Status changed to ${statusLabels[nextStatus]}`, createdAt: now, actor: user.email });
  }
  await saveTicket(ticket);
}

export function canViewTicket(ticket: Ticket, user: LocalUser) {
  return ["admin", "sales_manager", "sales_associate", "ops_manager", "ops_associate", "sales", "operations", "management"].includes(user.role);
}

export function canCommentTicket(ticket: Ticket, user: LocalUser) {
  if (["admin", "sales_manager", "ops_manager", "operations"].includes(user.role)) return true;
  if (user.role === "sales_associate" || user.role === "sales") return ticket.salesOwnerEmail === user.email;
  return user.role === "ops_associate" && ticket.opsOwnerEmail === user.email;
}

export function canManageTicketCommunication(ticket: Ticket, user: LocalUser) {
  if (["admin", "ops_manager", "operations"].includes(user.role)) return true;
  return user.role === "ops_associate" && ticket.opsOwnerEmail === user.email;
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

export async function saveCommunicationDraft(input: { ticketId: string; toAddress: string; subject: string; bodyHtml: string; attachmentNames: string[] }, user: LocalUser) {
  const tickets = await readTickets();
  const ticket = tickets.find((item) => item.id === input.ticketId);
  if (!ticket || !canManageTicketCommunication(ticket, user)) throw new Error("Only the assigned Operations team can compose email for this ticket.");
  const toAddress = input.toAddress.trim().toLowerCase();
  const subject = input.subject.trim();
  const bodyHtml = cleanEmailHtml(input.bodyHtml);
  const attachmentNames = input.attachmentNames.filter((name) => name && name.length <= 120 && !/[\\/]/.test(name)).slice(0, 5);
  if (!toAddress.includes("@") || !subject || !emailText(bodyHtml)) throw new Error("Recipient, subject, and email body are required.");
  const now = new Date().toISOString();
  ticket.communications.push({ id: randomBytes(5).toString("hex"), direction: "outbound", status: "draft", toAddress, subject, bodyHtml, bodyText: emailText(bodyHtml), attachmentNames, createdAt: now, actor: user.email });
  ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "communication", body: "Operations email draft saved", createdAt: now, actor: user.email });
  await saveTicket(ticket);
}

export async function sendCommunication(input: { ticketId: string; toAddress: string; subject: string; bodyHtml: string; files: File[] }, user: LocalUser) {
  const tickets = await readTickets();
  const ticket = tickets.find((item) => item.id === input.ticketId);
  if (!ticket || !canManageTicketCommunication(ticket, user)) throw new Error("Only the assigned Operations team can send ticket email.");
  const toAddress = input.toAddress.trim().toLowerCase();
  const subject = input.subject.trim();
  const bodyHtml = cleanEmailHtml(input.bodyHtml);
  if (!toAddress.includes("@") || !subject || !emailText(bodyHtml)) throw new Error("Recipient, subject, and email body are required.");
  const externalMessageId = await sendZohoEmail({ toAddress, subject, bodyHtml, files: input.files });
  const now = new Date().toISOString();
  ticket.communications.push({ id: randomBytes(5).toString("hex"), direction: "outbound", status: "sent", toAddress, subject, bodyHtml, bodyText: emailText(bodyHtml), attachmentNames: input.files.map((file) => file.name), createdAt: now, actor: user.email, externalMessageId });
  ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "communication", body: "Operations email sent", createdAt: now, actor: user.email });
  await saveTicket(ticket);
}

export async function addComment(id: string, body: string, user: LocalUser) {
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
}

export async function searchTickets(query: string, user: LocalUser) {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  const phoneNeedle = needle.replace(/\D/g, "");
  return (await readTickets()).filter((ticket) => canViewTicket(ticket, user) && (ticket.reference.toLowerCase().includes(needle) || ticket.id.toLowerCase().includes(needle) || ticket.studentId.toLowerCase().includes(needle) || ticket.studentName.toLowerCase().includes(needle) || ticket.email.toLowerCase().includes(needle) || (phoneNeedle.length > 0 && ticket.phone.replace(/\D/g, "").includes(phoneNeedle))));
}
