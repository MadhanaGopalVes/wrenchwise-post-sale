import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";

import { database } from "./database.ts";

const localFile = `${process.cwd()}/.data/former-staff.json`;

export type FormerStaffMember = { id: string; fullName: string; email: string; role: "sales"; departedAt?: string; createdAt: string };

function normalizeEmail(value: string) { return value.trim().toLowerCase(); }

async function readLocal() {
  try { return JSON.parse(await readFile(localFile, "utf8")) as FormerStaffMember[]; }
  catch { return [] as FormerStaffMember[]; }
}

export async function listFormerStaff() {
  const sql = database();
  if (!sql) return readLocal();
  try {
    const rows = await sql`SELECT id, full_name, email, departed_at, created_at FROM former_staff ORDER BY full_name`;
    return rows.map((row) => ({ id: String(row.id), fullName: String(row.full_name), email: String(row.email), role: "sales" as const, departedAt: row.departed_at ? String(row.departed_at) : undefined, createdAt: String(row.created_at) }));
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && String(error.code) === "42P01") return [];
    throw error;
  }
}

export async function addFormerSalesStaff(input: { fullName: string; email: string; departedAt?: string }) {
  const fullName = input.fullName.trim();
  const email = normalizeEmail(input.email);
  if (!fullName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter the former Sales team member's name and historic email address.");
  const departedAt = input.departedAt?.trim() || undefined;
  const record: FormerStaffMember = { id: `FORMER-${randomBytes(5).toString("hex").toUpperCase()}`, fullName, email, role: "sales", departedAt, createdAt: new Date().toISOString() };
  const sql = database();
  if (sql) {
    try {
      await sql`INSERT INTO former_staff (id, full_name, email, role, departed_at) VALUES (${record.id}, ${record.fullName}, ${record.email}, 'sales', ${record.departedAt || null}) ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name, departed_at = EXCLUDED.departed_at`;
      return record;
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && String(error.code) === "42P01") throw new Error("The former-staff migration is required. Run npm run migrate:neon first.");
      throw error;
    }
  }
  const records = await readLocal();
  const existing = records.find((item) => item.email === email);
  if (existing) { existing.fullName = fullName; existing.departedAt = departedAt; await mkdir(`${process.cwd()}/.data`, { recursive: true }); await writeFile(localFile, JSON.stringify(records, null, 2), { mode: 0o600 }); return existing; }
  records.push(record);
  await mkdir(`${process.cwd()}/.data`, { recursive: true });
  await writeFile(localFile, JSON.stringify(records, null, 2), { mode: 0o600 });
  return record;
}
