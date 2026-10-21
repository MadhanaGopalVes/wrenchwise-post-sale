import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { matchCustomerInboxAction, syncCustomerInboxAction } from "@/app/tickets/inbox/actions";
import { readSession } from "@/lib/auth";
import { canAccessOperations } from "@/lib/roles";
import { listSharedInboxMessages, listTickets } from "@/lib/tickets";
import { hasZohoConnection } from "@/lib/zoho";

export default async function CustomerInboxPage({ searchParams }: { searchParams: Promise<{ error?: string; synced?: string; matched?: string }> }) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  if (!canAccessOperations(user.role)) redirect("/dashboard");
  if (user.role !== "admin" && !(await hasZohoConnection(user.email))) redirect("/dashboard?zohoRequired=1");
  const manager = ['admin', 'ops_manager', 'operations'].includes(user.role);
  const [messages, tickets, query] = await Promise.all([listSharedInboxMessages(), listTickets(), searchParams]);
  const visible = user.role === "ops_associate" ? messages.filter((message) => message.assignedTo === user.email) : messages;
  const unmatched = visible.filter((message) => message.matchStatus === "needs_matching");
  const matched = visible.filter((message) => message.matchStatus === "matched");
  const ticketById = new Map(tickets.map((ticket) => [ticket.id, ticket]));

  return <main className="shell"><header className="topbar"><div><p className="eyebrow">Customer communication</p><h1>Operations inbox</h1><p className="muted">Replies sent to operations@wrench-wise.com are added to the assigned ticket without changing any agent’s personal mailbox settings.</p></div>{manager && <form action={syncCustomerInboxAction}><button className="button" type="submit">Check Operations inbox</button></form>}</header>
    {query.error && <p className="error">{query.error}</p>}{query.synced && <p className="success">Inbox checked. {query.synced} new message{query.synced === "1" ? "" : "s"} found.</p>}{query.matched && <p className="success">Customer message matched and added to its ticket.</p>}
    {manager && <section className="card"><h2>How routing works</h2><p className="muted">The portal matches the ticket reference and the learner’s registered email. If either is unclear, the message waits below for you to select its ticket. It is never attached automatically when the match is uncertain.</p></section>}
    <section className="card tablePanel"><div className="tableHeading"><div><p className="eyebrow">Needs attention</p><h2>Unmatched customer messages</h2></div><span className="muted">{unmatched.length}</span></div>{unmatched.length ? <div className="tableScroll"><table><thead><tr><th>From</th><th>Subject</th><th>Received</th><th>Why it needs review</th>{manager && <th>Match ticket</th>}</tr></thead><tbody>{unmatched.map((message) => <tr key={message.messageId}><td>{message.fromAddress}</td><td>{message.subject}<small>{message.hasAttachment ? "Contains attachment — open Zoho Mail to download it." : ""}</small></td><td>{new Date(message.receivedAt).toLocaleString("en-IN")}</td><td>{message.matchReason}</td>{manager && <td><form action={matchCustomerInboxAction} className="inlineForm"><input type="hidden" name="messageId" value={message.messageId} /><select name="ticketId" defaultValue=""><option value="" disabled>Select ticket</option>{tickets.map((ticket) => <option key={ticket.id} value={ticket.id}>{ticket.reference} · {ticket.studentName}</option>)}</select><button type="submit">Match</button></form></td>}</tr>)}</tbody></table></div> : <div className="empty"><h2>Nothing needs matching</h2><p className="muted">All available customer emails have either been routed or safely ignored as internal mail.</p></div>}</section>
    <section className="card tablePanel"><div className="tableHeading"><div><p className="eyebrow">Ticket timeline</p><h2>Routed customer messages</h2></div><span className="muted">{matched.length}</span></div>{matched.length ? <div className="tableScroll"><table><thead><tr><th>From</th><th>Ticket</th><th>Owner</th><th>Subject</th><th>Received</th></tr></thead><tbody>{matched.map((message) => { const ticket = message.ticketId ? ticketById.get(message.ticketId) : undefined; return <tr key={message.messageId}><td>{message.fromAddress}</td><td>{ticket ? <a href={`/tickets/${ticket.id}`}>{ticket.reference} · {ticket.studentName}</a> : "Ticket unavailable"}</td><td>{message.assignedTo ?? "Unassigned"}</td><td>{message.subject}</td><td>{new Date(message.receivedAt).toLocaleString("en-IN")}</td></tr>; })}</tbody></table></div> : <div className="empty"><h2>No routed customer messages yet</h2><p className="muted">When a learner replies to Operations, their message will appear here and on the ticket.</p></div>}</section>
  </main>;
}
