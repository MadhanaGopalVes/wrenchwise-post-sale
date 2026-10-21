import { createHmac, timingSafeEqual } from "node:crypto";

function matches(left: string, right: string) {
  const leftBytes = Buffer.from(left);
  const rightBytes = Buffer.from(right);
  return leftBytes.length === rightBytes.length && timingSafeEqual(leftBytes, rightBytes);
}

/** Verifies Zoho Mail's documented HMAC SHA-256 webhook signature. */
export function verifyZohoWebhookSignature(secret: string, body: Buffer, signature: string | null) {
  if (!signature) return false;
  const expected = createHmac("sha256", secret).update(body).digest("base64");
  return matches(expected, signature);
}

/** Compares a bootstrap secret without exposing timing differences. */
export function verifyWebhookBootstrapSecret(expected: string, provided: string) {
  return matches(expected, provided);
}
