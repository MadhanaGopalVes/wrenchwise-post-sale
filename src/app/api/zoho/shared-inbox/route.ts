import { after } from "next/server";

import { database } from "@/lib/database";
import { ingestSharedOperationsInboxMessage, syncSharedOperationsInbox } from "@/lib/tickets";
import { verifyWebhookBootstrapSecret, verifyZohoWebhookSignature } from "@/lib/zoho-webhook";

async function hasValidZohoWebhook(request: Request, body: Buffer) {
  const sql = database();
  if (!sql) return false;
  const [saved] = await sql`SELECT hook_secret FROM zoho_shared_inbox_webhook WHERE id = true`;
  const signature = request.headers.get("x-hook-signature");

  // Normal delivery uses Zoho's documented HMAC. Some Zoho configuration checks
  // repeat x-hook-secret instead; it is accepted only when it equals the enrolled
  // secret, never from a URL parameter.
  if (saved?.hook_secret) return verifyZohoWebhookSignature(String(saved.hook_secret), body, signature)
    || verifyWebhookBootstrapSecret(String(saved.hook_secret), request.headers.get("x-hook-secret") ?? "");

  // Zoho reveals x-hook-secret only with its first configuration request. A one-time
  // bootstrap token prevents an arbitrary caller from enrolling a different secret.
  const bootstrapSecret = process.env.ZOHO_SHARED_INBOX_WEBHOOK_SECRET;
  const providedBootstrap = new URL(request.url).searchParams.get("bootstrap");
  const receivedHookSecret = request.headers.get("x-hook-secret");
  if (!bootstrapSecret || !providedBootstrap || !receivedHookSecret || !verifyWebhookBootstrapSecret(bootstrapSecret, providedBootstrap)) return false;

  const claimed = await sql`INSERT INTO zoho_shared_inbox_webhook (id, hook_secret)
    VALUES (true, ${receivedHookSecret}) ON CONFLICT (id) DO NOTHING RETURNING hook_secret`;
  if (claimed.length) return true;

  const [current] = await sql`SELECT hook_secret FROM zoho_shared_inbox_webhook WHERE id = true`;
  return Boolean(current?.hook_secret) && verifyZohoWebhookSignature(String(current.hook_secret), body, signature);
}

function webhookMessage(body: Buffer) {
  try {
    const payload = JSON.parse(body.toString("utf8")) as Record<string, unknown>;
    const messageId = String(payload.messageId ?? "");
    if (!messageId) return null;
    const receivedTime = Number(payload.receivedTime ?? payload.sentDateInGMT ?? Date.now());
    return {
      messageId,
      threadId: payload.threadId ? String(payload.threadId) : undefined,
      folderId: String(payload.folderId ?? "webhook"),
      fromAddress: String(payload.fromAddress ?? ""),
      toAddress: String(payload.toAddress ?? "operations@wrench-wise.com"),
      subject: String(payload.subject ?? ""),
      bodyHtml: String(payload.html ?? payload.content ?? payload.summary ?? ""),
      receivedAt: new Date(Number.isFinite(receivedTime) ? receivedTime : Date.now()).toISOString(),
      hasAttachment: String(payload.hasAttachment ?? "0") !== "0",
    };
  } catch {
    return null;
  }
}

/** Zoho Mail outgoing webhook: triggers an idempotent reconciliation of the shared Operations inbox. */
export async function POST(request: Request) {
  const body = Buffer.from(await request.arrayBuffer());
  if (!(await hasValidZohoWebhook(request, body))) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const message = webhookMessage(body);

  // Zoho requires a prompt 2xx handshake when a configuration is saved. The mailbox
  // reconciliation can make several retryable Zoho and Neon calls, so it runs after
  // that acknowledgement instead of turning a temporary provider issue into a failed
  // webhook configuration. Manual inbox checks and the daily reconciliation remain
  // independent fallbacks if the background attempt fails.
  after(async () => {
    try {
      // Real-time webhook delivery does not need a second Zoho inbox request.
      // The manual reconciliation remains a fallback for older/delayed mail.
      if (message) await ingestSharedOperationsInboxMessage(message);
      else await syncSharedOperationsInbox();
    } catch (error) {
      console.error("Shared Operations inbox reconciliation failed after webhook acknowledgement.", error);
    }
  });

  return Response.json({ accepted: true });
}
