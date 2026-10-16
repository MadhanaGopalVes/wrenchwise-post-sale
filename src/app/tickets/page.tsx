import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { listUsers, readSession } from "@/lib/auth";
import { hasZohoConnection } from "@/lib/zoho";
import { canSubmitSales } from "@/lib/roles";
import { canViewTicket, checkOnboardingSla, isOnboardingSlaBreached, listTickets, ticketStatusLabel, type TicketStatus } from "@/lib/tickets";

export default async function TicketsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; owner?: string }> }) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  if (user.role !== "admin" && !(await hasZohoConnection(user.email))) redirect("/dashboard?zohoRequired=1");
  if (user.role === "admin" || user.role === "ops_manager") await checkOnboardingSla();
  const [{ q = "", status = "", owner = "" }, allTickets, users] = await Promise.all([searchParams, listTickets(), listUsers()]);
  const visible = allTickets.filter((ticket) => canViewTicket(ticket, user));
  const needle = q.trim().toLowerCase();
  const tickets = visible.filter((ticket) => (!status || ticket.status === status) && (!owner || (owner === "mine" ? ticket.opsOwnerEmail === user.email || ticket.salesOwnerEmail === user.email : !ticket.opsOwnerEmail)) && (!needle || [ticket.studentName, ticket.email, ticket.phone, ticket.reference, ticket.studentId].some((value) => value.toLowerCase().includes(needle))));
  const names = new Map(users.map((person) => [person.email, person.fullName || person.email]));
  return <main className="shell"><header className="topbar"><div><h1>Operations queue</h1><p className="muted">Learner onboarding and ownership</p></div>{canSubmitSales(user.role) && <a className="button" href="/sales">Submit a sale</a>}</header>
    <section className="statsRow" aria-label="Ticket status overview">{(["new", "onboarded", "future_onboarding", "pending_clarity"] as TicketStatus[]).map((value) => <a className={`stat stat-${value}`} key={value} href={`/tickets?status=${value}`}><span>{ticketStatusLabel(value)}</span><strong>{visible.filter((ticket) => ticket.status === value).length}</strong></a>)}</section>
    <form className="queueFilters" method="get"><label>Search tickets<input name="q" defaultValue={q} placeholder="Name, email, phone or reference" /></label><label>Status<select name="status" defaultValue={status}><option value="">All statuses</option>{(["new", "onboarded", "future_onboarding", "pending_clarity"] as TicketStatus[]).map((value) => <option key={value} value={value}>{ticketStatusLabel(value)}</option>)}</select></label><label>Ownership<select name="owner" defaultValue={owner}><option value="">All owners</option><option value="mine">My tickets</option><option value="unassigned">Unassigned</option></select></label><button type="submit">Apply filters</button>{(q || status || owner) && <a href="/tickets">Clear</a>}</form>
    <section className="card tablePanel"><div className="tableHeading"><h2>Tickets</h2><span className="muted">{tickets.length} of {visible.length}</span></div>{tickets.length ? <div className="tableScroll"><table><thead><tr><th>Learner and reference</th><th>Program</th><th>Operations owner</th><th>Status</th></tr></thead><tbody>{tickets.map((ticket) => <tr key={ticket.id}><td><a className="learnerLink" href={`/tickets/${ticket.id}`}><span className="avatar">{ticket.studentName.slice(0, 1).toUpperCase()}</span><span><strong>{ticket.studentName}</strong><small className="ticketId">{ticket.reference}</small></span></a><small>{ticket.email}</small><small>{ticket.phone}</small></td><td>{ticket.program}<small>{ticket.studentId}</small></td><td>{ticket.opsOwnerEmail ? names.get(ticket.opsOwnerEmail) ?? ticket.opsOwnerEmail : "Unassigned"}<small>{new Date(ticket.createdAt).toLocaleDateString("en-IN")}</small></td><td><span className={`statusBadge status-${ticket.status}`}>{ticketStatusLabel(ticket.status)}</span>{isOnboardingSlaBreached(ticket.createdAt, Boolean(ticket.onboarding.updatedAt)) && <small className="slaWarning">Onboarding overdue · 4h+</small>}</td></tr>)}</tbody></table></div> : <div className="empty"><h2>{visible.length ? "No tickets match these filters" : "No tickets yet"}</h2><p className="muted">{visible.length ? "Try a different name, status or owner." : "New sales will appear here with their Operations owner."}</p></div>}</section>
  </main>;
}
