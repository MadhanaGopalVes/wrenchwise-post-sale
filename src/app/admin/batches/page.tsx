import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { addBatch, archiveBatchAction, syncTrainerCentralCourseCatalog, updateBatchAction } from "@/app/admin/batches/actions";
import { canAccessOperations, canManageBatches } from "@/lib/roles";
import { hasZohoConnection } from "@/lib/zoho";
import { readSession } from "@/lib/auth";
import { batchTrainerCentralCourseIds, listBatches, type Batch } from "@/lib/batches";
import { getProgram, programs } from "@/lib/programs";
import { listTickets } from "@/lib/tickets";
import { listSyncedTrainerCentralCourses, type TrainerCentralCourse } from "@/lib/trainercentral";

function BatchFields({ batch, courses }: { batch?: Batch; courses: TrainerCentralCourse[] }) {
  return <div className="batchFormGrid">
    <label>Program<select name="programKey" required defaultValue={batch?.programKey ?? ""}><option value="" disabled>Select course</option>{programs.map((program) => <option key={program.key} value={program.key}>{program.name}</option>)}</select></label>
    <label>Batch name<input name="name" defaultValue={batch?.name} placeholder="Example: AIML October 2026" required /></label>
    <label>Start date<input name="startDate" type="date" defaultValue={batch?.startDate} required /></label>
    <label>End date<input name="endDate" type="date" defaultValue={batch?.endDate} required /></label>
    <label>College<input name="college" defaultValue={batch?.college} maxLength={160} required /></label>
    <label>TrainerCentral courses<select name="trainerCentralCourseIds" multiple size={5} defaultValue={batch ? batchTrainerCentralCourseIds(batch) : []} required>{batch && batchTrainerCentralCourseIds(batch).filter((courseId) => !courses.some((course) => course.courseId === courseId)).map((courseId) => <option key={courseId} value={courseId}>{courseId} · Current mapping</option>)}{courses.map((course) => <option key={course.courseId} value={course.courseId}>{course.courseName} · {course.trainerName} · {course.enrolledCount} enrolled</option>)}</select><small className="muted">Select every published course included in this programme or bundle. Access is granted to all selected courses together.</small></label>
    <label>Delivery mode<select name="mode" defaultValue={batch?.mode ?? "online"}><option value="online">Online</option><option value="offline">Offline</option></select></label>
    <label>Course format<select name="deliveryType" defaultValue={batch?.deliveryType ?? "live"}><option value="live">Live</option><option value="pre_recorded">Pre-recorded</option></select></label>
    <label>Schedule<select name="schedule" defaultValue={batch?.schedule ?? "morning"}><option value="morning">Morning</option><option value="evening">Evening</option></select></label>
  </div>;
}

export default async function BatchesPage({ searchParams }: { searchParams: Promise<{ error?: string; success?: string; count?: string }> }) {
  const admin = await readSession((await cookies()).get("ww_session")?.value);
  if (!admin) redirect("/login");
  if (!canAccessOperations(admin.role)) redirect("/dashboard");
  if (admin.role !== "admin" && !(await hasZohoConnection(admin.email))) redirect("/dashboard?zohoRequired=1");
  const canManage = canManageBatches(admin.role);
  const { error, success, count } = await searchParams;
  const [batches, tickets, courses] = await Promise.all([listBatches(undefined, true), listTickets(), listSyncedTrainerCentralCourses()]);
  const successText = success === "archived" ? "Batch archived." : success === "updated" ? "Batch updated." : success === "courses-synced" ? `${count ?? courses.length} TrainerCentral courses synchronized.` : success ? "Batch created." : "";
  const activeBatches = batches.filter((batch) => batch.active);
  const liveBatches = activeBatches.filter((batch) => batch.deliveryType === "live");
  const recordedBatches = activeBatches.filter((batch) => batch.deliveryType === "pre_recorded");
  const assignedLearners = tickets.filter((ticket) => ticket.onboarding.batchId).length;

  return <main className="shell">
    <header className="workspaceTitlebar batchPlannerHeader"><div><span className="workspaceOverline">Delivery control</span><h1>Program batches</h1><p>Create cohorts that map one sold programme or bundle to its published TrainerCentral courses. Delivery mode and format remain visible before a learner is assigned.</p></div><div className="workspaceActionRow"><a className="button secondary" href="/trainercentral">Learning access</a>{canManage && <form action={syncTrainerCentralCourseCatalog}><button type="submit">Refresh course catalog</button></form>}</div></header>
    {error && <p className="error">{error}</p>}{successText && <p className="notice">{successText}</p>}
    <section className="batchMetricStrip batchCommandStrip" aria-label="Delivery batch summary"><div><span>Active cohorts</span><strong>{activeBatches.length}</strong><small>{batches.length - activeBatches.length} archived</small></div><div><span>Live delivery</span><strong>{liveBatches.length}</strong><small>Instructor-led cohorts</small></div><div><span>Pre-recorded</span><strong>{recordedBatches.length}</strong><small>Self-paced access</small></div><div><span>Learners assigned</span><strong>{assignedLearners}</strong><small>Across active cohorts</small></div></section>
    <section className={canManage ? "batchPlannerGrid" : "batchWorkspace"}>
      {canManage && <article className="batchCreatePanel"><div className="batchSectionHeading"><div><h2>Create a delivery batch</h2><p>Map one programme or bundle to every published TrainerCentral course it includes before assigning learners.</p></div><span>New cohort</span></div>{courses.length === 0 && <p className="notice">Connect TrainerCentral and synchronize courses before creating a batch.</p>}<form action={addBatch}><BatchFields courses={courses} /><div className="batchFormActions"><button type="submit" disabled={courses.length === 0}>Create batch</button></div></form></article>}
      <article className="batchRegister"><div className="batchRegisterHeading"><div><span className="sectionLabel">Cohort register</span><h2>Delivery batches</h2><p>{batches.length} delivery cohort{batches.length === 1 ? "" : "s"}. Review mapping, format, faculty, and assigned learners in one place.</p></div><span className="tableCount">{batches.length}</span></div>{batches.length === 0 ? <p className="muted">No batches created yet.</p> : <div className="batchList">{batches.map((batch) => {
        const students = tickets.filter((ticket) => ticket.onboarding.batchId === batch.id);
        return <div className="batchRow" key={batch.id}><div><div className="batchRowHeading"><div><strong>{batch.name}</strong><span>{getProgram(batch.programKey)?.name ?? batch.programKey}</span></div><div className="batchRowMarks"><span>{batch.deliveryType === "pre_recorded" ? "Pre-recorded" : "Live"}</span><span>{batch.active ? "Active" : "Archived"}</span></div></div><dl><div><dt>Delivery</dt><dd>{batch.mode === "online" ? "Online" : "Offline"} · {batch.schedule === "morning" ? "Morning" : "Evening"}</dd></div><div><dt>Schedule</dt><dd>{batch.startDate || "No start date"} to {batch.endDate || "No end date"}</dd></div><div><dt>Faculty</dt><dd>{batch.trainer || "Trainer pending"} · {batch.college || "College pending"}</dd></div><div><dt>TrainerCentral</dt><dd>{batchTrainerCentralCourseIds(batch).join(" · ") || "Not mapped"} · {students.length} learner{students.length === 1 ? "" : "s"}</dd></div></dl>{students.length > 0 && <details><summary>View assigned learners</summary><ul>{students.map((ticket) => <li key={ticket.id}><a href={`/tickets/${ticket.id}`}>{ticket.studentName}</a> · {ticket.email}</li>)}</ul></details>}</div>
          {canManage && batch.active && <details className="batchEdit"><summary>Edit batch</summary><form action={updateBatchAction}><input type="hidden" name="id" value={batch.id} /><BatchFields batch={batch} courses={courses} /><button type="submit">Save batch</button></form><form action={archiveBatchAction}><input type="hidden" name="id" value={batch.id} /><button className="secondary" type="submit">Archive</button></form></details>}
        </div>;
      })}</div>}</article>
    </section>
  </main>;
}
