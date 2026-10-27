import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { addBatch, archiveBatchAction, syncTrainerCentralCourseCatalog, updateBatchAction } from "@/app/admin/batches/actions";
import { canAccessOperations, canManageBatches } from "@/lib/roles";
import { hasZohoConnection } from "@/lib/zoho";
import { readSession } from "@/lib/auth";
import { listBatches, type Batch } from "@/lib/batches";
import { getProgram, programs } from "@/lib/programs";
import { listTickets } from "@/lib/tickets";
import { listSyncedTrainerCentralCourses, type TrainerCentralCourse } from "@/lib/trainercentral";

function BatchFields({ batch, courses }: { batch?: Batch; courses: TrainerCentralCourse[] }) {
  return <>
    <label>Program<select name="programKey" required defaultValue={batch?.programKey ?? ""}><option value="" disabled>Select course</option>{programs.map((program) => <option key={program.key} value={program.key}>{program.name}</option>)}</select></label>
    <label>Batch name<input name="name" defaultValue={batch?.name} placeholder="Example: AIML October 2026" required /></label>
    <label>Start date<input name="startDate" type="date" defaultValue={batch?.startDate} required /></label>
    <label>End date<input name="endDate" type="date" defaultValue={batch?.endDate} required /></label>
    <label>College<input name="college" defaultValue={batch?.college} maxLength={160} required /></label>
    <label>TrainerCentral course<select name="trainerCentralCourseId" defaultValue={batch?.trainerCentralCourseId ?? ""} required><option value="" disabled>Select a published course</option>{batch?.trainerCentralCourseId && !courses.some((course) => course.courseId === batch.trainerCentralCourseId) && <option value={batch.trainerCentralCourseId}>{batch.trainer} · Current mapping</option>}{courses.map((course) => <option key={course.courseId} value={course.courseId}>{course.courseName} · {course.trainerName} · {course.enrolledCount} enrolled</option>)}</select><small className="muted">The trainer is copied from TrainerCentral. ComputerScience Webinars is used when no separate speaker is listed.</small></label>
    <label>Delivery mode<select name="mode" defaultValue={batch?.mode ?? "online"}><option value="online">Online</option><option value="offline">Offline</option></select></label>
    <label>Course format<select name="deliveryType" defaultValue={batch?.deliveryType ?? "live"}><option value="live">Live</option><option value="pre_recorded">Pre-recorded</option></select></label>
    <label>Schedule<select name="schedule" defaultValue={batch?.schedule ?? "morning"}><option value="morning">Morning</option><option value="evening">Evening</option></select></label>
  </>;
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

  return <main className="shell">
    <header className="topbar"><div><h1>Program batches</h1><p className="muted">Maintain operational cohorts and map each one to its TrainerCentral course.</p></div><div className="topbarActions"><a className="button secondary" href="/trainercentral">Learner access</a>{canManage && <form action={syncTrainerCentralCourseCatalog}><button type="submit">Sync courses</button></form>}<a className="button secondary" href="/dashboard">Back to dashboard</a></div></header>
    {error && <p className="error">{error}</p>}{successText && <p className="notice">{successText}</p>}
    <section className={canManage ? "detailGrid batchWorkspace" : "batchWorkspace"}>
      {canManage && <article className="card formCard"><h2>Create batch</h2>{courses.length === 0 && <p className="notice">Connect TrainerCentral and synchronize courses before creating a batch.</p>}<form action={addBatch}><BatchFields courses={courses} /><button type="submit" disabled={courses.length === 0}>Create batch</button></form></article>}
      <article className="card detailCard"><h2>Available batches</h2>{batches.length === 0 ? <p className="muted">No batches created yet.</p> : <div className="batchList">{batches.map((batch) => {
        const students = tickets.filter((ticket) => ticket.onboarding.batchId === batch.id);
        return <div className="batchRow" key={batch.id}><div><strong>{batch.name}</strong><span>{getProgram(batch.programKey)?.name ?? batch.programKey}</span><em>{batch.deliveryType === "pre_recorded" ? "Pre-recorded" : "Live"} · {batch.mode === "online" ? "Online" : "Offline"} · {batch.schedule === "morning" ? "Morning" : "Evening"} · {batch.active ? "Active" : "Archived"}</em><span>{batch.startDate || "No start date"} to {batch.endDate || "No end date"} · {batch.trainer || "Trainer pending"} · {batch.college || "College pending"}</span><span>TrainerCentral course: {batch.trainerCentralCourseId || "Not mapped"} · {students.length} learner{students.length === 1 ? "" : "s"}</span>{students.length > 0 && <details><summary>Student list</summary><ul>{students.map((ticket) => <li key={ticket.id}><a href={`/tickets/${ticket.id}`}>{ticket.studentName}</a> · {ticket.email}</li>)}</ul></details>}</div>
          {canManage && batch.active && <details className="batchEdit"><summary>Edit batch</summary><form action={updateBatchAction}><input type="hidden" name="id" value={batch.id} /><BatchFields batch={batch} courses={courses} /><button type="submit">Save batch</button></form><form action={archiveBatchAction}><input type="hidden" name="id" value={batch.id} /><button className="secondary" type="submit">Archive</button></form></details>}
        </div>;
      })}</div>}</article>
    </section>
  </main>;
}
