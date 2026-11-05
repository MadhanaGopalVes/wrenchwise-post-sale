import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";

import { paymentLinkEmailTemplate, validateRazorpayLinkAmount, verifyRazorpayWebhookSignature } from "../src/lib/razorpay.ts";

test("an exact outstanding EMI can be requested without a reason", () => {
  assert.doesNotThrow(() => validateRazorpayLinkAmount({ scheduledOutstandingPaise: 10_000_00, totalPendingPaise: 25_000_00, amountPaise: 10_000_00 }));
});

test("a different payment-link amount needs a reason and cannot exceed the contractual balance", () => {
  assert.throws(() => validateRazorpayLinkAmount({ scheduledOutstandingPaise: 10_000_00, totalPendingPaise: 25_000_00, amountPaise: 5_000_00 }), /reason/i);
  assert.doesNotThrow(() => validateRazorpayLinkAmount({ scheduledOutstandingPaise: 10_000_00, totalPendingPaise: 25_000_00, amountPaise: 5_000_00, reason: "Learner requested a split payment" }));
  assert.throws(() => validateRazorpayLinkAmount({ scheduledOutstandingPaise: 10_000_00, totalPendingPaise: 25_000_00, amountPaise: 25_000_01, reason: "Invalid" }), /pending balance/i);
});

test("only the original raw webhook payload and secret verify", () => {
  const secret = "test-webhook-secret";
  const body = Buffer.from('{"event":"payment_link.paid"}');
  const signature = createHmac("sha256", secret).update(body).digest("hex");
  assert.equal(verifyRazorpayWebhookSignature(secret, body, signature), true);
  assert.equal(verifyRazorpayWebhookSignature(secret, Buffer.from('{"event":"changed"}'), signature), false);
});

test("payment-link emails contain the selected EMI link and escape learner content", () => {
  const message = paymentLinkEmailTemplate({ learnerName: "Asha <Learner>", installmentKey: "emi-2", requestedAmountPaise: 10_000_00, shortUrl: "https://rzp.io/i/example", reminder: true });
  assert.match(message.subject, /Reminder: EMI 2 payment link/);
  assert.match(message.bodyHtml, /Asha &lt;Learner&gt;/);
  assert.match(message.bodyHtml, /₹10,000.00/);
  assert.match(message.bodyHtml, /https:\/\/rzp\.io\/i\/example/);
});
