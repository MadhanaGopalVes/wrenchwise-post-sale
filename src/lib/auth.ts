import { createHmac, randomBytes, scrypt as nodeScrypt, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { promisify } from "node:util";

import { database } from "./database.ts";

const scrypt = promisify(nodeScrypt);
const authFile = `${process.cwd()}/.data/auth.json`;
const cookieName = "ww_session";

export type LocalUser = { email: string; fullName: string; role: "admin" | "sales_manager" | "sales_associate" | "ops_manager" | "ops_associate" | "sales" | "operations" | "management"; managerEmail?: string };
type StoredUser = LocalUser & { salt: string; passwordHash: string };
type StoredAuth = { users: StoredUser[]; sessionSecret: string };

export { cookieName };

async function readAuth(): Promise<StoredAuth | null> {
  const sql = database();
  if (sql) {
    const [config] = await sql`SELECT value FROM app_config WHERE key = 'session_secret'`;
    if (!config) return null;
    const rows = await sql`SELECT email, full_name, role, manager_email, salt, password_hash FROM users ORDER BY email`;
    return {
      sessionSecret: String(config.value),
      users: rows.map((row) => ({ email: String(row.email), fullName: String(row.full_name), role: row.role as LocalUser["role"], managerEmail: row.manager_email ? String(row.manager_email) : undefined, salt: String(row.salt), passwordHash: String(row.password_hash) })),
    };
  }
  try {
    const raw = JSON.parse(await readFile(authFile, "utf8")) as StoredAuth | (StoredUser & { sessionSecret: string });
    if ("users" in raw) return raw;
    return { users: [{ email: raw.email, fullName: raw.fullName, role: raw.role, salt: raw.salt, passwordHash: raw.passwordHash }], sessionSecret: raw.sessionSecret };
  } catch { return null; }
}

export async function isConfigured() { return Boolean(await readAuth()); }

export async function setupUser(email: string, password: string) {
  if (await readAuth()) throw new Error("Admin setup is already complete.");
  if (!email || password.length < 8) throw new Error("Use a valid email and a password of at least 8 characters.");
  const salt = randomBytes(16);
  const passwordHash = (await scrypt(password, salt, 64)) as Buffer;
  const auth: StoredAuth = {
    users: [{ email: email.toLowerCase(), fullName: "Operations", role: "admin", salt: salt.toString("hex"), passwordHash: passwordHash.toString("hex") }],
    sessionSecret: randomBytes(32).toString("hex"),
  };
  const sql = database();
  if (sql) {
    await sql`INSERT INTO users (email, full_name, role, salt, password_hash) VALUES (${auth.users[0].email}, ${auth.users[0].fullName}, 'admin', ${auth.users[0].salt}, ${auth.users[0].passwordHash})`;
    await sql`INSERT INTO app_config (key, value) VALUES ('session_secret', ${auth.sessionSecret})`;
    return;
  }
  await mkdir(`${process.cwd()}/.data`, { recursive: true });
  // ponytail: single-file auth store; replace with Postgres when multi-instance deployment begins.
  await writeFile(authFile, JSON.stringify(auth, null, 2), { mode: 0o600 });
}

export async function verifyCredentials(email: string, password: string) {
  const auth = await readAuth();
  const user = auth?.users.find((candidate) => candidate.email === email.toLowerCase());
  if (!auth || !user) return null;
  const candidate = (await scrypt(password, Buffer.from(user.salt, "hex"), 64)) as Buffer;
  const expected = Buffer.from(user.passwordHash, "hex");
  return candidate.length === expected.length && timingSafeEqual(candidate, expected) ? { user, sessionSecret: auth.sessionSecret } : null;
}

export function createSession(auth: { email: string; sessionSecret: string }) {
  const expires = Math.floor(Date.now() / 1000) + 7 * 86400;
  const payload = `${auth.email}|${expires}`;
  return `${payload}|${createHmac("sha256", auth.sessionSecret).update(payload).digest("hex")}`;
}

export async function readSession(value: string | undefined): Promise<LocalUser | null> {
  if (!value) return null;
  const auth = await readAuth();
  const [email, expiresText, signature] = value.split("|");
  const expires = Number(expiresText);
  if (!auth || !email || !signature || !Number.isFinite(expires) || expires < Date.now() / 1000) return null;
  const payload = `${email}|${expires}`;
  const expected = createHmac("sha256", auth.sessionSecret).update(payload).digest("hex");
  if (signature.length !== expected.length || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  const user = auth.users.find((candidate) => candidate.email === email);
  return user ? { email: user.email, fullName: user.fullName, role: user.role, managerEmail: user.managerEmail } : null;
}

export async function listUsers() {
  return (await readAuth())?.users.map(({ salt: _salt, passwordHash: _passwordHash, ...user }) => user) ?? [];
}

export async function createUser(input: { email: string; fullName: string; password: string; role: LocalUser["role"]; managerEmail?: string }) {
  const auth = await readAuth();
  if (!auth) throw new Error("Complete admin setup first.");
  const email = input.email.trim().toLowerCase();
  const fullName = input.fullName.trim();
  if (!email.includes("@") || !fullName || input.password.length < 8) throw new Error("Enter a valid name, email, and password of at least 8 characters.");
  if (auth.users.some((user) => user.email === email)) throw new Error("That email already has access.");
  if ((input.role === "sales_manager" || input.role === "ops_manager") && auth.users.some((user) => user.role === input.role)) throw new Error("Only one team manager can be created for this team.");
  const managerEmail = input.managerEmail?.trim().toLowerCase();
  if (input.role === "sales_associate" && (!managerEmail || !auth.users.some((user) => user.email === managerEmail && user.role === "sales_manager"))) throw new Error("Select the Sales Manager for this associate.");
  if (input.role === "ops_associate" && (!managerEmail || !auth.users.some((user) => user.email === managerEmail && user.role === "ops_manager"))) throw new Error("Select the Operations Manager for this associate.");
  const salt = randomBytes(16);
  const passwordHash = (await scrypt(input.password, salt, 64)) as Buffer;
  const sql = database();
  if (sql) {
    await sql`INSERT INTO users (email, full_name, role, manager_email, salt, password_hash) VALUES (${email}, ${fullName}, ${input.role}, ${managerEmail || null}, ${salt.toString("hex")}, ${passwordHash.toString("hex")})`;
    return;
  }
  auth.users.push({ email, fullName, role: input.role, managerEmail, salt: salt.toString("hex"), passwordHash: passwordHash.toString("hex") });
  await writeFile(authFile, JSON.stringify(auth, null, 2), { mode: 0o600 });
}
