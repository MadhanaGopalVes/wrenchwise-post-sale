import assert from "node:assert/strict";
import test from "node:test";

import { canCreateOnboardingTicket } from "../src/lib/onboarding-queue-rules.ts";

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
