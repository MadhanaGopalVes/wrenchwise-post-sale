import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { matchCustomerInboxAction } from "@/app/tickets/inbox/actions";
import { readSession } from "@/lib/auth";
import { canAccessOperations } from "@/lib/roles";
import { listSharedInboxMessages, listTickets } from "@/lib/tickets";

export default async function CustomerInboxPage({ searchParams }: { searchParams: Promise<{ error?: string; matched?: string }> }) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  if (!canAccessOperations(user.role)) redirect("/dashboard");
  const manager = ['admin', 'ops_manager', 'operations'].includes(user.role);
  const [messages, tickets, query] = await Promise.all([listSharedInboxMessages(), listTickets(), searchParams]);
  const visible = user.role === "ops_associate" ? messages.filter((message) => message.assignedTo === user.email) : messages;
  const unmatched = visible.filter((message) => message.matchStatus === "needs_matching");
  const matched = visible.filter((message) => message.matchStatus === "matched");
  const assigned = visible.filter((message) => Boolean(message.assignedTo));
  const ticketById = new Map(tickets.map((ticket) => [ticket.id, ticket]));

  return <main className="shell inboxWorkspace"><header className="workspaceTitlebar"><div><span className="workspaceOverline">Customer communication</span><h1>Learner inbox</h1><p>Review learner replies, resolve unclear routing, and move directly to the ticket that owns the conversation.</p></div><a className="button secondary" href="/tickets">Open learner queue</a></header>
    {query.error && <p className="error" role="alert">{query.error}</p>}{query.matched && <p className="success" role="status">Customer message matched and added to its ticket.</p>}
    <section className="inboxMetricStrip" aria-label="Inbox summary"><div><span>Needs matching</span><strong>{unmatched.length}</strong><small>{unmatched.length === 1 ? "message requires review" : "messages require review"}</small></div><div><span>Routed</span><strong>{matched.length}</strong><small>already linked to a learner</small></div><div><span>Owned</span><strong>{assigned.length}</strong><small>within the current work scope</small></div></section>
    {manager && <aside className="inboxRoutingNote"><strong>Routing safeguard</strong><p>Messages are matched by ticket reference and learner email. When either is unclear, choose the correct ticket below; personal mailboxes and ticket history remain unchanged.</p></aside>}
    <section className="tablePanel inboxTablePanel"><div className="tableHeading"><div><span className="sectionLabel">Priority list</span><h2>Messages waiting for a learner match</h2><p>Resolve these first so the learner’s conversation appears in the correct ticket timeline.</p></div><span className="tableCount">{unmatched.length}</span></div>{unmatched.length ? <div className="tableScroll"><table><thead><tr><th>Sender</th><th>Message</th><th>Received</th><th>Review reason</th>{manager && <th>Action</th>}</tr></thead><tbody>{unmatched.map((message) => <tr key={message.messageId}><td><strong>{message.fromAddress}</strong></td><td><strong>{message.subject}</strong><small>{message.hasAttachment ? "Contains attachment — open Zoho Mail to download it." : ""}</small></td><td>{new Date(message.receivedAt).toLocaleString("en-IN")}</td><td>{message.matchReason}</td>{manager && <td><form action={matchCustomerInboxAction} className="inlineForm"><input type="hidden" name="messageId" value={message.messageId} /><label className="srOnly" htmlFor={`ticket-${message.messageId}`}>Ticket for {message.subject}</label><select id={`ticket-${message.messageId}`} name="ticketId" defaultValue=""><option value="" disabled>Select learner ticket</option>{tickets.map((ticket) => <option key={ticket.id} value={ticket.id}>{ticket.reference} · {ticket.studentName}</option>)}</select><button type="submit">Link ticket</button></form></td>}</tr>)}</tbody></table></div> : <div className="empty inboxEmpty"><h2>Nothing needs matching</h2><p>All available learner emails have been routed or safely ignored as internal mail.</p></div>}</section>
    <section className="tablePanel inboxTablePanel"><div className="tableHeading"><div><span className="sectionLabel">Conversation history</span><h2>Routed learner messages</h2><p>These messages are already visible in the appropriate ticket timeline.</p></div><span className="tableCount">{matched.length}</span></div>{matched.length ? <div className="tableScroll"><table><thead><tr><th>Sender</th><th>Learner ticket</th><th>Owner</th><th>Message</th><th>Received</th></tr></thead><tbody>{matched.map((message) => { const ticket = message.ticketId ? ticketById.get(message.ticketId) : undefined; return <tr key={message.messageId}><td>{message.fromAddress}</td><td>{ticket ? <a href={`/tickets/${ticket.id}`}>{ticket.reference} · {ticket.studentName}</a> : "Ticket unavailable"}</td><td>{message.assignedTo ?? "Unassigned"}</td><td>{message.subject}</td><td>{new Date(message.receivedAt).toLocaleString("en-IN")}</td></tr>; })}</tbody></table></div> : <div className="empty inboxEmpty"><h2>No routed learner messages yet</h2><p>When a learner replies to Operations, their message will appear here and in its ticket.</p></div>}</section>
  </main>;
}
