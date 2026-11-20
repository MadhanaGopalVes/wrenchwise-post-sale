import assert from "node:assert/strict";
import test from "node:test";

import { batchTrainerCentralCourseIds, parseBatch } from "../src/lib/batches.ts";

test("batch creation accepts only the fixed program and schedule choices", () => {
  const input = { programKey: "aiml", name: " October 2026 ", mode: "online", deliveryType: "live", schedule: "morning", startDate: "2026-10-01", endDate: "2027-03-31", trainer: "Faculty One", college: "WrenchWise", trainerCentralCourseId: "123456" };
  assert.deepEqual(parseBatch(input), { ...input, name: "October 2026", trainerCentralCourseIds: ["123456"] });
  assert.throws(() => parseBatch({ ...input, programKey: "unknown" }), /valid program/);
  assert.throws(() => parseBatch({ ...input, mode: "hybrid" }), /Online or Offline/);
  assert.throws(() => parseBatch({ ...input, deliveryType: "hybrid" }), /Live or Pre-recorded/);
  assert.throws(() => parseBatch({ ...input, endDate: "2026-09-30" }), /valid start and end dates/);
});

test("bundle batches retain every distinct TrainerCentral course mapping", () => {
  const input = { programKey: "aiml-genai-agentic-bundle", name: " Bundle November 2026 ", mode: "online", deliveryType: "live", schedule: "morning", startDate: "2026-11-01", endDate: "2027-04-30", trainer: "Faculty One, Faculty Two", college: "WrenchWise", trainerCentralCourseId: "genai", trainerCentralCourseIds: ["genai", "aiml-7"] };
  const parsed = parseBatch(input);
  assert.deepEqual(parsed.trainerCentralCourseIds, ["genai", "aiml-7"]);
  assert.deepEqual(batchTrainerCentralCourseIds(parsed), ["genai", "aiml-7"]);
});
