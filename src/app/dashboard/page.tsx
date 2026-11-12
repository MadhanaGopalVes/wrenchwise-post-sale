import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { logout } from "@/app/auth/actions";
import { GroupMailComposer } from "@/app/dashboard/GroupMailComposer";
import { listUsers, readSession } from "@/lib/auth";
import { canAccessOperations } from "@/lib/roles";
import { canManageTicketCommunication, canViewTicket, checkOnboardingSla, communicationHealth, isCustomerWaiting, isOnboardingSlaBreached, listTickets } from "@/lib/tickets";
import { isTrainerCentralConfigured } from "@/lib/trainercentral";
import { hasSharedZohoConnection, hasZohoConnection } from "@/lib/zoho";

type WorkspaceCard = { title: string; detail: string; href: string; action: string };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ zoho?: string; zohoError?: string; zohoRequired?: string; trainerCentral?: string; trainerCentralError?: string; groupEmail?: string; groupEmailError?: string; groupSent?: string; groupFailed?: string }> }) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  if (user.role === "admin" || user.role === "ops_manager") await checkOnboardingSla();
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
  const { zoho, zohoError, zohoRequired, trainerCentral, trainerCentralError, groupEmail, groupEmailError, groupSent, groupFailed } = await searchParams;
  const needsZoho = user.role !== "admin" && !(await hasZohoConnection(user.email));
  if (needsZoho) return <main className="shell"><header className="topbar"><div><p className="homeKicker">WrenchWise Post-Sale</p><h1>Connect Zoho Mail to continue</h1><p className="muted">This is mandatory before any workspace tab is available.</p></div><form action={logout}><button className="secondary" type="submit">Sign out</button></form></header><section className="card mandatoryGate"><p className="homeKicker">Action required</p><h2>Connect your Zoho Mail account now</h2><p>Your account is active, but Operations access stays locked until your company Zoho Mail identity is connected.</p>{(zohoError || zohoRequired) && <p className="error">{zohoError ?? "Zoho connection is required before continuing."}</p>}<a className="button" href="/api/zoho/connect">Connect Zoho Mail</a></section></main>;
  const visible = tickets.filter((ticket) => canViewTicket(ticket, user));
  const groupMailReady = canAccessOperations(user.role) && await hasZohoConnection(user.email);
  const groupRecipients = groupMailReady ? visible.filter((ticket) => canManageTicketCommunication(ticket, user)).map((ticket) => ({ id: ticket.id, name: ticket.studentName, email: ticket.email, batch: ticket.onboarding.batchAssignment })) : [];
  const mine = visible.filter((ticket) => ticket.opsOwnerEmail === user.email || ticket.salesOwnerEmail === user.email);
  const unassigned = visible.filter((ticket) => !ticket.opsOwnerEmail);
  const waiting = visible.filter(isCustomerWaiting);
  const overdue = visible.filter((ticket) => isOnboardingSlaBreached(ticket.createdAt, Boolean(ticket.onboarding.updatedAt)));
  const accessPending = visible.filter((ticket) => ticket.onboarding.batchId && ticket.trainerCentral.status !== "enrolled");
  const salesAction = visible.filter((ticket) => ticket.workItems?.some((item) => item.type === "sales_clarification" && item.status === "open"));
  const roleWorkspace = user.role === "admin" ? {
    label: "Control centre", title: "Organisation operations", description: "Keep learner delivery, team ownership, integrations, and historic data healthy.",
    metrics: [["Live learner work", visible.length, "Across all teams"], ["Unassigned", unassigned.length, "Needs an owner"], ["Onboarding risk", overdue.length, "SLA attention"], ["Learning access", accessPending.length, "Batch assigned, access pending"]],
    cards: [{ title: "Team & roles", detail: "Review active staff, workload, and ownership continuity.", href: "/admin/users", action: "Manage team" }, { title: "Historic records", detail: "Review staged learners, corrections, and migration progress.", href: "/admin/data-import", action: "Open historic records" }, { title: "Connections", detail: "Review database, mailbox, and learning connection health.", href: "/admin/integrations", action: "Review connections" }, { title: "Performance", detail: "Review operational and collections trends.", href: "/analytics", action: "Open performance" }],
  } : user.role === "ops_manager" || user.role === "operations" ? {
    label: "Operations control", title: "Team work and learner exceptions", description: "Assign the right owner, remove blockers, and keep every learner on track.",
    metrics: [["Live queue", visible.length, "Learners requiring review"], ["Unassigned", unassigned.length, "Assign an Operations owner"], ["Customer waiting", waiting.length, "A response is needed"], ["Overdue", overdue.length, "Review SLA risk"]],
    cards: [{ title: "Learner queue", detail: "Allocate work and resolve operational exceptions.", href: "/tickets?queue=live", action: "Open live queue" }, { title: "Attention centre", detail: "Review replies, SLA warnings, learning and payment risks.", href: "/operations/alerts", action: "Review attention" }, { title: "Team & roles", detail: "Review agent workload and update active Operations access.", href: "/admin/users", action: "Manage team" }, { title: "Performance", detail: "Review team response, collection and delivery patterns.", href: "/analytics", action: "Open performance" }],
  } : user.role === "ops_associate" ? {
    label: "My work", title: "Learners assigned to you", description: "Start with the learner who needs your response or delivery action now.",
    metrics: [["My active work", mine.filter((ticket) => ticket.status !== "onboarded").length, "Action required"], ["Learner waiting", mine.filter(isCustomerWaiting).length, "Reply first"], ["Delivery due", mine.filter((ticket) => ticket.status === "new" || ticket.status === "pending_clarity").length, "Onboarding or clarity"], ["Learning access", mine.filter((ticket) => ticket.onboarding.batchId && ticket.trainerCentral.status !== "enrolled").length, "Check course access"]],
    cards: [{ title: "My learner work", detail: "Open your action-first learner workbench.", href: "/tickets", action: "Open my work" }, { title: "Learner inbox", detail: "Review learner messages and response context.", href: "/tickets/inbox", action: "Open inbox" }, { title: "Attention centre", detail: "See your own operational alerts and due work.", href: "/operations/alerts", action: "Open attention" }, { title: "Learner search", detail: "Find an assigned learner by name or Student ID.", href: "/search", action: "Find learner" }],
  } : user.role === "sales_manager" || user.role === "management" ? {
    label: "Sales recovery", title: "Sales actions and ownership recovery", description: "Resolve Sales clarifications and return learner records to Operations with a clear answer.",
    metrics: [["Sales actions", salesAction.length, "Clarifications awaiting Sales"], ["My learner records", mine.length, "Current Sales ownership"], ["Unassigned operations", unassigned.length, "Recovery needs attention"], ["Learner waiting", waiting.length, "Review shared learner context"]],
    cards: [{ title: "Sales action queue", detail: "Review learners where Sales clarification or ownership is required.", href: "/tickets?queue=all", action: "Open sales actions" }, { title: "New enrolment", detail: "Create a structured handover for a closed sale.", href: "/sales", action: "Create enrolment" }, { title: "Learner search", detail: "Find learner sale history and existing context.", href: "/search", action: "Find learner" }, { title: "Performance", detail: "Review permitted recovery and team performance signals.", href: "/analytics", action: "Open performance" }],
  } : {
    label: "Sales work", title: "Your learner commitments", description: "Review the learners assigned to you and respond when Operations needs Sales context.",
    metrics: [["My learner records", mine.length, "Current Sales ownership"], ["Sales actions", salesAction.length, "Clarification required"], ["Learner waiting", mine.filter(isCustomerWaiting).length, "Review context"], ["New enrolments", 0, "Create a handover when a sale closes"]],
    cards: [{ title: "My learner actions", detail: "Open learner records where Sales response is required.", href: "/tickets?queue=all", action: "Open learner actions" }, { title: "New enrolment", detail: "Create a clean Operations handover after a closed sale.", href: "/sales", action: "Create enrolment" }, { title: "Learner search", detail: "Find an assigned learner and their sale context.", href: "/search", action: "Find learner" }],
  };
  const [primaryCard, ...supportCards] = roleWorkspace.cards;
  return (
    <main className="shell operationsHome">
      <header className="homeHero">
        <div>
          <p className="homeContext">{roleWorkspace.label}</p>
          <h1>{roleWorkspace.title}</h1>
          <p>{roleWorkspace.description}</p>
        </div>
        <div className="homeHeroActions">
          <a className="button" href={primaryCard.href}>{primaryCard.action}</a>
          <form action={logout}><button className="secondary" type="submit">Sign out</button></form>
        </div>
      </header>
      {zoho === "connected" && <p className="notice">Zoho Mail is connected. Operations can now send ticket email.</p>}
      {zohoError && <p className="error">Zoho setup could not continue: {zohoError}</p>}
      {trainerCentral === "connected" && <p className="notice">TrainerCentral is connected. Operations can now grant course access.</p>}
      {trainerCentralError && <p className="error">TrainerCentral setup could not continue: {trainerCentralError}</p>}
      {groupEmail === "sent" && <p className="notice">Group email completed: {Number(groupSent ?? 0)} sent{Number(groupFailed ?? 0) ? `, ${Number(groupFailed)} not sent` : ""}. Review an individual learner record for any failed send.</p>}
      {groupEmailError && <p className="error">Group email was not sent: {groupEmailError}</p>}
      <section className="homeEvidence" aria-label="Current learner evidence">
        <span>{visible.length} learner record{visible.length === 1 ? "" : "s"} in your view</span>
        <span>{waiting.length} waiting for a response</span>
        <span>{unassigned.length} without an Operations owner</span>
      </section>
      <section className="roleMetricGrid homeMetricGrid" aria-label="Current signals">
        {roleWorkspace.metrics.map(([label, value, detail]) => <a key={label} href="/tickets?queue=all" className="roleMetric"><span>{label}</span><strong>{value}</strong><small>{detail}</small></a>)}
      </section>
      <section className="homePriorityGrid" aria-label="Priority work">
        <article className="homePriority">
          <div><p className="homeContext">Next move</p><h2>{primaryCard.title}</h2><span>{primaryCard.detail}</span></div>
          <a className="button" href={primaryCard.href}>{primaryCard.action}</a>
        </article>
        <article className="homePulse">
          <p className="homeContext">Today</p>
          <h2>Operating health</h2>
          <dl><div><dt>Learner waiting</dt><dd>{waiting.length}</dd></div><div><dt>Onboarding risk</dt><dd>{overdue.length}</dd></div><div><dt>Learning access</dt><dd>{accessPending.length}</dd></div></dl>
        </article>
      </section>
      {canAccessOperations(user.role) && (groupMailReady ? <GroupMailComposer recipients={groupRecipients} /> : <section className="groupMailPanel"><div className="workspaceSectionHeading"><div><p className="eyebrow">Operations communication</p><h2>Message a learner group</h2><p>Connect your own Zoho mailbox before sending a learner group message.</p></div><a className="button" href="/api/zoho/connect?returnTo=/dashboard">Connect Zoho Mail</a></div></section>)}
      <section className="homeToolsHeading">
        <div><h2>Choose a work area</h2><p>Open the area that matches the decision or action in front of you.</p></div>
        <a className="button secondary" href="/tickets">Open learner queue</a>
      </section>
      <section className="roleActionGrid" aria-label="Role workspace actions">
        {supportCards.map((card: WorkspaceCard) => <article className="roleAction" key={card.title}><div><span>{roleWorkspace.label}</span><h2>{card.title}</h2><p>{card.detail}</p></div><a className="button secondary" href={card.href}>{card.action}</a></article>)}
        {user.role === "admin" && <article className="roleAction"><div><span>Organisation health</span><h2>{mailHealth?.connected ?? 0}/{mailHealth?.agents ?? 0} agent mailboxes connected</h2><p>{mailHealth?.failed ?? 0} failed sends. TrainerCentral is {trainerCentralReady ? "ready" : "not connected"}; Zoho is {zohoHealthy ? "ready" : "not connected"}.</p></div><a className="button secondary" href="/admin/integrations">Review health</a></article>}
      </section>
    </main>
  );
}
