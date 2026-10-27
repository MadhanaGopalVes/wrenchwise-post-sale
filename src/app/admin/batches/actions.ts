"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { readSession } from "@/lib/auth";
import { canManageBatches } from "@/lib/roles";
import { hasZohoConnection } from "@/lib/zoho";
import { archiveBatch, createBatch, updateBatch, type BatchInput } from "@/lib/batches";
import { listSyncedTrainerCentralCourses, syncTrainerCentralCourses } from "@/lib/trainercentral";

async function requireBatchManager() {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user || !canManageBatches(user.role)) redirect("/dashboard");
  if (user.role !== "admin" && !(await hasZohoConnection(user.email))) redirect("/dashboard?zohoRequired=1");
}

export async function addBatch(formData: FormData) {
  await requireBatchManager();
  try {
    await createBatch(await batchInput(formData));
  } catch (error) {
    redirect(`/admin/batches?error=${encodeURIComponent(error instanceof Error ? error.message : "Unable to create batch.")}`);
  }
  redirect("/admin/batches?success=created");
}

async function batchInput(formData: FormData): Promise<BatchInput> {
  const trainerCentralCourseId = String(formData.get("trainerCentralCourseId") ?? "");
  const course = (await listSyncedTrainerCentralCourses()).find((item) => item.courseId === trainerCentralCourseId);
  if (!course) throw new Error("Select a published TrainerCentral course from the synchronized list.");
  if (!course.trainerName) throw new Error("Assign the trainer in TrainerCentral, then synchronize courses again.");
  return {
    programKey: String(formData.get("programKey") ?? ""),
    name: String(formData.get("name") ?? ""),
    mode: String(formData.get("mode") ?? ""),
    deliveryType: String(formData.get("deliveryType") ?? ""),
    schedule: String(formData.get("schedule") ?? ""),
    startDate: String(formData.get("startDate") ?? ""),
    endDate: String(formData.get("endDate") ?? ""),
    trainer: course.trainerName,
    college: String(formData.get("college") ?? ""),
    trainerCentralCourseId,
  };
}

export async function updateBatchAction(formData: FormData) {
  await requireBatchManager();
  try { await updateBatch(String(formData.get("id") ?? ""), await batchInput(formData)); }
  catch (error) { redirect(`/admin/batches?error=${encodeURIComponent(error instanceof Error ? error.message : "Unable to update batch.")}`); }
  redirect("/admin/batches?success=updated");
}

export async function syncTrainerCentralCourseCatalog() {
  await requireBatchManager();
  let count: number;
  try {
    count = await syncTrainerCentralCourses();
  } catch (error) {
    redirect(`/admin/batches?error=${encodeURIComponent(error instanceof Error ? error.message : "Unable to synchronize TrainerCentral courses.")}`);
  }
  redirect(`/admin/batches?success=courses-synced&count=${count}`);
}

export async function archiveBatchAction(formData: FormData) {
  await requireBatchManager();
  try { await archiveBatch(String(formData.get("id") ?? "")); }
  catch (error) { redirect(`/admin/batches?error=${encodeURIComponent(error instanceof Error ? error.message : "Unable to archive batch.")}`); }
  redirect("/admin/batches?success=archived");
}
