"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { readSession } from "@/lib/auth";
import { addFormerSalesStaff } from "@/lib/former-staff";

export async function addFormerSalesMember(formData: FormData) {
  const actor = await readSession((await cookies()).get("ww_session")?.value);
  if (!actor || !["admin", "ops_manager"].includes(actor.role)) redirect("/dashboard");
  try {
    await addFormerSalesStaff({ fullName: String(formData.get("fullName") ?? ""), email: String(formData.get("email") ?? ""), departedAt: String(formData.get("departedAt") ?? "") });
  } catch (error) {
    redirect(`/admin/data-import?ownershipError=${encodeURIComponent(error instanceof Error ? error.message : "Unable to save former staff member.")}`);
  }
  redirect("/admin/data-import?ownershipSaved=1");
}
