import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { readSession } from "@/lib/auth";
import { hasZohoConnection } from "@/lib/zoho";
import { canSubmitSales } from "@/lib/roles";
import { canViewTicket, checkOnboardingSla, listTickets, ticketStatusLabel } from "@/lib/tickets";

export default async function TicketsPage() {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  if (user.role !== "admin" && !(await hasZohoConnection(user.email))) redirect("/dashboard?zohoRequired=1");
  if (user.role === "admin" || user.role === "ops_manager") await checkOnboardingSla();
  const tickets = (await listTickets()).filter((ticket) => canViewTicket(ticket, user));
  return (
    <main className="shell">
      <header className="topbar"><div><p className="eyebrow">Operations queue</p><h1>Sales tickets</h1><p className="muted">{tickets.length} ticket{tickets.length === 1 ? "" : "s"} · Current onboarding status and ownership</p></div><a className="button secondary" href="/dashboard">Back to dashboard</a></header>
      {tickets.length === 0 ? <section className="card empty"><h2>No tickets yet</h2><p className="muted">Tickets visible to this role will appear here.</p>{canSubmitSales(user.role) && <a className="button" href="/sales">Submit a sale</a>}</section> : <section className="ticketList" aria-label="Operations tickets">{tickets.map((ticket) => <a className="card ticketRow" href={`/tickets/${ticket.id}`} key={ticket.id}><div className="ticketMain"><span className="ticketId">{ticket.reference}</span><h2>{ticket.studentName}</h2><p>{ticket.program}</p><small>{ticket.studentId}</small></div><div className="ticketContact"><span>Email</span><strong>{ticket.email}</strong><span>Phone</span><strong>{ticket.phone}</strong></div><div className="ticketMeta"><span className={`statusBadge status-${ticket.status}`}>{ticketStatusLabel(ticket.status)}</span><span>{ticket.opsOwnerEmail ? `Assigned to ${ticket.opsOwnerEmail}` : "Unassigned"}</span><time dateTime={ticket.createdAt}>{new Date(ticket.createdAt).toLocaleDateString("en-IN")}</time></div></a>)}</section>}
    </main>
  );
}
