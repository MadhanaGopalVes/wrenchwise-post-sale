import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { logout } from "@/app/auth/actions";
import { saveSlaPolicy } from "@/app/admin/integrations/actions";
import { listUsers, readSession } from "@/lib/auth";
import { database } from "@/lib/database";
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

  const [users, tickets, trainerCentralConfigured, sharedZohoConnected, slaPolicies, query] = await Promise.all([
    listUsers(),
    listTickets(),
    isTrainerCentralConfigured(),
    hasSharedZohoConnection(),
    listSlaPolicies(),
    searchParams,
  ]);
  const operationsPeople = users.filter((candidate) => ["ops_manager", "ops_associate", "operations"].includes(candidate.role));
  const perUserConnections = await Promise.all(operationsPeople.map(async (candidate) => hasZohoConnection(candidate.email)));
  const connectedPeople = perUserConnections.filter(Boolean).length;
  const failedSends = tickets.flatMap((ticket) => ticket.communications.filter((message) => message.direction === "outbound" && message.status === "failed").map((message) => ({ id: ticket.id, reference: ticket.reference, subject: message.subject || "Untitled email", error: message.error || "Delivery failed" })));
  const failedEnrollments = tickets.filter((ticket) => ticket.trainerCentral.status === "failed").map((ticket) => ({ id: ticket.id, reference: ticket.reference, error: ticket.trainerCentral.error || "Enrollment failed" }));
  const pendingEnrollments = tickets.filter((ticket) => ticket.trainerCentral.status === "invited").length;
  const databaseReady = Boolean(database());
  const sharedZohoReady = zohoConnectionReady() && sharedZohoConnected;
  const teamMailboxReady = operationsPeople.length === 0 || connectedPeople === operationsPeople.length;
  const readyConnections = [databaseReady, sharedZohoReady, teamMailboxReady, trainerCentralConfigured].filter(Boolean).length;

  return <main className="shell connectionsWorkspace"><header className="workspaceTitlebar"><div><span className="workspaceOverline">Administrator controls</span><h1>Connections</h1><p>Stored configuration, access readiness, and recoverable work. Credentials remain server-side; this page never exposes secrets or performs a slow provider probe.</p></div><div className="workspaceActionRow"><a className="button secondary" href="/admin/users">Team & roles</a><form action={logout}><button className="secondary" type="submit">Sign out</button></form></div></header>
    <section className="connectionSummary" aria-label="Connection and recovery summary">
      <div><span>Services ready</span><strong>{readyConnections}/4</strong><small>stored configuration and grants</small></div>
      <a href="#failed-sends"><span>Failed emails</span><strong>{failedSends.length}</strong><small>recoverable learner messages</small></a>
      <a href="#failed-enrollments"><span>Failed LMS access</span><strong>{failedEnrollments.length}</strong><small>learner enrollment issues</small></a>
      <a href="#pending-enrollments"><span>Pending LMS</span><strong>{pendingEnrollments}</strong><small>awaiting verification</small></a>
    </section>
    <section className="connectionsSection"><div className="connectionsSectionHeading"><div><span className="sectionLabel">Service readiness</span><h2>Connection status</h2><p>These are the stored portal states. A connection can be ready here while its external provider is temporarily unavailable.</p></div><a className="button secondary" href="/admin/users">Review team access</a></div><div className="connectionGrid" aria-label="Integration readiness">
      <HealthCard title="Neon database" state={databaseReady ? "ready" : "action"} detail={databaseReady ? "The portal is using PostgreSQL for production data." : "Local file storage is active. Do not deploy production without DATABASE_URL."} />
      <HealthCard title="Operations Zoho mailbox" state={sharedZohoReady ? "ready" : "action"} detail={sharedZohoReady ? "OAuth credentials and a stored Operations refresh token are present." : "Add Zoho OAuth environment values or reconnect the Operations mailbox."} action={{ href: "/api/zoho/connect", label: sharedZohoConnected ? "Re-authorize Zoho Mail" : "Connect Zoho Mail" }} />
      <HealthCard title="Operations team mailboxes" state={teamMailboxReady ? "ready" : "action"} detail={operationsPeople.length === 0 ? "No Operations users have been added yet." : `${connectedPeople} of ${operationsPeople.length} Operations users have connected their own mailbox. Learner email is sent only from the assigned Operations owner.`} action={{ href: "/admin/users", label: "Review team access" }} />
      <HealthCard title="TrainerCentral" state={trainerCentralConfigured ? "ready" : "action"} detail={trainerCentralConfigured ? "The shared LMS OAuth grant is stored server-side and can enroll learners from assigned batches." : "TrainerCentral configuration or the shared OAuth grant needs attention."} action={{ href: "/api/trainercentral/connect", label: trainerCentralConfigured ? "Re-authorize TrainerCentral" : "Connect TrainerCentral" }} />
    </div></section>
    <section className="connectionsOperationsGrid"><section className="connectionsPolicyPanel"><div><span className="sectionLabel">Lifecycle control</span><h2>SLA policies</h2><p>These targets drive Operations Manager escalation. They do not change learner history or close records.</p></div>{query.slaError && <p className="error">{query.slaError}</p>}{query.sla && <p className="notice">SLA policy saved.</p>}<div className="slaPolicyList">{slaPolicies.map((policy) => <form action={saveSlaPolicy} className="slaPolicyRow" key={policy.key}><input type="hidden" name="key" value={policy.key} /><input type="hidden" name="label" value={policy.label} /><strong>{policy.label}</strong><label>Target minutes<input name="targetMinutes" type="number" min="15" max="10080" defaultValue={policy.targetMinutes} required /></label><label>Escalation minutes<input name="escalationMinutes" type="number" min="15" max="20160" defaultValue={policy.escalationMinutes} required /></label><label className="checkboxLabel"><input name="active" type="checkbox" defaultChecked={policy.active} /> Active</label><button type="submit">Save</button></form>)}</div></section><aside className="connectionsRule" id="pending-enrollments"><span className="sectionLabel">Operating rule</span><h2>What ready means</h2><p>Ready means the portal has the required server-side configuration and stored connection. Provider availability can still change, so sends and enrollments remain recorded on their ticket and can be retried safely there.</p></aside></section>
    <section className="connectionsRecovery" id="failed-sends"><div className="connectionsSectionHeading"><div><span className="sectionLabel">Recoverable work</span><h2>Failed learner email</h2><p>Open the ticket to review or retry an individual learner message.</p></div><span className="tableCount">{failedSends.length}</span></div>{failedSends.length ? <div className="tableScroll"><table><thead><tr><th>Ticket</th><th>Message</th><th>Reason</th><th>Action</th></tr></thead><tbody>{failedSends.map((item, index) => <tr key={`${item.id}-${index}`}><td>{item.reference}</td><td>{item.subject}</td><td>{item.error}</td><td><a className="button secondary" href={`/tickets/${encodeURIComponent(item.id)}`}>Open ticket</a></td></tr>)}</tbody></table></div> : <div className="connectionsEmpty">No failed learner emails are waiting for review.</div>}</section>
    <section className="connectionsRecovery" id="failed-enrollments"><div className="connectionsSectionHeading"><div><span className="sectionLabel">Recoverable work</span><h2>Failed TrainerCentral enrollment</h2><p>Open the learner ticket to review the recorded enrollment failure.</p></div><span className="tableCount">{failedEnrollments.length}</span></div>{failedEnrollments.length ? <div className="tableScroll"><table><thead><tr><th>Ticket</th><th>Reason</th><th>Action</th></tr></thead><tbody>{failedEnrollments.map((item) => <tr key={item.id}><td>{item.reference}</td><td>{item.error}</td><td><a className="button secondary" href={`/tickets/${encodeURIComponent(item.id)}`}>Open ticket</a></td></tr>)}</tbody></table></div> : <div className="connectionsEmpty">No failed LMS enrollments are waiting for review.</div>}</section>
  </main>;
}
