import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { logout } from "@/app/auth/actions";
import { listUsers, readSession } from "@/lib/auth";
import { canAccessOperations, canSubmitSales, canAccessCollections, labelForRole } from "@/lib/roles";
import { checkOnboardingSla, communicationHealth, listTickets, ticketStatusLabel, type TicketStatus } from "@/lib/tickets";
import { isTrainerCentralConfigured } from "@/lib/trainercentral";
import { hasSharedZohoConnection, hasZohoConnection } from "@/lib/zoho";

const modules = [
  ["New enrolment", "Create a structured closed-sale handover", "/sales", "Create enrolment"],
  ["Learner queue", "Review active handovers and learner work", "/tickets", "Open queue"],
  ["Learning access", "Review TrainerCentral access and learner status", "/trainercentral", "Review access"],
  ["Delivery calendar", "Manage courses, schedules, and learner allocation", "/admin/batches", "Open calendar"],
  ["Collections", "Review manual ledger and monthly commitments", "#", "Available in tickets"],
  ["Learner search", "Find a learner by name, email, phone, or Student ID", "/search", "Find learner"],
] as const;

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ zoho?: string; zohoError?: string; zohoRequired?: string; trainerCentral?: string; trainerCentralError?: string }> }) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  if (user.role === "admin" || user.role === "ops_manager") await checkOnboardingSla();
  const visibleModules = modules.filter(([name]) => name === "New enrolment" ? canSubmitSales(user.role) : name === "Learning access" || name === "Delivery calendar" ? canAccessOperations(user.role) : name === "Collections" ? canAccessCollections(user.role) : true);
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
    <main className="shell operationsHome"><header className="topbar homeTopbar">
      <div><p className="eyebrow">WrenchWise · post-sale</p><h1>Operations Home</h1><p className="muted">Your active learner work, delivery handovers, and team controls.</p></div>
      <form action={logout}><button className="secondary" type="submit">Sign out</button></form>
    </header>{zoho === "connected" && <p className="notice">Zoho Mail is connected. Operations can now send ticket email.</p>}{zohoError && <p className="error">Zoho setup could not continue: {zohoError}</p>}{trainerCentral === "connected" && <p className="notice">TrainerCentral is connected. Operations can now grant course access.</p>}{trainerCentralError && <p className="error">TrainerCentral setup could not continue: {trainerCentralError}</p>}<section className="homeStatusStrip statsRow" aria-label="Learner work at a glance">{(["new", "onboarded", "future_onboarding", "pending_clarity"] as TicketStatus[]).map((status) => <a key={status} href={`/tickets?status=${status}`} className="stat"><span>{ticketStatusLabel(status)}</span><strong>{tickets.filter((ticket) => ticket.status === status).length}</strong><small>Open filtered view</small></a>)}</section><section className="homeToolsHeading"><div><p className="eyebrow">Work areas</p><h2>Choose the next task</h2></div><a href="/tickets">Open learner queue</a></section><section className="moduleGrid homeModuleGrid" aria-label="Operations tools">
      {visibleModules.map(([name, description, href, action]) => <article className="card module" key={name}><div><span>{name}</span><h2>{action}</h2><p>{description}</p></div>{href !== "#" && <a className="button secondary" href={href}>{action}</a>}</article>)}
      {user.role === "admin" && <article className="card module"><span>Administrator</span><h2>Team access</h2><p>Create Sales and Operations accounts.</p><a className="button" href="/admin/users">Manage access</a></article>}
      {user.role === "admin" && <article className="card module"><span>Administrator</span><h2>Zoho Mail</h2><p>{zohoHealthy ? "Operations mailbox connected and refreshable." : "Connection needs setup or reconnection."}</p><a className="button" href="/api/zoho/connect">{zohoHealthy ? "Re-authorize Zoho Mail" : "Connect Zoho Mail"}</a></article>}
      {user.role === "admin" && mailHealth && <article className="card module"><span>Communication health</span><h2>{mailHealth.connected}/{mailHealth.agents} agent mailboxes connected</h2><p>{mailHealth.failed} failed send{mailHealth.failed === 1 ? "" : "s"}. Last learner reply: {mailHealth.latestInbound ? new Date(mailHealth.latestInbound).toLocaleString("en-IN") : "None synced yet"}.</p><a className="button secondary" href="/admin/users">Review team connections</a></article>}
      {user.role === "admin" && <article className="card module"><span>Administrator</span><h2>TrainerCentral connection</h2><p>{trainerCentralReady ? "Shared LMS connection is ready for learner enrollment." : "Connect the shared TrainerCentral academy."}</p><a className="button" href="/api/trainercentral/connect">{trainerCentralReady ? "Re-authorize TrainerCentral" : "Connect TrainerCentral"}</a></article>}
      {user.role === "admin" && <article className="card module"><span>Administrator</span><h2>Integration health</h2><p>Review database, mailbox and LMS readiness, plus recoverable failed sends and enrollments.</p><a className="button secondary" href="/admin/integrations">Open health</a></article>}
    </section></main>
  );
}
