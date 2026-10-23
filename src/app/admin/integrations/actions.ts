"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { readSession } from "@/lib/auth";
import { updateSlaPolicy, type SlaPolicyKey } from "@/lib/sla-policies";

export async function saveSlaPolicy(formData: FormData) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/dashboard");
  try {
    await updateSlaPolicy({ key: String(formData.get("key") ?? "") as SlaPolicyKey, label: String(formData.get("label") ?? "").trim(), targetMinutes: Number(formData.get("targetMinutes") ?? 0), escalationMinutes: Number(formData.get("escalationMinutes") ?? 0), active: formData.get("active") === "on" });
  } catch (error) {
    redirect(`/admin/integrations?slaError=${encodeURIComponent(error instanceof Error ? error.message : "Unable to save SLA policy.")}`);
  }
  redirect("/admin/integrations?sla=saved");
}
