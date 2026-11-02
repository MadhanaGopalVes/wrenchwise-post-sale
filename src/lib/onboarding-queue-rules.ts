export type OnboardingTicketEligibility = {
  status: string;
  ticketId?: string;
  onboarding: { status: string; notes?: string; checks: Record<string, boolean> };
};

/** A completed Operations handover converts only after every stated confirmation. */
export function canCreateOnboardingTicket(record: OnboardingTicketEligibility) {
  return !record.ticketId
    && record.status === "in_progress"
    && record.onboarding.status === "completed"
    && Object.values(record.onboarding.checks).every(Boolean);
}
