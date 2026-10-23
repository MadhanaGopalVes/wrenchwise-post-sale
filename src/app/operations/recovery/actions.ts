"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { readSession } from "@/lib/auth";
import { retryRecoveryJob } from "@/lib/operations-core";

export async function retryIntegrationJob(formData: FormData) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  if (!["admin", "ops_manager", "operations"].includes(user.role)) redirect("/dashboard");
  try { await retryRecoveryJob(String(formData.get("jobId") ?? "")); }
  catch (error) { redirect(`/operations/recovery?error=${encodeURIComponent(error instanceof Error ? error.message : "Unable to retry the integration job.")}`); }
  redirect("/operations/recovery?retried=1");
}
