import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { logout } from "@/app/auth/actions";
import { readSession } from "@/lib/auth";
import { labelForRole } from "@/lib/roles";

const modules = [
  ["Sales intake", "Structured closed-sale submissions", "/sales", "Open intake"],
  ["Operations queue", "Review submitted sale tickets", "/tickets", "View tickets"],
  ["Onboarding", "Tickets, calls, checklists, and next actions", "#", "Coming by stage"],
  ["TrainerCentral", "Learner access and enrollment status", "#", "Coming by stage"],
  ["Collections", "Manual ledger and month-on-month tracking", "#", "Coming by stage"],
  ["Common search", "Find by name, email, phone, or Student ID", "/search", "Search"],
] as const;

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ zoho?: string; zohoError?: string }> }) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  const visibleModules = user.role === "admin" || user.role === "management" ? modules : user.role === "ops_manager" || user.role === "operations" ? modules.filter(([name]) => ["Operations queue", "Onboarding", "TrainerCentral", "Collections", "Common search"].includes(name)) : user.role === "ops_associate" ? modules.filter(([name]) => ["Operations queue", "Onboarding", "TrainerCentral", "Common search"].includes(name)) : user.role === "sales_manager" ? modules.filter(([name]) => ["Sales intake", "Operations queue", "Collections", "Common search"].includes(name)) : modules.filter(([name]) => ["Sales intake", "Operations queue", "Common search"].includes(name));
  const { zoho, zohoError } = await searchParams;
  return (
    <main className="shell"><header className="topbar">
      <div><p className="eyebrow">WrenchWise Post-Sale</p><h1>Good to see you, {user.fullName || user.email}</h1><p className="muted">{labelForRole(user.role)} workspace</p></div>
      <form action={logout}><button className="secondary" type="submit">Sign out</button></form>
    </header>{zoho === "connected" && <p className="notice">Zoho Mail is connected. Operations can now send ticket email.</p>}{zohoError && <p className="error">Zoho setup could not continue: {zohoError}</p>}<section className="moduleGrid" aria-label="Product modules">
      {visibleModules.map(([name, description, href, action]) => <article className="card module" key={name}><span>{action}</span><h2>{name}</h2><p>{description}</p>{href !== "#" && <a className="button" href={href}>{action}</a>}</article>)}
      {user.role === "admin" && <article className="card module"><span>Administrator</span><h2>Team access</h2><p>Create Sales and Operations accounts.</p><a className="button" href="/admin/users">Manage access</a></article>}
      {user.role === "admin" && <article className="card module"><span>Administrator</span><h2>Zoho Mail</h2><p>Authorize the Operations mailbox once.</p><a className="button" href="/api/zoho/connect">Connect Zoho Mail</a></article>}
    </section></main>
  );
}
