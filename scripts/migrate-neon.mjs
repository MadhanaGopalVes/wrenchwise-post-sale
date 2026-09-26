import { readFile } from "node:fs/promises";
import { neon } from "@neondatabase/serverless";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required. Copy it from Neon before running this migration.");

const sql = neon(url);
const root = process.cwd();

await sql`CREATE TABLE IF NOT EXISTS app_config (
  key TEXT PRIMARY KEY CHECK (key = 'session_secret'),
  value TEXT NOT NULL
)`;
await sql`CREATE TABLE IF NOT EXISTS users (
  email TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'sales_manager', 'sales_associate', 'ops_manager', 'ops_associate', 'sales', 'operations', 'management')),
  manager_email TEXT REFERENCES users(email),
  salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`;
await sql`CREATE UNIQUE INDEX IF NOT EXISTS one_sales_manager ON users(role) WHERE role = 'sales_manager'`;
await sql`CREATE UNIQUE INDEX IF NOT EXISTS one_ops_manager ON users(role) WHERE role = 'ops_manager'`;
await sql`CREATE TABLE IF NOT EXISTS tickets (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  sales_owner_email TEXT NOT NULL REFERENCES users(email),
  ops_owner_email TEXT REFERENCES users(email),
  payment_id TEXT,
  payload JSONB NOT NULL
)`;
await sql`CREATE UNIQUE INDEX IF NOT EXISTS unique_ticket_payment_id ON tickets(payment_id) WHERE payment_id IS NOT NULL AND payment_id <> ''`;
await sql`CREATE INDEX IF NOT EXISTS ticket_search_index ON tickets(email, phone, student_id)`;
await sql`CREATE TABLE IF NOT EXISTS zoho_connection (
  id BOOLEAN PRIMARY KEY CHECK (id),
  refresh_token TEXT NOT NULL,
  account_id TEXT NOT NULL,
  connected_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`;

let users = [];
let sessionSecret = "";
try {
  const auth = JSON.parse(await readFile(`${root}/.data/auth.json`, "utf8"));
  users = auth.users ?? [auth];
  sessionSecret = auth.sessionSecret;
} catch {}

for (const user of users) {
  await sql`INSERT INTO users (email, full_name, role, manager_email, salt, password_hash)
    VALUES (${user.email}, ${user.fullName}, ${user.role}, null, ${user.salt}, ${user.passwordHash})
    ON CONFLICT (email) DO NOTHING`;
}
for (const user of users) {
  if (user.managerEmail) await sql`UPDATE users SET manager_email = ${user.managerEmail} WHERE email = ${user.email} AND manager_email IS NULL`;
}
if (sessionSecret) {
  await sql`INSERT INTO app_config (key, value) VALUES ('session_secret', ${sessionSecret}) ON CONFLICT (key) DO NOTHING`;
}

let tickets = [];
try { tickets = JSON.parse(await readFile(`${root}/.data/tickets.json`, "utf8")); } catch {}
for (const ticket of tickets) {
  const studentId = ticket.studentId ?? `LEGACY-${ticket.id}`;
  const salesOwnerEmail = ticket.salesOwnerEmail ?? ticket.createdBy;
  await sql`INSERT INTO tickets (id, student_id, status, created_at, email, phone, sales_owner_email, ops_owner_email, payment_id, payload)
    VALUES (${ticket.id}, ${studentId}, ${ticket.status ?? 'submitted'}, ${ticket.createdAt}, ${ticket.email}, ${ticket.phone}, ${salesOwnerEmail}, ${ticket.opsOwnerEmail || null}, ${ticket.paymentId || null}, ${JSON.stringify(ticket)}::jsonb)
    ON CONFLICT (id) DO NOTHING`;
}

console.log(`Neon migration complete: ${users.length} users and ${tickets.length} tickets copied.`);
