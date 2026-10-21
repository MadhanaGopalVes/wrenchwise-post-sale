"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { readSession } from "@/lib/auth";
import { manuallyMatchSharedInboxMessage, syncSharedOperationsInbox } from "@/lib/tickets";
import { hasZohoConnection } from "@/lib/zoho";

async function managerSession() {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  if (!['admin', 'ops_manager', 'operations'].includes(user.role)) throw new Error("Only the Administrator or Operations Manager can manage the shared inbox.");
  if (user.role !== "admin" && !(await hasZohoConnection(user.email))) redirect("/dashboard?zohoRequired=1");
  return user;
}

export async function syncCustomerInboxAction() {
  await managerSession();
  try {
    const result = await syncSharedOperationsInbox();
    redirect(`/tickets/inbox?synced=${result.added}`);
  } catch (error) {
    redirect(`/tickets/inbox?error=${encodeURIComponent(error instanceof Error ? error.message : "Unable to check the Operations inbox.")}`);
  }
}

export async function matchCustomerInboxAction(formData: FormData) {
  const user = await managerSession();
  try {
    await manuallyMatchSharedInboxMessage(String(formData.get("messageId") ?? ""), String(formData.get("ticketId") ?? ""), user);
  } catch (error) {
    redirect(`/tickets/inbox?error=${encodeURIComponent(error instanceof Error ? error.message : "Unable to match this customer message.")}`);
  }
  redirect("/tickets/inbox?matched=1");
}
