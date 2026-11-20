import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";

import { database } from "./database.ts";
import { getProgram } from "./programs.ts";

const batchesFile = `${process.cwd()}/.data/batches.json`;

export type Batch = {
  id: string;
  programKey: string;
  name: string;
  mode: "online" | "offline";
  deliveryType: "live" | "pre_recorded";
  schedule: "morning" | "evening";
  startDate: string;
  endDate: string;
  trainer: string;
  college: string;
  trainerCentralCourseId: string;
  trainerCentralCourseIds?: string[];
  active: boolean;
  createdAt: string;
};

export type BatchInput = {
  programKey: string;
  name: string;
  mode: string;
  deliveryType: string;
  schedule: string;
  startDate: string;
  endDate: string;
  trainer: string;
  college: string;
  trainerCentralCourseId: string;
  trainerCentralCourseIds?: string[];
};

/** Returns the full mapping while retaining the original primary course for older records. */
export function batchTrainerCentralCourseIds(batch: Pick<Batch, "trainerCentralCourseId" | "trainerCentralCourseIds">) {
  return [...new Set([batch.trainerCentralCourseId, ...(batch.trainerCentralCourseIds ?? [])].map((courseId) => courseId.trim()).filter(Boolean))];
}

function normaliseBatch(batch: Batch): Batch {
  return {
    ...batch,
    startDate: batch.startDate ?? "",
    endDate: batch.endDate ?? "",
    trainer: batch.trainer ?? "",
    college: batch.college ?? "",
    trainerCentralCourseId: batch.trainerCentralCourseId ?? "",
    trainerCentralCourseIds: batchTrainerCentralCourseIds(batch),
    deliveryType: batch.deliveryType ?? "live",
  };
}

async function readBatches(): Promise<Batch[]> {
  const sql = database();
  if (sql) {
    const rows = await sql`SELECT id, program_key, name, mode, delivery_type, schedule, start_date, end_date, trainer, college, trainercentral_course_id, trainercentral_course_ids, active, created_at FROM batches ORDER BY created_at DESC`;
    return rows.map((row) => normaliseBatch({ id: String(row.id), programKey: String(row.program_key), name: String(row.name), mode: row.mode as Batch["mode"], deliveryType: (row.delivery_type ?? "live") as Batch["deliveryType"], schedule: row.schedule as Batch["schedule"], startDate: String(row.start_date ?? ""), endDate: String(row.end_date ?? ""), trainer: String(row.trainer ?? ""), college: String(row.college ?? ""), trainerCentralCourseId: String(row.trainercentral_course_id ?? ""), trainerCentralCourseIds: Array.isArray(row.trainercentral_course_ids) ? row.trainercentral_course_ids.map(String) : [], active: Boolean(row.active), createdAt: String(row.created_at) }));
  }
  try { return (JSON.parse(await readFile(batchesFile, "utf8")) as Batch[]).map(normaliseBatch); }
  catch { return []; }
}

export async function listBatches(programKey?: string, includeArchived = false) {
  const batches = await readBatches();
  return batches.filter((batch) => (includeArchived || batch.active) && (!programKey || batch.programKey === programKey));
}

export function parseBatch(input: BatchInput) {
  const programKey = input.programKey.trim();
  const name = input.name.trim();
  const startDate = input.startDate.trim();
  const endDate = input.endDate.trim();
  const trainer = input.trainer.trim();
  const college = input.college.trim();
  const trainerCentralCourseIds = [...new Set([input.trainerCentralCourseId, ...(input.trainerCentralCourseIds ?? [])].map((courseId) => courseId.trim()).filter(Boolean))];
  const trainerCentralCourseId = trainerCentralCourseIds[0] ?? "";
  if (!getProgram(programKey)) throw new Error("Select a valid program.");
  if (!name || name.length > 100) throw new Error("Enter a batch name of 100 characters or fewer.");
  if (input.mode !== "online" && input.mode !== "offline") throw new Error("Select Online or Offline.");
  if (input.deliveryType !== "live" && input.deliveryType !== "pre_recorded") throw new Error("Select Live or Pre-recorded.");
  if (input.schedule !== "morning" && input.schedule !== "evening") throw new Error("Select Morning or Evening.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || endDate < startDate) throw new Error("Select valid start and end dates.");
  if (!trainer || trainer.length > 120) throw new Error("Enter a trainer of 120 characters or fewer.");
  if (!college || college.length > 160) throw new Error("Enter a college of 160 characters or fewer.");
  if (!trainerCentralCourseIds.length || trainerCentralCourseIds.some((courseId) => courseId.length > 120 || !/^[A-Za-z0-9_-]+$/.test(courseId))) throw new Error("Select valid TrainerCentral courses.");
  return { programKey, name, mode: input.mode, deliveryType: input.deliveryType, schedule: input.schedule, startDate, endDate, trainer, college, trainerCentralCourseId, trainerCentralCourseIds } as const;
}

export async function createBatch(input: BatchInput) {
  const parsed = parseBatch(input);
  const batches = await readBatches();
  if (batches.some((batch) => batch.programKey === parsed.programKey && batch.name.toLowerCase() === parsed.name.toLowerCase())) throw new Error("That batch name already exists for this program.");
  const batch: Batch = { id: `BAT-${randomBytes(4).toString("hex").toUpperCase()}`, ...parsed, active: true, createdAt: new Date().toISOString() };
  const sql = database();
  if (sql) await sql`INSERT INTO batches (id, program_key, name, mode, delivery_type, schedule, start_date, end_date, trainer, college, trainercentral_course_id, trainercentral_course_ids, created_at) VALUES (${batch.id}, ${batch.programKey}, ${batch.name}, ${batch.mode}, ${batch.deliveryType}, ${batch.schedule}, ${batch.startDate}, ${batch.endDate}, ${batch.trainer}, ${batch.college}, ${batch.trainerCentralCourseId}, ${JSON.stringify(batch.trainerCentralCourseIds)}::jsonb, ${batch.createdAt})`;
  else { await mkdir(`${process.cwd()}/.data`, { recursive: true }); await writeFile(batchesFile, JSON.stringify([batch, ...batches], null, 2), { mode: 0o600 }); }
  return batch;
}

export async function updateBatch(id: string, input: BatchInput) {
  const parsed = parseBatch(input);
  const batches = await readBatches();
  const batch = batches.find((item) => item.id === id);
  if (!batch) throw new Error("Batch not found.");
  if (batches.some((item) => item.id !== id && item.programKey === parsed.programKey && item.name.toLowerCase() === parsed.name.toLowerCase())) throw new Error("That batch name already exists for this program.");
  const updated = { ...batch, ...parsed };
  const sql = database();
  if (sql) {
    await sql`UPDATE batches SET program_key = ${updated.programKey}, name = ${updated.name}, mode = ${updated.mode}, delivery_type = ${updated.deliveryType}, schedule = ${updated.schedule}, start_date = ${updated.startDate}, end_date = ${updated.endDate}, trainer = ${updated.trainer}, college = ${updated.college}, trainercentral_course_id = ${updated.trainerCentralCourseId}, trainercentral_course_ids = ${JSON.stringify(updated.trainerCentralCourseIds)}::jsonb WHERE id = ${id}`;
    return updated;
  }
  await writeFile(batchesFile, JSON.stringify(batches.map((item) => item.id === id ? updated : item), null, 2), { mode: 0o600 });
  return updated;
}

export async function archiveBatch(id: string) {
  const batch = (await readBatches()).find((item) => item.id === id);
  if (!batch) throw new Error("Batch not found.");
  const sql = database();
  if (sql) { await sql`UPDATE batches SET active = false WHERE id = ${id}`; return; }
  await writeFile(batchesFile, JSON.stringify((await readBatches()).map((item) => item.id === id ? { ...item, active: false } : item), null, 2), { mode: 0o600 });
}
