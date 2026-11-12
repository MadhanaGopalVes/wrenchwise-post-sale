import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { GroupMailComposer } from "@/app/dashboard/GroupMailComposer";
import { retryMailCentreDelivery } from "@/app/dashboard/actions";
import { readSession } from "@/lib/auth";
import { listBatches } from "@/lib/batches";
import { canAccessOperations } from "@/lib/roles";
import { listMailCentreDeliveries } from "@/lib/tickets";
import { hasZohoConnection } from "@/lib/zoho";

type MailCentrePageProps = { searchParams: Promise<{ groupEmail?: string; groupEmailError?: string; groupSent?: string; groupFailed?: string; zohoRequired?: string; delivery?: string; deliveryError?: string; deliveryQuery?: string }> };
const deliveryLabel = (status: string) => status === "sent" ? "Accepted by Zoho" : status === "sending" ? "Sending" : status === "failed" ? "Failed" : status;

export default async function MailCentrePage({ searchParams }: MailCentrePageProps) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user) redirect("/login");
  if (!canAccessOperations(user.role)) redirect("/dashboard");
  const query = await searchParams;
  const [mailboxReady, batches, deliveries] = await Promise.all([hasZohoConnection(user.email), listBatches(), listMailCentreDeliveries(user)]);
  const needle = query.deliveryQuery?.trim().toLowerCase() ?? "";
  const visible = needle ? deliveries.filter((item) => [item.name, item.email, item.studentId, item.reference, item.subject, item.sender].some((value) => value.toLowerCase().includes(needle))) : deliveries;

  return <main className="shell mailCentre"><header className="workspaceHeader mailCentreHeader"><div><p className="workspaceOverline">Operations communication</p><h1>Mail Centre</h1><p>Authorised learner updates with controlled recipient selection, Zoho acceptance records, and learner-linked delivery activity.</p></div><nav aria-label="Mail Centre sections"><a href="#compose">Compose</a><a href="#delivery">Delivery activity</a></nav></header>
    {query.groupEmail === "sent" && <p className="notice">Mail update completed: {Number(query.groupSent ?? 0)} accepted by Zoho{Number(query.groupFailed ?? 0) ? `, ${Number(query.groupFailed)} failed` : ""}. Each learner has a separate timeline record.</p>}{query.groupEmailError && <p className="error">Mail update was not sent: {query.groupEmailError}</p>}{query.delivery === "retrying" && <p className="notice">The failed learner update was sent again for Zoho acceptance.</p>}{query.deliveryError && <p className="error">Retry was not sent: {query.deliveryError}</p>}{!mailboxReady && query.zohoRequired && <p className="error">Connect Zoho Mail before sending a learner update.</p>}
    {mailboxReady ? <div id="compose"><GroupMailComposer senderEmail={user.email} batches={[...new Set(batches.map((batch) => batch.name))].sort()} /></div> : <section className="groupMailPanel"><div className="workspaceSectionHeading"><div><p className="eyebrow">Your sender identity</p><h2>Connect Zoho Mail before sending</h2><p>Mail Centre sends through your own company mailbox. It does not use another employee&apos;s identity.</p></div><a className="button" href="/api/zoho/connect?returnTo=/mail-centre">Connect Zoho Mail</a></div></section>}
    <section id="delivery" className="integrationPanel mailCentreHistory"><header><div><p className="eyebrow">Delivery activity</p><h2>Recipient-level outcomes</h2><p>Accepted by Zoho means the provider accepted the request. Confirmed inbox delivery is not currently available through this portal integration.</p></div><form method="get" className="mailHistorySearch"><label>Search activity<input name="deliveryQuery" defaultValue={query.deliveryQuery} placeholder="Subject, learner, email, or ID" /></label><button className="secondary" type="submit">Search</button></form></header>{visible.length ? <div className="tableScroll"><table><thead><tr><th>Learner</th><th>Subject</th><th>Outcome</th><th>Recorded</th><th>Action</th></tr></thead><tbody>{visible.map((delivery) => <tr key={delivery.communicationId}><td><strong>{delivery.name}</strong><br /><small>{delivery.email} · {delivery.studentId}</small></td><td>{delivery.subject}</td><td><span className={`integrationOutcome integrationOutcome-${delivery.status === "sent" ? "succeeded" : delivery.status === "failed" ? "failed" : "retrying"}`}>{deliveryLabel(delivery.status)}</span>{delivery.status === "failed" && delivery.error ? <small className="deliveryError">{delivery.error}</small> : null}</td><td>{new Date(delivery.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</td><td>{delivery.status === "failed" ? delivery.attachmentNames.length ? <span className="muted">Re-compose with files</span> : <form action={retryMailCentreDelivery}><input type="hidden" name="ticketId" value={delivery.id} /><input type="hidden" name="communicationId" value={delivery.communicationId} /><button className="secondary" type="submit">Retry learner</button></form> : <a href={`/tickets/${encodeURIComponent(delivery.id)}?tab=communication`}>Open learner timeline</a>}</td></tr>)}</tbody></table></div> : <p className="integrationEmpty">No recipient delivery activity is available yet.</p>}</section>
  </main>;
}
