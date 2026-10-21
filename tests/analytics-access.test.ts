import assert from "node:assert/strict";
import test from "node:test";

import { canAccessAnalytics } from "../src/lib/roles.ts";

test("analytics stays limited to leadership roles", () => {
  assert.equal(canAccessAnalytics("admin"), true);
  assert.equal(canAccessAnalytics("ops_manager"), true);
  assert.equal(canAccessAnalytics("management"), true);
  assert.equal(canAccessAnalytics("ops_associate"), false);
  assert.equal(canAccessAnalytics("sales_manager"), false);
});
