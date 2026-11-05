import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { logout } from "@/app/auth/actions";
import { saveSlaPolicy } from "@/app/admin/integrations/actions";
import { listUsers, readSession } from "@/lib/auth";
import { database } from "@/lib/database";
import { listRecoveryJobs } from "@/lib/operations-core";
import { isRazorpayConfigured } from "@/lib/razorpay";
import { listTickets } from "@/lib/tickets";
import { isTrainerCentralConfigured } from "@/lib/trainercentral";
import { hasSharedZohoConnection, hasZohoConnection, zohoConnectionReady } from "@/lib/zoho";
import { listSlaPolicies } from "@/lib/sla-policies";

type HealthState = "ready" | "action";

function HealthCard({ title, state, detail, action }: { title: string; state: HealthState; detail: string; action?: { href: string; label: string } }) {
  return <article className={`connectionCard connection-${state}`}><div><span className={`statusBadge ${state === "ready" ? "status-onboarded" : "status-pending_clarity"}`}>{state === "ready" ? "Ready" : "Action required"}</span><h2>{title}</h2><p>{detail}</p></div>{action && <a className={state === "ready" ? "button secondary" : "button"} href={action.href}>{action.label}</a>}</article>;
}

export default async function IntegrationHealthPage({ searchParams }: { searchParams: Promise<{ sla?: string; slaError?: string }> }) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/dashboard");

  const [users, tickets, trainerCentralConfigured, sharedZohoConnected, slaPolicies, recoveryJobs, query] = await Promise.all([
    listUsers(),
    listTickets(),
    isTrainerCentralConfigured(),
    hasSharedZohoConnection(),
    listSlaPolicies(),
    listRecoveryJobs(),
    searchParams,
  ]);
  const operationsPeople = users.filter((candidate) => ["ops_manager", "ops_associate", "operations"].includes(candidate.role));
  const perUserConnections = await Promise.all(operationsPeople.map(async (candidate) => hasZohoConnection(candidate.email)));
  const connectedPeople = perUserConnections.filter(Boolean).length;
  const failedSends = tickets.flatMap((ticket) => ticket.communications.filter((message) => message.direction === "outbound" && message.status === "failed").map((message) => ({ id: ticket.id, reference: ticket.reference, subject: message.subject || "Untitled email" })));
  const failedEnrollments = tickets.filter((ticket) => ticket.trainerCentral.status === "failed").map((ticket) => ({ id: ticket.id, reference: ticket.reference }));
  const databaseReady = Boolean(database());
  const razorpayReady = isRazorpayConfigured();
  const sharedZohoReady = zohoConnectionReady() && sharedZohoConnected;
  const teamMailboxReady = operationsPeople.length === 0 || connectedPeople === operationsPeople.length;
  const readyConnections = [databaseReady, razorpayReady, sharedZohoReady, teamMailboxReady, trainerCentralConfigured].filter(Boolean).length;
  const failedRecoveryJobs = recoveryJobs.filter((job) => job.status === "failed");
  const activeRecoveryJobs = recoveryJobs.filter((job) => ["pending", "retrying", "processing"].includes(job.status));

  return <main className="shell connectionsWorkspace"><header className="workspaceTitlebar"><div><span className="workspaceOverline">Administrator controls</span><h1>Integration centre</h1><p>See only stored readiness and recorded recoverable work. Credentials remain server-side; opening this page never probes a provider or sends a learner message.</p></div><div className="workspaceActionRow"><a className="button secondary" href="/operations/recovery">Recovery centre</a><a className="button secondary" href="/admin/users">Team & roles</a><form action={logout}><button className="secondary" type="submit">Sign out</button></form></div></header>
    <section className="connectionSummary" aria-label="Connection and recovery summary">
      <div><span>Services ready</span><strong>{readyConnections}/5</strong><small>stored configuration and grants</small></div>
      <a href="#failed-sends"><span>Failed emails</span><strong>{failedSends.length}</strong><small>recoverable learner messages</small></a>
      <a href="#failed-enrollments"><span>Failed LMS access</span><strong>{failedEnrollments.length}</strong><small>learner enrollment issues</small></a>
      <a href="#recovery-work"><span>Recovery work</span><strong>{failedRecoveryJobs.length + activeRecoveryJobs.length}</strong><small>{failedRecoveryJobs.length} need manual review</small></a>
    </section>
    <section className="connectionsSection"><div className="connectionsSectionHeading"><div><span className="sectionLabel">Service readiness</span><h2>Connection status</h2><p>These are the stored portal states. A connection can be ready here while its external provider is temporarily unavailable.</p></div><a className="button secondary" href="/admin/users">Review team access</a></div><div className="connectionGrid" aria-label="Integration readiness">
      <HealthCard title="Neon database" state={databaseReady ? "ready" : "action"} detail={databaseReady ? "The portal is using PostgreSQL for production data." : "Local file storage is active. Do not deploy production without DATABASE_URL."} />
      <HealthCard title="Razorpay Payment Links" state={razorpayReady ? "ready" : "action"} detail={razorpayReady ? "Server-side API, webhook verification, and the production database are configured. Payment status remains recorded in the learner ledger." : "Add the Razorpay key ID, key secret, webhook secret, and Neon connection only in deployment settings."} action={{ href: "/collections", label: "Review collections" }} />
      <HealthCard title="Operations Zoho mailbox" state={sharedZohoReady ? "ready" : "action"} detail={sharedZohoReady ? "OAuth credentials and a stored Operations refresh token are present." : "Add Zoho OAuth environment values or reconnect the Operations mailbox."} action={{ href: "/api/zoho/connect", label: sharedZohoConnected ? "Re-authorize Zoho Mail" : "Connect Zoho Mail" }} />
      <HealthCard title="Operations team mailboxes" state={teamMailboxReady ? "ready" : "action"} detail={operationsPeople.length === 0 ? "No Operations users have been added yet." : `${connectedPeople} of ${operationsPeople.length} Operations users have connected their own mailbox. Learner email is sent only from the assigned Operations owner.`} action={{ href: "/admin/users", label: "Review team access" }} />
      <HealthCard title="TrainerCentral" state={trainerCentralConfigured ? "ready" : "action"} detail={trainerCentralConfigured ? "The shared LMS OAuth grant is stored server-side and can enroll learners from assigned batches." : "TrainerCentral configuration or the shared OAuth grant needs attention."} action={{ href: "/api/trainercentral/connect", label: trainerCentralConfigured ? "Re-authorize TrainerCentral" : "Connect TrainerCentral" }} />
    </div></section>
    <section className="connectionsOperationsGrid"><section className="connectionsPolicyPanel"><div><span className="sectionLabel">Lifecycle control</span><h2>SLA policies</h2><p>These targets drive Operations Manager escalation. They do not change learner history or close records.</p></div>{query.slaError && <p className="error">{query.slaError}</p>}{query.sla && <p className="notice">SLA policy saved.</p>}<div className="slaPolicyList">{slaPolicies.map((policy) => <form action={saveSlaPolicy} className="slaPolicyRow" key={policy.key}><input type="hidden" name="key" value={policy.key} /><input type="hidden" name="label" value={policy.label} /><strong>{policy.label}</strong><label>Target minutes<input name="targetMinutes" type="number" min="15" max="10080" defaultValue={policy.targetMinutes} required /></label><label>Escalation minutes<input name="escalationMinutes" type="number" min="15" max="20160" defaultValue={policy.escalationMinutes} required /></label><label className="checkboxLabel"><input name="active" type="checkbox" defaultChecked={policy.active} /> Active</label><button type="submit">Save</button></form>)}</div></section><aside className="connectionsRule" id="pending-enrollments"><span className="sectionLabel">Operating rule</span><h2>What ready means</h2><p>Ready means the portal has the required server-side configuration and stored connection. Provider availability can still change, so sends and enrollments remain recorded on their ticket and can be retried safely there.</p></aside></section>
    <section className="connectionsRecovery" id="recovery-work"><div className="connectionsSectionHeading"><div><span className="sectionLabel">Recoverable work</span><h2>Integration recovery queue</h2><p>Failed jobs require a deliberate Administrator or Operations Manager review. Active jobs are already following their recorded retry schedule.</p></div><a className="button secondary" href="/operations/recovery">Open recovery centre</a></div>{recoveryJobs.length ? <div className="tableScroll"><table><thead><tr><th>Work type</th><th>State</th><th>Attempts</th><th>Created</th><th>Safe next step</th></tr></thead><tbody>{recoveryJobs.slice(0, 8).map((job) => <tr key={job.id}><td>{job.jobType.replaceAll("_", " ")}</td><td><span className={`statusBadge recoveryStatus-${job.status}`}>{job.status}</span></td><td>{job.attempts} / 5</td><td>{new Date(job.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</td><td>{job.status === "failed" ? "Review and retry deliberately" : "Wait for the recorded retry"}</td></tr>)}</tbody></table></div> : <div className="connectionsEmpty">No integration jobs are waiting for recovery.</div>}</section>
    <section className="connectionsRecovery" id="failed-sends"><div className="connectionsSectionHeading"><div><span className="sectionLabel">Learner communication</span><h2>Failed learner email</h2><p>Open the ticket to review or retry an individual learner message. Sensitive provider error payloads are never exposed here.</p></div><span className="tableCount">{failedSends.length}</span></div>{failedSends.length ? <div className="tableScroll"><table><thead><tr><th>Ticket</th><th>Message</th><th>Recorded state</th><th>Action</th></tr></thead><tbody>{failedSends.map((item, index) => <tr key={`${item.id}-${index}`}><td>{item.reference}</td><td>{item.subject}</td><td>Delivery failed — review the ticket timeline</td><td><a className="button secondary" href={`/tickets/${encodeURIComponent(item.id)}`}>Open ticket</a></td></tr>)}</tbody></table></div> : <div className="connectionsEmpty">No failed learner emails are waiting for review.</div>}</section>
    <section className="connectionsRecovery" id="failed-enrollments"><div className="connectionsSectionHeading"><div><span className="sectionLabel">LMS recovery</span><h2>Failed TrainerCentral enrollment</h2><p>Open the learner ticket to review the recorded enrollment failure. Provider response text remains within the restricted learner audit trail.</p></div><span className="tableCount">{failedEnrollments.length}</span></div>{failedEnrollments.length ? <div className="tableScroll"><table><thead><tr><th>Ticket</th><th>Recorded state</th><th>Action</th></tr></thead><tbody>{failedEnrollments.map((item) => <tr key={item.id}><td>{item.reference}</td><td>Enrollment failed — review the ticket timeline</td><td><a className="button secondary" href={`/tickets/${encodeURIComponent(item.id)}`}>Open ticket</a></td></tr>)}</tbody></table></div> : <div className="connectionsEmpty">No failed LMS enrollments are waiting for review.</div>}</section>
  </main>;
}
