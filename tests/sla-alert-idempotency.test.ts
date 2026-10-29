import assert from "node:assert/strict";
import test from "node:test";

import { hasRecordedSlaAlert, type Ticket } from "../src/lib/tickets.ts";

function ticketWith(alerts: Ticket["slaAlerts"], activity: Ticket["activity"]) {
  return { slaAlerts: alerts, activity } as Pick<Ticket, "slaAlerts" | "activity">;
}

test("SLA markers prevent repeated target and escalation audit events", () => {
  const recorded = ticketWith({ "lms_access:target": "2026-10-29T00:00:00.000Z", "lms_access:escalation": "2026-10-29T04:00:00.000Z" }, []);
  assert.equal(hasRecordedSlaAlert(recorded, "lms_access", "Grant TrainerCentral access", "target"), true);
  assert.equal(hasRecordedSlaAlert(recorded, "lms_access", "Grant TrainerCentral access", "escalation"), true);
});

test("legacy SLA markers and historical audit events are respected without rewriting history", () => {
  const legacyTarget = ticketWith({ lms_access: "2026-10-29T00:00:00.000Z" }, []);
  assert.equal(hasRecordedSlaAlert(legacyTarget, "lms_access", "Grant TrainerCentral access", "target"), true);

  const legacyEscalation = ticketWith({}, [{ id: "sla-1", type: "sla", body: "Grant TrainerCentral access escalation recorded for ops@wrench-wise.com after 480 minutes.", createdAt: "2026-10-29T04:00:00.000Z", actor: "system" }]);
  assert.equal(hasRecordedSlaAlert(legacyEscalation, "lms_access", "Grant TrainerCentral access", "escalation"), true);
});
