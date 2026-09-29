import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { readSession } from "@/lib/auth";
import { canViewTicket, listTickets } from "@/lib/tickets";

export default async function TicketsPage() {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  const tickets = (await listTickets()).filter((ticket) => canViewTicket(ticket, user) && (!["sales", "sales_associate"].includes(user.role) || ticket.salesOwnerEmail === user.email) && (user.role !== "ops_associate" || ticket.opsOwnerEmail === user.email));
  return (
    <main className="shell">
      <header className="topbar"><div><p className="eyebrow">Operations queue</p><h1>Sales tickets</h1><p className="muted">New submissions waiting for validation.</p></div><a className="button secondary" href="/dashboard">Back to dashboard</a></header>
      {tickets.length === 0 ? <section className="card empty"><h2>No tickets yet</h2><p className="muted">Tickets visible to this role will appear here.</p><a className="button" href="/sales">Submit a sale</a></section> : <section className="ticketList">{tickets.map((ticket) => <a className="card ticketRow" href={`/tickets/${ticket.id}`} key={ticket.id}><div><span className="ticketId">{ticket.reference} · {ticket.studentId}</span><h2>{ticket.studentName}</h2><p className="muted">{ticket.program} · {ticket.email}</p></div><div className="ticketMeta"><strong>{ticket.opsOwnerEmail ? `Assigned · ${ticket.opsOwnerEmail}` : ticket.status}</strong><span>{new Date(ticket.createdAt).toLocaleDateString("en-IN")}</span></div></a>)}</section>}
    </main>
  );
}
