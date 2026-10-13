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
  schedule: "morning" | "evening";
  active: boolean;
  createdAt: string;
};

async function readBatches(): Promise<Batch[]> {
  const sql = database();
  if (sql) {
    const rows = await sql`SELECT id, program_key, name, mode, schedule, active, created_at FROM batches ORDER BY created_at DESC`;
    return rows.map((row) => ({ id: String(row.id), programKey: String(row.program_key), name: String(row.name), mode: row.mode as Batch["mode"], schedule: row.schedule as Batch["schedule"], active: Boolean(row.active), createdAt: String(row.created_at) }));
  }
  try { return JSON.parse(await readFile(batchesFile, "utf8")) as Batch[]; }
  catch { return []; }
}

export async function listBatches(programKey?: string, includeArchived = false) {
  const batches = await readBatches();
  return batches.filter((batch) => (includeArchived || batch.active) && (!programKey || batch.programKey === programKey));
}

export function parseBatch(input: { programKey: string; name: string; mode: string; schedule: string }) {
  const programKey = input.programKey.trim();
  const name = input.name.trim();
  if (!getProgram(programKey)) throw new Error("Select a valid program.");
  if (!name || name.length > 100) throw new Error("Enter a batch name of 100 characters or fewer.");
  if (input.mode !== "online" && input.mode !== "offline") throw new Error("Select Online or Offline.");
  if (input.schedule !== "morning" && input.schedule !== "evening") throw new Error("Select Morning or Evening.");
  return { programKey, name, mode: input.mode, schedule: input.schedule } as const;
}

export async function createBatch(input: { programKey: string; name: string; mode: string; schedule: string }) {
  const parsed = parseBatch(input);
  const batches = await readBatches();
  if (batches.some((batch) => batch.programKey === parsed.programKey && batch.name.toLowerCase() === parsed.name.toLowerCase())) throw new Error("That batch name already exists for this program.");
  const batch: Batch = { id: `BAT-${randomBytes(4).toString("hex").toUpperCase()}`, ...parsed, active: true, createdAt: new Date().toISOString() };
  const sql = database();
  if (sql) await sql`INSERT INTO batches (id, program_key, name, mode, schedule, created_at) VALUES (${batch.id}, ${batch.programKey}, ${batch.name}, ${batch.mode}, ${batch.schedule}, ${batch.createdAt})`;
  else { await mkdir(`${process.cwd()}/.data`, { recursive: true }); await writeFile(batchesFile, JSON.stringify([batch, ...batches], null, 2), { mode: 0o600 }); }
  return batch;
}

export async function archiveBatch(id: string) {
  const batch = (await readBatches()).find((item) => item.id === id);
  if (!batch) throw new Error("Batch not found.");
  const sql = database();
  if (sql) { await sql`UPDATE batches SET active = false WHERE id = ${id}`; return; }
  await writeFile(batchesFile, JSON.stringify((await readBatches()).map((item) => item.id === id ? { ...item, active: false } : item), null, 2), { mode: 0o600 });
}
