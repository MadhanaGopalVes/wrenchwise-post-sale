import assert from "node:assert/strict";
import test from "node:test";

import { isApprovedAttachment } from "../src/lib/tickets.ts";
import { assertLoginAllowed, clearLoginFailures, loginRateLimitKeys, recordLoginFailure, resetLocalLoginRateLimitsForTest } from "../src/lib/login-rate-limit.ts";
import { isTrustedMutationOrigin } from "../src/lib/request-security.ts";
import { resetLocalRequestRateLimitsForTest, takeRequestRateLimit } from "../src/lib/request-rate-limit.ts";
import { isSafeXlsxWorkbook } from "../src/lib/workbook-upload-security.ts";

test("login throttling blocks repeated failures by email and IP", async () => {
  resetLocalLoginRateLimitsForTest();
  const keys = loginRateLimitKeys("person@wrench-wise.com", "203.0.113.9");
  for (let attempt = 0; attempt < 8; attempt += 1) await recordLoginFailure(keys, 1_000 + attempt);
  await assert.rejects(() => assertLoginAllowed(keys, 2_000), /Too many sign-in attempts/);
});

test("a successful sign-in clears its previous throttling failures", async () => {
  resetLocalLoginRateLimitsForTest();
  const keys = loginRateLimitKeys("person@wrench-wise.com", "203.0.113.10");
  await recordLoginFailure(keys);
  await clearLoginFailures(keys);
  await assertLoginAllowed(keys);
});

test("cookie-authenticated API mutations accept only a trusted browser origin", () => {
  const ownOrigin = new Request("https://portal.example.test/api/admin/historic-review", { method: "PATCH", headers: { origin: "https://portal.example.test" } });
  const foreignOrigin = new Request("https://portal.example.test/api/admin/historic-review", { method: "PATCH", headers: { origin: "https://attacker.example" } });
  assert.equal(isTrustedMutationOrigin(ownOrigin), true);
  assert.equal(isTrustedMutationOrigin(foreignOrigin), false);
});

test("attachment signatures reject files that only pretend to be safe", () => {
  assert.equal(isApprovedAttachment("payment.pdf", new Uint8Array(Buffer.from("%PDF-1.7"))), true);
  assert.equal(isApprovedAttachment("payload.pdf", new Uint8Array(Buffer.from("not a PDF"))), false);
  assert.equal(isApprovedAttachment("archive.zip", new Uint8Array([0x50, 0x4b, 0x03, 0x04])), false);
});

test("route limits throttle the same caller without storing its raw identity", async () => {
  resetLocalRequestRateLimitsForTest();
  assert.equal(await takeRequestRateLimit("test", "203.0.113.11", { limit: 1, windowMs: 60_000 }, 1_000), true);
  assert.equal(await takeRequestRateLimit("test", "203.0.113.11", { limit: 1, windowMs: 60_000 }, 1_001), false);
});

test("workbook intake rejects bytes that are not a valid OOXML archive", () => {
  assert.equal(isSafeXlsxWorkbook(new Uint8Array([0x50, 0x4b, 0x03, 0x04])), false);
});
