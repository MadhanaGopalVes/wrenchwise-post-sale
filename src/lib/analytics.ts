import { database } from "./database.ts";
import { listBatches } from "./batches.ts";
import { listUsers } from "./auth.ts";
import { isCustomerWaiting, listTickets, type Ticket } from "./tickets.ts";
import { getLearningData, learningRisk, type LearningRisk } from "./trainercentral-learning.ts";
import { buildCollectionSchedule } from "./ticket-collections.ts";
import type { CollectionCommandData } from "./collections-command.ts";

export type AnalyticsRecord = {
  ticketId: string;
  reference: string;
  studentId: string;
  learnerName: string;
  email: string;
  saleDate: string;
  programme: string;
  programmeKey: string;
  batchId: string;
  batchName: string;
  salesAgentEmail: string;
  salesAgentName: string;
  operationsOwnerEmail: string;
  operationsOwnerName: string;
  ticketStatus: Ticket["status"];
  lifecycle: "not_started" | "active" | "future_onboarding" | "dropped_off";
  onboardingStatus: "not_started" | "in_progress" | "onboarded" | "future_onboarding" | "pending_clarity";
  trainerCentralStatus: Ticket["trainerCentral"]["status"];
  paymentPlan: "EMI" | "Full payment" | "Not recorded";
  emiTenureMonths: number;
  agreedFeePaise: number;
  collectedPaise: number;
  pendingPaise: number;
  collectionStatus: "not_received" | "part_paid" | "completed";
  openTicket: boolean;
  dropOffReason: string;
  dropOffDate: string;
  learnerWaiting: boolean;
  firstResponseMinutes?: number;
  reopened: boolean;
  learningProgressPercent?: number;
  attendancePercent?: number;
  latestTestScorePercent?: number;
  learningCompletion?: "completed" | "in_progress" | "not_started" | "unavailable";
  learningRisk?: LearningRisk;
};

export type AnalyticsData = {
  records: AnalyticsRecord[];
  batchNames: Array<{ id: string; name: string }>;
  salesAgents: Array<{ email: string; name: string }>;
  operationsOwners: Array<{ email: string; name: string }>;
  collections: CollectionCommandData;
};

function nameFor(email: string | undefined, names: Map<string, string>) {
  if (!email) return "Unassigned";
  return names.get(email) ?? email;
}

function dateOnly(value: unknown) {
  return String(value ?? "").slice(0, 10);
}

function derivedOnboarding(ticket: Ticket): AnalyticsRecord["onboardingStatus"] {
  if (ticket.status === "onboarded") return "onboarded";
  if (ticket.status === "future_onboarding") return "future_onboarding";
  if (ticket.status === "pending_clarity") return "pending_clarity";
  if (ticket.onboarding.updatedAt || ticket.onboarding.callCompleted || ticket.onboarding.followUpAttempts > 0) return "in_progress";
  return "not_started";
}

function firstResponseMinutes(ticket: Ticket) {
  const first = ticket.communications.filter((message) => message.direction === "outbound" && message.status === "sent").sort((left, right) => left.createdAt.localeCompare(right.createdAt))[0];
  if (!first) return undefined;
  return Math.max(0, Math.round((new Date(first.createdAt).getTime() - new Date(ticket.createdAt).getTime()) / 60_000));
}

/**
 * Builds a read-only reporting projection from operational truth. It gracefully
 * includes newly-created tickets before any historic-ledger information exists.
 */
export async function getAnalyticsData(): Promise<AnalyticsData> {
  const [tickets, users, batches] = await Promise.all([listTickets(), listUsers(), listBatches(undefined, true)]);
  const learning = await getLearningData(tickets.map((ticket) => ticket.id));
  const names = new Map(users.map((user) => [user.email, user.fullName || user.email]));
  const batchById = new Map(batches.map((batch) => [batch.id, batch]));
  const sql = database();
  const collectionTotals = new Map<string, number>();
  const outcomes = new Map<string, { status: AnalyticsRecord["lifecycle"]; dropOffReason: string; dropOffDate: string }>();
  const plans = new Map<string, { tenureMonths: number; monthlyAmountPaise: number; startsOn?: string; scheduledTotalPaise: number }>();
  const ledgerByTicket = new Map<string, Array<{ amount: number; paidOn: string; installmentKey?: string; note: string }>>();

  if (sql) {
    try {
      const [ledgerRows, outcomeRows, planRows] = await Promise.all([
        sql`SELECT ticket_id, amount_paise, paid_on, installment_key, note FROM payment_ledger_entries ORDER BY paid_on, created_at`,
        sql`SELECT ticket_id, status, drop_off_reason, drop_off_date FROM learner_outcomes`,
        sql`SELECT ticket_id, tenure_months, monthly_installment_paise, starts_on, scheduled_total_paise FROM payment_plans WHERE superseded_at IS NULL`,
      ]);
      for (const row of ledgerRows) {
        const ticketId = String(row.ticket_id);
        collectionTotals.set(ticketId, (collectionTotals.get(ticketId) ?? 0) + Number(row.amount_paise));
        const entries = ledgerByTicket.get(ticketId) ?? [];
        entries.push({ amount: Number(row.amount_paise), paidOn: dateOnly(row.paid_on), installmentKey: row.installment_key ? String(row.installment_key) : undefined, note: String(row.note ?? "") });
        ledgerByTicket.set(ticketId, entries);
      }
      for (const row of outcomeRows) outcomes.set(String(row.ticket_id), {
        status: String(row.status) as AnalyticsRecord["lifecycle"],
        dropOffReason: String(row.drop_off_reason ?? ""),
        dropOffDate: dateOnly(row.drop_off_date),
      });
      for (const row of planRows) plans.set(String(row.ticket_id), {
        tenureMonths: Number(row.tenure_months), monthlyAmountPaise: Number(row.monthly_installment_paise),
        startsOn: row.starts_on ? dateOnly(row.starts_on) : undefined,
        scheduledTotalPaise: Number(row.scheduled_total_paise ?? Number(row.monthly_installment_paise) * Number(row.tenure_months)),
      });
    } catch (error) {
      // The dashboard still works from tickets during a staged rollout before its optional reporting tables exist.
      const code = typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";
      if (code !== "42P01") throw error;
    }
  }

  const records = tickets.map((ticket) => {
    const batchId = ticket.onboarding.batchId || ticket.trainerCentral.batchId || "";
    const batch = batchById.get(batchId);
    const outcome = outcomes.get(ticket.id);
    const plan = plans.get(ticket.id);
    const learningSnapshot = learning.snapshots.get(ticket.id);
    const attendance = learning.attendance.get(ticket.id);
    const collectedPaise = collectionTotals.get(ticket.id) ?? ticket.initialPaymentPaise ?? 0;
    const agreedFeePaise = ticket.agreedPricePaise;
    return {
      ticketId: ticket.id,
      reference: ticket.reference,
      studentId: ticket.studentId,
      learnerName: ticket.studentName,
      email: ticket.email,
      saleDate: dateOnly(ticket.createdAt),
      programme: ticket.program,
      programmeKey: ticket.programKey,
      batchId,
      batchName: batch?.name ?? ticket.onboarding.batchAssignment ?? "Unassigned",
      salesAgentEmail: ticket.salesOwnerEmail,
      salesAgentName: nameFor(ticket.salesOwnerEmail, names),
      operationsOwnerEmail: ticket.opsOwnerEmail ?? "",
      operationsOwnerName: nameFor(ticket.opsOwnerEmail, names),
      ticketStatus: ticket.status,
      lifecycle: outcome?.status ?? (ticket.status === "future_onboarding" ? "future_onboarding" : "active"),
      onboardingStatus: derivedOnboarding(ticket),
      trainerCentralStatus: ticket.trainerCentral.status,
      paymentPlan: plan ? "EMI" : ticket.paymentCommitment.toLowerCase().includes("emi") ? "EMI" : ticket.paymentCommitment ? "Full payment" : "Not recorded",
      emiTenureMonths: plan?.tenureMonths ?? 0,
      agreedFeePaise,
      collectedPaise,
      pendingPaise: Math.max(0, agreedFeePaise - collectedPaise),
      collectionStatus: collectedPaise >= agreedFeePaise && agreedFeePaise > 0 ? "completed" : collectedPaise > 0 ? "part_paid" : "not_received",
      openTicket: ticket.status !== "onboarded",
      dropOffReason: outcome?.dropOffReason ?? "",
      dropOffDate: outcome?.dropOffDate ?? "",
      learnerWaiting: isCustomerWaiting(ticket),
      firstResponseMinutes: firstResponseMinutes(ticket),
      reopened: ticket.activity.some((item) => item.type === "status" && item.body.includes("Status changed to New") && item.createdAt > ticket.createdAt),
      learningProgressPercent: learningSnapshot?.progressPercent,
      attendancePercent: attendance?.attendancePercent,
      latestTestScorePercent: learningSnapshot?.latestScorePercent,
      learningCompletion: learningSnapshot?.completion,
      learningRisk: learningRisk(learningSnapshot, attendance),
    } satisfies AnalyticsRecord;
  });

  const recordsByTicket = new Map(records.map((record) => [record.ticketId, record]));
  const collectionCommand: CollectionCommandData = { installments: [], receipts: [], exceptions: [] };
  for (const ticket of tickets) {
    const record = recordsByTicket.get(ticket.id);
    if (!record) continue;
    const storedPlan = plans.get(ticket.id);
    const fallbackPlan = ticket.paymentPlan?.kind === "emi" ? {
      tenureMonths: ticket.paymentPlan.tenureMonths ?? 0,
      monthlyAmountPaise: ticket.paymentPlan.monthlyInstallmentPaise ?? 0,
      startsOn: ticket.paymentPlan.startsOn,
      scheduledTotalPaise: ticket.paymentPlan.scheduledTotalPaise ?? Math.max(0, ticket.agreedPricePaise - ticket.initialPaymentPaise),
    } : undefined;
    const plan = storedPlan ?? fallbackPlan;
    const ledger = ledgerByTicket.get(ticket.id) ?? (ticket.initialPaymentPaise > 0 ? [{ amount: ticket.initialPaymentPaise, paidOn: dateOnly(ticket.createdAt), installmentKey: "initial", note: "Initial amount recorded at sale." }] : []);
    for (const entry of ledger) collectionCommand.receipts.push({ ticketId: ticket.id, installmentKey: entry.installmentKey ?? "", paidOn: entry.paidOn, amountPaise: entry.amount });
    if (!plan) continue;
    if (!plan.startsOn || !/^\d{4}-\d{2}-\d{2}$/.test(plan.startsOn) || plan.monthlyAmountPaise <= 0 || plan.tenureMonths < 1) {
      collectionCommand.exceptions.push({ ticketId: ticket.id, learnerName: ticket.studentName, reason: "EMI schedule needs a valid first month, tenure, and agreed amount." });
      continue;
    }
    if (ledger.some((entry) => !entry.installmentKey && entry.amount !== 0)) collectionCommand.exceptions.push({ ticketId: ticket.id, learnerName: ticket.studentName, reason: "A historic payment needs an explicit Initial Payment or EMI month link." });
    const schedule = buildCollectionSchedule(ticket, {
      monthlyAmount: plan.monthlyAmountPaise,
      tenure: plan.tenureMonths,
      startsOn: plan.startsOn,
      scheduledTotal: plan.scheduledTotalPaise,
    }, ledger);
    for (const installment of schedule.filter((item) => item.key.startsWith("emi-"))) collectionCommand.installments.push({
      ticketId: ticket.id, reference: ticket.reference, studentId: ticket.studentId, learnerName: ticket.studentName,
      programme: ticket.program, batchName: record.batchName, ownerEmail: record.operationsOwnerEmail, ownerName: record.operationsOwnerName,
      installmentKey: installment.key, dueOn: installment.dueOn, agreedPaise: installment.amountPaise, receivedPaise: installment.receivedPaise,
    });
  }

  return {
    records,
    batchNames: batches.map((batch) => ({ id: batch.id, name: batch.name })),
    salesAgents: users.filter((user) => ["sales_associate", "sales_manager", "sales"].includes(user.role)).map((user) => ({ email: user.email, name: user.fullName || user.email })),
    operationsOwners: users.filter((user) => ["ops_associate", "ops_manager", "operations"].includes(user.role)).map((user) => ({ email: user.email, name: user.fullName || user.email })),
    collections: collectionCommand,
  };
}
