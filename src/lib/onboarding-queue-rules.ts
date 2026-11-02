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

/** Converted records are history, never active work in the pre-ticket queue. */
export function isActiveOnboardingHandover(record: Pick<OnboardingTicketEligibility, "status">) {
  return record.status !== "converted";
}

/** A saved ticket link takes priority over another conversion attempt. */
export function shouldResolveOnboardingTicket(record: OnboardingTicketEligibility) {
  return Boolean(record.ticketId) || canCreateOnboardingTicket(record);
}
