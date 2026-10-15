import assert from "node:assert/strict";
import test from "node:test";

import { canSubmitSales, isRole, labelForRole } from "../src/lib/roles.ts";

test("accepts only approved roles", () => {
  assert.equal(isRole("sales"), true);
  assert.equal(isRole("sales_manager"), true);
  assert.equal(isRole("ops_associate"), true);
  assert.equal(isRole("operations"), true);
  assert.equal(isRole("owner"), false);
  assert.equal(isRole(null), false);
  assert.equal(labelForRole("admin"), "Administrator");
  assert.equal(canSubmitSales("sales_associate"), true);
  assert.equal(canSubmitSales("sales_manager"), true);
  assert.equal(canSubmitSales("ops_associate"), false);
  assert.equal(canSubmitSales("ops_manager"), false);
});
