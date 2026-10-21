import { timingSafeEqual } from "node:crypto";

import { syncSharedOperationsInbox } from "@/lib/tickets";

function hasValidSecret(request: Request) {
  const expected = process.env.ZOHO_SHARED_INBOX_WEBHOOK_SECRET;
  const provided = new URL(request.url).searchParams.get("token") ?? request.headers.get("x-zoho-webhook-secret");
  if (!expected || !provided) return false;
  const expectedBytes = Buffer.from(expected);
  const providedBytes = Buffer.from(provided);
  return expectedBytes.length === providedBytes.length && timingSafeEqual(expectedBytes, providedBytes);
}

/** Zoho Mail outgoing webhook: triggers an idempotent reconciliation of the shared Operations inbox. */
export async function POST(request: Request) {
  if (!hasValidSecret(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return Response.json(await syncSharedOperationsInbox());
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Unable to sync shared inbox." }, { status: 500 });
  }
}
