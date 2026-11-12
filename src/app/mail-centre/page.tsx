import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { GroupMailComposer } from "@/app/dashboard/GroupMailComposer";
import { readSession } from "@/lib/auth";
import { canAccessOperations } from "@/lib/roles";
import { canManageTicketCommunication, canViewTicket, listTickets } from "@/lib/tickets";
import { hasZohoConnection } from "@/lib/zoho";

type MailCentrePageProps = { searchParams: Promise<{ groupEmail?: string; groupEmailError?: string; groupSent?: string; groupFailed?: string; zohoRequired?: string }> };

export default async function MailCentrePage({ searchParams }: MailCentrePageProps) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  if (!canAccessOperations(user.role)) redirect("/dashboard");
  const query = await searchParams;
  const mailboxReady = await hasZohoConnection(user.email);
  const recipients = mailboxReady ? (await listTickets()).filter((ticket) => canViewTicket(ticket, user) && canManageTicketCommunication(ticket, user)).map((ticket) => ({ id: ticket.id, name: ticket.studentName, email: ticket.email, batch: ticket.onboarding.batchAssignment })) : [];

  return <main className="shell mailCentre"><header className="workspaceHeader"><div><p className="workspaceOverline">Operations communication</p><h1>Mail Centre</h1><p>Send a single update to a selected learner group while keeping every learner email separate and traceable.</p></div></header>{query.groupEmail === "sent" && <p className="notice">Mail update completed: {Number(query.groupSent ?? 0)} sent{Number(query.groupFailed ?? 0) ? `, ${Number(query.groupFailed)} not sent` : ""}. Review an individual learner record for any failed send.</p>}{query.groupEmailError && <p className="error">Mail update was not sent: {query.groupEmailError}</p>}{!mailboxReady && query.zohoRequired && <p className="error">Connect Zoho Mail before sending a learner update.</p>}{mailboxReady ? <GroupMailComposer recipients={recipients} /> : <section className="groupMailPanel"><div className="workspaceSectionHeading"><div><p className="eyebrow">Your sender identity</p><h2>Connect Zoho Mail before sending</h2><p>Mail Centre sends through your own company mailbox. It does not use another employee&apos;s identity.</p></div><a className="button" href="/api/zoho/connect?returnTo=/mail-centre">Connect Zoho Mail</a></div></section>}</main>;
}
