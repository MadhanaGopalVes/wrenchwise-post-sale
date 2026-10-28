const tabs = [
  ["overview", "Learner brief"],
  ["communication", "Messages"],
  ["onboarding", "Delivery"],
  ["collections", "Collections"],
  ["trainercentral", "Learning"],
] as const;

export type TicketWorkspaceTab = (typeof tabs)[number][0];

export function TicketWorkspaceNav({ ticketId, active }: { ticketId: string; active: TicketWorkspaceTab }) {
  return <nav className="ticketWorkspaceNav" aria-label="Learner record sections">{tabs.map(([key, label]) => <a key={key} className={key === active ? "active" : ""} aria-current={key === active ? "page" : undefined} href={`/tickets/${encodeURIComponent(ticketId)}?tab=${key}`}>{label}</a>)}</nav>;
}
