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
  return <article className="card module"><span>{state === "ready" ? "Ready" : "Action required"}</span><h2>{title}</h2><p>{detail}</p>{action && <a className={state === "ready" ? "button secondary" : "button"} href={action.href}>{action.label}</a>}</article>;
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

  return <main className="shell"><header className="topbar"><div><p className="eyebrow">Administrator controls</p><h1>Integration health</h1><p className="muted">Stored connection state and recoverable work. This screen never exposes credentials or performs a slow live provider check.</p></div><form action={logout}><button className="secondary" type="submit">Sign out</button></form></header>
    <section className="statsRow" aria-label="Integration recovery overview">
      <a className="stat" href="#failed-sends"><span>Failed emails</span><strong>{failedSends.length}</strong></a>
      <a className="stat" href="#failed-enrollments"><span>Failed LMS access</span><strong>{failedEnrollments.length}</strong></a>
      <a className="stat" href="#pending-enrollments"><span>LMS verification pending</span><strong>{pendingEnrollments}</strong></a>
      <a className="stat" href="/admin/users"><span>Ops mailboxes connected</span><strong>{connectedPeople}/{operationsPeople.length}</strong></a>
    </section>
    <section className="moduleGrid" aria-label="Integration readiness">
      <HealthCard title="Neon database" state={databaseReady ? "ready" : "action"} detail={databaseReady ? "The portal is using PostgreSQL for production data." : "Local file storage is active. Do not deploy production without DATABASE_URL."} />
      <HealthCard title="Operations Zoho mailbox" state={zohoConnectionReady() && sharedZohoConnected ? "ready" : "action"} detail={zohoConnectionReady() && sharedZohoConnected ? "OAuth credentials and a stored Operations refresh token are present." : "Add Zoho OAuth environment values or reconnect the Operations mailbox."} action={{ href: "/api/zoho/connect", label: sharedZohoConnected ? "Re-authorize Zoho Mail" : "Connect Zoho Mail" }} />
      <HealthCard title="Operations team mailboxes" state={operationsPeople.length === 0 || connectedPeople === operationsPeople.length ? "ready" : "action"} detail={operationsPeople.length === 0 ? "No Operations users have been added yet." : `${connectedPeople} of ${operationsPeople.length} Operations users have connected their own mailbox. Learner email is sent only from the assigned Operations owner.`} action={{ href: "/admin/users", label: "Review team access" }} />
      <HealthCard title="TrainerCentral" state={trainerCentralConfigured ? "ready" : "action"} detail={trainerCentralConfigured ? "The shared LMS OAuth grant is stored server-side and can enroll learners from assigned batches." : "TrainerCentral configuration or the shared OAuth grant needs attention."} action={{ href: "/api/trainercentral/connect", label: trainerCentralConfigured ? "Re-authorize TrainerCentral" : "Connect TrainerCentral" }} />
    </section>
    <section className="card tableWrap"><p className="eyebrow">Lifecycle control</p><h2>SLA policies</h2><p className="muted">These targets drive Operations Manager escalation. They do not alter learner history or close records.</p>{query.slaError && <p className="error">{query.slaError}</p>}{query.sla && <p className="notice">SLA policy saved.</p>}<div className="slaPolicyList">{slaPolicies.map((policy) => <form action={saveSlaPolicy} className="slaPolicyRow" key={policy.key}><input type="hidden" name="key" value={policy.key} /><input type="hidden" name="label" value={policy.label} /><strong>{policy.label}</strong><label>Target minutes<input name="targetMinutes" type="number" min="15" max="10080" defaultValue={policy.targetMinutes} required /></label><label>Escalation minutes<input name="escalationMinutes" type="number" min="15" max="20160" defaultValue={policy.escalationMinutes} required /></label><label className="checkboxLabel"><input name="active" type="checkbox" defaultChecked={policy.active} /> Active</label><button type="submit">Save</button></form>)}</div></section>
    <section className="card tableWrap" id="failed-sends"><p className="eyebrow">Recoverable work</p><h2>Failed learner email</h2>{failedSends.length ? <table><thead><tr><th>Ticket</th><th>Message</th><th>Reason</th><th /></tr></thead><tbody>{failedSends.map((item, index) => <tr key={`${item.id}-${index}`}><td>{item.reference}</td><td>{item.subject}</td><td>{item.error}</td><td><a className="button secondary" href={`/tickets/${encodeURIComponent(item.id)}`}>Open ticket</a></td></tr>)}</tbody></table> : <p className="muted">No failed learner emails are waiting for review.</p>}</section>
    <section className="card tableWrap" id="failed-enrollments"><p className="eyebrow">Recoverable work</p><h2>Failed TrainerCentral enrollment</h2>{failedEnrollments.length ? <table><thead><tr><th>Ticket</th><th>Reason</th><th /></tr></thead><tbody>{failedEnrollments.map((item) => <tr key={item.id}><td>{item.reference}</td><td>{item.error}</td><td><a className="button secondary" href={`/tickets/${encodeURIComponent(item.id)}`}>Open ticket</a></td></tr>)}</tbody></table> : <p className="muted">No failed LMS enrollments are waiting for review.</p>}</section>
    <section className="card" id="pending-enrollments"><p className="eyebrow">Operating rule</p><h2>What “ready” means</h2><p>Ready means this portal has the required server-side configuration and a stored connection. Provider availability can still change, so each send and enrollment remains recorded on its ticket and can be retried safely from that ticket. The daily reply reconciliation handles inbound mail; this page gives the Administrator one place to spot work that needs attention.</p></section>
  </main>;
}
