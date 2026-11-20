import assert from "node:assert/strict";
import test from "node:test";

import { canCommentTicket, canManageTicketCommunication, canViewTicket, canViewTicketCommunication, communicationSubject, deduplicateCommunications, groupEmailRecipients, isOnboardingSlaBreached, maximumMailCentreRecipients, ticketReplyMailboxes, trainerCentralOverallStatus, type Ticket } from "../src/lib/tickets.ts";
import { buildTicketIntelligence } from "../src/lib/ticket-intelligence.ts";
import type { LocalUser } from "../src/lib/auth.ts";

const ticket = { salesOwnerEmail: "sales@example.com", opsOwnerEmail: "ops@example.com" } as Ticket;
const user = (email: string, role: LocalUser["role"]) => ({ email, fullName: "Test", role }) as LocalUser;

test("Operations Associates can view only their assigned learner records", () => {
  assert.equal(canViewTicket(ticket, user("sales@example.com", "sales_associate")), true);
  assert.equal(canViewTicket(ticket, user("other@example.com", "sales_associate")), false);
  assert.equal(canViewTicket(ticket, user("ops@example.com", "ops_associate")), true);
  assert.equal(canViewTicket(ticket, user("other@example.com", "ops_associate")), false);
  assert.equal(canViewTicket(ticket, user("manager@example.com", "ops_manager")), true);
});

test("comments stay limited to owned or managed work", () => {
  assert.equal(canCommentTicket(ticket, user("sales@example.com", "sales_associate")), true);
  assert.equal(canCommentTicket(ticket, user("other@example.com", "sales_associate")), false);
  assert.equal(canCommentTicket(ticket, user("other@example.com", "ops_associate")), false);
});

test("managers and Admin can compose; associates can compose only assigned ticket email", () => {
  assert.equal(canManageTicketCommunication(ticket, user("ops@example.com", "ops_associate")), true);
  assert.equal(canManageTicketCommunication(ticket, user("sales@example.com", "sales_associate")), false);
  assert.equal(canManageTicketCommunication(ticket, user("manager@example.com", "ops_manager")), true);
  assert.equal(canManageTicketCommunication(ticket, user("admin@example.com", "admin")), true);
  assert.equal(canManageTicketCommunication(ticket, user("other@example.com", "ops_associate")), false);
  assert.equal(canManageTicketCommunication(ticket, user("sales@example.com", "sales_manager")), false);
  assert.equal(canViewTicketCommunication(user("manager@example.com", "ops_manager")), true);
  assert.equal(canViewTicketCommunication(user("sales@example.com", "sales_manager")), false);
});

test("group email preserves the individual Operations communication boundary", () => {
  const owned = { ...ticket, id: "owned", email: "learner@example.com" } as Ticket;
  const other = { ...ticket, id: "other", opsOwnerEmail: "other@example.com", email: "other@example.com" } as Ticket;
  assert.deepEqual(groupEmailRecipients([owned, other], ["owned"], user("ops@example.com", "ops_associate")).map((item) => item.id), ["owned"]);
  assert.throws(() => groupEmailRecipients([owned, other], ["other"], user("ops@example.com", "ops_associate")), /outside your Operations email scope/);
  assert.equal(maximumMailCentreRecipients, 50);
  assert.throws(() => groupEmailRecipients(Array.from({ length: 51 }, (_, index) => ({ ...owned, id: String(index) })), Array.from({ length: 51 }, (_, index) => String(index)), user("ops@example.com", "ops_associate")), /no more than 50 learners/);
});

test("reply sync includes manager and previous agent mailboxes once, excluding failed sends", () => {
  const messages = [
    { direction: "outbound", status: "sent", fromAddress: "Manager@example.com" },
    { direction: "outbound", status: "sent", fromAddress: "manager@example.com" },
    { direction: "outbound", status: "sent", fromAddress: "previous@example.com" },
    { direction: "outbound", status: "failed", fromAddress: "failed@example.com" },
    { direction: "inbound", status: "received", fromAddress: "learner@example.com" },
  ] as Ticket["communications"];
  assert.deepEqual(ticketReplyMailboxes({ ...ticket, communications: messages }), ["ops@example.com", "manager@example.com", "previous@example.com"]);
  assert.deepEqual(ticketReplyMailboxes({ ...ticket, opsOwnerEmail: undefined, communications: [] }), []);
});

test("one Zoho message is retained once even when multiple mailboxes expose it", () => {
  const messages = [
    { id: "first", externalMessageId: "zoho-123", direction: "inbound" },
    { id: "duplicate", externalMessageId: "zoho-123", direction: "inbound" },
    { id: "separate", externalMessageId: "zoho-456", direction: "inbound" },
  ] as Ticket["communications"];
  assert.deepEqual(deduplicateCommunications(messages).map((message) => message.id), ["first", "separate"]);
});

test("bundle access remains partial until every mapped TrainerCentral course is enrolled", () => {
  assert.equal(trainerCentralOverallStatus([{ status: "enrolled", batchId: "bundle", courseId: "genai" }, { status: "failed", batchId: "bundle", courseId: "aiml" }]), "partially_enrolled");
  assert.equal(trainerCentralOverallStatus([{ status: "enrolled", batchId: "bundle", courseId: "genai" }, { status: "enrolled", batchId: "bundle", courseId: "aiml" }]), "enrolled");
});

test("ticket intelligence prioritizes ownership before downstream onboarding work", () => {
  const insight = buildTicketIntelligence({ ...ticket, id: "WW-1", opsOwnerEmail: undefined, createdAt: new Date().toISOString(), status: "new", onboarding: { callCompleted: false, callOutcome: "", followUpAttempts: 0, batchId: "", batchAssignment: "", futureBatch: false, clarityRequired: false, notes: "" }, activity: [], communications: [], trainerCentral: { status: "not_enrolled", batchId: "", courseId: "" } } as Ticket);
  assert.equal(insight.nextAction, "Assign an Operations Associate");
  assert.equal(insight.href, "#details");
});

test("ticket reference is always included in learner email subjects", () => {
  assert.equal(communicationSubject("WW-1234", "Welcome"), "[WW-1234] Welcome");
  assert.equal(communicationSubject("WW-1234", "Re: [WW-1234] Welcome"), "Re: [WW-1234] Welcome");
});

test("onboarding SLA starts only after four hours without an onboarding update", () => {
  const created = "2026-01-01T00:00:00.000Z";
  const fourHours = Date.parse(created) + 4 * 60 * 60 * 1000;
  assert.equal(isOnboardingSlaBreached(created, false, fourHours), true);
  assert.equal(isOnboardingSlaBreached(created, false, fourHours - 1), false);
  assert.equal(isOnboardingSlaBreached(created, true, fourHours), false);
});
