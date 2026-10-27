import { randomBytes } from "node:crypto";

import { database } from "./database.ts";
import { validatePaymentLedgerEntry } from "./learner-records.ts";
import type { LocalUser } from "./auth.ts";
import { saveTicket, type Ticket } from "./tickets.ts";

export type CollectionInstallment = {
  key: string;
  label: string;
  dueOn: string;
  amountPaise: number;
  baseAmountPaise: number;
  carriedPaise: number;
  receivedPaise: number;
  status: "paid" | "pending" | "overdue" | "upcoming";
  paymentReferences: string[];
  paidOn?: string;
};

export type TicketCollections = {
  agreedTotalPaise: number;
  collectedPaise: number;
  pendingPaise: number;
  installments: CollectionInstallment[];
  planAvailable: boolean;
};

type LedgerRow = { amount: number; paidOn: string; reference?: string; installmentKey?: string; note: string };
type PlanRow = { monthlyAmount: number; tenure: number; startsOn?: string; scheduledTotal: number };

export function dateOnly(value: unknown) {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const textValue = String(value ?? "").trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(textValue)) return textValue.slice(0, 10);
  const parsed = new Date(textValue);
  return Number.isNaN(parsed.valueOf()) ? "" : parsed.toISOString().slice(0, 10);
}
function firstOfMonth(value: string) { return `${dateOnly(value).slice(0, 7)}-01`; }
function monthAfter(value: string, increment: number) {
  const [year, month] = value.slice(0, 7).split("-").map(Number);
  return `${year + Math.floor((month - 1 + increment) / 12)}-${String(((month - 1 + increment) % 12) + 1).padStart(2, "0")}-01`;
}

function statusFor(dueOn: string, amountPaise: number, receivedPaise: number): CollectionInstallment["status"] {
  if (receivedPaise >= amountPaise) return "paid";
  const today = new Date().toISOString().slice(0, 10);
  if (dueOn > today) return "upcoming";
  return dueOn < today ? "overdue" : "pending";
}

function planFromTicket(ticket: Ticket): PlanRow | undefined {
  const plan = ticket.paymentPlan;
  if (!plan || plan.kind !== "emi") return undefined;
  return { monthlyAmount: plan.monthlyInstallmentPaise!, tenure: plan.tenureMonths!, startsOn: plan.startsOn, scheduledTotal: plan.scheduledTotalPaise ?? ticket.agreedPricePaise - ticket.initialPaymentPaise };
}

export function buildCollectionSchedule(ticket: Ticket, plan: PlanRow | undefined, entries: LedgerRow[]): CollectionInstallment[] {
  const initialKey = "initial";
  const initialReceived = entries.filter((entry) => entry.installmentKey === initialKey || (!entry.installmentKey && /initial/i.test(entry.note))).reduce((total, entry) => total + entry.amount, 0);
  const initial: CollectionInstallment = {
    key: initialKey, label: "Initial", dueOn: dateOnly(ticket.createdAt), amountPaise: ticket.initialPaymentPaise,
    baseAmountPaise: ticket.initialPaymentPaise, carriedPaise: 0, receivedPaise: initialReceived, status: statusFor(dateOnly(ticket.createdAt), ticket.initialPaymentPaise, initialReceived),
    paymentReferences: entries.filter((entry) => entry.installmentKey === initialKey || (!entry.installmentKey && /initial/i.test(entry.note))).map((entry) => entry.reference).filter(Boolean) as string[],
    paidOn: entries.filter((entry) => entry.installmentKey === initialKey || (!entry.installmentKey && /initial/i.test(entry.note))).sort((a, b) => b.paidOn.localeCompare(a.paidOn))[0]?.paidOn,
  };
  if (!plan) {
    const remainingAmount = Math.max(0, ticket.agreedPricePaise - ticket.initialPaymentPaise);
    const remainingEntries = entries.filter((entry) => entry.installmentKey === "full-balance" || (!entry.installmentKey && !/initial/i.test(entry.note)));
    const receivedPaise = remainingEntries.reduce((total, entry) => total + entry.amount, 0);
    const balance: CollectionInstallment = { key: "full-balance", label: "Full payment balance", dueOn: dateOnly(ticket.createdAt), amountPaise: remainingAmount, baseAmountPaise: remainingAmount, carriedPaise: 0, receivedPaise, status: statusFor(dateOnly(ticket.createdAt), remainingAmount, receivedPaise), paymentReferences: remainingEntries.map((entry) => entry.reference).filter(Boolean) as string[], paidOn: remainingEntries.sort((a, b) => b.paidOn.localeCompare(a.paidOn))[0]?.paidOn };
    return [initial, balance].filter((item) => item.amountPaise > 0);
  }
  const start = firstOfMonth(plan.startsOn || ticket.createdAt);
  const unallocated = entries.filter((entry) => entry.installmentKey !== initialKey && !/initial/i.test(entry.note));
  let balanceCarriedPaise = 0;
  return [initial, ...Array.from({ length: plan.tenure }, (_, index) => {
    const key = `emi-${index + 1}`;
    const linked = unallocated.filter((entry) => entry.installmentKey === key || (!entry.installmentKey && entry.paidOn.slice(0, 7) === monthAfter(start, index).slice(0, 7)));
    const receivedPaise = linked.reduce((total, entry) => total + entry.amount, 0);
    const dueOn = monthAfter(start, index);
    const baseAmountPaise = index === plan.tenure - 1 ? Math.max(0, plan.scheduledTotal - plan.monthlyAmount * (plan.tenure - 1)) : plan.monthlyAmount;
    balanceCarriedPaise += baseAmountPaise;
    const amountPaise = Math.max(0, balanceCarriedPaise);
    const carriedPaise = balanceCarriedPaise - baseAmountPaise;
    const status = amountPaise === 0 || receivedPaise >= amountPaise ? "paid" : statusFor(dueOn, amountPaise, receivedPaise);
    balanceCarriedPaise -= receivedPaise;
    return { key, label: new Date(`${dueOn}T00:00:00Z`).toLocaleString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }), dueOn, amountPaise, baseAmountPaise, carriedPaise, receivedPaise, status, paymentReferences: linked.map((entry) => entry.reference).filter(Boolean) as string[], paidOn: linked.sort((a, b) => b.paidOn.localeCompare(a.paidOn))[0]?.paidOn };
  })].filter((item) => item.key.startsWith("emi-") || item.amountPaise > 0);
}

/** Reads the immutable ledger and derives the current monthly schedule. No totals are stored on the ticket. */
export async function getTicketCollections(ticket: Ticket): Promise<TicketCollections> {
  const sql = database();
  if (!sql) return { agreedTotalPaise: ticket.agreedPricePaise, collectedPaise: ticket.initialPaymentPaise, pendingPaise: Math.max(0, ticket.agreedPricePaise - ticket.initialPaymentPaise), installments: buildCollectionSchedule(ticket, planFromTicket(ticket), []), planAvailable: Boolean(planFromTicket(ticket)) };
  const [plans, entries] = await Promise.all([
    sql`SELECT monthly_installment_paise, tenure_months, starts_on, scheduled_total_paise FROM payment_plans WHERE ticket_id = ${ticket.id} AND superseded_at IS NULL ORDER BY version DESC LIMIT 1`,
    sql`SELECT amount_paise, paid_on, payment_reference, installment_key, note FROM payment_ledger_entries WHERE ticket_id = ${ticket.id} ORDER BY paid_on, created_at`,
  ]);
  const plan = plans[0] ? { monthlyAmount: Number(plans[0].monthly_installment_paise), tenure: Number(plans[0].tenure_months), startsOn: plans[0].starts_on ? dateOnly(plans[0].starts_on) : undefined, scheduledTotal: Number(plans[0].scheduled_total_paise ?? Number(plans[0].monthly_installment_paise) * Number(plans[0].tenure_months)) } : planFromTicket(ticket);
  const ledger = entries.map((entry) => ({ amount: Number(entry.amount_paise), paidOn: dateOnly(entry.paid_on), reference: entry.payment_reference ? String(entry.payment_reference) : undefined, installmentKey: entry.installment_key ? String(entry.installment_key) : undefined, note: String(entry.note ?? "") }));
  const collectedPaise = ledger.reduce((total, entry) => total + entry.amount, 0);
  return { agreedTotalPaise: ticket.agreedPricePaise, collectedPaise, pendingPaise: Math.max(0, ticket.agreedPricePaise - collectedPaise), installments: buildCollectionSchedule(ticket, plan, ledger), planAvailable: Boolean(plan) };
}

export async function recordManualCollection(input: { ticket: Ticket; installmentKey: string; amountPaise: number; paidOn: string; paymentReference?: string; paymentMethod?: string; note?: string }, user: LocalUser) {
  if (!["admin", "ops_manager", "ops_associate", "operations"].includes(user.role)) throw new Error("Only Operations can record collections.");
  if (user.role === "ops_associate" && input.ticket.opsOwnerEmail?.toLowerCase() !== user.email.toLowerCase()) throw new Error("You can only record collections for learners assigned to you.");
  const sql = database();
  if (!sql) throw new Error("Manual collections require the Neon database connection.");
  const snapshot = await getTicketCollections(input.ticket);
  const installment = snapshot.installments.find((item) => item.key === input.installmentKey);
  if (!installment) throw new Error("Select a valid scheduled payment.");
  if (input.amountPaise > snapshot.pendingPaise) throw new Error("The recorded amount exceeds the learner's total pending balance.");
  if (input.amountPaise < Math.max(0, installment.amountPaise - installment.receivedPaise) && !input.note?.trim()) throw new Error("Add a remark when the learner pays less than the amount due.");
  validatePaymentLedgerEntry({ amountPaise: input.amountPaise, paidOn: input.paidOn, paymentReference: input.paymentReference, paymentMethod: input.paymentMethod, entryType: "payment", note: input.note });
  await sql`INSERT INTO payment_ledger_entries (id, ticket_id, installment_key, amount_paise, paid_on, payment_reference, payment_method, entry_type, note, created_by) VALUES (${`LED-${randomBytes(7).toString("hex").toUpperCase()}`}, ${input.ticket.id}, ${input.installmentKey}, ${input.amountPaise}, ${input.paidOn}, ${input.paymentReference?.trim() || null}, ${input.paymentMethod?.trim() || "Manual"}, 'payment', ${input.note?.trim() || `Recorded against ${installment.label}.`}, ${user.email})`;
}

export function validateRevisedEmiPlan(input: { monthlyAmountPaise: number; tenureMonths: number; startsOn: string; remainingPaise: number }) {
  if (!Number.isInteger(input.monthlyAmountPaise) || input.monthlyAmountPaise <= 0) throw new Error("Enter a valid monthly EMI amount.");
  if (!Number.isInteger(input.tenureMonths) || input.tenureMonths < 1 || input.tenureMonths > 120) throw new Error("EMI tenure must be between 1 and 120 months.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startsOn)) throw new Error("Select the first remaining EMI month.");
  if (input.remainingPaise <= 0) throw new Error("This learner has no remaining balance to schedule.");
  if (input.monthlyAmountPaise * (input.tenureMonths - 1) >= input.remainingPaise) throw new Error("Monthly EMI is too high for the selected tenure. Leave enough for the final EMI.");
}

/** Supersedes the active schedule without ever changing payment history. */
export async function reviseEmiPlan(input: { ticket: Ticket; monthlyAmountPaise: number; tenureMonths: number; startsOn: string; note: string }, user: LocalUser) {
  if (!["admin", "ops_manager", "ops_associate", "operations"].includes(user.role)) throw new Error("Only Operations can revise an EMI plan.");
  if (user.role === "ops_associate" && input.ticket.opsOwnerEmail?.toLowerCase() !== user.email.toLowerCase()) throw new Error("You can only revise the EMI plan for learners assigned to you.");
  if (!input.note.trim()) throw new Error("Add a reason for the revised EMI plan.");
  const sql = database();
  if (!sql) throw new Error("EMI plan revision requires the Neon database connection.");
  const collections = await getTicketCollections(input.ticket);
  validateRevisedEmiPlan({ ...input, remainingPaise: collections.pendingPaise });
  const current = await sql`SELECT version FROM payment_plans WHERE ticket_id = ${input.ticket.id} AND superseded_at IS NULL ORDER BY version DESC LIMIT 1`;
  const version = Number(current[0]?.version ?? 0) + 1;
  await sql.transaction((tx) => [
    tx`UPDATE payment_plans SET superseded_at = now(), superseded_by = ${user.email} WHERE ticket_id = ${input.ticket.id} AND superseded_at IS NULL`,
    tx`INSERT INTO payment_plans (id, ticket_id, version, agreed_total_paise, scheduled_total_paise, monthly_installment_paise, tenure_months, starts_on, source, note, created_by) VALUES (${`PLAN-${randomBytes(6).toString("hex").toUpperCase()}`}, ${input.ticket.id}, ${version}, ${input.ticket.agreedPricePaise}, ${collections.pendingPaise}, ${input.monthlyAmountPaise}, ${input.tenureMonths}, ${input.startsOn}, 'operations_revision', ${input.note.trim()}, ${user.email})`,
  ]);
  input.ticket.paymentPlan = { kind: "emi", monthlyInstallmentPaise: input.monthlyAmountPaise, tenureMonths: input.tenureMonths, startsOn: input.startsOn, scheduledTotalPaise: collections.pendingPaise };
  input.ticket.paymentCommitment = `EMI ₹${(input.monthlyAmountPaise / 100).toLocaleString("en-IN")} × ${input.tenureMonths} (final EMI adjusted)`;
  input.ticket.activity.push({ id: randomBytes(5).toString("hex"), type: "collection", body: `EMI plan revised: ₹${(input.monthlyAmountPaise / 100).toLocaleString("en-IN")} × ${input.tenureMonths} from ${input.startsOn}; final EMI automatically reconciles the remaining balance. Reason: ${input.note.trim()}`, createdAt: new Date().toISOString(), actor: user.email });
  await saveTicket(input.ticket);
}
