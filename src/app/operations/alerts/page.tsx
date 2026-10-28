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
  return <main className="shell attentionWorkspace"><header className="workspaceTitlebar"><div><span className="workspaceOverline">Operations control</span><h1>Attention centre</h1><p>Live learner signals from ticket, SLA, learning access, and collection records. Finish the recommended learner action and the signal clears automatically.</p></div><a className="button secondary" href="/tickets">Open learner queue</a></header>
    <section className="attentionMetricStrip" aria-label="Attention summary"><div><span>Act now</span><strong>{counts.urgent}</strong><small>urgent learner risks</small></div><div><span>Review today</span><strong>{counts.attention}</strong><small>work requiring attention</small></div><div><span>Updates</span><strong>{counts.info}</strong><small>recent status changes</small></div></section>
    <section className="alertPanel attentionPanel"><div className="tableHeading"><div><span className="sectionLabel">Live operations feed</span><h2>{alerts.length ? `${alerts.length} learner alert${alerts.length === 1 ? "" : "s"}` : "Everything is clear"}</h2><p>{alerts.length ? "Each row is linked to the learner record where the required action can be completed." : "New learner replies, SLA risk, pending learning access, and due collections will appear here automatically."}</p></div><span className="tableCount">{alerts.length}</span></div>{alerts.length ? <div className="attentionList" role="list">{alerts.map((item) => <a className={`attentionRow alert-${item.severity}`} href={`/tickets/${encodeURIComponent(item.ticketId)}`} key={item.id} role="listitem"><span className={`statusBadge alertBadge-${item.severity}`}>{item.severity === "urgent" ? "Act now" : item.severity === "attention" ? "Review" : "Update"}</span><div className="attentionLearner"><strong>{item.learnerName}</strong><span>{item.reference}</span></div><div className="attentionReason"><strong>{item.title}</strong><p>{item.detail}</p></div><span className="attentionAction">{item.action}<span aria-hidden="true"> →</span></span></a>)}</div> : <div className="empty attentionEmpty"><h2>No active learner alerts</h2><p>New learner replies, SLA risk, pending learning access, and due collections will appear here automatically.</p></div>}</section>
  </main>;
}
