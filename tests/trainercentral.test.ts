import assert from "node:assert/strict";
import test from "node:test";

import { findCourseMember, parseCourseCatalog, trainerCentralStartUrl } from "../src/lib/trainercentral.ts";

test("TrainerCentral membership matching is exact and case-insensitive", () => {
  const result = { courseMembers: [{ email: "learner@example.com", courseMembersId: "member-1" }, { email: "other@example.com", courseMembersId: "member-2" }] };
  assert.equal(findCourseMember(result, "LEARNER@example.com")?.courseMembersId, "member-1");
  assert.equal(findCourseMember(result, "learn@example.com"), undefined);
  assert.equal(findCourseMember({}, "learner@example.com"), undefined);
});

test("TrainerCentral course sync keeps course details and assigned speakers", () => {
  const courses = parseCourseCatalog({
    courses: [
      { courseId: "course-1", courseName: "AI/ML 7.0", publishStatus: "1", enrolledCount: 10, courseURL: "/course-1" },
      { id: "course-2", courseName: "Agentic AI", publishStatus: "0", courseMembers: [{ role: 1, name: "Trainer Two" }] },
      { id: "course-3", courseName: "Default trainer course", publishStatus: "1" },
    ],
    courseMembers: [
      { courseId: "course-1", role: 1, name: "Trainer One" },
      { courseId: "course-1", role: 0, name: "Learner" },
      { courseId: "course-2", role: 1, name: "Wrong course trainer" },
    ],
  });

  assert.deepEqual(courses, [
    { courseId: "course-1", courseName: "AI/ML 7.0", subtitle: "", courseUrl: "/course-1", publishStatus: "1", enrolledCount: 10, trainerName: "Trainer One" },
    { courseId: "course-2", courseName: "Agentic AI", subtitle: "", courseUrl: "", publishStatus: "0", enrolledCount: 0, trainerName: "Wrong course trainer, Trainer Two" },
    { courseId: "course-3", courseName: "Default trainer course", subtitle: "", courseUrl: "", publishStatus: "1", enrolledCount: 0, trainerName: "ComputerScience Webinars" },
  ]);
});

test("TrainerCentral OAuth uses the callback for the current environment", () => {
  process.env.TRAINERCENTRAL_CLIENT_ID = "test-client";
  process.env.TRAINERCENTRAL_CLIENT_SECRET = "test-secret";
  const url = trainerCentralStartUrl("state-token", "http://localhost:3000/api/trainercentral/callback");
  assert.equal(url.searchParams.get("redirect_uri"), "http://localhost:3000/api/trainercentral/callback");
  assert.equal(url.searchParams.get("state"), "state-token");
  delete process.env.TRAINERCENTRAL_CLIENT_ID;
  delete process.env.TRAINERCENTRAL_CLIENT_SECRET;
});
