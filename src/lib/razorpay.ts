import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import type { LocalUser } from "./auth.ts";
import { database } from "./database.ts";
import { activeEmiInstallmentKey, getTicketCollections } from "./ticket-collections.ts";
import { getTicket, saveTicket, sendCommunication, type Ticket } from "./tickets.ts";

export type RazorpayLinkStatus = "created" | "paid" | "partially_paid" | "expired" | "cancelled" | "requires_review" | "failed";
export type RazorpayPaymentLink = { id: string; ticketId: string; installmentKey: string; requestedAmountPaise: number; razorpayLinkId: string; shortUrl: string; status: RazorpayLinkStatus; paymentId?: string; paidAmountPaise?: number; expiresAt?: string; createdBy: string; createdAt: string; reason?: string };
type RazorpayPaymentLinkResponse = { id?: string; short_url?: string; expire_by?: number };

function same(left: string, right: string) { const a = Buffer.from(left); const b = Buffer.from(right); return a.length === b.length && timingSafeEqual(a, b); }
export function verifyRazorpayWebhookSignature(secret: string, body: Buffer, signature: string | null) { return Boolean(signature) && same(createHmac("sha256", secret).update(body).digest("hex"), signature!); }
export function validateRazorpayLinkAmount(input: { agreedEmiPaise: number; totalPendingPaise: number; amountPaise: number; reason?: string }) {
  if (!Number.isSafeInteger(input.amountPaise) || input.amountPaise <= 0) throw new Error("Enter a valid payment-link amount.");
  if (input.amountPaise > input.totalPendingPaise) throw new Error("A payment link cannot exceed the learner's total contractual pending balance.");
  if (input.amountPaise !== input.agreedEmiPaise && !input.reason?.trim()) throw new Error("Add a reason when the requested Razorpay amount differs from the agreed EMI amount.");
}
function providerConfig() { const keyId = process.env.RAZORPAY_KEY_ID; const keySecret = process.env.RAZORPAY_KEY_SECRET; if (!keyId || !keySecret) throw new Error("Razorpay is not configured. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET on the server."); return { keyId, keySecret }; }
/** Readiness only: this deliberately returns no credential material. */
export function isRazorpayConfigured() { return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET && process.env.RAZORPAY_WEBHOOK_SECRET && database()); }
function escapeHtml(value: string) { return value.replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[character] ?? character); }
export function paymentLinkEmailTemplate(input: { learnerName: string; installmentKey: string; requestedAmountPaise: number; shortUrl: string; reminder: boolean }) {
  const emiLabel = input.installmentKey.replace("emi-", "EMI ");
  const amount = `₹${(input.requestedAmountPaise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;
  const verb = input.reminder ? "friendly reminder" : "payment request";
  return {
    subject: `${input.reminder ? "Reminder: " : ""}${emiLabel} payment link`,
    bodyHtml: `<p>Dear ${escapeHtml(input.learnerName)},</p><p>This is a ${verb} for your ${escapeHtml(emiLabel)} of <strong>${amount}</strong>.</p><p><a href="${escapeHtml(input.shortUrl)}">Open secure payment link</a></p><p>If you need any clarification, please reply to this email.</p>`,
  };
}
function fromRow(row: Record<string, unknown>): RazorpayPaymentLink { return { id: String(row.id), ticketId: String(row.ticket_id), installmentKey: String(row.installment_key), requestedAmountPaise: Number(row.requested_amount_paise), razorpayLinkId: String(row.razorpay_link_id), shortUrl: String(row.short_url), status: String(row.status) as RazorpayLinkStatus, paymentId: row.razorpay_payment_id ? String(row.razorpay_payment_id) : undefined, paidAmountPaise: row.paid_amount_paise === null || row.paid_amount_paise === undefined ? undefined : Number(row.paid_amount_paise), expiresAt: row.expires_at ? new Date(String(row.expires_at)).toISOString() : undefined, createdBy: String(row.created_by), createdAt: new Date(String(row.created_at)).toISOString(), reason: row.reason ? String(row.reason) : undefined }; }
export async function listRazorpayPaymentLinks(ticketId: string) {
  const sql = database(); if (!sql) return [] as RazorpayPaymentLink[];
  try { const rows = await sql`SELECT id, ticket_id, installment_key, requested_amount_paise, razorpay_link_id, short_url, status, razorpay_payment_id, paid_amount_paise, expires_at, created_by, created_at, reason FROM razorpay_payment_links WHERE ticket_id = ${ticketId} ORDER BY created_at DESC`; return rows.map((row) => fromRow(row as Record<string, unknown>)); }
  catch (error) { if (typeof error === "object" && error !== null && "code" in error && String(error.code) === "42P01") return []; throw error; }
}
function canRequest(user: LocalUser, ticket: Ticket) { return ["admin", "ops_manager", "ops_associate", "operations"].includes(user.role) && (user.role !== "ops_associate" || ticket.opsOwnerEmail?.toLowerCase() === user.email.toLowerCase()); }

/** Requests one hosted link for one EMI. A redirect never posts a payment to the ledger. */
export async function createRazorpayPaymentLink(input: { ticket: Ticket; installmentKey: string; amountPaise: number; reason?: string }, user: LocalUser) {
  if (!canRequest(user, input.ticket)) throw new Error("Only the assigned Operations owner, Operations Manager, or Admin can request a payment link.");
  if (input.ticket.status === "dropped_off" || input.ticket.paymentPlan?.kind === "pay_after_placement") throw new Error("This learner has no active EMI collection schedule.");
  if (!input.installmentKey.startsWith("emi-")) throw new Error("Payment links can be created only for a scheduled EMI.");
  const sql = database(); if (!sql) throw new Error("Razorpay Payment Links require the Neon database connection.");
  const collections = await getTicketCollections(input.ticket); const installment = collections.installments.find((item) => item.key === input.installmentKey);
  if (!installment) throw new Error("Select a valid scheduled EMI.");
  if (input.installmentKey !== activeEmiInstallmentKey(collections.installments)) throw new Error("Request a Razorpay link only for the current contractual EMI.");
  validateRazorpayLinkAmount({ agreedEmiPaise: installment.amountPaise, totalPendingPaise: collections.pendingPaise, amountPaise: input.amountPaise, reason: input.reason });
  const existingRows = await sql`SELECT id, ticket_id, installment_key, requested_amount_paise, razorpay_link_id, short_url, status, razorpay_payment_id, paid_amount_paise, expires_at, created_by, created_at, reason FROM razorpay_payment_links WHERE ticket_id = ${input.ticket.id} AND installment_key = ${input.installmentKey} AND status IN ('created', 'partially_paid') ORDER BY created_at DESC LIMIT 1`;
  if (existingRows[0]) { const existing = fromRow(existingRows[0] as Record<string, unknown>); if (existing.requestedAmountPaise === input.amountPaise) return existing; throw new Error("An active Razorpay link already exists for this EMI. Cancel or complete it before requesting a different amount."); }
  const { keyId, keySecret } = providerConfig(); const referenceId = `${input.ticket.reference.slice(0, 22)}-${input.installmentKey}-${randomBytes(3).toString("hex")}`.slice(0, 40);
  const callbackUrl = `${(process.env.APP_URL ?? "https://wrenchwise-post-sale.vercel.app").replace(/\/$/, "")}/tickets/${encodeURIComponent(input.ticket.id)}?tab=collections`;
  const response = await fetch("https://api.razorpay.com/v1/payment_links", { method: "POST", headers: { authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`, "content-type": "application/json" }, body: JSON.stringify({ amount: input.amountPaise, currency: "INR", accept_partial: false, reference_id: referenceId, description: `${input.ticket.reference} · ${input.installmentKey.replace("emi-", "EMI ")}`, customer: { name: input.ticket.studentName, email: input.ticket.email, contact: input.ticket.phone.replace(/\D/g, "") || undefined }, notify: { sms: false, email: false }, reminder_enable: false, callback_url: callbackUrl, callback_method: "get", notes: { ticket_id: input.ticket.id, installment_key: input.installmentKey } }) });
  const payload = await response.json().catch(() => ({})) as RazorpayPaymentLinkResponse & { error?: { description?: string } }; if (!response.ok || !payload.id || !payload.short_url) throw new Error(payload.error?.description || "Razorpay could not create the payment link.");
  const id = `RZPL-${randomBytes(8).toString("hex").toUpperCase()}`; const expiresAt = payload.expire_by ? new Date(payload.expire_by * 1000).toISOString() : undefined;
  await sql`INSERT INTO razorpay_payment_links (id, ticket_id, installment_key, requested_amount_paise, razorpay_link_id, short_url, status, expires_at, created_by, reason) VALUES (${id}, ${input.ticket.id}, ${input.installmentKey}, ${input.amountPaise}, ${payload.id}, ${payload.short_url}, 'created', ${expiresAt ?? null}, ${user.email}, ${input.reason?.trim() || null})`;
  input.ticket.activity.push({ id: `razorpay-link-${randomBytes(5).toString("hex")}`, type: "collection", body: `Razorpay link requested for ${input.installmentKey.replace("emi-", "EMI ")}: ₹${(input.amountPaise / 100).toLocaleString("en-IN")}.${input.reason?.trim() ? ` Reason: ${input.reason.trim()}` : ""}`, createdAt: new Date().toISOString(), actor: user.email }); await saveTicket(input.ticket);
  return { id, ticketId: input.ticket.id, installmentKey: input.installmentKey, requestedAmountPaise: input.amountPaise, razorpayLinkId: payload.id, shortUrl: payload.short_url, status: "created" as const, expiresAt, createdBy: user.email, createdAt: new Date().toISOString(), reason: input.reason?.trim() || undefined };
}
/** Cancelling a hosted link leaves the contractual EMI and ledger untouched. */
export async function cancelRazorpayPaymentLink(input: { ticket: Ticket; linkId: string }, user: LocalUser) {
  if (!canRequest(user, input.ticket)) throw new Error("Only the assigned Operations owner, Operations Manager, or Admin can cancel a payment link.");
  const sql = database(); if (!sql) throw new Error("Razorpay Payment Links require the Neon database connection.");
  const rows = await sql`SELECT id, razorpay_link_id, status FROM razorpay_payment_links WHERE id = ${input.linkId} AND ticket_id = ${input.ticket.id} LIMIT 1`;
  if (!rows[0]) throw new Error("Payment link not found.");
  if (!['created', 'partially_paid'].includes(String(rows[0].status))) throw new Error("Only an active payment link can be cancelled.");
  const { keyId, keySecret } = providerConfig();
  const response = await fetch(`https://api.razorpay.com/v1/payment_links/${encodeURIComponent(String(rows[0].razorpay_link_id))}/cancel`, { method: "POST", headers: { authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}` } });
  if (!response.ok) { const payload = await response.json().catch(() => ({})) as { error?: { description?: string } }; throw new Error(payload.error?.description || "Razorpay could not cancel this payment link."); }
  await sql`UPDATE razorpay_payment_links SET status = 'cancelled', updated_at = now() WHERE id = ${input.linkId} AND ticket_id = ${input.ticket.id}`;
  input.ticket.activity.push({ id: `razorpay-link-cancelled-${randomBytes(5).toString("hex")}`, type: "collection", body: "Razorpay payment link cancelled. The EMI schedule and payment ledger are unchanged.", createdAt: new Date().toISOString(), actor: user.email });
  await saveTicket(input.ticket);
}

/** Sends a standard learner-specific request or reminder through the connected Operations mailbox. */
export async function sendRazorpayPaymentLinkEmail(input: { ticketId: string; linkId: string; reminder: boolean; sendAttemptId: string }, user: LocalUser) {
  const ticket = await getTicket(input.ticketId);
  if (!ticket || !canRequest(user, ticket)) throw new Error("Only the assigned Operations owner, Operations Manager, or Admin can send this payment email.");
  const link = (await listRazorpayPaymentLinks(ticket.id)).find((item) => item.id === input.linkId);
  if (!link || !["created", "partially_paid"].includes(link.status)) throw new Error("Only an active payment link can be emailed to the learner.");
  const message = paymentLinkEmailTemplate({ learnerName: ticket.studentName, installmentKey: link.installmentKey, requestedAmountPaise: link.requestedAmountPaise, shortUrl: link.shortUrl, reminder: input.reminder });
  await sendCommunication({ ticketId: ticket.id, toAddress: ticket.email, subject: message.subject, bodyHtml: message.bodyHtml, files: [], sendAttemptId: input.sendAttemptId }, user);
}
type RazorpayWebhook = { event?: string; payload?: { payment_link?: { entity?: { id?: string } }; payment?: { entity?: { id?: string; amount?: number; created_at?: number; status?: string } } } };
/** Provider event is idempotently claimed and posted in one database transaction. */
export async function recordRazorpayWebhook(body: Buffer) {
  if (!process.env.RAZORPAY_WEBHOOK_SECRET) throw new Error("Razorpay webhook is not configured.");
  const event = JSON.parse(body.toString("utf8")) as RazorpayWebhook; const linkId = event.payload?.payment_link?.entity?.id; const payment = event.payload?.payment?.entity;
  if (!linkId || !payment?.id) return { accepted: true, ignored: "No payment-link payment in event." };
  const sql = database(); if (!sql) throw new Error("Razorpay webhook requires the Neon database connection."); const rows = await sql`SELECT id, ticket_id, installment_key, requested_amount_paise FROM razorpay_payment_links WHERE razorpay_link_id = ${linkId} LIMIT 1`;
  if (!rows[0]) return { accepted: true, ignored: "Unknown payment link." }; const link = rows[0]; const requested = Number(link.requested_amount_paise); const paid = Number(payment.amount ?? 0);
  if (event.event !== "payment_link.paid" || payment.status !== "captured" || paid !== requested) { await sql`UPDATE razorpay_payment_links SET status = 'requires_review', razorpay_payment_id = ${payment.id}, paid_amount_paise = ${paid || null}, updated_at = now() WHERE id = ${String(link.id)} AND status <> 'paid'`; return { accepted: true, requiresReview: true }; }
  const ticket = await getTicket(String(link.ticket_id)); if (!ticket) throw new Error("The linked learner ticket no longer exists."); const paidOn = payment.created_at ? new Date(payment.created_at * 1000).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);
  const [posted] = await sql.transaction((tx) => [tx`WITH claimed AS (UPDATE razorpay_payment_links SET status = 'paid', razorpay_payment_id = ${payment.id}, paid_amount_paise = ${paid}, paid_at = now(), updated_at = now() WHERE id = ${String(link.id)} AND status <> 'paid' RETURNING ticket_id, installment_key) INSERT INTO payment_ledger_entries (id, ticket_id, installment_key, amount_paise, paid_on, payment_reference, payment_method, entry_type, note, created_by) SELECT ${`LED-${randomBytes(7).toString("hex").toUpperCase()}`}, ticket_id, installment_key, ${paid}, ${paidOn}, ${payment.id}, 'Razorpay Payment Link', 'payment', ${`Razorpay payment captured for ${String(link.installment_key)} via link ${linkId}.`}, ${null} FROM claimed ON CONFLICT (lower(payment_reference)) WHERE payment_reference IS NOT NULL AND payment_reference <> '' DO NOTHING RETURNING id`]);
  const recorded = posted.length > 0; if (recorded) { ticket.activity.push({ id: `razorpay-payment-${payment.id}`, type: "collection", body: `Razorpay payment captured: ₹${(paid / 100).toLocaleString("en-IN")} recorded against ${String(link.installment_key).replace("emi-", "EMI ")}.`, createdAt: new Date().toISOString(), actor: "razorpay_webhook" }); await saveTicket(ticket); }
  return { accepted: true, recorded };
}
