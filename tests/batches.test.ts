import assert from "node:assert/strict";
import test from "node:test";

import { parseBatch } from "../src/lib/batches.ts";

test("batch creation accepts only the fixed program and schedule choices", () => {
  assert.deepEqual(parseBatch({ programKey: "aiml", name: " October 2026 ", mode: "online", schedule: "morning" }), { programKey: "aiml", name: "October 2026", mode: "online", schedule: "morning" });
  assert.throws(() => parseBatch({ programKey: "unknown", name: "Batch", mode: "online", schedule: "morning" }), /valid program/);
  assert.throws(() => parseBatch({ programKey: "aiml", name: "Batch", mode: "hybrid", schedule: "morning" }), /Online or Offline/);
});
