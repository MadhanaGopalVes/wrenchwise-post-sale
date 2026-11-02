"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { readSession } from "@/lib/auth";
import { canSubmitSales } from "@/lib/roles";
import { submitToOnboardingQueue } from "@/lib/onboarding-queue";
import { hasZohoConnection } from "@/lib/zoho";

export async function submitSale(formData: FormData) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user || !canSubmitSales(user.role)) redirect("/login?error=unauthorized");
  if (user.role !== "admin" && !(await hasZohoConnection(user.email))) redirect("/dashboard?zohoRequired=1");
  let record;
  try {
    record = await submitToOnboardingQueue(Object.fromEntries(formData.entries()), user.email);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to create ticket.";
    redirect(`/sales?error=${encodeURIComponent(message)}`);
  }
  redirect(`/onboarding-queue?submitted=${record.id}`);
}
