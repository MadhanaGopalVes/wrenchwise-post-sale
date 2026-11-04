import { createHash } from "node:crypto";

import { database } from "./database.ts";

const windowMs = 15 * 60 * 1000;
const maxFailures = 8;
const localFailures = new Map<string, number[]>();

export class LoginRateLimitError extends Error {
  constructor() { super("Too many sign-in attempts. Try again in 15 minutes."); }
}

function key(scope: "email" | "ip", value: string) {
  return createHash("sha256").update(`${scope}:${value.trim().toLowerCase()}`).digest("hex");
}

export function loginRateLimitKeys(email: string, ipAddress: string) {
  return [key("email", email), key("ip", ipAddress || "unknown")];
}

function recent(values: number[], now: number) {
  return values.filter((attemptedAt) => attemptedAt > now - windowMs);
}

export async function assertLoginAllowed(keys: string[], now = Date.now()) {
  const sql = database();
  if (sql) {
    const since = new Date(now - windowMs).toISOString();
    for (const keyHash of keys) {
      const [row] = await sql`SELECT COUNT(*)::int AS failures FROM login_rate_limit_events WHERE key_hash = ${keyHash} AND attempted_at > ${since}`;
      if (Number(row?.failures ?? 0) >= maxFailures) throw new LoginRateLimitError();
    }
    return;
  }
  for (const keyHash of keys) {
    const attempts = recent(localFailures.get(keyHash) ?? [], now);
    localFailures.set(keyHash, attempts);
    if (attempts.length >= maxFailures) throw new LoginRateLimitError();
  }
}

export async function recordLoginFailure(keys: string[], now = Date.now()) {
  const sql = database();
  if (sql) {
    const attemptedAt = new Date(now).toISOString();
    for (const keyHash of keys) await sql`INSERT INTO login_rate_limit_events (key_hash, attempted_at) VALUES (${keyHash}, ${attemptedAt})`;
    return;
  }
  for (const keyHash of keys) localFailures.set(keyHash, [...recent(localFailures.get(keyHash) ?? [], now), now]);
}

/** A successful sign-in clears old failures so an attacker cannot leave a user locked out. */
export async function clearLoginFailures(keys: string[]) {
  const sql = database();
  if (sql) {
    for (const keyHash of keys) await sql`DELETE FROM login_rate_limit_events WHERE key_hash = ${keyHash}`;
    return;
  }
  for (const keyHash of keys) localFailures.delete(keyHash);
}

export function resetLocalLoginRateLimitsForTest() {
  localFailures.clear();
}
