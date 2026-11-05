import { updateHistoricLearnerContactAction } from "@/app/tickets/actions";
import { historicCompletionNeeds, type Ticket } from "@/lib/tickets";

export function HistoricCompletionStrip({ ticket, canEdit, notice, error }: { ticket: Ticket; canEdit: boolean; notice?: string; error?: string }) {
  const needs = historicCompletionNeeds(ticket);
  if (!ticket.historicMigration) return null;
  return <section className="workspaceSection historicCompletionStrip" aria-label="Historic record completion">
    <div className="workspaceSectionHeading"><div><p className="eyebrow">Historic learner migration</p><h2>Complete this learner record</h2><p>This ticket is live and unassigned. Finish only the items below; its original financial history is not rewritten.</p></div><span className={`statusBadge ${needs.length ? "collection-pending" : "status-onboarded"}`}>{needs.length ? `${needs.length} action${needs.length === 1 ? "" : "s"} left` : "Complete"}</span></div>
    {notice && <p className="notice">Historic contact details updated.</p>}{error && <p className="error">{error}</p>}
    {needs.length ? <ul className="historicCompletionList">{needs.map((need) => <li key={need.label}><span>{need.label}</span>{need.href === "#historic-contact" ? <a className="button secondary" href={need.href}>{need.action}</a> : <a className="button secondary" href={need.href}>{need.action}</a>}</li>)}</ul> : <p className="notice">All historic migration actions are complete. Continue using the normal learner workflow.</p>}
    {canEdit && <form id="historic-contact" action={updateHistoricLearnerContactAction} className="historicContactForm"><input type="hidden" name="ticketId" value={ticket.id} /><label>Learner name<input name="studentName" defaultValue={ticket.studentName} required /></label><label>Email<input name="email" type="email" defaultValue={ticket.email} required /></label><label>Phone number<input name="phone" defaultValue={ticket.phone === "Pending confirmation" || ticket.phone === "Not imported" ? "" : ticket.phone} required /></label><button type="submit">Save contact details</button></form>}
  </section>;
}
