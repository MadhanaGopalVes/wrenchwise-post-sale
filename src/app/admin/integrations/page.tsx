import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { logout } from "@/app/auth/actions";
import { listUsers, readSession } from "@/lib/auth";
import { listIntegrationEvents, listRecoveryJobs } from "@/lib/operations-core";
import { isRazorpayConfigured } from "@/lib/razorpay";
import { isTrainerCentralConfigured } from "@/lib/trainercentral";
import { hasSharedZohoConnection, hasZohoConnection, zohoConnectionReady } from "@/lib/zoho";

type State = "ready" | "action";
function BrandMark({ service }: { service: "razorpay" | "zoho" | "trainercentral" }) { return <span className={`integrationBrand integrationBrand-${service}`} aria-hidden="true">{service === "razorpay" ? "↗" : service === "zoho" ? "◫" : "TC"}</span>; }
function serviceName(job: string) { return job === "email_notification" ? "Email delivery" : job.replaceAll("_", " "); }
function stateLabel(status: string) { return status === "succeeded" ? "Succeeded" : status === "failed" ? "Failed" : status === "retrying" ? "Retrying" : "In progress"; }
function IntegrationRow({ service, title, subtitle, state, detail, action }: { service: "razorpay" | "zoho" | "trainercentral"; title: string; subtitle: string; state: State; detail: string; action: { href: string; label: string } }) { return <article className="integrationServiceRow"><div className="integrationIdentity"><BrandMark service={service} /><div><h2>{title}</h2><p>{subtitle}</p></div></div><div><span className={`integrationState integrationState-${state}`}>{state === "ready" ? "Connected" : "Action required"}</span></div><div className="integrationDetail"><span>Recorded readiness</span><strong>{detail}</strong></div><a className={state === "ready" ? "button secondary" : "button"} href={action.href}>{action.label}</a></article>; }

export default async function IntegrationHealthPage() {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/dashboard");
  const [users, trainerCentralReady, sharedZohoConnected, recoveryJobs, events] = await Promise.all([listUsers(), isTrainerCentralConfigured(), hasSharedZohoConnection(), listRecoveryJobs(), listIntegrationEvents()]);
  const operationsPeople = users.filter((candidate) => ["ops_manager", "ops_associate", "operations"].includes(candidate.role));
  const connectedPeople = (await Promise.all(operationsPeople.map((candidate) => hasZohoConnection(candidate.email)))).filter(Boolean).length;
  const razorpayReady = isRazorpayConfigured();
  const zohoReady = zohoConnectionReady() && sharedZohoConnected;
  const teamMailboxReady = operationsPeople.length === 0 || connectedPeople === operationsPeople.length;
  const failed = recoveryJobs.filter((job) => job.status === "failed");

  return <main className="shell integrationCentre"><header className="integrationCentreHeader"><div><h1>Integration Centre</h1><p>Admin-only centre to monitor post-sale payment, learner email, and training-access integrations. Credentials remain server-side and opening this page never contacts a provider.</p></div><div className="workspaceActionRow"><a className="button secondary" href="/operations/recovery">Recovery centre</a><form action={logout}><button className="secondary" type="submit">Sign out</button></form></div></header>
    <section className="integrationServiceList" aria-label="Integration readiness">
      <IntegrationRow service="razorpay" title="Razorpay" subtitle="Payment Links" state={razorpayReady ? "ready" : "action"} detail={razorpayReady ? "API, webhook verification, and database configured" : "Server-side payment settings need review"} action={{ href: "/collections", label: "Review" }} />
      <IntegrationRow service="zoho" title="Zoho Mail" subtitle="Email (Transactional)" state={zohoReady && teamMailboxReady ? "ready" : "action"} detail={zohoReady ? `${connectedPeople} of ${operationsPeople.length} Operations mailboxes connected` : "OAuth settings or Operations mailbox need review"} action={{ href: "/api/zoho/connect", label: zohoReady ? "Review" : "Connect" }} />
      <IntegrationRow service="trainercentral" title="TrainerCentral" subtitle="Training Access" state={trainerCentralReady ? "ready" : "action"} detail={trainerCentralReady ? "Shared academy OAuth connection recorded" : "Shared academy connection needs review"} action={{ href: "/api/trainercentral/connect", label: trainerCentralReady ? "Review" : "Connect" }} />
    </section>
    <section className="integrationPanel"><header><h2>Recent operational events</h2><a href="/operations/recovery">View all events</a></header>{events.length ? <div className="tableScroll"><table><thead><tr><th>Event type</th><th>Learner ticket</th><th>Outcome</th><th>Time</th><th>Retry status</th></tr></thead><tbody>{events.map((item) => <tr key={item.id}><td>{serviceName(item.jobType)}</td><td><a href={`/tickets/${encodeURIComponent(item.ticketId)}`}>Open ticket</a></td><td><span className={`integrationOutcome integrationOutcome-${item.status}`}>{stateLabel(item.status)}</span></td><td>{new Date(item.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</td><td>{item.status === "failed" ? "Retry available" : item.attempts > 1 ? `Retried (${item.attempts - 1})` : "Not required"}</td></tr>)}</tbody></table></div> : <p className="integrationEmpty">No recorded integration event yet.</p>}</section>
    <section className="integrationPanel integrationAttention"><header><div><h2>Attention needed</h2><p>Items that failed and need a deliberate retry so learners are not affected.</p></div></header>{failed.length ? <div className="tableScroll"><table><thead><tr><th>Learner ticket</th><th>What failed</th><th>Reason</th><th>Next safe action</th></tr></thead><tbody>{failed.map((item) => <tr key={item.id}><td><a href={`/tickets/${encodeURIComponent(item.ticketId)}`}>Open ticket</a></td><td>{serviceName(item.jobType)}</td><td>Recorded attempt failed. Review the restricted recovery record for provider detail.</td><td><a className="button" href="/operations/recovery">Review and retry</a></td></tr>)}</tbody></table></div> : <p className="integrationEmpty">No failed integration work needs manual action.</p>}</section>
  </main>;
}
