import assert from "node:assert/strict";
import test from "node:test";

import { getOperationsAlerts } from "../src/lib/operations-alerts.ts";
import type { Ticket } from "../src/lib/tickets.ts";

const ticket = { id: "T-1", reference: "WW-1", studentName: "Asha", createdAt: "2026-10-01T00:00:00.000Z", status: "new", opsOwnerEmail: "ops@wrench-wise.com", onboarding: { batchId: "batch-1", updatedAt: undefined }, trainerCentral: { status: "invited" }, communications: [{ direction: "inbound", status: "received", createdAt: "2026-10-03T00:00:00.000Z" }], activity: [] } as unknown as Ticket;

test("operations alerts combine learner reply, LMS, and overdue collection risks", () => {
  const alerts = getOperationsAlerts(ticket, [{ key: "emi-1", label: "October 2026", dueOn: "2026-10-01", amountPaise: 10_000_00, baseAmountPaise: 10_000_00, receivedPaise: 0, variancePaise: -10_000_00, status: "overdue", paymentReferences: [] }], new Date("2026-10-04T00:00:00Z").getTime());
  assert.deepEqual(alerts.map((item) => item.title), ["Learner reply is waiting", "Onboarding SLA is at risk", "TrainerCentral access pending", "EMI payment is overdue"]);
});

test("completed and dropped-off historic learners do not create false onboarding or LMS alerts", () => {
  const historic = { ...ticket, status: "onboarded", onboarding: { batchId: "batch-1" }, trainerCentral: { status: "enrolled" } } as unknown as Ticket;
  const completedAlerts = getOperationsAlerts(historic, [], Date.parse("2026-10-10T00:00:00.000Z"));
  assert.equal(completedAlerts.some((item) => item.id.endsWith(":onboarding-sla") || item.id.endsWith(":lms")), false);
  const droppedOff = { ...historic, status: "dropped_off", trainerCentral: { status: "not_enrolled" } } as unknown as Ticket;
  const droppedAlerts = getOperationsAlerts(droppedOff, [], Date.parse("2026-10-10T00:00:00.000Z"));
  assert.equal(droppedAlerts.some((item) => item.id.endsWith(":onboarding-sla") || item.id.endsWith(":lms")), false);
});
