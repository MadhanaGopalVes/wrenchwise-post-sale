import assert from "node:assert/strict";
import test from "node:test";

import { deriveInAppNotifications } from "../src/lib/in-app-notifications.ts";
import type { Ticket } from "../src/lib/tickets.ts";

const baseTicket = (overrides: Partial<Ticket> = {}): Ticket => ({
  id: "ticket-1", reference: "WW-1", studentId: "WW001", status: "new", createdAt: "2026-10-24T08:00:00.000Z", createdBy: "sales@wrench-wise.com", salesOwnerEmail: "sales@wrench-wise.com", opsOwnerEmail: "ops@wrench-wise.com", studentName: "Asha Rao", email: "asha@example.com", phone: "9999999999", program: "AIML", programKey: "aiml", programFeePaise: 100000, discountPaise: 0, agreedPricePaise: 100000, initialPaymentPaise: 20000, paymentId: "", paymentCommitment: "EMI", specialInstructions: "", trainerExpectations: "", batchTiming: "", prerequisiteConfirmation: "", nextAction: "", onboarding: { callCompleted: false, callOutcome: "", followUpAttempts: 0, batchId: "", batchAssignment: "", futureBatch: false, clarityRequired: false, notes: "" }, trainerCentral: { status: "not_enrolled", batchId: "", courseId: "" }, comments: [], communications: [], activity: [], ...overrides,
});

test("personal action centre shows only the owner work and requested Sales action", () => {
  const ticket = baseTicket({ workItems: [{ id: "work-1", title: "Call learner", type: "operations_follow_up", ownerEmail: "ops@wrench-wise.com", dueAt: "2026-10-24T15:30", status: "open", createdAt: "2026-10-24T09:00:00.000Z", createdBy: "manager@wrench-wise.com" }], activity: [{ id: "sales-action", type: "work_item", body: "Sales action requested from sales@wrench-wise.com: confirm discount", actor: "ops@wrench-wise.com", createdAt: "2026-10-24T09:05:00.000Z" }] });
  const now = Date.parse("2026-10-24T10:00:00.000Z");
  assert.equal(deriveInAppNotifications([ticket], { email: "ops@wrench-wise.com", role: "ops_associate" }, now).some((item) => item.title === "Work item assigned"), true);
  assert.equal(deriveInAppNotifications([ticket], { email: "sales@wrench-wise.com", role: "sales_associate" }, now).some((item) => item.title === "Sales action requested"), true);
  assert.equal(deriveInAppNotifications([ticket], { email: "other@wrench-wise.com", role: "ops_associate" }, now).length, 0);
});
