import assert from "node:assert/strict";
import test from "node:test";

import { canCommentTicket, canManageTicketCommunication, canViewTicket, type Ticket } from "../src/lib/tickets.ts";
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

test("only Operations can compose ticket email", () => {
  assert.equal(canManageTicketCommunication(ticket, user("ops@example.com", "ops_associate")), true);
  assert.equal(canManageTicketCommunication(ticket, user("sales@example.com", "sales_associate")), false);
  assert.equal(canManageTicketCommunication(ticket, user("manager@example.com", "ops_manager")), true);
});
