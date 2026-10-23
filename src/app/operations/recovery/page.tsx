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
  return <main className="shell"><header className="topbar"><div><p className="eyebrow">Operations control</p><h1>Integration recovery</h1><p className="muted">Retryable portal notifications that could not be delivered. Learner email is never resent automatically from this screen.</p></div><a className="button secondary" href="/tickets">Back to queue</a></header>
    {query.error && <p className="error">{query.error}</p>}{query.retried && <p className="notice">Retry started. Refresh this page after a moment to see the result.</p>}
    <section className="card tableWrap"><p className="eyebrow">Recovery queue</p><h2>{rows.length ? `${rows.length} job${rows.length === 1 ? "" : "s"} need attention` : "No integration jobs need attention"}</h2>{rows.length ? <table><thead><tr><th>Learner record</th><th>Job</th><th>Attempts</th><th>Last result</th><th /></tr></thead><tbody>{rows.map((job) => <tr key={job.id}><td>{job.ticket ? <a href={`/tickets/${encodeURIComponent(job.ticket.id)}`}>{job.ticket.reference}</a> : job.ticketId}</td><td>{job.jobType.replaceAll("_", " ")} · {job.status}</td><td>{job.attempts}/5</td><td>{job.lastError ?? "Waiting to run"}</td><td>{job.status === "failed" && <form action={retryIntegrationJob}><input type="hidden" name="jobId" value={job.id} /><button className="secondary" type="submit">Retry now</button></form>}</td></tr>)}</tbody></table> : <p className="muted">Scheduled notifications are currently healthy.</p>}</section>
  </main>;
}
