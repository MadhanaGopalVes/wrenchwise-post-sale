import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { readSession } from "@/lib/auth";
import { getOperationsAlerts } from "@/lib/operations-alerts";
import { getLearningData } from "@/lib/trainercentral-learning";
import { getTicketCollections } from "@/lib/ticket-collections";
import { canAccessOperations } from "@/lib/roles";
import { listTickets } from "@/lib/tickets";

export default async function OperationsAlertsPage() {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  if (!canAccessOperations(user.role)) redirect("/dashboard");
  const tickets = (await listTickets()).filter((ticket) => user.role !== "ops_associate" || ticket.opsOwnerEmail?.toLowerCase() === user.email.toLowerCase());
  const learning = await getLearningData(tickets.map((ticket) => ticket.id));
  const alerts = (await Promise.all(tickets.map(async (ticket) => getOperationsAlerts(ticket, (await getTicketCollections(ticket)).installments, Date.now(), { snapshot: learning.snapshots.get(ticket.id), attendance: learning.attendance.get(ticket.id) })))).flat().sort((left, right) => ({ urgent: 0, attention: 1, info: 2 }[left.severity] - { urgent: 0, attention: 1, info: 2 }[right.severity]));
  const counts = { urgent: alerts.filter((item) => item.severity === "urgent").length, attention: alerts.filter((item) => item.severity === "attention").length, info: alerts.filter((item) => item.severity === "info").length };
  return <main className="shell"><header className="topbar"><div><p className="eyebrow">Operations control</p><h1>Attention centre</h1><p className="muted">Live learner signals from ticket, SLA, learning-access, and collection records. Resolve the learner action; signals clear automatically.</p></div><a className="button secondary" href="/tickets">Open learner queue</a></header>
    <section className="alertSummary" aria-label="Alert summary"><div><span>Urgent</span><strong>{counts.urgent}</strong><small>Needs action now</small></div><div><span>Attention</span><strong>{counts.attention}</strong><small>Review today</small></div><div><span>Updates</span><strong>{counts.info}</strong><small>Recent ownership changes</small></div></section>
    <section className="card alertPanel"><div className="tableHeading"><div><p className="eyebrow">Live operations feed</p><h2>{alerts.length ? `${alerts.length} learner alert${alerts.length === 1 ? "" : "s"}` : "Everything is clear"}</h2></div></div>{alerts.length ? <div className="alertList">{alerts.map((item) => <a className={`alertRow alert-${item.severity}`} href={`/tickets/${encodeURIComponent(item.ticketId)}`} key={item.id}><span className={`statusBadge alertBadge-${item.severity}`}>{item.severity}</span><div><strong>{item.title}</strong><p>{item.reference} · {item.learnerName}</p><small>{item.detail}</small></div><em>{item.action} →</em></a>)}</div> : <div className="empty"><h2>No active learner alerts</h2><p className="muted">New learner replies, SLA risk, pending LMS access, and due collections will appear here automatically.</p></div>}</section>
  </main>;
}
