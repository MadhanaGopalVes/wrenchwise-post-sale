import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { logout } from "@/app/auth/actions";
import { listUsers, readSession } from "@/lib/auth";
import { canAccessOperations, canSubmitSales, canAccessCollections, labelForRole } from "@/lib/roles";
import { checkOnboardingSla, communicationHealth, listTickets, ticketStatusLabel, type TicketStatus } from "@/lib/tickets";
import { isTrainerCentralConfigured } from "@/lib/trainercentral";
import { hasSharedZohoConnection, hasZohoConnection } from "@/lib/zoho";

const modules = [
  ["Sales intake", "Structured closed-sale submissions", "/sales", "Open intake"],
  ["Operations queue", "Review submitted sale tickets", "/tickets", "View tickets"],
  ["TrainerCentral", "Learner access and enrollment status", "/trainercentral", "Open access"],
  ["Program batches", "Courses, schedules and learner allocation", "/admin/batches", "View batches"],
  ["Collections", "Manual ledger and month-on-month tracking", "#", "Coming by stage"],
  ["Common search", "Find by name, email, phone, or Student ID", "/search", "Search"],
] as const;

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ zoho?: string; zohoError?: string; zohoRequired?: string; trainerCentral?: string; trainerCentralError?: string }> }) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  if (user.role === "admin" || user.role === "ops_manager") await checkOnboardingSla();
  const visibleModules = modules.filter(([name]) => name === "Sales intake" ? canSubmitSales(user.role) : name === "TrainerCentral" || name === "Program batches" ? canAccessOperations(user.role) : name === "Collections" ? canAccessCollections(user.role) : true);
  const [tickets, trainerCentralReady, zohoHealthy] = await Promise.all([
    listTickets(),
    user.role === "admin" ? isTrainerCentralConfigured() : Promise.resolve(null),
    user.role === "admin" ? hasSharedZohoConnection() : Promise.resolve(null),
  ]);
  const mailHealth = user.role === "admin" ? await (async () => {
    const agents = (await listUsers()).filter((candidate) => candidate.role === "ops_associate");
    const connected = (await Promise.all(agents.map((agent) => hasZohoConnection(agent.email)))).filter(Boolean).length;
    return { agents: agents.length, connected, ...(await communicationHealth()) };
  })() : null;
  const { zoho, zohoError, zohoRequired, trainerCentral, trainerCentralError } = await searchParams;
  const needsZoho = user.role !== "admin" && !(await hasZohoConnection(user.email));
  if (needsZoho) return <main className="shell"><header className="topbar"><div><p className="eyebrow">WrenchWise Post-Sale</p><h1>Connect Zoho Mail to continue</h1><p className="muted">This is mandatory before any workspace tab is available.</p></div><form action={logout}><button className="secondary" type="submit">Sign out</button></form></header><section className="card mandatoryGate"><p className="eyebrow">Action required</p><h2>Connect your Zoho Mail account now</h2><p>Your account is active, but Operations access stays locked until your company Zoho Mail identity is connected.</p>{(zohoError || zohoRequired) && <p className="error">{zohoError ?? "Zoho connection is required before continuing."}</p>}<a className="button" href="/api/zoho/connect">Connect Zoho Mail</a></section></main>;
  return (
    <main className="shell"><header className="topbar">
      <div><h1>Good to see you, {user.fullName || user.email}</h1><p className="muted">{labelForRole(user.role)} workspace</p></div>
      <form action={logout}><button className="secondary" type="submit">Sign out</button></form>
    </header>{zoho === "connected" && <p className="notice">Zoho Mail is connected. Operations can now send ticket email.</p>}{zohoError && <p className="error">Zoho setup could not continue: {zohoError}</p>}{trainerCentral === "connected" && <p className="notice">TrainerCentral is connected. Operations can now grant course access.</p>}{trainerCentralError && <p className="error">TrainerCentral setup could not continue: {trainerCentralError}</p>}<section className="statsRow" aria-label="Onboarding overview">{(["new", "onboarded", "future_onboarding", "pending_clarity"] as TicketStatus[]).map((status) => <a key={status} href={`/tickets?status=${status}`} className="stat"><span>{ticketStatusLabel(status)}</span><strong>{tickets.filter((ticket) => ticket.status === status).length}</strong></a>)}</section><section className="moduleGrid" aria-label="Product modules">
      {visibleModules.map(([name, description, href, action]) => <article className="card module" key={name}><span>{action}</span><h2>{name}</h2><p>{description}</p>{href !== "#" && <a className="button" href={href}>{action}</a>}</article>)}
      {user.role === "admin" && <article className="card module"><span>Administrator</span><h2>Team access</h2><p>Create Sales and Operations accounts.</p><a className="button" href="/admin/users">Manage access</a></article>}
      {user.role === "admin" && <article className="card module"><span>Administrator</span><h2>Zoho Mail</h2><p>{zohoHealthy ? "Operations mailbox connected and refreshable." : "Connection needs setup or reconnection."}</p><a className="button" href="/api/zoho/connect">{zohoHealthy ? "Re-authorize Zoho Mail" : "Connect Zoho Mail"}</a></article>}
      {user.role === "admin" && mailHealth && <article className="card module"><span>Communication health</span><h2>{mailHealth.connected}/{mailHealth.agents} agent mailboxes connected</h2><p>{mailHealth.failed} failed send{mailHealth.failed === 1 ? "" : "s"}. Last learner reply: {mailHealth.latestInbound ? new Date(mailHealth.latestInbound).toLocaleString("en-IN") : "None synced yet"}.</p><a className="button secondary" href="/admin/users">Review team connections</a></article>}
      {user.role === "admin" && <article className="card module"><span>Administrator</span><h2>TrainerCentral connection</h2><p>{trainerCentralReady ? "Shared LMS connection is ready for learner enrollment." : "Connect the shared TrainerCentral academy."}</p><a className="button" href="/api/trainercentral/connect">{trainerCentralReady ? "Re-authorize TrainerCentral" : "Connect TrainerCentral"}</a></article>}
      {user.role === "admin" && <article className="card module"><span>Administrator</span><h2>Integration health</h2><p>Review database, mailbox and LMS readiness, plus recoverable failed sends and enrollments.</p><a className="button secondary" href="/admin/integrations">Open health</a></article>}
    </section></main>
  );
}
