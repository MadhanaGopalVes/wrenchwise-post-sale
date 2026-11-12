import { createHash } from "node:crypto";

import { database } from "./database.ts";

export type RequestRateLimit = { limit: number; windowMs: number };

export const routeRateLimits = {
  historicUpload: { limit: 6, windowMs: 10 * 60 * 1000 },
  historicReview: { limit: 60, windowMs: 10 * 60 * 1000 },
  narration: { limit: 30, windowMs: 60 * 1000 },
  replySync: { limit: 12, windowMs: 60 * 1000 },
  signedWebhook: { limit: 120, windowMs: 60 * 1000 },
  outboundEmail: { limit: 10, windowMs: 10 * 60 * 1000 },
  recipientSearch: { limit: 60, windowMs: 60 * 1000 },
  trainerCentral: { limit: 10, windowMs: 10 * 60 * 1000 },
} satisfies Record<string, RequestRateLimit>;

const localEvents = new Map<string, number[]>();

function recent(values: number[], now: number, windowMs: number) {
  return values.filter((requestedAt) => requestedAt > now - windowMs);
}

function key(scope: string, identity: string) {
  return createHash("sha256").update(`${scope}:${identity.trim().toLowerCase() || "unknown"}`).digest("hex");
}

function clientAddress(request: Request) {
  return (request.headers.get("x-vercel-forwarded-for") ?? request.headers.get("x-forwarded-for") ?? "unknown").split(",")[0].trim();
}

export async function takeRequestRateLimit(scope: string, identity: string, policy: RequestRateLimit, now = Date.now()) {
  const keyHash = key(scope, identity);
  const sql = database();
  if (!sql) {
    const values = recent(localEvents.get(keyHash) ?? [], now, policy.windowMs);
    if (values.length >= policy.limit) return false;
    localEvents.set(keyHash, [...values, now]);
    return true;
  }

  const requestedAt = new Date(now).toISOString();
  const since = new Date(now - policy.windowMs).toISOString();
  try {
    // The advisory lock makes the count-and-insert decision atomic per route and caller.
    const [row] = await sql`WITH locked AS (
      SELECT pg_advisory_xact_lock(hashtext(${`${scope}:${keyHash}`}))
    ), admitted AS (
      INSERT INTO request_rate_limit_events (scope, key_hash, requested_at)
      SELECT ${scope}, ${keyHash}, ${requestedAt}
      FROM locked
      WHERE (SELECT COUNT(*) FROM request_rate_limit_events WHERE scope = ${scope} AND key_hash = ${keyHash} AND requested_at > ${since}) < ${policy.limit}
      RETURNING id
    ) SELECT COUNT(*)::int AS admitted FROM admitted`;
    return Number(row?.admitted ?? 0) === 1;
  } catch {
    // shortcut: a missing migration or transient database outage uses a per-instance guard; run the Neon migration for durable shared limits.
    const values = recent(localEvents.get(keyHash) ?? [], now, policy.windowMs);
    if (values.length >= policy.limit) return false;
    localEvents.set(keyHash, [...values, now]);
    return true;
  }
}

export async function rejectRateLimitedRequest(request: Request, scope: string, policy: RequestRateLimit) {
  if (await takeRequestRateLimit(scope, clientAddress(request), policy)) return undefined;
  return Response.json({ error: "Too many requests. Please try again shortly." }, {
    status: 429,
    headers: { "Cache-Control": "no-store", "Retry-After": String(Math.ceil(policy.windowMs / 1000)), "X-RateLimit-Scope": scope },
  });
}

export async function assertActionRateLimit(scope: string, actor: string, policy: RequestRateLimit) {
  if (!(await takeRequestRateLimit(scope, actor, policy))) throw new Error("Too many requests. Please try again shortly.");
}

export function resetLocalRequestRateLimitsForTest() {
  localEvents.clear();
}
