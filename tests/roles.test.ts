import assert from "node:assert/strict";
import test from "node:test";

import { canAccessOperations, canManageBatches, canEditOperationsTicket, canAccessCollections, canSubmitSales, isRole, labelForRole, roles } from "../src/lib/roles.ts";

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

test("Operations module and mutation permissions match the approved role matrix", () => {
  for (const role of roles) {
    assert.equal(canAccessOperations(role), ["admin", "ops_manager", "ops_associate", "operations"].includes(role), role);
    assert.equal(canManageBatches(role), ["admin", "ops_manager", "operations"].includes(role), role);
    assert.equal(canEditOperationsTicket(role, "agent@example.com", "other@example.com"), ["admin", "ops_manager", "operations"].includes(role), role);
  }
  assert.equal(canEditOperationsTicket("ops_associate", "Agent@example.com", "agent@example.com"), true);
  assert.equal(canEditOperationsTicket("ops_associate", "agent@example.com"), false);
  assert.equal(canAccessCollections("ops_associate"), false);
  assert.equal(canAccessCollections("sales_manager"), true);
});
