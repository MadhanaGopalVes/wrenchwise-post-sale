import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { logout } from "@/app/auth/actions";
import { listUsers, readSession } from "@/lib/auth";
import { labelForRole } from "@/lib/roles";
import { checkOnboardingSla, communicationHealth } from "@/lib/tickets";
import { isTrainerCentralConfigured } from "@/lib/trainercentral";
import { checkZohoConnection, hasZohoConnection } from "@/lib/zoho";

const modules = [
  ["Sales intake", "Structured closed-sale submissions", "/sales", "Open intake"],
  ["Operations queue", "Review submitted sale tickets", "/tickets", "View tickets"],
  ["TrainerCentral", "Learner access and enrollment status", "/tickets", "Open access"],
  ["Collections", "Manual ledger and month-on-month tracking", "#", "Coming by stage"],
  ["Common search", "Find by name, email, phone, or Student ID", "/search", "Search"],
] as const;

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ zoho?: string; zohoError?: string; zohoRequired?: string; trainerCentral?: string; trainerCentralError?: string }> }) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  if (user.role === "admin" || user.role === "ops_manager") await checkOnboardingSla();
  const visibleModules = user.role === "admin" || user.role === "management" ? modules : user.role === "ops_manager" || user.role === "operations" ? modules.filter(([name]) => ["Operations queue", "TrainerCentral", "Collections", "Common search"].includes(name)) : user.role === "ops_associate" ? modules.filter(([name]) => ["Operations queue", "TrainerCentral", "Common search"].includes(name)) : user.role === "sales_manager" ? modules.filter(([name]) => ["Sales intake", "Operations queue", "Collections", "Common search"].includes(name)) : modules.filter(([name]) => ["Sales intake", "Operations queue", "Common search"].includes(name));
  const zohoHealthy = user.role === "admin" ? await checkZohoConnection().then(() => true).catch(() => false) : null;
  const trainerCentralReady = user.role === "admin" ? await isTrainerCentralConfigured() : null;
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
      <div><p className="eyebrow">WrenchWise Post-Sale</p><h1>Good to see you, {user.fullName || user.email}</h1><p className="muted">{labelForRole(user.role)} workspace</p></div>
      <form action={logout}><button className="secondary" type="submit">Sign out</button></form>
    </header>{zoho === "connected" && <p className="notice">Zoho Mail is connected. Operations can now send ticket email.</p>}{zohoError && <p className="error">Zoho setup could not continue: {zohoError}</p>}{trainerCentral === "connected" && <p className="notice">TrainerCentral is connected. Operations can now grant course access.</p>}{trainerCentralError && <p className="error">TrainerCentral setup could not continue: {trainerCentralError}</p>}<section className="moduleGrid" aria-label="Product modules">
      {visibleModules.map(([name, description, href, action]) => <article className="card module" key={name}><span>{action}</span><h2>{name}</h2><p>{description}</p>{href !== "#" && <a className="button" href={href}>{action}</a>}</article>)}
      {user.role === "admin" && <article className="card module"><span>Administrator</span><h2>Team access</h2><p>Create Sales and Operations accounts.</p><a className="button" href="/admin/users">Manage access</a></article>}
      {user.role === "admin" && <article className="card module"><span>Administrator</span><h2>Program batches</h2><p>Create Online/Offline Morning/Evening batches for each course.</p><a className="button" href="/admin/batches">Manage batches</a></article>}
      {user.role === "admin" && <article className="card module"><span>Administrator</span><h2>Zoho Mail</h2><p>{zohoHealthy ? "Operations mailbox connected and refreshable." : "Connection needs setup or reconnection."}</p><a className="button" href="/api/zoho/connect">{zohoHealthy ? "Re-authorize Zoho Mail" : "Connect Zoho Mail"}</a></article>}
      {user.role === "admin" && mailHealth && <article className="card module"><span>Communication health</span><h2>{mailHealth.connected}/{mailHealth.agents} agent mailboxes connected</h2><p>{mailHealth.failed} failed send{mailHealth.failed === 1 ? "" : "s"}. Last learner reply: {mailHealth.latestInbound ? new Date(mailHealth.latestInbound).toLocaleString("en-IN") : "None synced yet"}.</p><a className="button secondary" href="/admin/users">Review team connections</a></article>}
      {user.role === "admin" && <article className="card module"><span>Administrator</span><h2>TrainerCentral connection</h2><p>{trainerCentralReady ? "Shared LMS connection is ready for learner enrollment." : "Connect the shared TrainerCentral academy."}</p><a className="button" href="/api/trainercentral/connect">{trainerCentralReady ? "Re-authorize TrainerCentral" : "Connect TrainerCentral"}</a></article>}
    </section></main>
  );
}
