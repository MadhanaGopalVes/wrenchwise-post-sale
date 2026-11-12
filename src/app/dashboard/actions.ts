"use server";

import { randomBytes } from "node:crypto";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { readSession } from "@/lib/auth";
import { assertActionRateLimit, routeRateLimits } from "@/lib/request-rate-limit";
import { canAccessOperations } from "@/lib/roles";
import { canManageTicketCommunication, groupEmailRecipients, listTickets, sendCommunication, validateCommunicationFiles } from "@/lib/tickets";
import { hasZohoConnection } from "@/lib/zoho";

function internalAddresses(value: FormDataEntryValue | null) {
  return String(value ?? "").split(/[;,\n]/).map((address) => address.trim()).filter(Boolean);
}

export async function sendGroupLearnerEmail(formData: FormData) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  if (!canAccessOperations(user.role)) redirect("/dashboard");
  if (!(await hasZohoConnection(user.email))) redirect("/mail-centre?zohoRequired=1");

  let result = { sent: 0, failed: 0 };
  try {
    const tickets = groupEmailRecipients(await listTickets(), formData.getAll("ticketIds").map(String), user);
    const files = formData.getAll("attachments").filter((item): item is File => item instanceof File && item.size > 0);
    const inlineImages = formData.getAll("inlineImages").filter((item): item is File => item instanceof File && item.size > 0);
    const subject = String(formData.get("subject") ?? "");
    const bodyHtml = String(formData.get("bodyHtml") ?? "");
    const ccAddresses = internalAddresses(formData.get("ccAddresses"));
    const bccAddresses = internalAddresses(formData.get("bccAddresses"));
    if (!subject.trim() || !bodyHtml.replace(/<[^>]+>/g, "").trim()) throw new Error("Subject and email body are required.");
    await validateCommunicationFiles(bodyHtml, files, inlineImages);
    const sendId = randomBytes(12).toString("hex");
    let sent = 0;
    let failed = 0;
    for (const ticket of tickets) {
      try {
        await assertActionRateLimit("outbound-email", user.email, routeRateLimits.outboundEmail);
        await sendCommunication({ ticketId: ticket.id, toAddress: ticket.email, subject, bodyHtml, files, inlineImages, sendAttemptId: randomBytes(16).toString("hex"), origin: "mail_centre", mailCentreSendId: sendId, ccAddresses, bccAddresses }, user);
        sent += 1;
      } catch {
        failed += 1;
      }
    }
    result = { sent, failed };
  } catch (error) {
    redirect(`/mail-centre?groupEmailError=${encodeURIComponent(error instanceof Error ? error.message : "Unable to send group email.")}`);
  }
  redirect(`/mail-centre?groupEmail=sent&groupSent=${result.sent}&groupFailed=${result.failed}`);
}

export async function retryMailCentreDelivery(formData: FormData) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  if (!canAccessOperations(user.role)) redirect("/dashboard");
  const ticketId = String(formData.get("ticketId") ?? "");
  const communicationId = String(formData.get("communicationId") ?? "");
  try {
    if (!(await hasZohoConnection(user.email))) throw new Error("Connect Zoho Mail before retrying a learner update.");
    const ticket = (await listTickets()).find((candidate) => candidate.id === ticketId);
    const message = ticket?.communications.find((candidate) => candidate.id === communicationId && candidate.origin === "mail_centre");
    if (!ticket || !message || !canManageTicketCommunication(ticket, user)) throw new Error("That Mail Centre delivery is no longer available to retry.");
    if (message.status !== "failed") throw new Error("Only a failed delivery can be retried.");
    if (message.attachmentNames.length) throw new Error("Attachments are not retained by WrenchWise. Re-compose this learner update to retry it with files.");
    await assertActionRateLimit("outbound-email", user.email, routeRateLimits.outboundEmail);
    await sendCommunication({ ticketId: ticket.id, toAddress: message.toAddress, subject: message.subject, bodyHtml: message.bodyHtml, bodyAlreadySigned: true, files: [], sendAttemptId: randomBytes(16).toString("hex"), origin: "mail_centre", mailCentreSendId: message.mailCentreSendId ?? message.id, ccAddresses: message.ccAddresses, bccAddresses: message.bccAddresses }, user);
  } catch (error) {
    redirect(`/mail-centre?deliveryError=${encodeURIComponent(error instanceof Error ? error.message : "Unable to retry the learner update.")}`);
  }
  redirect("/mail-centre?delivery=retrying");
}
