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
  return <main className="shell attentionWorkspace"><header className="workspaceTitlebar attentionTitlebar"><div><span className="workspaceOverline">Operations control</span><h1>Attention centre</h1><p>A live, prioritized view of learner risks. Complete the recommended action in the ticket and this signal clears from the centre automatically.</p></div><div className="workspaceActionRow"><a className="button secondary" href="/tickets/inbox">Open learner inbox</a><a className="button" href="/tickets">Open learner queue</a></div></header>
    <section className="attentionCommandStrip" aria-label="Attention summary"><div className="attentionMetric attentionMetric-urgent"><span>Act now</span><strong>{counts.urgent}</strong><small>Urgent learner risks</small></div><div className="attentionMetric attentionMetric-review"><span>Review today</span><strong>{counts.attention}</strong><small>Action needs to be planned</small></div><div className="attentionMetric"><span>Recent updates</span><strong>{counts.info}</strong><small>Changes recorded in the last day</small></div><div className="attentionGuide"><strong>Work one learner at a time</strong><span>Open a row, complete its next step, then return here to focus on what remains.</span></div></section>
    <section className="alertPanel attentionPanel"><div className="tableHeading"><div><span className="sectionLabel">Prioritized work</span><h2>{alerts.length ? `${alerts.length} active learner signal${alerts.length === 1 ? "" : "s"}` : "No active learner signals"}</h2><p>{alerts.length ? "Urgent work appears first. Each item explains the reason and opens the precise learner record where it can be resolved." : "New learner replies, SLA risk, access gaps, learning concerns, and EMI signals will appear here automatically."}</p></div><span className="tableCount">{alerts.length}</span></div>{alerts.length ? <div className="attentionList" role="list">{alerts.map((item, index) => <a className={`attentionRow alert-${item.severity}`} href={`/tickets/${encodeURIComponent(item.ticketId)}`} key={item.id} role="listitem"><span className="attentionRank" aria-label={`Priority ${index + 1}`}>{String(index + 1).padStart(2, "0")}</span><span className={`statusBadge alertBadge-${item.severity}`}>{item.severity === "urgent" ? "Act now" : item.severity === "attention" ? "Review" : "Update"}</span><div className="attentionLearner"><strong>{item.learnerName}</strong><span>{item.reference}</span></div><div className="attentionReason"><strong>{item.title}</strong><p>{item.detail}</p></div><span className="attentionAction">{item.action}<span aria-hidden="true"> →</span></span></a>)}</div> : <div className="empty attentionEmpty"><h2>Everything is clear</h2><p>No learner action needs intervention in the current operational scope.</p><a className="button secondary" href="/tickets">Review learner queue</a></div>}</section>
  </main>;
}
