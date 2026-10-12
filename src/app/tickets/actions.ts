"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { readSession } from "@/lib/auth";
import { addComment, saveCommunicationDraft, sendCommunication, updateOnboarding, updateTicketStatus, type TicketStatus } from "@/lib/tickets";

export async function commentOnTicket(formData: FormData) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  const id = String(formData.get("ticketId") ?? "");
  if (!user) redirect("/login");
  if (user.role !== "admin" && !user.zohoConnectedAt) redirect("/dashboard?zohoRequired=1");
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
  if (user.role !== "admin" && !user.zohoConnectedAt) redirect("/dashboard?zohoRequired=1");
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
  if (user.role !== "admin" && !user.zohoConnectedAt) redirect("/dashboard?zohoRequired=1");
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
  if (user.role !== "admin" && !user.zohoConnectedAt) redirect("/dashboard?zohoRequired=1");
  try {
    const status = String(formData.get("status") ?? "") as TicketStatus;
    if (!["new", "onboarded", "future_onboarding", "pending_clarity"].includes(status)) throw new Error("Invalid ticket status.");
    await updateTicketStatus(ticketId, status, user);
  } catch (error) {
    redirect(`/tickets/${ticketId}?error=${encodeURIComponent(error instanceof Error ? error.message : "Unable to update status.")}`);
  }
  redirect(`/tickets/${ticketId}?status=updated`);
}

export async function updateOnboardingAction(formData: FormData) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  const ticketId = String(formData.get("ticketId") ?? "");
  if (!user) redirect("/login");
  if (user.role !== "admin" && !user.zohoConnectedAt) redirect("/dashboard?zohoRequired=1");
  try {
    await updateOnboarding(ticketId, {
      callCompleted: formData.get("callCompleted") === "on",
      callOutcome: String(formData.get("callOutcome") ?? "").trim(),
      followUpAttempts: Number(formData.get("followUpAttempts") ?? 0),
      batchId: String(formData.get("batchId") ?? "").trim(),
      batchAssignment: "",
      futureBatch: formData.get("futureBatch") === "on",
      clarityRequired: formData.get("clarityRequired") === "on",
      notes: String(formData.get("notes") ?? "").trim(),
    }, user);
  } catch (error) {
    redirect(`/tickets/${ticketId}?onboardingError=${encodeURIComponent(error instanceof Error ? error.message : "Unable to update onboarding.")}`);
  }
  redirect(`/tickets/${ticketId}?onboarding=updated`);
}
