import { updateHistoricLearnerContactAction } from "@/app/tickets/actions";
import { historicCompletionNeeds, type Ticket } from "@/lib/tickets";

export function HistoricCompletionStrip({ ticket, canEdit, notice, error }: { ticket: Ticket; canEdit: boolean; notice?: string; error?: string }) {
  const needs = historicCompletionNeeds(ticket);
  if (!ticket.historicMigration) return null;
  const droppedOff = ticket.status === "dropped_off";
  const futureOnboarding = ticket.status === "future_onboarding";
  return <section className="workspaceSection historicCompletionStrip" aria-label="Historic record completion">
    <div className="workspaceSectionHeading"><div><p className="eyebrow">Historic learner migration</p><h2>{droppedOff ? "Dropped-off learner record" : "Complete this learner record"}</h2><p>{droppedOff ? "This learner is retained for audit history only. No batch, training-access, or EMI action is required." : futureOnboarding ? "This learner is already onboarded. Confirm the future batch and any pending EMI details from this ticket." : "This ticket is live and unassigned. Finish only the items below; its original financial history is not rewritten."}</p></div><span className={`statusBadge ${needs.length ? "collection-pending" : "status-onboarded"}`}>{droppedOff ? "Dropped off" : futureOnboarding ? "Future onboarding" : needs.length ? `${needs.length} action${needs.length === 1 ? "" : "s"} left` : "Complete"}</span></div>
    {notice && <p className="notice">Historic contact details updated.</p>}{error && <p className="error">{error}</p>}
    {droppedOff ? <p className="notice">The confirmed initial payment and drop-off reason remain in the audit record. No further learner workflow is required.</p> : needs.length ? <ul className="historicCompletionList">{needs.map((need) => <li key={need.label}><span>{need.label}</span><a className="button secondary" href={need.href}>{need.action}</a></li>)}</ul> : <p className="notice">All historic migration actions are complete. Continue using the normal learner workflow.</p>}
    {canEdit && !droppedOff && <form id="historic-contact" action={updateHistoricLearnerContactAction} className="historicContactForm"><input type="hidden" name="ticketId" value={ticket.id} /><label>Learner name<input name="studentName" defaultValue={ticket.studentName} required /></label><label>Email<input name="email" type="email" defaultValue={ticket.email} required /></label><label>Phone number<input name="phone" defaultValue={ticket.phone === "Pending confirmation" || ticket.phone === "Not imported" ? "" : ticket.phone} required /></label><button type="submit">Save contact details</button></form>}
  </section>;
}
