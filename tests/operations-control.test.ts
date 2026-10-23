import assert from "node:assert/strict";
import test from "node:test";

import { selectOperationsOwner, type Ticket } from "../src/lib/tickets.ts";
import { defaultSlaPolicies, isSlaDue, isSlaEscalated } from "../src/lib/sla-policies.ts";

const ticket = (owner?: string, status: Ticket["status"] = "new") => ({ id: Math.random().toString(), opsOwnerEmail: owner, status, createdAt: "2026-01-01T00:00:00.000Z", communications: [], onboarding: { callCompleted: false, callOutcome: "", followUpAttempts: 0, batchId: "", batchAssignment: "", futureBatch: false, clarityRequired: false }, trainerCentral: { status: "not_enrolled", batchId: "", courseId: "" } } as unknown as Ticket);

test("routing chooses the Associate with the least live learner work", () => {
  const selected = selectOperationsOwner([ticket("busy@wrench-wise.com"), ticket("busy@wrench-wise.com"), ticket("free@wrench-wise.com")], [{ email: "busy@wrench-wise.com", active: true }, { email: "free@wrench-wise.com", active: true }]);
  assert.equal(selected?.email, "free@wrench-wise.com");
});

test("SLA targets and escalation remain independently measurable", () => {
  const policy = defaultSlaPolicies.find((item) => item.key === "onboarding_start")!;
  const started = "2026-01-01T00:00:00.000Z";
  assert.equal(isSlaDue(started, policy, Date.parse(started) + policy.targetMinutes * 60_000), true);
  assert.equal(isSlaEscalated(started, policy, Date.parse(started) + policy.escalationMinutes * 60_000), true);
  assert.equal(isSlaEscalated(started, policy, Date.parse(started) + policy.escalationMinutes * 60_000 - 1), false);
});
