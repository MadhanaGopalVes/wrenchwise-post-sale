import assert from "node:assert/strict";
import test from "node:test";

import { isCustomerWaiting, matchSharedOperationsMessage, type Ticket } from "../src/lib/tickets.ts";

function ticket(overrides: Partial<Ticket> = {}) {
  return { id: "WW-1", reference: "WW-261021-AB12", email: "learner@example.com", ...overrides } as Ticket;
}

test("shared Operations inbox matches an exact ticket reference and learner email", () => {
  const result = matchSharedOperationsMessage([ticket()], { fromAddress: "Learner <learner@example.com>", subject: "Re: WW-261021-AB12 onboarding" });
  assert.equal(result.status, "matched");
  assert.equal("ticket" in result && result.ticket.id, "WW-1");
});

test("shared Operations inbox refuses a ticket reference from an unregistered sender", () => {
  const result = matchSharedOperationsMessage([ticket()], { fromAddress: "unknown@example.com", subject: "WW-261021-AB12 please help" });
  assert.equal(result.status, "needs_matching");
});

test("shared Operations inbox refuses an ambiguous learner email", () => {
  const result = matchSharedOperationsMessage([ticket(), ticket({ id: "WW-2", reference: "WW-261021-CD34" })], { fromAddress: "learner@example.com", subject: "Need help" });
  assert.equal(result.status, "needs_matching");
});

test("customer waiting is cleared by the latest Operations reply", () => {
  const waiting = ticket({ communications: [{ direction: "inbound", status: "received", createdAt: "2026-10-21T08:00:00.000Z" }] as Ticket["communications"] });
  assert.equal(isCustomerWaiting(waiting), true);
  const answered = ticket({ communications: [...waiting.communications, { direction: "outbound", status: "sent", createdAt: "2026-10-21T09:00:00.000Z" }] as Ticket["communications"] });
  assert.equal(isCustomerWaiting(answered), false);
});
