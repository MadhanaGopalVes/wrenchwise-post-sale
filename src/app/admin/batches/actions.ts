"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { readSession } from "@/lib/auth";
import { canManageBatches } from "@/lib/roles";
import { hasZohoConnection } from "@/lib/zoho";
import { archiveBatch, batchTrainerCentralCourseIds, createBatch, updateBatch, type BatchInput } from "@/lib/batches";
import { listSyncedTrainerCentralCourses, syncTrainerCentralCourses } from "@/lib/trainercentral";
import { listTickets, reconcileTicketTrainerCentralMapping, saveTicket } from "@/lib/tickets";

async function requireBatchManager() {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user || !canManageBatches(user.role)) redirect("/dashboard");
  if (user.role !== "admin" && !(await hasZohoConnection(user.email))) redirect("/dashboard?zohoRequired=1");
  return user;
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
  const trainerCentralCourseIds = [...new Set(formData.getAll("trainerCentralCourseIds").map(String).map((value) => value.trim()).filter(Boolean))];
  const courses = (await listSyncedTrainerCentralCourses()).filter((item) => trainerCentralCourseIds.includes(item.courseId));
  if (!courses.length || courses.length !== trainerCentralCourseIds.length) throw new Error("Select published TrainerCentral courses from the synchronized list.");
  if (courses.some((course) => !course.trainerName)) throw new Error("Assign the trainer in TrainerCentral, then synchronize courses again.");
  return {
    programKey: String(formData.get("programKey") ?? ""),
    name: String(formData.get("name") ?? ""),
    mode: String(formData.get("mode") ?? ""),
    deliveryType: String(formData.get("deliveryType") ?? ""),
    schedule: String(formData.get("schedule") ?? ""),
    startDate: String(formData.get("startDate") ?? ""),
    endDate: String(formData.get("endDate") ?? ""),
    trainer: [...new Set(courses.map((course) => course.trainerName))].join(", "),
    college: String(formData.get("college") ?? ""),
    trainerCentralCourseId: trainerCentralCourseIds[0],
    trainerCentralCourseIds,
  };
}

export async function updateBatchAction(formData: FormData) {
  const user = await requireBatchManager();
  try {
    const batch = await updateBatch(String(formData.get("id") ?? ""), await batchInput(formData));
    for (const ticket of await listTickets()) {
      if (ticket.onboarding.batchId !== batch.id) continue;
      if (reconcileTicketTrainerCentralMapping(ticket, batch.id, batchTrainerCentralCourseIds(batch), user.email)) await saveTicket(ticket);
    }
  }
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
