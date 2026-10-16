import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { readSession } from "@/lib/auth";
import { canAccessOperations, canEditOperationsTicket } from "@/lib/roles";
import { listBatches } from "@/lib/batches";
import { listTickets } from "@/lib/tickets";
import { isTrainerCentralConfigured } from "@/lib/trainercentral";
import { hasZohoConnection } from "@/lib/zoho";

export default async function TrainerCentralPage() {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  if (!canAccessOperations(user.role)) redirect("/dashboard");
  if (user.role !== "admin" && !(await hasZohoConnection(user.email))) redirect("/dashboard?zohoRequired=1");
  const [tickets, batches, connected] = await Promise.all([listTickets(), listBatches(undefined, true), isTrainerCentralConfigured()]);
  const assigned = tickets.filter((ticket) => canEditOperationsTicket(user.role, user.email, ticket.opsOwnerEmail));
  return <main className="shell"><header className="topbar"><div><h1>TrainerCentral</h1><p className="muted">Batch allocation and course access for your learners.</p></div><a className="button secondary" href="/admin/batches">Program batches</a></header>
    <section className="integrationStrip"><div><strong>{connected ? "Shared academy connection configured" : "Academy connection required"}</strong><p>{connected ? "Use your portal permissions to enrol learners. The Administrator manages the academy connection." : "Ask the Administrator to connect TrainerCentral before granting learner access."}</p></div>{user.role === "admin" && <a className="button secondary" href="/api/trainercentral/connect">{connected ? "Re-authorize academy" : "Connect academy"}</a>}</section>
    <section className="card tablePanel"><div className="tableHeading"><h2>Learner access</h2><span className="muted">{assigned.length} ticket{assigned.length === 1 ? "" : "s"}</span></div>{assigned.length ? <div className="tableScroll"><table><thead><tr><th>Learner</th><th>Batch / course</th><th>LMS status</th><th>Action</th></tr></thead><tbody>{assigned.map((ticket) => {
      const batch = batches.find((item) => item.id === ticket.onboarding.batchId);
      return <tr key={ticket.id}><td><strong>{ticket.studentName}</strong><small>{ticket.email}</small><small>{ticket.reference}</small></td><td>{batch?.name ?? "Batch not assigned"}<small>{ticket.program}</small></td><td><span className={`statusBadge lms-${ticket.trainerCentral.status}`}>{ticket.trainerCentral.status.replaceAll("_", " ")}</span></td><td><a className="button secondary smallButton" href={`/tickets/${ticket.id}#${batch ? "lms" : "onboarding"}`}>{batch ? "Manage access" : "Assign batch"}</a></td></tr>;
    })}</tbody></table></div> : <div className="empty"><h2>No assigned learners yet</h2><p className="muted">Tickets assigned to you will appear here. You can view all tickets in the Operations queue.</p><a href="/tickets">Open Operations queue</a></div>}</section>
  </main>;
}
