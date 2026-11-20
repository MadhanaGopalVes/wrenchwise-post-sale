import type { TicketCollections } from "@/lib/ticket-collections";
import { ticketTrainerCentralEnrollments, type Ticket } from "@/lib/tickets";

const money = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;

export function TicketContextRail({ ticket, collections, batchName }: { ticket: Ticket; collections: TicketCollections; batchName?: string }) {
  const trainerCentralCourses = ticketTrainerCentralEnrollments(ticket).map((enrollment) => enrollment.courseId).filter(Boolean);
  return <aside className="ticketContextRail" aria-label="Learner context">
    <section className="ticketContextIdentity"><p className="ticketContextLabel">Learner context</p><h2>Record at a glance</h2><dl><dt>Student ID</dt><dd className="ticketContextId">{ticket.studentId}</dd><dt>Programme</dt><dd>{ticket.program}</dd><dt>Batch</dt><dd>{batchName || "Not assigned"}</dd></dl></section>
    <section><h3>Current responsibility</h3><dl><dt>Lifecycle</dt><dd><span className={`statusBadge status-${ticket.status}`}>{ticket.status.replaceAll("_", " ")}</span></dd><dt>Operations</dt><dd>{ticket.opsOwnerEmail || "Unassigned"}</dd><dt>Sales</dt><dd>{ticket.salesOwnerEmail || "Not assigned"}</dd></dl></section>
    <section><h3>Payment position</h3><dl><dt>Agreed fee</dt><dd>{money(collections.agreedTotalPaise)}</dd><dt>Received</dt><dd className="positive">{money(collections.collectedPaise)}</dd><dt>Pending</dt><dd className={collections.pendingPaise ? "attention" : "positive"}>{money(collections.pendingPaise)}</dd></dl></section>
    <section><h3>TrainerCentral</h3><dl><dt>Access</dt><dd><span className={`statusBadge status-${ticket.trainerCentral.status}`}>{ticket.trainerCentral.status.replaceAll("_", " ")}</span></dd><dt>{trainerCentralCourses.length === 1 ? "Course" : "Courses"}</dt><dd>{trainerCentralCourses.join(", ") || "Not mapped"}</dd></dl></section>
  </aside>;
}
