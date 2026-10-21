import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";

import { verifyWebhookBootstrapSecret, verifyZohoWebhookSignature } from "../src/lib/zoho-webhook.ts";

test("Zoho webhook signatures validate the exact request bytes only", () => {
  const secret = "zoho-signed-webhook-secret";
  const body = Buffer.from('{"subject":"WW-123"}');
  const signature = createHmac("sha256", secret).update(body).digest("base64");

  assert.equal(verifyZohoWebhookSignature(secret, body, signature), true);
  assert.equal(verifyZohoWebhookSignature(secret, Buffer.from('{"subject":"WW-124"}'), signature), false);
  assert.equal(verifyZohoWebhookSignature(secret, body, null), false);
  assert.equal(verifyWebhookBootstrapSecret("bootstrap", "bootstrap"), true);
  assert.equal(verifyWebhookBootstrapSecret("bootstrap", "different"), false);
});
