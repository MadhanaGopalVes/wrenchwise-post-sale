import assert from "node:assert/strict";
import test from "node:test";

import { zohoReturnPath, zohoStartUrl } from "../src/lib/zoho.ts";

test("Zoho OAuth uses the callback for the current environment", () => {
  process.env.ZOHO_CLIENT_ID = "test-client";
  process.env.ZOHO_CLIENT_SECRET = "test-secret";
  const url = zohoStartUrl("state-token", "http://localhost:3000/api/zoho/callback");
  assert.equal(url.searchParams.get("redirect_uri"), "http://localhost:3000/api/zoho/callback");
  assert.equal(url.searchParams.get("state"), "state-token");
  assert.match(url.searchParams.get("scope") ?? "", /ZohoMail\.folders\.READ/);
  delete process.env.ZOHO_CLIENT_ID;
  delete process.env.ZOHO_CLIENT_SECRET;
});

test("Zoho OAuth returns only to approved portal workspaces", () => {
  assert.equal(zohoReturnPath("/mail-centre"), "/mail-centre");
  assert.equal(zohoReturnPath("/admin/integrations"), "/admin/integrations");
  assert.equal(zohoReturnPath("https://example.com"), "/dashboard");
});
