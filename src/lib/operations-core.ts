import { randomBytes } from "node:crypto";

import { database } from "./database.ts";
import { sendZohoEmail } from "./zoho.ts";

type AuditActivity = { id: string; type: string; body: string; createdAt: string; actor: string };
type WorkItem = { id: string; title: string; type: string; ownerEmail: string; dueAt?: string; dueOn?: string; status: string; createdAt: string; createdBy: string; completedAt?: string; completedBy?: string };

export async function persistOperationsRecords(ticket: { id: string; activity: AuditActivity[]; workItems?: WorkItem[] }) {
  const sql = database();
  if (!sql) return;
  await Promise.all(ticket.activity.map((event) => sql`INSERT INTO ticket_events (event_id, ticket_id, event_type, body, actor, occurred_at)
    VALUES (${event.id}, ${ticket.id}, ${event.type}, ${event.body}, ${event.actor}, ${event.createdAt}) ON CONFLICT (event_id) DO NOTHING`));
  await Promise.all((ticket.workItems ?? []).map((item) => sql`INSERT INTO ticket_work_items (id, ticket_id, title, work_type, owner_email, due_on, due_at, status, created_at, created_by, completed_at, completed_by)
    VALUES (${item.id}, ${ticket.id}, ${item.title}, ${item.type}, ${item.ownerEmail}, ${item.dueOn ?? null}, ${item.dueAt ? `${item.dueAt}+05:30` : null}, ${item.status}, ${item.createdAt}, ${item.createdBy}, ${item.completedAt ?? null}, ${item.completedBy ?? null})
    ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, completed_at = EXCLUDED.completed_at, completed_by = EXCLUDED.completed_by`));
}

export type SlaAlertLevel = "target" | "escalation";

/** Claims an SLA level exactly once. The unique key makes repeated cron runs safe. */
export async function claimSlaAlert(ticketId: string, policyKey: string, level: SlaAlertLevel) {
  const sql = database();
  if (!sql) return true;
  const rows = await sql`INSERT INTO sla_alerts (id, ticket_id, policy_key, alert_level) VALUES (${`SLA-${randomBytes(6).toString("hex").toUpperCase()}`}, ${ticketId}, ${policyKey}, ${level}) ON CONFLICT (ticket_id, policy_key, alert_level) DO NOTHING RETURNING id`;
  return rows.length === 1;
}

export type EmailJob = { ticketId: string; toAddress: string; subject: string; bodyHtml: string; dedupeKey: string };

export async function enqueueEmailJob(job: EmailJob) {
  const sql = database();
  if (!sql) return;
  await sql`INSERT INTO integration_jobs (id, ticket_id, job_type, payload, dedupe_key)
    VALUES (${`JOB-${randomBytes(6).toString("hex").toUpperCase()}`}, ${job.ticketId}, 'email_notification', ${JSON.stringify(job)}::jsonb, ${job.dedupeKey})
    ON CONFLICT (dedupe_key) WHERE status IN ('pending', 'retrying') DO NOTHING`;
}

/** Retries only portal-originated notification email. Learner messages remain deliberate user actions. */
export async function processIntegrationJobs(limit = 20) {
  const sql = database();
  if (!sql) return { completed: 0, failed: 0 };
  const jobs = await sql`SELECT id FROM integration_jobs WHERE (status IN ('pending', 'retrying') AND run_after <= now()) OR (status = 'processing' AND locked_at < now() - interval '15 minutes') ORDER BY created_at LIMIT ${limit}`;
  let completed = 0; let failed = 0;
  for (const job of jobs) {
    const claimed = await sql`UPDATE integration_jobs SET status = 'processing', locked_at = now(), updated_at = now() WHERE id = ${String(job.id)} AND (status IN ('pending', 'retrying') OR (status = 'processing' AND locked_at < now() - interval '15 minutes')) RETURNING payload, attempts`;
    if (!claimed.length) continue;
    const payload = (typeof claimed[0].payload === "string" ? JSON.parse(claimed[0].payload) : claimed[0].payload) as EmailJob;
    try {
      // shortcut: Zoho Mail exposes no notification idempotency key; upgrade if it adds one to cover a process crash after provider acceptance.
      await sendZohoEmail({ toAddress: payload.toAddress, subject: payload.subject, bodyHtml: payload.bodyHtml, files: [] });
      await sql`UPDATE integration_jobs SET status = 'succeeded', attempts = attempts + 1, completed_at = now(), last_error = NULL, locked_at = NULL WHERE id = ${String(job.id)}`;
      completed += 1;
    } catch (error) {
      const attempts = Number(claimed[0].attempts) + 1;
      const terminal = attempts >= 5;
      const minutes = Math.min(60, 2 ** attempts);
      await sql`UPDATE integration_jobs SET status = ${terminal ? "failed" : "retrying"}, attempts = ${attempts}, last_error = ${error instanceof Error ? error.message.slice(0, 1000) : "Integration request failed."}, run_after = now() + (${minutes} * interval '1 minute'), locked_at = NULL, updated_at = now() WHERE id = ${String(job.id)}`;
      failed += 1;
    }
  }
  return { completed, failed };
}

export type RecoveryJob = { id: string; ticketId: string; jobType: string; status: string; attempts: number; lastError: string | null; createdAt: string };
export async function listRecoveryJobs(): Promise<RecoveryJob[]> {
  const sql = database();
  if (!sql) return [];
  const rows = await sql`SELECT id, ticket_id, job_type, status, attempts, last_error, created_at FROM integration_jobs WHERE status IN ('pending', 'retrying', 'processing', 'failed') ORDER BY created_at DESC LIMIT 100`;
  return rows.map((row) => ({ id: String(row.id), ticketId: String(row.ticket_id), jobType: String(row.job_type), status: String(row.status), attempts: Number(row.attempts), lastError: row.last_error ? String(row.last_error) : null, createdAt: String(row.created_at) }));
}

/** Admin-only status feed. It reads recorded job outcomes and never calls a provider. */
export async function listIntegrationEvents(): Promise<RecoveryJob[]> {
  const sql = database();
  if (!sql) return [];
  const rows = await sql`SELECT id, ticket_id, job_type, status, attempts, last_error, created_at FROM integration_jobs ORDER BY created_at DESC LIMIT 12`;
  return rows.map((row) => ({ id: String(row.id), ticketId: String(row.ticket_id), jobType: String(row.job_type), status: String(row.status), attempts: Number(row.attempts), lastError: row.last_error ? String(row.last_error) : null, createdAt: String(row.created_at) }));
}

export async function retryRecoveryJob(id: string) {
  const sql = database();
  if (!sql) throw new Error("Integration recovery requires the Neon database.");
  await sql`UPDATE integration_jobs SET status = 'pending', attempts = 0, run_after = now(), locked_at = NULL, updated_at = now() WHERE id = ${id} AND status = 'failed'`;
  return processIntegrationJobs(1);
}
