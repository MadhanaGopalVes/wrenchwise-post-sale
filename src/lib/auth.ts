import { createHash, createHmac, randomBytes, scrypt as nodeScrypt, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { promisify } from "node:util";

import { database } from "./database.ts";

const scrypt = promisify(nodeScrypt);
const authFile = `${process.cwd()}/.data/auth.json`;
const cookieName = "ww_session";
export const sessionMaxAgeSeconds = 24 * 60 * 60;
export const minimumPasswordLength = 12;

export type LocalUser = { email: string; fullName: string; role: "admin" | "sales_manager" | "sales_associate" | "ops_manager" | "ops_associate" | "sales" | "operations" | "management"; managerEmail?: string; zohoConnectedAt?: string; active: boolean };
type StoredUser = LocalUser & { salt?: string; passwordHash?: string; inviteTokenHash?: string; inviteExpiresAt?: string };
type StoredAuth = { users: StoredUser[]; sessionSecret: string };

export { cookieName };

/** Only provisioned WrenchWise company accounts may hold portal access. */
export const companyEmailPattern = "^[^@\\s]+@wrench-wise\\.com$";

export function isWrenchWiseEmail(value: string) {
  return new RegExp(companyEmailPattern, "i").test(value.trim());
}

async function readAuth(): Promise<StoredAuth | null> {
  const sql = database();
  if (sql) {
    const [config] = await sql`SELECT value FROM app_config WHERE key = 'session_secret'`;
    if (!config) return null;
    const rows = await sql`SELECT email, full_name, role, manager_email, salt, password_hash, invite_token_hash, invite_expires_at, zoho_connected_at, active FROM users ORDER BY email`;
    return {
      sessionSecret: String(config.value),
      users: rows.map((row) => ({ email: String(row.email), fullName: String(row.full_name), role: row.role as LocalUser["role"], managerEmail: row.manager_email ? String(row.manager_email) : undefined, zohoConnectedAt: row.zoho_connected_at ? String(row.zoho_connected_at) : undefined, active: row.active !== false, salt: row.salt ? String(row.salt) : undefined, passwordHash: row.password_hash ? String(row.password_hash) : undefined, inviteTokenHash: row.invite_token_hash ? String(row.invite_token_hash) : undefined, inviteExpiresAt: row.invite_expires_at ? String(row.invite_expires_at) : undefined })),
    };
  }
  try {
    const raw = JSON.parse(await readFile(authFile, "utf8")) as StoredAuth | (StoredUser & { sessionSecret: string });
    if ("users" in raw) return raw;
    return { users: [{ email: raw.email, fullName: raw.fullName, role: raw.role, active: true, salt: raw.salt, passwordHash: raw.passwordHash }], sessionSecret: raw.sessionSecret };
  } catch { return null; }
}

export async function isConfigured() { return Boolean(await readAuth()); }

export async function setupUser(email: string, password: string) {
  if (await readAuth()) throw new Error("Admin setup is already complete.");
  if (!isWrenchWiseEmail(email) || password.length < minimumPasswordLength) throw new Error(`Use a WrenchWise company email and a password of at least ${minimumPasswordLength} characters.`);
  const salt = randomBytes(16);
  const passwordHash = (await scrypt(password, salt, 64)) as Buffer;
  const auth: StoredAuth = {
    users: [{ email: email.toLowerCase(), fullName: "Operations", role: "admin", active: true, salt: salt.toString("hex"), passwordHash: passwordHash.toString("hex") }],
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
  if (!isWrenchWiseEmail(email)) return null;
  const auth = await readAuth();
  const user = auth?.users.find((candidate) => candidate.email === email.toLowerCase());
  if (!auth || !user || user.active === false || !user.salt || !user.passwordHash) return null;
  const candidate = (await scrypt(password, Buffer.from(user.salt, "hex"), 64)) as Buffer;
  const expected = Buffer.from(user.passwordHash, "hex");
  return candidate.length === expected.length && timingSafeEqual(candidate, expected) ? { user, sessionSecret: auth.sessionSecret } : null;
}

export function createSession(auth: { email: string; sessionSecret: string }) {
  const expires = Math.floor(Date.now() / 1000) + sessionMaxAgeSeconds;
  const payload = `${auth.email}|${expires}`;
  return `${payload}|${createHmac("sha256", auth.sessionSecret).update(payload).digest("hex")}`;
}

type PasswordSetupSession = { email: string; tokenHash: string };

function signPasswordSetup(payload: string, sessionSecret: string) {
  return createHmac("sha256", sessionSecret).update(payload).digest("hex");
}

/** Exchanges an emailed invite secret for a brief HttpOnly browser session. */
export async function createPasswordSetupSession(emailInput: string, token: string) {
  const email = emailInput.trim().toLowerCase();
  const auth = await readAuth();
  const user = auth?.users.find((candidate) => candidate.email === email);
  const tokenHash = createHash("sha256").update(token).digest("hex");
  if (!auth || !user || user.active === false || !user.inviteTokenHash || user.inviteTokenHash !== tokenHash || !user.inviteExpiresAt || new Date(user.inviteExpiresAt) < new Date()) throw new Error("This invitation is invalid or expired.");
  const expires = Math.floor(Date.now() / 1000) + 10 * 60;
  // The raw invitation secret is accepted only on the one-time redirect. The
  // short-lived HttpOnly cookie contains its digest, never the URL secret.
  const payload = `${email}|${tokenHash}|${expires}`;
  return Buffer.from(`${payload}|${signPasswordSetup(payload, auth.sessionSecret)}`).toString("base64url");
}

export async function readPasswordSetupSession(value: string | undefined): Promise<PasswordSetupSession | null> {
  if (!value) return null;
  let decoded: string;
  try { decoded = Buffer.from(value, "base64url").toString("utf8"); } catch { return null; }
  const [email, tokenHash, expiresText, signature] = decoded.split("|");
  const expires = Number(expiresText);
  const auth = await readAuth();
  if (!auth || !email || !tokenHash || !signature || !Number.isFinite(expires) || expires < Date.now() / 1000) return null;
  const payload = `${email}|${tokenHash}|${expires}`;
  const expected = signPasswordSetup(payload, auth.sessionSecret);
  if (signature.length !== expected.length || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  const user = auth.users.find((candidate) => candidate.email === email);
  if (!user?.inviteTokenHash || user.inviteTokenHash !== tokenHash || !user.inviteExpiresAt || new Date(user.inviteExpiresAt) < new Date()) return null;
  return { email, tokenHash };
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
  if (!user || user.active === false || !isWrenchWiseEmail(user.email)) return null;
  return { email: user.email, fullName: user.fullName, role: user.role, managerEmail: user.managerEmail, zohoConnectedAt: user.zohoConnectedAt, active: true };
}

export async function listUsers(options?: { includeInactive?: boolean }) {
  return (await readAuth())?.users.filter((user) => options?.includeInactive || user.active !== false).map(({ salt: _salt, passwordHash: _passwordHash, inviteTokenHash: _inviteTokenHash, inviteExpiresAt: _inviteExpiresAt, ...user }) => ({ ...user, active: user.active !== false, needsPasswordSetup: !_salt || !_passwordHash })) ?? [];
}

export async function createUser(input: { email: string; fullName: string; role: LocalUser["role"]; managerEmail?: string }) {
  const auth = await readAuth();
  if (!auth) throw new Error("Complete admin setup first.");
  const email = input.email.trim().toLowerCase();
  const fullName = input.fullName.trim();
  if (!isWrenchWiseEmail(email) || !fullName) throw new Error("Team access is limited to an active @wrench-wise.com company email and a full name.");
  const existingUser = auth.users.find((user) => user.email === email);
  if (existingUser && existingUser.active !== false) throw new Error("That email already has access.");
  if ((input.role === "sales_manager" || input.role === "ops_manager") && auth.users.some((user) => user.active !== false && user.role === input.role)) throw new Error("Only one team manager can be created for this team.");
  const managerEmail = input.managerEmail?.trim().toLowerCase();
  if (input.role === "sales_associate" && (!managerEmail || !auth.users.some((user) => user.active !== false && user.email === managerEmail && user.role === "sales_manager"))) throw new Error("Select the Sales Manager for this associate.");
  if (input.role === "ops_associate" && (!managerEmail || !auth.users.some((user) => user.active !== false && user.email === managerEmail && user.role === "ops_manager"))) throw new Error("Select the Operations Manager for this associate.");
  const inviteToken = randomBytes(32).toString("hex");
  const inviteTokenHash = createHash("sha256").update(inviteToken).digest("hex");
  const inviteExpiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
  const sql = database();
  if (sql) {
    if (existingUser) {
      await sql`UPDATE users SET full_name = ${fullName}, role = ${input.role}, manager_email = ${managerEmail || null}, salt = NULL, password_hash = NULL, invite_token_hash = ${inviteTokenHash}, invite_expires_at = ${inviteExpiresAt}, active = true, zoho_connected_at = NULL WHERE email = ${email}`;
      return { inviteToken, restored: true };
    }
    await sql`INSERT INTO users (email, full_name, role, manager_email, salt, password_hash, invite_token_hash, invite_expires_at) VALUES (${email}, ${fullName}, ${input.role}, ${managerEmail || null}, NULL, NULL, ${inviteTokenHash}, ${inviteExpiresAt})`;
    return { inviteToken, restored: false };
  }
  const localExistingUser = auth.users.find((user) => user.email === email);
  if (localExistingUser) {
    localExistingUser.fullName = fullName;
    localExistingUser.role = input.role;
    localExistingUser.managerEmail = managerEmail || undefined;
    localExistingUser.active = true;
    localExistingUser.salt = undefined;
    localExistingUser.passwordHash = undefined;
    localExistingUser.inviteTokenHash = inviteTokenHash;
    localExistingUser.inviteExpiresAt = inviteExpiresAt;
    await writeFile(authFile, JSON.stringify(auth, null, 2), { mode: 0o600 });
    return { inviteToken, restored: true };
  }
  auth.users.push({ email, fullName, role: input.role, managerEmail, active: true, inviteTokenHash, inviteExpiresAt });
  await writeFile(authFile, JSON.stringify(auth, null, 2), { mode: 0o600 });
  return { inviteToken, restored: false };
}

export async function completeInvitation(email: string, tokenHash: string, password: string) {
  if (password.length < minimumPasswordLength) throw new Error(`Password must be at least ${minimumPasswordLength} characters.`);
  if (!isWrenchWiseEmail(email)) throw new Error("This password setup link is valid only for a WrenchWise company email.");
  const auth = await readAuth();
  if (!auth) throw new Error("Complete administrator setup first.");
  const user = auth.users.find((candidate) => candidate.email === email.trim().toLowerCase());
  if (!user || user.active === false || !user.inviteTokenHash || user.inviteTokenHash !== tokenHash || !user.inviteExpiresAt || new Date(user.inviteExpiresAt) < new Date()) throw new Error("This invitation is invalid or expired.");
  const salt = randomBytes(16);
  const passwordHash = (await scrypt(password, salt, 64)) as Buffer;
  const sql = database();
  if (sql) await sql`UPDATE users SET salt = ${salt.toString("hex")}, password_hash = ${passwordHash.toString("hex")}, invite_token_hash = NULL, invite_expires_at = NULL WHERE email = ${user.email}`;
  else { user.salt = salt.toString("hex"); user.passwordHash = passwordHash.toString("hex"); delete user.inviteTokenHash; delete user.inviteExpiresAt; await writeFile(authFile, JSON.stringify(auth, null, 2), { mode: 0o600 }); }
}

export async function createInvitation(email: string) {
  const auth = await readAuth();
  if (!auth) throw new Error("Complete administrator setup first.");
  if (!isWrenchWiseEmail(email)) throw new Error("Team access is limited to @wrench-wise.com company emails.");
  const user = auth.users.find((candidate) => candidate.email === email.trim().toLowerCase());
  if (!user || user.active === false) throw new Error("That user does not have active access.");
  const inviteToken = randomBytes(32).toString("hex");
  const inviteTokenHash = createHash("sha256").update(inviteToken).digest("hex");
  const inviteExpiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
  const sql = database();
  if (sql) {
    await sql`UPDATE users SET salt = NULL, password_hash = NULL, invite_token_hash = ${inviteTokenHash}, invite_expires_at = ${inviteExpiresAt} WHERE email = ${user.email}`;
  } else {
    user.salt = undefined; user.passwordHash = undefined; user.inviteTokenHash = inviteTokenHash; user.inviteExpiresAt = inviteExpiresAt;
    await writeFile(authFile, JSON.stringify(auth, null, 2), { mode: 0o600 });
  }
  return { inviteToken };
}

export async function markZohoConnected(email: string) {
  const connectedAt = new Date().toISOString();
  const sql = database();
  if (sql) { await sql`UPDATE users SET zoho_connected_at = ${connectedAt} WHERE email = ${email.toLowerCase()} AND active = true`; return; }
  const auth = await readAuth(); const user = auth?.users.find((candidate) => candidate.email === email.toLowerCase());
  if (!auth || !user || user.active === false) return;
  user.zohoConnectedAt = connectedAt;
  await writeFile(authFile, JSON.stringify(auth, null, 2), { mode: 0o600 });
}

export async function updateUserAccess(input: { email: string; fullName: string; role: LocalUser["role"]; managerEmail?: string }) {
  const auth = await readAuth();
  if (!auth) throw new Error("Complete administrator setup first.");
  const email = input.email.trim().toLowerCase();
  if (!isWrenchWiseEmail(email)) throw new Error("Team access is limited to @wrench-wise.com company emails.");
  const user = auth.users.find((candidate) => candidate.email === email && candidate.active !== false);
  if (!user || user.role === "admin" || input.role === "admin") throw new Error("Administrator access cannot be changed here.");
  const fullName = input.fullName.trim();
  if (!fullName) throw new Error("Full name is required.");
  const reports = auth.users.filter((candidate) => candidate.active !== false && candidate.managerEmail === email);
  if (reports.length && input.role !== user.role) throw new Error("Reassign this manager's team before changing the role.");
  if ((input.role === "sales_manager" || input.role === "ops_manager") && auth.users.some((candidate) => candidate.active !== false && candidate.email !== email && candidate.role === input.role)) throw new Error("Only one active manager can be created for this team.");
  const managerEmail = input.managerEmail?.trim().toLowerCase();
  if (input.role === "sales_associate" && (!managerEmail || !auth.users.some((candidate) => candidate.active !== false && candidate.email === managerEmail && candidate.role === "sales_manager"))) throw new Error("Select the active Sales Manager for this associate.");
  if (input.role === "ops_associate" && (!managerEmail || !auth.users.some((candidate) => candidate.active !== false && candidate.email === managerEmail && candidate.role === "ops_manager"))) throw new Error("Select the active Operations Manager for this associate.");
  const nextManager = input.role === "sales_associate" || input.role === "ops_associate" ? managerEmail : undefined;
  const sql = database();
  if (sql) await sql`UPDATE users SET full_name = ${fullName}, role = ${input.role}, manager_email = ${nextManager || null} WHERE email = ${email} AND active = true`;
  else { user.fullName = fullName; user.role = input.role; user.managerEmail = nextManager; await writeFile(authFile, JSON.stringify(auth, null, 2), { mode: 0o600 }); }
}

export async function deactivateUserAccess(emailInput: string) {
  const auth = await readAuth();
  if (!auth) throw new Error("Complete administrator setup first.");
  const email = emailInput.trim().toLowerCase();
  const user = auth.users.find((candidate) => candidate.email === email && candidate.active !== false);
  if (!user || user.role === "admin") throw new Error("Administrator access cannot be removed.");
  if (auth.users.some((candidate) => candidate.active !== false && candidate.managerEmail === email)) throw new Error("Reassign this manager's team before removing access.");
  const sql = database();
  if (sql) await sql`UPDATE users SET active = false, manager_email = NULL, invite_token_hash = NULL, invite_expires_at = NULL WHERE email = ${email}`;
  else { user.active = false; user.managerEmail = undefined; user.inviteTokenHash = undefined; user.inviteExpiresAt = undefined; await writeFile(authFile, JSON.stringify(auth, null, 2), { mode: 0o600 }); }
}
