import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { readSession } from "@/lib/auth";
import { canAccessOperations, canEditOperationsTicket } from "@/lib/roles";
import { listBatches } from "@/lib/batches";
import { listTickets } from "@/lib/tickets";
import { isTrainerCentralConfigured } from "@/lib/trainercentral";
import { importTrainerCentralAttendance } from "@/app/trainercentral/actions";

export default async function TrainerCentralPage({ searchParams }: { searchParams: Promise<{ attendance?: string; attendanceError?: string }> }) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  if (!canAccessOperations(user.role)) redirect("/dashboard");
  const [tickets, batches, connected] = await Promise.all([listTickets(), listBatches(undefined, true), isTrainerCentralConfigured()]);
  const query = await searchParams;
  const assigned = tickets.filter((ticket) => canEditOperationsTicket(user.role, user.email, ticket.opsOwnerEmail));
  const canImportAttendance = ["admin", "ops_manager", "operations"].includes(user.role);
  const enrolled = assigned.filter((ticket) => ticket.trainerCentral.status === "enrolled");
  const withoutBatch = assigned.filter((ticket) => !ticket.onboarding.batchId);
  const readyForAccess = assigned.filter((ticket) => ticket.onboarding.batchId && ticket.trainerCentral.status !== "enrolled");
  return <main className="shell learningAccessWorkspace"><header className="topbar learningAccessHeader"><div><p className="learningKicker">Learning delivery</p><h1>Learning access</h1><p className="muted">Monitor the shared academy connection, batch mapping, and the learner access actions your role is allowed to take.</p></div><a className="button secondary" href="/admin/batches">Program batches</a></header>
    <section className="learningConnection"><div><span>{connected ? "Connected academy" : "Connection required"}</span><h2>{connected ? "TrainerCentral is ready for learner access" : "TrainerCentral needs an Administrator connection"}</h2><p>{connected ? "Batch-mapped learners can be enrolled from their learner record. The portal never stores academy credentials." : "Connect the shared academy before granting learner access or refreshing documented learning data."}</p></div>{user.role === "admin" && <a className="button secondary" href="/api/trainercentral/connect">{connected ? "Re-authorize academy" : "Connect academy"}</a>}</section>
    <section className="learningAccessMetrics" aria-label="Learning access summary"><div><span>My learner scope</span><strong>{assigned.length}</strong><small>Tickets you can manage</small></div><div><span>Access active</span><strong>{enrolled.length}</strong><small>Confirmed course membership</small></div><div><span>Ready for access</span><strong>{readyForAccess.length}</strong><small>Batch assigned, not active</small></div><div><span>Batch missing</span><strong>{withoutBatch.length}</strong><small>Assign delivery first</small></div></section>
    <section className="learningAccessRegister"><div className="learningAccessHeading"><div><h2>Learner access register</h2><p>Each action opens the correct learner record: assign a mapped batch first, then grant or verify TrainerCentral access.</p></div><span>{assigned.length} ticket{assigned.length === 1 ? "" : "s"}</span></div>{assigned.length ? <div className="tableScroll"><table><thead><tr><th>Learner</th><th>Batch and mapped course</th><th>Access</th><th>Next safe action</th></tr></thead><tbody>{assigned.map((ticket) => {
      const batch = batches.find((item) => item.id === ticket.onboarding.batchId);
      return <tr key={ticket.id}><td><strong>{ticket.studentName}</strong><small>{ticket.email} · {ticket.reference}</small></td><td><strong>{batch?.name ?? "Batch not assigned"}</strong><small>{batch?.trainerCentralCourseId ? `Mapped course: ${batch.trainerCentralCourseId}` : ticket.program}</small></td><td><span className={`statusBadge lms-${ticket.trainerCentral.status}`}>{ticket.trainerCentral.status.replaceAll("_", " ")}</span></td><td><a className="button secondary smallButton" href={`/tickets/${ticket.id}#${batch ? "lms" : "onboarding"}`}>{batch ? ticket.trainerCentral.status === "enrolled" ? "Review learning" : "Manage access" : "Assign batch"}</a></td></tr>;
    })}</tbody></table></div> : <div className="empty"><h2>No assigned learners yet</h2><p className="muted">Tickets assigned to you will appear here. You can view all tickets in the Operations queue.</p><a href="/tickets">Open Operations queue</a></div>}</section>
    <section className="attendanceAudit"><div><p className="learningKicker">Attendance audit</p><h2>Import validated session attendance</h2><p>TrainerCentral supplies engagement and test reports, not a public attendance endpoint. Use the standard workbook for documented attendance; duplicate sessions are rejected.</p></div><div className="attendanceAuditAction">{query.attendanceError && <p className="error">{query.attendanceError}</p>}{query.attendance && <p className="notice">Attendance imported. Learner and Analytics views now use the validated sessions.</p>}<a className="button secondary" href="/api/trainercentral/attendance-template">Download template</a>{canImportAttendance ? <form action={importTrainerCentralAttendance} className="attendanceImportForm"><label>Completed attendance workbook<input name="attendanceWorkbook" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" required /><small>Maximum 5 MB. The Student ID must already exist in the portal.</small></label><button type="submit">Import attendance</button></form> : <p className="muted">Only an Operations Manager or Administrator may import attendance.</p>}</div></section>
  </main>;
}
