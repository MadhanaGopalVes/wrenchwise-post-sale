import assert from "node:assert/strict";
import test from "node:test";

import { canCreateOnboardingTicket, isActiveOnboardingHandover, shouldResolveOnboardingTicket } from "../src/lib/onboarding-queue-rules.ts";

test("a completed, confirmed handover creates a ticket even when call notes are optional", () => {
  assert.equal(canCreateOnboardingTicket({
    status: "in_progress",
    onboarding: {
      status: "completed",
      notes: "",
      checks: { learnerConfirmed: true, agreementConfirmed: true, readinessConfirmed: true, deliveryConfirmed: true },
    },
  }), true);
});

test("an incomplete handover remains in the onboarding queue", () => {
  assert.equal(canCreateOnboardingTicket({
    status: "in_progress",
    onboarding: {
      status: "completed",
      notes: "",
      checks: { learnerConfirmed: true, agreementConfirmed: true, readinessConfirmed: false, deliveryConfirmed: true },
    },
  }), false);
});

test("a linked learner ticket is reopened rather than creating a duplicate", () => {
  const linked = {
    status: "in_progress",
    ticketId: "WW-20261102-AB12CD",
    onboarding: { status: "completed", checks: { learnerConfirmed: true, agreementConfirmed: true, readinessConfirmed: true, deliveryConfirmed: true } },
  };
  assert.equal(shouldResolveOnboardingTicket(linked), true);
  assert.equal(isActiveOnboardingHandover({ status: "converted" }), false);
});
