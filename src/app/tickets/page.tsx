import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { listUsers, readSession } from "@/lib/auth";
import { canSubmitSales } from "@/lib/roles";
import { canViewTicket, checkOnboardingSla, isCustomerWaiting, isOnboardingSlaBreached, listTickets, ticketQueue, ticketStatusLabel, type TicketStatus } from "@/lib/tickets";
import { rankCommandCards } from "@/lib/operations-command";
import { getTicketCollections } from "@/lib/ticket-collections";
import { OperationsCommandCenter } from "./OperationsCommandCenter";
import { OperationsAssociateWorkbench } from "./OperationsAssociateWorkbench";

export default async function TicketsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; owner?: string; waiting?: string; queue?: string }> }) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  if (user.role === "admin" || user.role === "ops_manager") await checkOnboardingSla();
  const [{ q = "", status = "", owner = "", waiting = "", queue = "live" }, allTickets, users] = await Promise.all([searchParams, listTickets(), listUsers()]);
  const visible = allTickets.filter((ticket) => canViewTicket(ticket, user));
  const collectionRows = await Promise.all(visible.map(async (ticket) => [ticket.id, await getTicketCollections(ticket)] as const));
  const collectionsByTicket = new Map(collectionRows);
  const queueFor = (ticket: (typeof visible)[number]) => ticketQueue(ticket) === "live" || collectionsByTicket.get(ticket.id)?.installments.some((item) => item.status === "pending" || item.status === "overdue") ? "live" : "monitoring";
  const needle = q.trim().toLowerCase();
  const tickets = visible.filter((ticket) => (queue === "all" || queueFor(ticket) === queue) && (!status || ticket.status === status) && (!owner || (owner === "mine" ? ticket.opsOwnerEmail === user.email || ticket.salesOwnerEmail === user.email : !ticket.opsOwnerEmail)) && (!waiting || isCustomerWaiting(ticket)) && (!needle || [ticket.studentName, ticket.email, ticket.phone, ticket.reference, ticket.studentId].some((value) => value.toLowerCase().includes(needle)))).sort((left, right) => Number(isCustomerWaiting(right)) - Number(isCustomerWaiting(left)) || right.createdAt.localeCompare(left.createdAt));
  const names = new Map(users.map((person) => [person.email, person.fullName || person.email]));
  const canSeeWorkload = ["admin", "ops_manager", "operations"].includes(user.role);
  const operationsWorkload = users.filter((person) => person.active && person.role === "ops_associate").map((person) => {
    const owned = visible.filter((ticket) => ticket.opsOwnerEmail === person.email);
    return { person, total: owned.length, overdue: owned.filter((ticket) => isOnboardingSlaBreached(ticket.createdAt, Boolean(ticket.onboarding.updatedAt))).length, waiting: owned.filter(isCustomerWaiting).length };
  });
  const commandCards = canSeeWorkload ? rankCommandCards(visible.filter((ticket) => queueFor(ticket) === "live"), names) : [];
  if (user.role === "ops_associate") {
    const assigned = visible.filter((ticket) => ticket.opsOwnerEmail === user.email);
    return <OperationsAssociateWorkbench userName={user.fullName} assigned={assigned} live={assigned.filter((ticket) => queueFor(ticket) === "live")} monitoring={assigned.filter((ticket) => queueFor(ticket) === "monitoring")} names={names} />;
  }
  const salesWorkspace = ["sales", "sales_associate", "sales_manager"].includes(user.role);
  const queueTitle = salesWorkspace ? "Sales action queue" : "Learner queue";
  const queueDescription = salesWorkspace ? "Learners that need Sales ownership, clarification, or a handover response." : "Prioritise learner work by ownership, response state, delivery risk, and payment follow-up.";
  const nextActionFor = (ticket: (typeof tickets)[number]) => isCustomerWaiting(ticket) ? "Reply to learner" : !ticket.opsOwnerEmail ? "Assign Operations owner" : ticket.status === "new" ? "Start onboarding" : ticket.status === "pending_clarity" ? "Resolve clarification" : ticket.onboarding.batchId && ticket.trainerCentral.status !== "enrolled" ? "Review learning access" : "Review learner record";
  const liveCount = visible.filter((ticket) => queueFor(ticket) === "live").length;
  const waitingCount = visible.filter(isCustomerWaiting).length;
  const unassignedCount = visible.filter((ticket) => !ticket.opsOwnerEmail).length;
  const myWorkCount = visible.filter((ticket) => ticket.opsOwnerEmail === user.email || ticket.salesOwnerEmail === user.email).length;
  const monitoringCount = visible.filter((ticket) => queueFor(ticket) === "monitoring").length;
  const filtered = Boolean(q || status || owner || waiting || queue !== "live");

  return <main className="shell queueWorkspace">
    <header className="queueWorkspaceHeader">
      <div><p className="queueContext">{salesWorkspace ? "Sales recovery" : canSeeWorkload ? "Operations control" : "Learner work"}</p><h1>{queueTitle}</h1><p className="muted">{queueDescription}</p></div>
      <div className="queueHeaderActions"><a className="button secondary" href="/search">Search learner</a>{canSubmitSales(user.role) && <a className="button" href="/sales">New enrolment</a>}</div>
    </header>

    <section className="queueSavedViews" aria-label="Saved learner views">
      <a className={queue === "live" && !owner && !waiting ? "active" : ""} href="/tickets?queue=live"><span>Live work</span><strong>{liveCount}</strong><small>Needs a next step</small></a>
      <a className={waiting ? "active" : ""} href="/tickets?queue=live&waiting=1"><span>Waiting on learner</span><strong>{waitingCount}</strong><small>Reply is due</small></a>
      {canSeeWorkload ? <a className={owner === "unassigned" ? "active" : ""} href="/tickets?queue=live&owner=unassigned"><span>Unassigned</span><strong>{unassignedCount}</strong><small>Needs an owner</small></a> : <a className={queue === "all" && !owner && !waiting ? "active" : ""} href="/tickets?queue=all"><span>All learners</span><strong>{visible.length}</strong><small>Full record history</small></a>}
      <a className={owner === "mine" ? "active" : ""} href="/tickets?queue=all&owner=mine"><span>{salesWorkspace ? "My learner records" : "My work"}</span><strong>{myWorkCount}</strong><small>Owned by you</small></a>
      <a className={queue === "monitoring" ? "active" : ""} href="/tickets?queue=monitoring"><span>Monitoring</span><strong>{monitoringCount}</strong><small>No action due now</small></a>
    </section>

    <section className="queueFilterPanel" aria-labelledby="queue-filter-heading">
      <div className="queueFilterHeading"><div><h2 id="queue-filter-heading">Find the right learner</h2><p>Search by learner identity, then narrow the current worklist.</p></div>{filtered && <a href="/tickets">Clear filters</a>}</div>
      <form className="queueFilters" method="get"><label>Queue<select name="queue" defaultValue={queue}><option value="live">Live queue</option><option value="monitoring">Resolved / monitoring</option><option value="all">All learner records</option></select></label><label className="queueSearchField">Search learners<input name="q" defaultValue={q} placeholder="Name, email, phone, reference or student ID" /></label><label>Status<select name="status" defaultValue={status}><option value="">All statuses</option>{(["new", "onboarded", "future_onboarding", "pending_clarity"] as TicketStatus[]).map((value) => <option key={value} value={value}>{ticketStatusLabel(value)}</option>)}</select></label><label>Ownership<select name="owner" defaultValue={owner}><option value="">All owners</option><option value="mine">My tickets</option><option value="unassigned">Unassigned</option></select></label><label>Reply state<select name="waiting" defaultValue={waiting}><option value="">Any reply state</option><option value="1">Learner waiting</option></select></label><button type="submit">Show worklist</button></form>
    </section>

    <section className="card tablePanel learnerQueueTable"><div className="tableHeading"><div><p className="queueContext">Current worklist</p><h2>{salesWorkspace ? "Learners needing Sales context" : "Learners requiring attention"}</h2></div><span className="muted">Showing {tickets.length} of {visible.length} learner records</span></div>{tickets.length ? <div className="tableScroll"><table><thead><tr><th>Learner</th><th>Work state</th><th>Next action</th><th>Owner</th><th>Status</th></tr></thead><tbody>{tickets.map((ticket) => <tr key={ticket.id} className={isOnboardingSlaBreached(ticket.createdAt, Boolean(ticket.onboarding.updatedAt)) ? "queueRowRisk" : isCustomerWaiting(ticket) ? "queueRowWaiting" : undefined}><td><a className="learnerLink" href={`/tickets/${ticket.id}`}><span className="avatar">{ticket.studentName.slice(0, 1).toUpperCase()}</span><span><strong>{ticket.studentName}</strong><small className="ticketId"><span>{ticket.reference}</span><span>{ticket.studentId}</span></small></span></a><small className="queueLearnerMeta"><span>{ticket.program}</span><span>{ticket.email}</span></small></td><td><strong>{ticket.status === "onboarded" ? "Delivery complete" : ticket.onboarding.batchId ? "Batch assigned" : "Delivery not started"}</strong><small>{ticket.trainerCentral.status === "enrolled" ? "Learning access active" : "Learning access needs review"}</small></td><td><a className="queueActionLink" href={`/tickets/${ticket.id}`}>{nextActionFor(ticket)}</a><small>{isOnboardingSlaBreached(ticket.createdAt, Boolean(ticket.onboarding.updatedAt)) ? "SLA overdue" : isCustomerWaiting(ticket) ? "Learner is waiting" : "Open learner record"}</small></td><td>{ticket.opsOwnerEmail ? names.get(ticket.opsOwnerEmail) ?? ticket.opsOwnerEmail : "Unassigned"}<small>{ticket.salesOwnerEmail ? `Sales: ${names.get(ticket.salesOwnerEmail) ?? ticket.salesOwnerEmail}` : "No Sales owner"}</small></td><td><span className={`statusBadge status-${ticket.status}`}>{ticketStatusLabel(ticket.status)}</span>{isCustomerWaiting(ticket) && <small className="customerWaiting">Learner waiting</small>}{isOnboardingSlaBreached(ticket.createdAt, Boolean(ticket.onboarding.updatedAt)) && <small className="slaWarning">SLA overdue</small>}</td></tr>)}</tbody></table></div> : <div className="empty"><h2>{visible.length ? "No learners match this view" : "No learner records yet"}</h2><p className="muted">{visible.length ? "Try another saved view or clear the current filters." : "New sales will appear here with their Operations owner."}</p></div>}</section>

    {canSeeWorkload && <OperationsCommandCenter cards={commandCards} />}
    {canSeeWorkload && <section className="workloadPanel"><div className="workloadHeading"><div><p className="queueContext">Manager view</p><h2>Operations workload</h2></div><span><a href="/tickets?owner=unassigned">{unassignedCount} unassigned ticket{unassignedCount === 1 ? "" : "s"}</a><a href="/operations/recovery">Recovery view</a></span></div>{operationsWorkload.length ? <div className="workloadGrid">{operationsWorkload.map(({ person, total, overdue, waiting }) => <div className="workloadCard" key={person.email}><strong>{person.fullName}</strong><span>{total} assigned</span><small><span>{overdue ? `${overdue} overdue` : "No overdue onboarding"}</span><span>{waiting ? `${waiting} learner waiting` : "No learner waiting"}</span></small></div>)}</div> : <p className="muted">No active Operations Associates yet. The Operations Manager can work unassigned tickets until the team is added.</p>}</section>}
  </main>;
}
