"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { readSession } from "@/lib/auth";
import { archiveBatch, createBatch } from "@/lib/batches";

async function requireAdmin() {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user || user.role !== "admin") redirect("/dashboard");
}

export async function addBatch(formData: FormData) {
  await requireAdmin();
  try {
    await createBatch({ programKey: String(formData.get("programKey") ?? ""), name: String(formData.get("name") ?? ""), mode: String(formData.get("mode") ?? ""), schedule: String(formData.get("schedule") ?? "") });
  } catch (error) {
    redirect(`/admin/batches?error=${encodeURIComponent(error instanceof Error ? error.message : "Unable to create batch.")}`);
  }
  redirect("/admin/batches?success=created");
}

export async function archiveBatchAction(formData: FormData) {
  await requireAdmin();
  try { await archiveBatch(String(formData.get("id") ?? "")); }
  catch (error) { redirect(`/admin/batches?error=${encodeURIComponent(error instanceof Error ? error.message : "Unable to archive batch.")}`); }
  redirect("/admin/batches?success=archived");
}
