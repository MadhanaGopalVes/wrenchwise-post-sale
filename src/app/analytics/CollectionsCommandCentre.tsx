"use client";

import { useMemo, useState } from "react";

import { collectionMonthSummary, type CollectionCommandData } from "@/lib/collections-command";

function money(paise: number) { return `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`; }
function monthLabel(month: string) { return new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }); }
function percentage(numerator: number, denominator: number) { return denominator ? Math.min(100, Math.round(numerator / denominator * 100)) : 0; }

export function CollectionsCommandCentre({ data }: { data: CollectionCommandData }) {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [owner, setOwner] = useState("");
  const summary = useMemo(() => collectionMonthSummary(data, month), [data, month]);
  const recoveryRows = useMemo(() => summary.recoveryRows.filter((row) => !owner || row.ownerEmail === owner), [summary, owner]);
  const owners = useMemo(() => [...new Map(summary.recoveryRows.map((row) => [row.ownerEmail, row.ownerName])).entries()].filter(([email]) => Boolean(email)).sort((left, right) => left[1].localeCompare(right[1])), [summary]);
  const matchedRate = percentage(summary.currentMonthMatchedPaise, summary.emiTargetPaise);
  const cashRate = percentage(summary.emiReceivedPaise, summary.emiTargetPaise);

  return <section className="collectionsCommand" aria-label="Collections command centre">
    <header className="collectionsCommandHeader">
      <div>
        <h2>Collections command</h2>
        <p>Contractual EMI commitments, confirmed cash, and recovery work for {monthLabel(month)}.</p>
      </div>
      <label className="collectionsMonthPicker">Reporting month<input type="month" value={month} onChange={(event) => setMonth(event.target.value)} /></label>
    </header>

    <section className="collectionsScorecard" aria-label="Monthly collection position">
      <article><span>EMI target</span><strong>{money(summary.emiTargetPaise)}</strong><small>{summary.targetLearners} learner{summary.targetLearners === 1 ? "" : "s"} with an EMI due</small></article>
      <article><span>EMI cash received</span><strong>{money(summary.emiReceivedPaise)}</strong><small>{money(summary.lateRecoveryPaise)} earlier recovery</small></article>
      <article className={summary.currentMonthPendingPaise ? "is-attention" : "is-positive"}><span>EMI pending this month</span><strong>{money(summary.currentMonthPendingPaise)}</strong><small>{money(summary.currentMonthMatchedPaise)} matched to this month</small></article>
      <article className={summary.earlierOverduePaise ? "is-attention" : "is-positive"}><span>Earlier EMI overdue</span><strong>{money(summary.earlierOverduePaise)}</strong><small>Commitments due before {monthLabel(month)}</small></article>
      <article><span>Initial payments received</span><strong>{money(summary.initialPaymentsReceivedPaise)}</strong><small>Admission cash only; not an EMI target</small></article>
    </section>

    <section className="collectionsCommandGrid">
      <article className="collectionsPositionPanel">
        <div className="collectionsPanelHeading"><div><h3>Target and cash position</h3><p>Cash received is shown separately from commitments fulfilled for this month.</p></div></div>
        <dl className="collectionsProgressList">
          <div><dt>Current-month commitments fulfilled</dt><dd><strong>{money(summary.currentMonthMatchedPaise)}</strong><span>{matchedRate}% of target</span></dd><progress value={matchedRate} max="100" aria-label={`${matchedRate}% of current-month EMI target fulfilled`} /></div>
          <div><dt>EMI cash recorded in {monthLabel(month)}</dt><dd><strong>{money(summary.emiReceivedPaise)}</strong><span>{cashRate}% of target</span></dd><progress value={cashRate} max="100" aria-label={`${cashRate}% of current-month EMI target received as cash`} /></div>
        </dl>
        <div className="collectionsBreakdown"><div><span>Earlier EMI recovered</span><strong>{money(summary.lateRecoveryPaise)}</strong></div><div><span>Early EMI recorded</span><strong>{money(summary.earlyEmiPaise)}</strong></div><div><span>Records needing repair</span><strong>{summary.exceptions.length}</strong></div></div>
      </article>
      <article className="collectionsRulePanel">
        <h3>How this month is calculated</h3>
        <ul>
          <li>Target uses only agreed EMI schedule items due in this month.</li>
          <li>Cash uses confirmed EMI receipts with a payment date in this month.</li>
          <li>Late recovery reduces earlier overdue, not this month’s pending amount.</li>
          <li>Initial Payment is admission cash and never a pending collection target.</li>
        </ul>
      </article>
    </section>

    {summary.exceptions.length > 0 && <section className="collectionsExceptions" aria-label="Collection data quality exceptions"><div><h3>Data quality needs review</h3><p>{summary.exceptions.length} record{summary.exceptions.length === 1 ? " needs" : "s need"} a valid payment schedule or payment link before it can contribute to a monthly target.</p></div><div>{summary.exceptions.slice(0, 4).map((item) => <a key={`${item.ticketId}-${item.reason}`} href={`/tickets/${encodeURIComponent(item.ticketId)}?tab=collections`}><strong>{item.learnerName}</strong><span>{item.reason}</span></a>)}</div></section>}

    <section className="collectionsRecoveryPanel">
      <header className="collectionsRecoveryHeader"><div><h3>Recovery work</h3><p>Every open EMI due this month or earlier, ordered by ageing and outstanding amount.</p></div><label>Owner<select value={owner} onChange={(event) => setOwner(event.target.value)}><option value="">All owners</option>{owners.map(([email, name]) => <option key={email} value={email}>{name}</option>)}</select></label></header>
      {recoveryRows.length ? <div className="tableScroll"><table className="collectionsRecoveryTable"><thead><tr><th>Learner</th><th>Commitment</th><th>Due</th><th>Outstanding</th><th>Ageing</th><th>Owner</th><th>Open</th></tr></thead><tbody>{recoveryRows.map((row) => <tr key={`${row.ticketId}-${row.installmentKey}`}><td><strong>{row.learnerName}</strong><small>{row.studentId}<br />{row.programme}</small></td><td>{row.state === "overdue" ? "Earlier EMI" : "This month’s EMI"}</td><td>{new Date(`${row.dueOn}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}</td><td><strong>{money(row.outstandingPaise)}</strong><small>Agreed {money(row.agreedPaise)}</small></td><td>{row.state === "overdue" ? `${row.ageingDays} days` : "Current month"}</td><td>{row.ownerName}</td><td><a className="secondary button" href={`/tickets/${encodeURIComponent(row.ticketId)}?tab=collections`}>View learner</a></td></tr>)}</tbody></table></div> : <div className="collectionsEmpty"><h3>No EMI recovery work in this view</h3><p>No open contractual EMI is due in or before {monthLabel(month)} for this owner filter.</p></div>}
    </section>
  </section>;
}
