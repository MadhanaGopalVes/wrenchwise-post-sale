import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { retryIntegrationJob } from "@/app/operations/recovery/actions";
import { readSession } from "@/lib/auth";
import { listRecoveryJobs } from "@/lib/operations-core";
import { getTicket } from "@/lib/tickets";

export default async function OperationsRecoveryPage({ searchParams }: { searchParams: Promise<{ error?: string; retried?: string }> }) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  if (!["admin", "ops_manager", "operations"].includes(user.role)) redirect("/dashboard");
  const [jobs, query] = await Promise.all([listRecoveryJobs(), searchParams]);
  const rows = await Promise.all(jobs.map(async (job) => ({ ...job, ticket: await getTicket(job.ticketId) })));
  const failedCount = rows.filter((job) => job.status === "failed").length;
  const activeCount = rows.filter((job) => ["pending", "retrying", "processing"].includes(job.status)).length;
  const affectedLearners = new Set(rows.map((job) => job.ticketId)).size;

  return (
    <main className="shell recoveryWorkspace">
      <header className="recoveryHero">
        <div>
          <p className="recoveryKicker">Operations control</p>
          <h1>Recovery centre</h1>
          <p>Review retryable integration work, open the affected learner record, and manually retry only a failed job. This page never resends learner email automatically.</p>
        </div>
        <a className="button secondary" href="/tickets">Open learner queue</a>
      </header>

      <section className="recoverySummary" aria-label="Recovery queue summary">
        <div><span>Failed jobs</span><strong>{failedCount}</strong><small>Manual retry available</small></div>
        <div><span>In progress</span><strong>{activeCount}</strong><small>Pending, retrying, or processing</small></div>
        <div><span>Affected learners</span><strong>{affectedLearners}</strong><small>Records with recoverable work</small></div>
      </section>

      {query.error && <p className="recoveryError" role="alert">{query.error}</p>}
      {query.retried && <p className="recoveryNotice" role="status">Retry started. Refresh this page after a moment to confirm the recorded result.</p>}

      <section className="recoveryPanel" aria-labelledby="recovery-jobs-heading">
        <header className="recoveryPanelHeader">
          <div>
            <p className="recoveryKicker">Recoverable work</p>
            <h2 id="recovery-jobs-heading">{rows.length ? `${rows.length} job${rows.length === 1 ? "" : "s"} need review` : "No integration jobs need attention"}</h2>
          </div>
          <p>Retry resets only a failed job. The learner ticket retains the complete communication and delivery history.</p>
        </header>

        {rows.length ? (
          <div className="recoveryTableWrap">
            <table className="recoveryTable">
              <thead><tr><th>Learner record</th><th>Integration job</th><th>State</th><th>Attempts</th><th>Last recorded result</th><th><span className="srOnly">Action</span></th></tr></thead>
              <tbody>{rows.map((job) => <tr key={job.id}>
                <td>{job.ticket ? <a className="learnerLink" href={`/tickets/${encodeURIComponent(job.ticket.id)}`}>{job.ticket.studentName}<small>{job.ticket.reference}</small></a> : <span>{job.ticketId}</span>}</td>
                <td><strong>{job.jobType.replaceAll("_", " ")}</strong></td>
                <td><span className={`statusBadge recoveryStatus-${job.status}`}>{job.status}</span></td>
                <td>{job.attempts}<span className="recoveryAttemptLimit"> / 5</span></td>
                <td><span className="recoveryErrorDetail">{job.lastError ?? "Waiting to run"}</span></td>
                <td>{job.status === "failed" && <form action={retryIntegrationJob}><input type="hidden" name="jobId" value={job.id} /><button className="secondary" type="submit">Retry job</button></form>}</td>
              </tr>)}</tbody>
            </table>
          </div>
        ) : (
          <div className="recoveryEmptyState"><h3>Nothing needs manual recovery</h3><p>Scheduled notifications and enrollment jobs have no pending or failed records to review right now.</p></div>
        )}
      </section>
    </main>
  );
}
