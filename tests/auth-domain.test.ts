import assert from "node:assert/strict";
import test from "node:test";

import { companyEmailPattern, isWrenchWiseEmail } from "../src/lib/auth.ts";

test("team access accepts only exact WrenchWise company addresses", () => {
  assert.equal(isWrenchWiseEmail("anita@wrench-wise.com"), true);
  assert.equal(isWrenchWiseEmail(" ANITA@WRENCH-WISE.COM "), true);
  assert.equal(isWrenchWiseEmail("anita@support.wrench-wise.com"), false);
  assert.equal(isWrenchWiseEmail("anita@wrench-wise.com.example"), false);
  assert.equal(isWrenchWiseEmail("anita@gmail.com"), false);
});

test("the server company-email rule accepts valid team addresses", () => {
  assert.equal(new RegExp(companyEmailPattern, "i").test("madhanagopalves@wrench-wise.com"), true);
  assert.equal(new RegExp(companyEmailPattern, "i").test("mathiarasan.surenthiran@wrench-wise.com"), true);
});
