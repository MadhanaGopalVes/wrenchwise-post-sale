import { commentOnTicket, completeTicketWorkItemAction, createTicketWorkItemAction, updateStatus } from "@/app/tickets/actions";
import { HistoricCompletionStrip } from "@/app/tickets/HistoricCompletionStrip";
import { TicketBriefing } from "@/app/tickets/TicketBriefing";
import { TicketCommentComposer, TicketWorkItemForm } from "@/app/tickets/TicketCollaborationForms";
import { TicketIntelligence } from "@/app/tickets/TicketIntelligence";
import type { LocalUser } from "@/lib/auth";
import { canCommentTicket, type Ticket } from "@/lib/tickets";

type WorkItemType = "sales_clarification" | "operations_follow_up" | "collections_follow_up";
type TeamMember = { email: string; fullName: string; role: string };

export function TicketOverview({ ticket, allTickets, user, canAssign, canChangeStatus, query, membersByTeam }: { ticket: Ticket; allTickets: Ticket[]; user: LocalUser; canAssign: boolean; canChangeStatus: boolean; query: { error?: string; comment?: string; status?: string; workItem?: string; workItemError?: string; historic?: string; historicError?: string }; membersByTeam: Record<WorkItemType, TeamMember[]> }) {
  const canComment = canCommentTicket(ticket, user);
  const canRequestSalesAction = ["admin", "ops_manager", "ops_associate", "operations"].includes(user.role);
  return <>
    <TicketIntelligence ticket={ticket} />
    <TicketBriefing ticket={ticket} allTickets={allTickets} />
    <HistoricCompletionStrip ticket={ticket} canEdit={canChangeStatus} notice={query.historic} error={query.historicError} />
    <section className="workspaceSection">
      <div className="workspaceSectionHeading"><div><h2>Internal work items</h2><p>Accountable work across Sales, Operations and Collections without creating another learner ticket.</p></div></div>
      {query.workItemError && <p className="error">{query.workItemError}</p>}
      {query.workItem && <p className="notice">Work item {query.workItem === "completed" ? "completed" : "created"}.</p>}
      {(ticket.workItems?.length ?? 0) ? <div className="workItemList">{ticket.workItems!.slice().sort((a, b) => Number(a.status === "completed") - Number(b.status === "completed") || (a.dueAt ?? a.dueOn ?? "9999").localeCompare(b.dueAt ?? b.dueOn ?? "9999")).map((item) => <div className="workItemRow" key={item.id}><span className={`statusBadge ${item.status === "completed" ? "status-onboarded" : ""}`}>{item.status === "completed" ? "Completed" : "Open"}</span><div><strong>{item.title}</strong><small>{item.type.replaceAll("_", " ")} · {item.ownerEmail}{item.dueAt ? ` · due ${item.dueAt.replace("T", " at ")}` : item.dueOn ? ` · due ${item.dueOn}` : " · no due time"}</small></div>{item.status === "open" && (item.ownerEmail === user.email || canAssign) && <form action={completeTicketWorkItemAction}><input type="hidden" name="ticketId" value={ticket.id} /><input type="hidden" name="workItemId" value={item.id} /><button className="secondary" type="submit">Complete</button></form>}</div>)}</div> : <p className="muted">No internal work items are open for this learner.</p>}
      {canComment && <TicketWorkItemForm ticketId={ticket.id} membersByTeam={membersByTeam} action={createTicketWorkItemAction} />}
    </section>
    <section className="workspaceSection workspaceActivity">
      <div className="workspaceSectionHeading"><div><h2>Activity</h2><p>Internal work and learner milestones.</p></div></div>
      {query.error && <p className="error">{query.error}</p>}
      {query.comment && <p className="notice">Comment added.</p>}
      <div className="timeline">{ticket.activity.slice().reverse().map((item) => <div className="timelineItem" key={item.id}><strong>{item.type}</strong><p>{item.body}</p><span>{item.actor} · {new Date(item.createdAt).toLocaleString("en-IN")}</span></div>)}</div>
      {canComment ? <TicketCommentComposer ticketId={ticket.id} canRequestSalesAction={canRequestSalesAction} action={commentOnTicket} /> : <p className="muted">View-only access for this ticket.</p>}
    </section>
    <section className="workspaceSection saleSnapshot">
      <div className="workspaceSectionHeading"><div><h2>Sale snapshot</h2><p>Original sale facts stay visible, but are not editable after submission.</p></div></div>
      {canChangeStatus ? <form action={updateStatus} className="statusForm"><input type="hidden" name="ticketId" value={ticket.id} /><label>Current status<select name="status" defaultValue={ticket.status}><option value="new">New</option><option value="onboarded">Onboarded</option><option value="future_onboarding">Future Onboarding</option><option value="pending_clarity">Pending Clarity</option><option value="dropped_off">Dropped off</option></select></label><label>Drop-off reason <small>Required only when marking Dropped off.</small><select name="dropOffReason" defaultValue={ticket.dropOffReason ?? ""}><option value="">Select reason</option><option value="payment_issue">Payment issue</option><option value="no_response">No response</option><option value="schedule_or_batch_mismatch">Schedule or batch mismatch</option><option value="sales_expectation_mismatch">Sales expectation mismatch</option><option value="personal_reason">Personal reason</option><option value="program_change">Program change</option><option value="other">Other</option></select></label><label>Drop-off date <small>Required only when marking Dropped off.</small><input name="dropOffDate" type="date" defaultValue={ticket.dropOffDate ?? ""} /></label><label>Drop-off note<textarea name="dropOffNotes" rows={2} defaultValue={ticket.dropOffNotes ?? ""} /></label><button type="submit">Update current status</button></form> : null}
      {query.status && <p className="notice">Status updated.</p>}
      <dl className="saleFacts"><dt>Email</dt><dd>{ticket.email}</dd><dt>Phone</dt><dd>{ticket.phone}</dd><dt>Programme</dt><dd>{ticket.program}</dd><dt>Agreed fee</dt><dd>₹{(ticket.agreedPricePaise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</dd><dt>Payment plan</dt><dd>{ticket.paymentCommitment}</dd>{ticket.status === "dropped_off" && <><dt>Drop-off</dt><dd>{ticket.dropOffReason?.replaceAll("_", " ") ?? "Reason retained in historic outcome"}{ticket.dropOffDate ? ` · ${ticket.dropOffDate}` : ""}</dd></>}{ticket.historicSalesOwner && <><dt>Original Sales owner</dt><dd>{ticket.historicSalesOwner.fullName} · former staff</dd></>}<dt>Current Sales owner</dt><dd>{ticket.salesOwnerEmail}</dd></dl>
    </section>
  </>;
}
