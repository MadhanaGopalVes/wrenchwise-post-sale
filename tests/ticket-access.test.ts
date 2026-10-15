import assert from "node:assert/strict";
import test from "node:test";

import { canCommentTicket, canManageTicketCommunication, canViewTicket, canViewTicketCommunication, communicationSubject, isOnboardingSlaBreached, type Ticket } from "../src/lib/tickets.ts";
import type { LocalUser } from "../src/lib/auth.ts";

const ticket = { salesOwnerEmail: "sales@example.com", opsOwnerEmail: "ops@example.com" } as Ticket;
const user = (email: string, role: LocalUser["role"]) => ({ email, fullName: "Test", role }) as LocalUser;

test("all team members can view shared tickets", () => {
  assert.equal(canViewTicket(ticket, user("sales@example.com", "sales_associate")), true);
  assert.equal(canViewTicket(ticket, user("other@example.com", "sales_associate")), true);
  assert.equal(canViewTicket(ticket, user("ops@example.com", "ops_associate")), true);
  assert.equal(canViewTicket(ticket, user("manager@example.com", "ops_manager")), true);
});

test("comments stay limited to owned or managed work", () => {
  assert.equal(canCommentTicket(ticket, user("sales@example.com", "sales_associate")), true);
  assert.equal(canCommentTicket(ticket, user("other@example.com", "sales_associate")), false);
  assert.equal(canCommentTicket(ticket, user("other@example.com", "ops_associate")), false);
});

test("only the assigned Operations Associate can compose ticket email", () => {
  assert.equal(canManageTicketCommunication(ticket, user("ops@example.com", "ops_associate")), true);
  assert.equal(canManageTicketCommunication(ticket, user("sales@example.com", "sales_associate")), false);
  assert.equal(canManageTicketCommunication(ticket, user("manager@example.com", "ops_manager")), false);
  assert.equal(canViewTicketCommunication(user("manager@example.com", "ops_manager")), true);
  assert.equal(canViewTicketCommunication(user("sales@example.com", "sales_manager")), false);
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
