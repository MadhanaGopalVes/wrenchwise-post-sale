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

type CollectionsSearch = {
  month?: string;
  query?: string;
  programme?: string;
  status?: string;
  owner?: string;
};

function statusLabel(status: string) {
  return status.replaceAll("_", " ");
}

export default async function CollectionsPage({ searchParams }: { searchParams: Promise<CollectionsSearch> }) {
  const user = await readSession((await cookies()).get("ww_session")?.value);
  if (!user || !canAccessCollections(user.role)) redirect("/dashboard");

  const filters = await searchParams;
  const month = filters.month ?? new Date().toISOString().slice(0, 7);
  const tickets = await readTickets();
  const owned = user.role === "ops_associate" ? tickets.filter((ticket) => ticket.opsOwnerEmail?.toLowerCase() === user.email.toLowerCase()) : tickets;
  const snapshots = await Promise.all(owned.map(async (ticket) => ({ ticket, collections: await getTicketCollections(ticket) })));
  const monthRows = snapshots.flatMap(({ ticket, collections }) => collections.installments
    .filter((installment) => installment.key.startsWith("emi-") && installment.dueOn.startsWith(month))
    .map((installment) => ({ ticket, installment, collections })))
    .sort((a, b) => a.installment.status.localeCompare(b.installment.status) || a.ticket.studentName.localeCompare(b.ticket.studentName));
  const normalisedQuery = filters.query?.trim().toLowerCase() ?? "";
  const rows = monthRows.filter(({ ticket, installment }) => {
    const matchesQuery = !normalisedQuery || [ticket.studentName, ticket.email, ticket.phone, ticket.reference].some((value) => value.toLowerCase().includes(normalisedQuery));
    return matchesQuery
      && (!filters.programme || ticket.program === filters.programme)
      && (!filters.status || installment.status === filters.status)
      && (!filters.owner || (ticket.opsOwnerEmail ?? "Unassigned") === filters.owner);
  });
  const agreed = monthRows.reduce((total, row) => total + row.installment.amountPaise, 0);
  const actual = monthRows.reduce((total, row) => total + row.installment.receivedPaise, 0);
  const variance = actual - agreed;
  const remainingThisMonth = Math.max(0, agreed - actual);
  const programmes = [...new Set(monthRows.map(({ ticket }) => ticket.program))].sort();
  const statuses = [...new Set(monthRows.map(({ installment }) => installment.status))].sort();
  const owners = [...new Set(monthRows.map(({ ticket }) => ticket.opsOwnerEmail ?? "Unassigned"))].sort();

  return <main className="shell queueWorkspace collectionsWorklist">
    <header className="workspaceTitlebar collectionsWorklistHeader">
      <div><span className="workspaceOverline">Collections worklist</span><h1>EMIs to collect</h1><p>Compare each learner&apos;s fixed EMI with actual receipts, then take the next collection action.</p></div>
      <form className="collectionsMonthControl"><label>Month<input type="month" name="month" defaultValue={month} /></label><button type="submit">View</button></form>
    </header>
    <section className="collectionsWorklistSummary" aria-label={`Collections summary for ${month}`}>
      <article className="collectionsMetric"><span>Agreed this month</span><strong>{money(agreed)}</strong><small>{monthRows.length} contractual EMI{monthRows.length === 1 ? "" : "s"} due</small></article>
      <article className="collectionsMetric"><span>Actual collected</span><strong className={actual ? "positive" : ""}>{money(actual)}</strong><small>Confirmed ledger receipts this month</small></article>
      <article className={`collectionsMetric ${variance < 0 ? "collectionsMetricAttention" : ""}`}><span>Monthly difference</span><strong className={variance < 0 ? "warningText" : "positive"}>{variance < 0 ? `${money(remainingThisMonth)} short` : varianceLabel(variance)}</strong><small>Actual collection versus agreed EMI</small></article>
    </section>
    <section className="tablePanel">
      <div className="tableHeading collectionsTableHeading"><div><span className="sectionLabel">{month}</span><h2>{user.role === "ops_associate" ? "My assigned learner collections" : "Monthly learner collections"}</h2><p>Filters change only this worklist; the monthly financial totals above remain contractual.</p></div><span className="tableCount">{rows.length} shown</span></div>
      <form className="collectionsFilters" role="search">
        <input type="hidden" name="month" value={month} />
        <label className="collectionsSearch"><span className="srOnly">Search learner</span><input name="query" type="search" defaultValue={filters.query} placeholder="Search learner, email, phone, or reference" /></label>
        <label>Programme<select name="programme" defaultValue={filters.programme ?? ""}><option value="">All programmes</option>{programmes.map((programme) => <option key={programme} value={programme}>{programme}</option>)}</select></label>
        <label>Collection status<select name="status" defaultValue={filters.status ?? ""}><option value="">All statuses</option>{statuses.map((status) => <option key={status} value={status}>{statusLabel(status)}</option>)}</select></label>
        <label>Assigned owner<select name="owner" defaultValue={filters.owner ?? ""}><option value="">All owners</option>{owners.map((owner) => <option key={owner} value={owner}>{owner}</option>)}</select></label>
        <button type="submit">Apply filters</button>
      </form>
      <div className="tableScroll"><table><thead><tr><th>Learner</th><th>Programme &amp; batch</th><th>Assigned owner</th><th>Agreed EMI</th><th>Received this month</th><th>Remaining total balance</th><th>Collection status</th><th>Next action</th></tr></thead><tbody>{rows.map(({ ticket, installment, collections }) => {
        const rowVariance = installment.receivedPaise - installment.amountPaise;
        const action = installment.status === "paid" ? "View collection" : installment.receivedPaise > 0 ? "Continue collection" : "Collect EMI";
        return <tr key={`${ticket.id}-${installment.key}`}><td><strong>{ticket.studentName}</strong><small>{ticket.email}</small><small>{ticket.reference}</small></td><td><strong>{ticket.program}</strong><small>{ticket.onboarding.batchAssignment || "Batch not assigned"}</small></td><td>{ticket.opsOwnerEmail ?? "Unassigned"}</td><td>{money(installment.amountPaise)}</td><td className={installment.receivedPaise ? "positive" : ""}>{money(installment.receivedPaise)}{rowVariance !== 0 && <small className="collectionVariance">{varianceLabel(rowVariance)}</small>}</td><td>{money(collections.emiBalancePaise)}</td><td><span className={`statusBadge status-${installment.status}`}>{statusLabel(installment.status)}</span></td><td><a className="button secondary" href={`/tickets/${ticket.id}#collections`}>{action}</a></td></tr>;
      })}</tbody></table>{!rows.length && <p className="analyticsEmpty">No learner matches the selected month and filters.</p>}</div>
    </section>
  </main>;
}
