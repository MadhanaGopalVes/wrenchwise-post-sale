"use server";

import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { readSession } from "@/lib/auth";
import { addComment, assignTicket, completeWorkItem, createWorkItem, enrollTicketInTrainerCentral, getTicket, sendCommunication, updateHistoricLearnerContact, updateOnboarding, updateTicketStatus, type TicketStatus, type TicketWorkItem } from "@/lib/tickets";
import { recordCollectionAdjustment, recordManualCollection, reviseEmiPlan } from "@/lib/ticket-collections";
import { cancelRazorpayPaymentLink, createRazorpayPaymentLink, sendRazorpayPaymentLinkEmail } from "@/lib/razorpay";
import { hasZohoConnection } from "@/lib/zoho";
import { refreshLearningSnapshot } from "@/lib/trainercentral-learning";
import { assertActionRateLimit, routeRateLimits } from "@/lib/request-rate-limit";

export async function commentOnTicket(formData: FormData) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  const id = String(formData.get("ticketId") ?? "");
  if (!user) redirect("/login");
  try {
    await addComment(id, String(formData.get("body") ?? ""), user, formData.get("requestSalesAction") === "on");
  } catch (error) {
    redirect(`/tickets/${id}?error=${encodeURIComponent(error instanceof Error ? error.message : "Unable to add comment.")}`);
  }
  redirect(`/tickets/${id}?comment=added`);
}

export async function createTicketWorkItemAction(formData: FormData) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  const ticketId = String(formData.get("ticketId") ?? "");
  if (!user) redirect("/login");
  try { await createWorkItem(ticketId, { title: String(formData.get("title") ?? ""), type: String(formData.get("type") ?? "") as TicketWorkItem["type"], ownerEmail: String(formData.get("ownerEmail") ?? ""), dueAt: String(formData.get("dueAt") ?? "") }, user); }
  catch (error) { redirect(`/tickets/${ticketId}?workItemError=${encodeURIComponent(error instanceof Error ? error.message : "Unable to create work item.")}`); }
  redirect(`/tickets/${ticketId}?workItem=created`);
}

export async function completeTicketWorkItemAction(formData: FormData) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  const ticketId = String(formData.get("ticketId") ?? "");
  if (!user) redirect("/login");
  try { await completeWorkItem(ticketId, String(formData.get("workItemId") ?? ""), user); }
  catch (error) { redirect(`/tickets/${ticketId}?workItemError=${encodeURIComponent(error instanceof Error ? error.message : "Unable to complete work item.")}`); }
  redirect(`/tickets/${ticketId}?workItem=completed`);
}

export async function recordCollectionAction(formData: FormData) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  const ticketId = String(formData.get("ticketId") ?? "");
  if (!user) redirect("/login");
  try {
    const ticket = await getTicket(ticketId);
    if (!ticket) throw new Error("Ticket not found.");
    const amount = Number(formData.get("amount") ?? 0);
    if (!Number.isFinite(amount) || amount <= 0) throw new Error("Enter a valid payment amount.");
    await recordManualCollection({ ticket, installmentKey: String(formData.get("installmentKey") ?? ""), amountPaise: Math.round(amount * 100), paidOn: String(formData.get("paidOn") ?? ""), paymentReference: String(formData.get("paymentReference") ?? ""), paymentMethod: String(formData.get("paymentMethod") ?? ""), note: String(formData.get("note") ?? "") }, user);
  } catch (error) {
    redirect(`/tickets/${ticketId}?collectionError=${encodeURIComponent(error instanceof Error ? error.message : "Unable to record payment.")}`);
  }
  redirect(`/tickets/${ticketId}?collection=recorded`);
}

export async function correctCollectionAction(formData: FormData) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  const ticketId = String(formData.get("ticketId") ?? "");
  if (!user) redirect("/login");
  try {
    const ticket = await getTicket(ticketId);
    if (!ticket) throw new Error("Ticket not found.");
    const amount = Number(formData.get("amount") ?? 0);
    if (!Number.isFinite(amount) || amount === 0) throw new Error("Enter a non-zero correction amount.");
    await recordCollectionAdjustment({ ticket, installmentKey: String(formData.get("installmentKey") ?? ""), amountPaise: Math.round(amount * 100), paidOn: String(formData.get("paidOn") ?? ""), paymentReference: String(formData.get("paymentReference") ?? ""), note: String(formData.get("note") ?? "") }, user);
  } catch (error) {
    redirect(`/tickets/${ticketId}?tab=collections&collectionError=${encodeURIComponent(error instanceof Error ? error.message : "Unable to correct payment.")}`);
  }
  redirect(`/tickets/${ticketId}?tab=collections&collection=corrected`);
}

export async function reviseEmiPlanAction(formData: FormData) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  const ticketId = String(formData.get("ticketId") ?? "");
  if (!user) redirect("/login");
  try {
    const ticket = await getTicket(ticketId);
    if (!ticket) throw new Error("Ticket not found.");
    const monthlyAmount = Number(formData.get("monthlyAmount") ?? 0);
    await reviseEmiPlan({ ticket, monthlyAmountPaise: Math.round(monthlyAmount * 100), tenureMonths: Number(formData.get("tenureMonths") ?? 0), startsOn: String(formData.get("startsOn") ?? ""), note: String(formData.get("note") ?? "") }, user);
  } catch (error) {
    redirect(`/tickets/${ticketId}?collectionError=${encodeURIComponent(error instanceof Error ? error.message : "Unable to revise EMI plan.")}`);
  }
  redirect(`/tickets/${ticketId}?collection=plan-revised`);
}

export async function createRazorpayPaymentLinkAction(formData: FormData) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  const ticketId = String(formData.get("ticketId") ?? "");
  if (!user) redirect("/login");
  try {
    const ticket = await getTicket(ticketId);
    if (!ticket) throw new Error("Ticket not found.");
    const amount = Number(formData.get("amount") ?? 0);
    if (!Number.isFinite(amount) || amount <= 0) throw new Error("Enter a valid payment-link amount.");
    await createRazorpayPaymentLink({ ticket, installmentKey: String(formData.get("installmentKey") ?? ""), amountPaise: Math.round(amount * 100), reason: String(formData.get("reason") ?? "") }, user);
  } catch (error) {
    redirect(`/tickets/${ticketId}?tab=collections&collectionError=${encodeURIComponent(error instanceof Error ? error.message : "Unable to create the Razorpay payment link.")}`);
  }
  redirect(`/tickets/${ticketId}?tab=collections&collection=razorpay-link-created`);
}

export async function cancelRazorpayPaymentLinkAction(formData: FormData) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  const ticketId = String(formData.get("ticketId") ?? "");
  if (!user) redirect("/login");
  try {
    const ticket = await getTicket(ticketId);
    if (!ticket) throw new Error("Ticket not found.");
    await cancelRazorpayPaymentLink({ ticket, linkId: String(formData.get("linkId") ?? "") }, user);
  } catch (error) {
    redirect(`/tickets/${ticketId}?tab=collections&collectionError=${encodeURIComponent(error instanceof Error ? error.message : "Unable to cancel the Razorpay payment link.")}`);
  }
  redirect(`/tickets/${ticketId}?tab=collections&collection=razorpay-link-cancelled`);
}

export async function sendRazorpayPaymentLinkEmailAction(formData: FormData) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  const ticketId = String(formData.get("ticketId") ?? "");
  if (!user) redirect("/login");
  try {
    await assertActionRateLimit("razorpay-link-email", user.email, routeRateLimits.outboundEmail);
    if (!(await hasZohoConnection(user.email))) throw new Error("Connect your Zoho mailbox before sending a payment-link email.");
    await sendRazorpayPaymentLinkEmail({ ticketId, linkId: String(formData.get("linkId") ?? ""), reminder: formData.get("reminder") === "on", sendAttemptId: randomBytes(16).toString("hex") }, user);
  } catch (error) {
    redirect(`/tickets/${ticketId}?tab=collections&collectionError=${encodeURIComponent(error instanceof Error ? error.message : "Unable to send the payment-link email.")}`);
  }
  redirect(`/tickets/${ticketId}?tab=collections&collection=razorpay-link-email-sent`);
}

export async function sendTicketEmail(formData: FormData) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  const ticketId = String(formData.get("ticketId") ?? "");
  if (!user) redirect("/login");
  if (user.role !== "admin" && !(await hasZohoConnection(user.email))) redirect("/dashboard?zohoRequired=1");
  try {
    await assertActionRateLimit("outbound-email", user.email, routeRateLimits.outboundEmail);
    const files = formData.getAll("attachments").filter((item): item is File => item instanceof File && item.size > 0);
    const inlineImages = formData.getAll("inlineImages").filter((item): item is File => item instanceof File && item.size > 0);
    await sendCommunication({ ticketId, toAddress: String(formData.get("toAddress") ?? ""), subject: String(formData.get("subject") ?? ""), bodyHtml: String(formData.get("bodyHtml") ?? ""), files, inlineImages, sendAttemptId: String(formData.get("sendAttemptId") ?? "") }, user);
  } catch (error) {
    redirect(`/tickets/${ticketId}?emailError=${encodeURIComponent(error instanceof Error ? error.message : "Unable to send email.")}`);
  }
  redirect(`/tickets/${ticketId}?emailSent=sent`);
}

export async function assignTicketAction(formData: FormData) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  const ticketId = String(formData.get("ticketId") ?? "");
  if (!user) redirect("/login");
  try { await assignTicket(ticketId, String(formData.get("assigneeEmail") ?? ""), user); }
  catch (error) { redirect(`/tickets/${ticketId}?assignmentError=${encodeURIComponent(error instanceof Error ? error.message : "Unable to assign ticket.")}`); }
  redirect(`/tickets/${ticketId}?assignment=updated`);
}

export async function updateStatus(formData: FormData) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  const ticketId = String(formData.get("ticketId") ?? "");
  if (!user) redirect("/login");
  try {
    const status = String(formData.get("status") ?? "") as TicketStatus;
    if (!["new", "onboarded", "future_onboarding", "pending_clarity", "dropped_off"].includes(status)) throw new Error("Invalid ticket status.");
    await updateTicketStatus(ticketId, status, user, { reason: String(formData.get("dropOffReason") ?? ""), date: String(formData.get("dropOffDate") ?? ""), notes: String(formData.get("dropOffNotes") ?? "") });
  } catch (error) {
    redirect(`/tickets/${ticketId}?error=${encodeURIComponent(error instanceof Error ? error.message : "Unable to update status.")}`);
  }
  redirect(`/tickets/${ticketId}?status=updated`);
}

export async function updateHistoricLearnerContactAction(formData: FormData) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  const ticketId = String(formData.get("ticketId") ?? "");
  if (!user) redirect("/login");
  try {
    await updateHistoricLearnerContact(ticketId, { studentName: String(formData.get("studentName") ?? ""), email: String(formData.get("email") ?? ""), phone: String(formData.get("phone") ?? "") }, user);
  } catch (error) {
    redirect(`/tickets/${ticketId}?historicError=${encodeURIComponent(error instanceof Error ? error.message : "Unable to update historic learner details.")}`);
  }
  redirect(`/tickets/${ticketId}?historic=contact-updated`);
}

export async function updateOnboardingAction(formData: FormData) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  const ticketId = String(formData.get("ticketId") ?? "");
  if (!user) redirect("/login");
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

export async function enrollTrainerCentral(formData: FormData) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  const ticketId = String(formData.get("ticketId") ?? "");
  if (!user) redirect("/login");
  let status: "not_enrolled" | "invited" | "enrolled" | "partially_enrolled" | "failed";
  try { await assertActionRateLimit("trainercentral-enrollment", user.email, routeRateLimits.trainerCentral); status = await enrollTicketInTrainerCentral(ticketId, user, String(formData.get("courseId") ?? "").trim() || undefined); }
  catch (error) {
    redirect(`/tickets/${ticketId}?trainerCentralError=${encodeURIComponent(error instanceof Error ? error.message : "Unable to grant TrainerCentral access.")}`);
  }
  redirect(`/tickets/${ticketId}?trainerCentral=${status}`);
}

export async function refreshTrainerCentralLearning(formData: FormData) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  const ticketId = String(formData.get("ticketId") ?? "");
  if (!user) redirect("/login");
  try {
    const ticket = await getTicket(ticketId);
    if (!ticket) throw new Error("Ticket not found.");
    if (!ticket.trainerCentral.courseId || !ticket.trainerCentral.memberId) throw new Error("Verify TrainerCentral access first. A confirmed course membership is required before learning data can be synced.");
    await refreshLearningSnapshot({ ticketId, courseId: ticket.trainerCentral.courseId, courseMemberId: ticket.trainerCentral.memberId });
  } catch (error) {
    redirect(`/tickets/${ticketId}?tab=trainercentral&learningError=${encodeURIComponent(error instanceof Error ? error.message : "Unable to refresh learning data.")}`);
  }
  redirect(`/tickets/${ticketId}?tab=trainercentral&learning=updated`);
}
