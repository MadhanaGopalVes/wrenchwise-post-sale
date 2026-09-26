import assert from "node:assert/strict";
import test from "node:test";

import { isRole, labelForRole } from "../src/lib/roles.ts";

test("local admin role is recognized", () => {
  assert.equal(isRole("admin"), true);
  assert.equal(labelForRole("admin"), "Administrator");
  assert.equal(isRole("unknown"), false);
});
