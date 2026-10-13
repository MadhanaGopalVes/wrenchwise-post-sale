import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { EmailComposer } from "@/app/tickets/EmailComposer";
import { commentOnTicket, updateStatus } from "@/app/tickets/actions";
import { OnboardingForm } from "@/app/tickets/OnboardingForm";
import { readSession } from "@/lib/auth";
import { listBatches } from "@/lib/batches";
import { canCommentTicket, canManageTicketCommunication, canViewTicket, getTicket, ticketStatusLabel } from "@/lib/tickets";

type TicketPageProps = { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; comment?: string; status?: string; onboarding?: string; onboardingError?: string; emailError?: string; emailDraft?: string; emailSent?: string }> };

export default async function TicketPage({ params, searchParams }: TicketPageProps) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  if (user.role !== "admin" && !user.zohoConnectedAt) redirect("/dashboard?zohoRequired=1");
  const ticket = await getTicket((await params).id);
  if (!ticket) notFound();
  if (!canViewTicket(ticket, user)) redirect("/dashboard");
  const { error, comment, status, onboarding, onboardingError, emailError, emailDraft, emailSent } = await searchParams;
  const canCompose = canManageTicketCommunication(ticket, user);
  const canChangeStatus = ["admin", "ops_manager", "operations"].includes(user.role) || (user.role === "ops_associate" && ticket.opsOwnerEmail === user.email);
  const batches = canChangeStatus ? await listBatches(ticket.programKey) : [];
  return (
    <main className="shell"><header className="topbar"><div><p className="eyebrow">Shared ticket</p><h1>{ticket.studentName}</h1><p className="muted">{ticket.reference} · {ticket.studentId} · {ticketStatusLabel(ticket.status)}</p></div><a className="button secondary" href="/tickets">Back to tickets</a></header>
      <section className="detailGrid"><article className="card detailCard"><h2>Sale details</h2><p className="notice">Sales details are locked after submission. Add a comment for corrections or context.</p>{canChangeStatus ? <form action={updateStatus} className="statusForm"><input type="hidden" name="ticketId" value={ticket.id} /><label>Ticket status<select name="status" defaultValue={ticket.status}><option value="new">New</option><option value="onboarded">Onboarded</option><option value="future_onboarding">Future Onboarding</option><option value="pending_clarity">Pending Clarity</option></select></label><button type="submit">Update status</button></form> : <p className="muted">Status: {ticketStatusLabel(ticket.status)}</p>}{status && <p className="notice">Status updated.</p>}<dl><dt>Ticket reference</dt><dd>{ticket.reference}</dd><dt>Email</dt><dd>{ticket.email}</dd><dt>Phone</dt><dd>{ticket.phone}</dd><dt>Program</dt><dd>{ticket.program}</dd><dt>Program fee</dt><dd>₹{(ticket.programFeePaise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</dd><dt>Agreed fee</dt><dd>₹{(ticket.agreedPricePaise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</dd><dt>Discount</dt><dd>₹{(ticket.discountPaise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</dd><dt>Initial payment</dt><dd>₹{(ticket.initialPaymentPaise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</dd><dt>Payment ID</dt><dd>{ticket.paymentId || "Not provided"}</dd><dt>Commitment</dt><dd>{ticket.paymentCommitment}</dd><dt>Sales owner</dt><dd>{ticket.salesOwnerEmail}</dd><dt>Ops owner</dt><dd>{ticket.opsOwnerEmail || "Waiting for Ops Associate access"}</dd></dl></article><article className="card detailCard"><h2>Onboarding activity</h2>{error && <p className="error">{error}</p>}{comment && <p className="notice">Comment added.</p>}<div className="timeline">{ticket.activity.slice().reverse().map((item) => <div className="timelineItem" key={item.id}><strong>{item.type}</strong><p>{item.body}</p><span>{item.actor} · {new Date(item.createdAt).toLocaleString("en-IN")}</span></div>)}</div>{canCommentTicket(ticket, user) ? <form action={commentOnTicket}><input type="hidden" name="ticketId" value={ticket.id} /><label>Add comment<textarea name="body" rows={3} required /></label><button type="submit">Add comment</button></form> : <p className="muted">View-only access for this ticket.</p>}</article></section>
      {(canCompose || ticket.communications.length > 0) && <section className="card communicationCard"><h2>Operations communication</h2>{canCompose ? <><p className="muted">Only Operations can see message contents and attachments.</p>{emailError && <p className="error">{emailError}</p>}{emailDraft && <p className="notice">Email draft saved.</p>}{emailSent && <p className="notice">Email sent through Zoho Mail.</p>}<EmailComposer ticketId={ticket.id} studentEmail={ticket.email} /></> : <><p className="muted">Communication is restricted to the Operations team.</p></>}{canCompose && ticket.communications.length > 0 && <div className="communicationList">{ticket.communications.slice().reverse().map((message) => <article className="communicationItem" key={message.id}><strong>{message.status} · To: {message.toAddress}</strong><p>{message.subject}</p><span>{message.actor} · {new Date(message.createdAt).toLocaleString("en-IN")}{message.attachmentNames.length ? ` · Attachments: ${message.attachmentNames.join(", ")}` : ""}</span></article>)}</div>}</section>}
      {canChangeStatus && <OnboardingForm ticketId={ticket.id} programName={ticket.program} onboarding={ticket.onboarding} batches={batches} />}{onboardingError && <p className="error">{onboardingError}</p>}{onboarding && <p className="notice">Onboarding update saved.</p>}
    </main>
  );
}
