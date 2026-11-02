import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";

import { listUsers, type LocalUser } from "@/lib/auth";
import { database } from "@/lib/database";
import { createTicket, parseSale, readTickets, selectOperationsOwner, type Ticket } from "@/lib/tickets";
import { canCreateOnboardingTicket } from "@/lib/onboarding-queue-rules";

export { canCreateOnboardingTicket, isActiveOnboardingHandover, shouldResolveOnboardingTicket } from "@/lib/onboarding-queue-rules";

export type OnboardingQueueStatus = "draft" | "ready" | "in_progress" | "converted" | "withdrawn" | "unreachable";
export type OnboardingCallStatus = "not_started" | "pending" | "completed" | "unreachable";
export type OnboardingChecks = { learnerConfirmed: boolean; agreementConfirmed: boolean; readinessConfirmed: boolean; deliveryConfirmed: boolean };
export type OnboardingCall = { status: OnboardingCallStatus; calledAt?: string; notes: string; followUpOn?: string; checks: OnboardingChecks; activities: Array<{ id: string; status: OnboardingCallStatus; attemptedAt: string; actor: string; notes: string; followUpOn?: string }> };
export type OnboardingQueueRecord = { id: string; status: OnboardingQueueStatus; assignedOpsEmail?: string; createdAt: string; updatedAt: string; createdBy: string; sale: ReturnType<typeof parseSale>; questionnaire: Record<string, string | string[]>; onboarding: OnboardingCall; ticketId?: string };

const file = `${process.cwd()}/.data/onboarding-queue.json`;
const blankCall = (): OnboardingCall => ({ status: "not_started", notes: "", checks: { learnerConfirmed: false, agreementConfirmed: false, readinessConfirmed: false, deliveryConfirmed: false }, activities: [] });

async function readLocal(): Promise<OnboardingQueueRecord[]> { try { return JSON.parse(await readFile(file, "utf8")); } catch { return []; } }
async function writeLocal(rows: OnboardingQueueRecord[]) { await mkdir(`${process.cwd()}/.data`, { recursive: true }); await writeFile(file, JSON.stringify(rows, null, 2), { mode: 0o600 }); }
function decode(row: { id: unknown; status: unknown; assigned_ops_email: unknown; created_at: unknown; updated_at: unknown; created_by: unknown; payload: unknown; ticket_id: unknown }): OnboardingQueueRecord {
  const payload = (typeof row.payload === "string" ? JSON.parse(row.payload) : row.payload) as Omit<OnboardingQueueRecord, "id" | "status" | "assignedOpsEmail" | "createdAt" | "updatedAt" | "createdBy" | "ticketId">;
  return { id: String(row.id), status: row.status as OnboardingQueueStatus, assignedOpsEmail: row.assigned_ops_email ? String(row.assigned_ops_email) : undefined, createdAt: String(row.created_at), updatedAt: String(row.updated_at), createdBy: String(row.created_by), ticketId: row.ticket_id ? String(row.ticket_id) : undefined, ...payload, onboarding: { ...blankCall(), ...(payload.onboarding ?? {}), activities: payload.onboarding?.activities ?? [] } };
}

function assertAgentAccess(record: OnboardingQueueRecord, actor: LocalUser) {
  if (actor.role === "ops_associate" && record.assignedOpsEmail?.toLowerCase() !== actor.email.toLowerCase()) throw new Error("Only the assigned Operations Agent can update this onboarding record.");
}

export async function listOnboardingQueue() { const sql = database(); if (!sql) return readLocal(); const rows = await sql`SELECT id,status,assigned_ops_email,created_at,updated_at,created_by,payload,ticket_id FROM onboarding_queue ORDER BY created_at DESC`; return rows.map((row) => decode(row as Parameters<typeof decode>[0])); }

export async function submitToOnboardingQueue(input: Record<string, unknown>, createdBy: string) {
  const sale = parseSale(input); const now = new Date().toISOString(); const tickets = await readTickets(); const associates = (await listUsers()).filter((user) => user.role === "ops_associate"); const assignedOpsEmail = selectOperationsOwner(tickets, associates)?.email;
  const record: OnboardingQueueRecord = { id: `ONB-${randomBytes(5).toString("hex").toUpperCase()}`, status: "ready", assignedOpsEmail, createdAt: now, updatedAt: now, createdBy, sale, questionnaire: questionnaire(input), onboarding: blankCall() };
  const sql = database(); if (sql) await sql`INSERT INTO onboarding_queue (id,status,assigned_ops_email,created_at,updated_at,created_by,payload) VALUES (${record.id},${record.status},${record.assignedOpsEmail ?? null},${record.createdAt},${record.updatedAt},${record.createdBy},${JSON.stringify({ sale: record.sale, questionnaire: record.questionnaire, onboarding: record.onboarding })}::jsonb)`; else { const rows = await readLocal(); await writeLocal([record, ...rows]); }
  return record;
}

function questionnaire(input: Record<string, unknown>) { const result: Record<string, string | string[]> = {}; for (const [key, value] of Object.entries(input)) if (key.startsWith("readiness_") && value) result[key] = String(value).split(",").filter(Boolean); return result; }

export async function saveOnboardingCall(id: string, onboarding: OnboardingCall, actor: LocalUser) {
  const rows = await listOnboardingQueue(); const record = rows.find((item) => item.id === id); if (!record) throw new Error("Onboarding record not found."); assertAgentAccess(record, actor);
  if (onboarding.status === "pending" && !onboarding.followUpOn) throw new Error("Set a follow-up date when the onboarding call is pending.");
  const status: OnboardingQueueStatus = onboarding.status === "unreachable" ? "unreachable" : "in_progress";
  const activity = onboarding.status === "not_started" ? [] : [{ id: randomBytes(5).toString("hex"), status: onboarding.status, attemptedAt: onboarding.calledAt || new Date().toISOString(), actor: actor.email, notes: onboarding.notes, followUpOn: onboarding.followUpOn }];
  const updated = { ...record, status, onboarding: { ...onboarding, activities: [...record.onboarding.activities, ...activity] }, updatedAt: new Date().toISOString() };
  const sql = database(); if (sql) await sql`UPDATE onboarding_queue SET status=${updated.status}, updated_at=${updated.updatedAt}, payload=${JSON.stringify({ sale: updated.sale, questionnaire: updated.questionnaire, onboarding: updated.onboarding })}::jsonb WHERE id=${id}`; else await writeLocal(rows.map((item) => item.id === id ? updated : item));
  return updated;
}

export async function convertOnboardingRecord(id: string, actor: LocalUser): Promise<Ticket> {
  const rows = await listOnboardingQueue(); const found = rows.find((item) => item.id === id); if (!found) throw new Error("Onboarding record not found."); let record: OnboardingQueueRecord = found;
  if (record.ticketId) {
    const existing = (await readTickets()).find((ticket) => ticket.id === record.ticketId);
    if (existing) {
      if (record.status !== "converted") {
        const sql = database();
        if (sql) await sql`UPDATE onboarding_queue SET status='converted', updated_at=now() WHERE id=${id}`;
        else await writeLocal(rows.map((item) => item.id === id ? { ...item, status: "converted", updatedAt: new Date().toISOString() } : item));
      }
      return existing;
    }
    // A previous attempt can fail after reserving the handover link but before persisting a ticket.
    // Clear only the broken link, then continue through the normal guarded conversion below.
    {
      const sql = database();
      if (sql) await sql`UPDATE onboarding_queue SET status='in_progress', ticket_id=NULL, updated_at=now() WHERE id=${id}`;
      else await writeLocal(rows.map((item) => item.id === id ? { ...item, status: "in_progress", ticketId: undefined, updatedAt: new Date().toISOString() } : item));
      record = { ...record, status: "in_progress", ticketId: undefined, updatedAt: new Date().toISOString() };
    }
  }
  assertAgentAccess(record, actor);
  if (!canCreateOnboardingTicket(record)) throw new Error("Complete the onboarding call and confirm every handover section before creating the learner ticket.");
  const sale = record.sale; const input: Record<string, unknown> = { studentName: sale.studentName, email: sale.email, phone: sale.phone, programKey: sale.programKey, agreedPrice: sale.agreedPricePaise / 100, initialPayment: sale.initialPaymentPaise / 100, paymentId: sale.paymentId, paymentPlanType: sale.paymentPlan.kind, emiTenure: sale.paymentPlan.kind === "emi" ? sale.paymentPlan.tenureMonths : "", emiStartsOn: sale.paymentPlan.kind === "emi" ? sale.paymentPlan.startsOn : "", specialInstructions: sale.specialInstructions, trainerExpectations: sale.trainerExpectations, batchTiming: sale.batchTiming, prerequisiteConfirmation: sale.prerequisiteConfirmation };
  const ticket = await createTicket(input, record.createdBy, record.assignedOpsEmail, record.questionnaire); const sql = database(); if (sql) await sql`UPDATE onboarding_queue SET status='converted', ticket_id=${ticket.id}, updated_at=now() WHERE id=${id}`; else await writeLocal(rows.map((item) => item.id === id ? { ...item, status: "converted", ticketId: ticket.id, updatedAt: new Date().toISOString() } : item)); return ticket;
}
