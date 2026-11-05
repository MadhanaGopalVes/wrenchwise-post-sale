import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { readSession } from "@/lib/auth";
import { getTicketCollections } from "@/lib/ticket-collections";
import { canAccessCollections } from "@/lib/roles";
import { readTickets } from "@/lib/tickets";

const money = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

function varianceLabel(paise: number) {
  if (paise === 0) return "On agreed amount";
  return paise < 0 ? `${money(Math.abs(paise))} short` : `${money(paise)} extra`;
}

export default async function CollectionsPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user || !canAccessCollections(user.role)) redirect("/dashboard");

  const month = (await searchParams).month ?? new Date().toISOString().slice(0, 7);
  const tickets = await readTickets();
  const owned = user.role === "ops_associate" ? tickets.filter((ticket) => ticket.opsOwnerEmail?.toLowerCase() === user.email.toLowerCase()) : tickets;
  const snapshots = await Promise.all(owned.map(async (ticket) => ({ ticket, collections: await getTicketCollections(ticket) })));
  const rows = snapshots.flatMap(({ ticket, collections }) => collections.installments
    .filter((installment) => installment.key.startsWith("emi-") && installment.dueOn.startsWith(month))
    .map((installment) => ({ ticket, installment, collections })))
    .sort((a, b) => a.installment.status.localeCompare(b.installment.status) || a.ticket.studentName.localeCompare(b.ticket.studentName));
  const agreed = rows.reduce((total, row) => total + row.installment.amountPaise, 0);
  const actual = rows.reduce((total, row) => total + row.installment.receivedPaise, 0);
  const variance = actual - agreed;
  const remainingThisMonth = Math.max(0, agreed - actual);

  return <main className="shell queueWorkspace collectionsWorklist">
    <header className="workspaceTitlebar collectionsWorklistHeader">
      <div><span className="workspaceOverline">Collections worklist</span><h1>EMIs to collect</h1><p>See the contractual target, cash received, and learners who still need a collection action this month.</p></div>
      <form className="collectionsMonthControl"><label>Collection month<input type="month" name="month" defaultValue={month} /></label><button type="submit">View worklist</button></form>
    </header>
    <section className="collectionsWorklistSummary" aria-label={`Collections summary for ${month}`}>
      <article className="collectionsMetric"><span>EMI target</span><strong>{money(agreed)}</strong><small>{rows.length} contractual EMI{rows.length === 1 ? "" : "s"} due this month</small></article>
      <article className="collectionsMetric"><span>Actual received</span><strong className={actual ? "positive" : ""}>{money(actual)}</strong><small>Confirmed receipts recorded this month</small></article>
      <article className={`collectionsMetric ${variance < 0 ? "collectionsMetricAttention" : ""}`}><span>{variance < 0 ? "Still to collect" : "Monthly result"}</span><strong className={variance < 0 ? "warningText" : "positive"}>{variance < 0 ? money(remainingThisMonth) : varianceLabel(variance)}</strong><small>{variance < 0 ? "Short against the agreed EMI target" : "Actual collection versus agreed EMI target"}</small></article>
    </section>
    <section className="tablePanel">
      <div className="tableHeading"><div><span className="sectionLabel">{month}</span><h2>{user.role === "ops_associate" ? "My assigned learner collections" : "Monthly learner collections"}</h2></div><span className="tableCount">{rows.length}</span></div>
      <div className="tableScroll"><table><thead><tr><th>Learner</th><th>Contact</th><th>Programme / batch</th><th>Agreed EMI</th><th>Actual received</th><th>Difference</th><th>Total EMI balance</th><th>Status</th><th /></tr></thead><tbody>{rows.map(({ ticket, installment, collections }) => {
        const rowVariance = installment.receivedPaise - installment.amountPaise;
        return <tr key={`${ticket.id}-${installment.key}`}><td><strong>{ticket.studentName}</strong><small>{ticket.reference}</small></td><td>{ticket.email}<small>{ticket.phone}</small></td><td>{ticket.program}<small>{ticket.onboarding.batchAssignment || "Batch not assigned"}</small></td><td>{money(installment.amountPaise)}</td><td className={installment.receivedPaise ? "positive" : ""}>{money(installment.receivedPaise)}</td><td className={rowVariance ? "collectionVariance" : ""}>{varianceLabel(rowVariance)}</td><td>{money(collections.emiBalancePaise)}</td><td><span className={`statusBadge status-${installment.status}`}>{installment.status}</span></td><td><a className="button secondary" href={`/tickets/${ticket.id}#collections`}>Open collection</a></td></tr>;
      })}</tbody></table>{!rows.length && <p className="analyticsEmpty">No contractual EMI is due for this month in your assigned learner records.</p>}</div>
    </section>
  </main>;
}
