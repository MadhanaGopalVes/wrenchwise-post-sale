"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { readSession } from "@/lib/auth";
import { addComment, saveCommunicationDraft, sendCommunication, updateTicketStatus, type TicketStatus } from "@/lib/tickets";

export async function commentOnTicket(formData: FormData) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  const id = String(formData.get("ticketId") ?? "");
  if (!user) redirect("/login");
  try {
    await addComment(id, String(formData.get("body") ?? ""), user);
  } catch (error) {
    redirect(`/tickets/${id}?error=${encodeURIComponent(error instanceof Error ? error.message : "Unable to add comment.")}`);
  }
  redirect(`/tickets/${id}?comment=added`);
}

export async function saveEmailDraft(formData: FormData) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  const ticketId = String(formData.get("ticketId") ?? "");
  if (!user) redirect("/login");
  try {
    await saveCommunicationDraft({ ticketId, toAddress: String(formData.get("toAddress") ?? ""), subject: String(formData.get("subject") ?? ""), bodyHtml: String(formData.get("bodyHtml") ?? ""), attachmentNames: String(formData.get("attachmentNames") ?? "").split("\n") }, user);
  } catch (error) {
    redirect(`/tickets/${ticketId}?emailError=${encodeURIComponent(error instanceof Error ? error.message : "Unable to save draft.")}`);
  }
  redirect(`/tickets/${ticketId}?emailDraft=saved`);
}

export async function sendTicketEmail(formData: FormData) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  const ticketId = String(formData.get("ticketId") ?? "");
  if (!user) redirect("/login");
  try {
    const files = formData.getAll("attachments").filter((item): item is File => item instanceof File && item.size > 0);
    await sendCommunication({ ticketId, toAddress: String(formData.get("toAddress") ?? ""), subject: String(formData.get("subject") ?? ""), bodyHtml: String(formData.get("bodyHtml") ?? ""), files }, user);
  } catch (error) {
    redirect(`/tickets/${ticketId}?emailError=${encodeURIComponent(error instanceof Error ? error.message : "Unable to send email.")}`);
  }
  redirect(`/tickets/${ticketId}?emailSent=sent`);
}

export async function updateStatus(formData: FormData) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  const ticketId = String(formData.get("ticketId") ?? "");
  if (!user) redirect("/login");
  try {
    const status = String(formData.get("status") ?? "") as TicketStatus;
    if (!["new", "onboarded", "future_onboarding", "pending_clarity"].includes(status)) throw new Error("Invalid ticket status.");
    await updateTicketStatus(ticketId, status, user);
  } catch (error) {
    redirect(`/tickets/${ticketId}?error=${encodeURIComponent(error instanceof Error ? error.message : "Unable to update status.")}`);
  }
  redirect(`/tickets/${ticketId}?status=updated`);
}
