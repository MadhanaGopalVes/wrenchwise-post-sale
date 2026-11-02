"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { readSession } from "@/lib/auth";
import { convertOnboardingRecord, saveOnboardingCall, shouldResolveOnboardingTicket, type OnboardingCallStatus } from "@/lib/onboarding-queue";
import { canAccessOperations } from "@/lib/roles";

async function user() { const value = await readSession((await cookies()).get("ww_session")?.value); if (!value || !canAccessOperations(value.role)) redirect("/login"); return value; }
const value = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();

export async function saveOnboardingCallAction(formData: FormData) {
  const actor = await user(); const id = value(formData, "id");
  let updated;
  let ticketId: string | undefined;
  try {
    updated = await saveOnboardingCall(id, { status: value(formData, "callStatus") as OnboardingCallStatus, calledAt: value(formData, "calledAt") || undefined, followUpOn: value(formData, "followUpOn") || undefined, notes: value(formData, "notes"), checks: { learnerConfirmed: formData.get("learnerConfirmed") === "on", agreementConfirmed: formData.get("agreementConfirmed") === "on", readinessConfirmed: formData.get("readinessConfirmed") === "on", deliveryConfirmed: formData.get("deliveryConfirmed") === "on" }, activities: [] }, actor);
    if (shouldResolveOnboardingTicket(updated)) ticketId = (await convertOnboardingRecord(id, actor)).id;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to save the onboarding call.";
    redirect(`/onboarding-queue?open=${encodeURIComponent(id)}&error=${encodeURIComponent(message)}`);
  }
  if (ticketId) redirect(`/tickets/${ticketId}?created=1`);
  redirect(`/onboarding-queue?updated=${id}`);
}

export async function convertQueueTicket(formData: FormData) { const actor = await user(); const ticket = await convertOnboardingRecord(value(formData, "id"), actor); redirect(`/tickets/${ticket.id}?created=1`); }
