import assert from "node:assert/strict";
import test from "node:test";

import { isWorkItemTeamMember } from "../src/lib/tickets.ts";

test("internal work owners are limited to the selected team", () => {
  assert.equal(isWorkItemTeamMember("sales_clarification", "sales_manager"), true);
  assert.equal(isWorkItemTeamMember("sales_clarification", "ops_associate"), false);
  assert.equal(isWorkItemTeamMember("operations_follow_up", "ops_associate"), true);
  assert.equal(isWorkItemTeamMember("operations_follow_up", "sales_associate"), false);
  assert.equal(isWorkItemTeamMember("collections_follow_up", "ops_manager"), true);
  assert.equal(isWorkItemTeamMember("collections_follow_up", "sales"), false);
});
