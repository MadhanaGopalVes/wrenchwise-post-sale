"use server";
import { cookies } from "next/headers"; import { redirect } from "next/navigation"; import { readSession } from "@/lib/auth"; import { convertOnboardingRecord, updateQueueStatus } from "@/lib/onboarding-queue"; import { canAccessOperations } from "@/lib/roles";
async function user() { const value = await readSession((await cookies()).get("ww_session")?.value); if (!value || !canAccessOperations(value.role)) redirect("/login"); return value; }
export async function startOnboardingQueue(formData: FormData) { const actor = await user(); await updateQueueStatus(String(formData.get("id")), "in_progress", actor); redirect("/onboarding-queue"); }
export async function convertQueueTicket(formData: FormData) { const actor = await user(); const ticket = await convertOnboardingRecord(String(formData.get("id")), actor); redirect(`/tickets/${ticket.id}?created=1`); }
