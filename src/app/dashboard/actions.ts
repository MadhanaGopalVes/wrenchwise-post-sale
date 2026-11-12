"use server";

import { randomBytes } from "node:crypto";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { readSession } from "@/lib/auth";
import { assertActionRateLimit, routeRateLimits } from "@/lib/request-rate-limit";
import { canAccessOperations } from "@/lib/roles";
import { groupEmailRecipients, listTickets, sendCommunication, validateCommunicationFiles } from "@/lib/tickets";
import { hasZohoConnection } from "@/lib/zoho";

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
    if (!subject.trim() || !bodyHtml.replace(/<[^>]+>/g, "").trim()) throw new Error("Subject and email body are required.");
    await validateCommunicationFiles(bodyHtml, files, inlineImages);
    let sent = 0;
    let failed = 0;
    for (const ticket of tickets) {
      try {
        await assertActionRateLimit("outbound-email", user.email, routeRateLimits.outboundEmail);
        await sendCommunication({ ticketId: ticket.id, toAddress: ticket.email, subject, bodyHtml, files, inlineImages, sendAttemptId: `group-${randomBytes(16).toString("hex")}` }, user);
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
