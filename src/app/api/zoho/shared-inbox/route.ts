import { database } from "@/lib/database";
import { ingestSharedOperationsInboxMessage } from "@/lib/tickets";
import { verifyWebhookBootstrapSecret, verifyZohoWebhookSignature } from "@/lib/zoho-webhook";
import { rejectRateLimitedRequest, routeRateLimits } from "@/lib/request-rate-limit";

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

/** Zoho Mail outgoing webhook: persists one authenticated incoming email idempotently. */
export async function POST(request: Request) {
  const body = Buffer.from(await request.arrayBuffer());
  if (!(await hasValidZohoWebhook(request, body))) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const limited = await rejectRateLimitedRequest(request, "zoho-inbox-webhook", routeRateLimits.signedWebhook); if (limited) return limited;
  const message = webhookMessage(body);

  // The Zoho event already contains the email. Never poll the mailbox here: a
  // separate OAuth request can fail independently and must not lose this event.
  if (!message) {
    console.warn("Operations inbox webhook was accepted without a Zoho message ID. Disable Limited Data List in the Zoho Mail webhook configuration.");
    return Response.json({ accepted: true, ignored: "No mail message in webhook payload." });
  }
  await ingestSharedOperationsInboxMessage(message);

  return Response.json({ accepted: true, messageId: message.messageId });
}
