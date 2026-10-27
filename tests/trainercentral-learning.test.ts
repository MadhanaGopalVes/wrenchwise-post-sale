import assert from "node:assert/strict";
import test from "node:test";

import { learningRisk, summariseAttendance, summarizeTrainerCentralReports } from "../src/lib/trainercentral-learning.ts";
import { getOperationsAlerts } from "../src/lib/operations-alerts.ts";

test("summarizes documented TrainerCentral engagement and test report values without persisting raw responses", () => {
  const summary = summarizeTrainerCentralReports({ courseEngagement: { completionPercentage: 64, completedLessons: 8, totalLessons: 12, lastAccessedTime: "2026-10-27T09:00:00Z" } }, { testReports: [{ percentage: 62, isPassed: true }, { percentage: 78, isPassed: true }] }, "2026-10-27T10:00:00Z");
  assert.equal(summary.progressPercent, 64);
  assert.equal(summary.completedLessons, 8);
  assert.equal(summary.bestScorePercent, 78);
  assert.equal(summary.testAttemptCount, 2);
  assert.equal(summary.passedAssessmentCount, 2);
  assert.equal(summary.sourceStatus, "synced");
});

test("attendance excludes excused sessions and never counts more minutes than scheduled", () => {
  const attendance = summariseAttendance([
    { ticketId: "one", courseId: "course", sessionDate: "2026-10-01", sessionTitle: "One", scheduledMinutes: 60, attendedMinutes: 60, status: "present" as const },
    { ticketId: "one", courseId: "course", sessionDate: "2026-10-02", sessionTitle: "Two", scheduledMinutes: 60, attendedMinutes: 30, status: "late" as const },
    { ticketId: "one", courseId: "course", sessionDate: "2026-10-03", sessionTitle: "Three", scheduledMinutes: 60, attendedMinutes: 0, status: "absent" as const },
    { ticketId: "one", courseId: "course", sessionDate: "2026-10-04", sessionTitle: "Excused", scheduledMinutes: 60, attendedMinutes: 0, status: "excused" as const },
  ]);
  assert.deepEqual(attendance, { scheduledSessions: 3, attendedSessions: 2, absentSessions: 1, attendancePercent: 50, scheduledMinutes: 180, attendedMinutes: 90 });
});

test("learning risk is transparent and uses unavailable rather than a fabricated score", () => {
  assert.equal(learningRisk(undefined), "unavailable");
  assert.equal(learningRisk({ sourceStatus: "synced", completion: "in_progress", progressPercent: 52, latestScorePercent: 80 }), "on_track");
  assert.equal(learningRisk({ sourceStatus: "synced", completion: "in_progress", progressPercent: 52, latestScorePercent: 45 }), "critical");
  assert.equal(learningRisk({ sourceStatus: "synced", completion: "in_progress", progressPercent: 52, latestScorePercent: 80 }, { scheduledSessions: 2, attendedSessions: 1, absentSessions: 1, scheduledMinutes: 120, attendedMinutes: 70, attendancePercent: 58.33 }), "critical");
});

test("the existing Operations alert feed surfaces a real learning risk only when source data exists", () => {
  const ticket = { id: "one", reference: "WW-ONE", studentName: "Aarav", createdAt: new Date().toISOString(), status: "onboarded", opsOwnerEmail: "ops@wrench-wise.com", onboarding: { batchId: "batch", updatedAt: new Date().toISOString() }, trainerCentral: { status: "enrolled" }, activity: [], communications: [] } as never;
  const alerts = getOperationsAlerts(ticket, [], Date.now(), { snapshot: { sourceStatus: "synced", completion: "in_progress", progressPercent: 35, latestScorePercent: 44 } as never });
  assert.equal(alerts.some((alert) => alert.id === "one:learning:critical" && alert.severity === "urgent"), true);
  assert.equal(getOperationsAlerts(ticket, []).some((alert) => alert.id.includes("learning")), false);
});
