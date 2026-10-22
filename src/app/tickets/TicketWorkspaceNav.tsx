const tabs = [
  ["overview", "Overview"],
  ["communication", "Communication"],
  ["onboarding", "Onboarding"],
  ["collections", "Collections"],
  ["trainercentral", "TrainerCentral"],
] as const;

export type TicketWorkspaceTab = (typeof tabs)[number][0];

export function TicketWorkspaceNav({ ticketId, active }: { ticketId: string; active: TicketWorkspaceTab }) {
  return <nav className="ticketWorkspaceNav" aria-label="Learner record sections">{tabs.map(([key, label]) => <a key={key} className={key === active ? "active" : ""} href={`/tickets/${encodeURIComponent(ticketId)}?tab=${key}`}>{label}</a>)}</nav>;
}
