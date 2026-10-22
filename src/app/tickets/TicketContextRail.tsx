import type { TicketCollections } from "@/lib/ticket-collections";
import type { Ticket } from "@/lib/tickets";

const money = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;

export function TicketContextRail({ ticket, collections, batchName }: { ticket: Ticket; collections: TicketCollections; batchName?: string }) {
  return <aside className="ticketContextRail" aria-label="Learner context"><section><h2>Learner context</h2><dl><dt>Student ID</dt><dd>{ticket.studentId}</dd><dt>Programme</dt><dd>{ticket.program}</dd><dt>Batch</dt><dd>{batchName || "Not assigned"}</dd><dt>Operations owner</dt><dd>{ticket.opsOwnerEmail || "Unassigned"}</dd></dl></section><section><h3>Payment summary</h3><dl><dt>Agreed fee</dt><dd>{money(collections.agreedTotalPaise)}</dd><dt>Received</dt><dd className="positive">{money(collections.collectedPaise)}</dd><dt>Pending</dt><dd className={collections.pendingPaise ? "attention" : "positive"}>{money(collections.pendingPaise)}</dd></dl></section><section><h3>TrainerCentral</h3><dl><dt>Access status</dt><dd><span className={`statusBadge status-${ticket.trainerCentral.status}`}>{ticket.trainerCentral.status.replaceAll("_", " ")}</span></dd><dt>Course</dt><dd>{ticket.trainerCentral.courseId || "Not mapped"}</dd></dl></section></aside>;
}
