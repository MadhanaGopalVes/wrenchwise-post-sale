"use client";

import { useMemo, useState } from "react";

import type { AnalyticsData } from "@/lib/analytics";
import { getExecutiveBriefing } from "@/lib/executive-briefing";

function money(paise: number) { return `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`; }
function monthLabel(month: string) { return new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }); }

export function ExecutiveBriefing({ data }: { data: AnalyticsData }) {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [view, setView] = useState<"all" | "collections" | "delivery">("all");
  const briefing = useMemo(() => getExecutiveBriefing(data.records, data.collections, month), [data, month]);
  const visibleRows = briefing.rows.filter((row) => view === "all" || (view === "collections" ? /EMI/.test(row.status) : !/EMI/.test(row.status)));
  const download = () => {
    const headers = ["Learner", "Programme", "Operations owner", "Status", "Next action", "Ticket ID"];
    const lines = [headers, ...visibleRows.map((row) => [row.learnerName, row.programme, row.owner, row.status, row.nextAction, row.ticketId])]
      .map((line) => line.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(","));
    const url = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = `wrenchwise-executive-briefing-${month}.csv`; anchor.click(); URL.revokeObjectURL(url);
  };

  return <section className="executiveBriefing" aria-label="Executive briefing">
    <header className="executiveBriefingHeader"><div><h2>Executive briefing</h2><p>Transparent operational position for {monthLabel(month)}. Contractual EMI due and recorded cash are intentionally separate.</p></div><div className="executiveBriefingControls"><label>Reporting month<input type="month" value={month} onChange={(event) => setMonth(event.target.value)} /></label><label>Saved view<select value={view} onChange={(event) => setView(event.target.value as typeof view)}><option value="all">All priority work</option><option value="collections">Collections focus</option><option value="delivery">Delivery focus</option></select></label><button type="button" onClick={download}>Export current view</button></div></header>
    <section className="executiveKpis" aria-label="Executive collection position"><article><span>Contractual collection target</span><strong>{money(briefing.targetPaise)}</strong><small>Agreed EMIs due this month</small></article><article><span>Actual collection</span><strong className={briefing.actualPaise ? "positive" : ""}>{money(briefing.actualPaise)}</strong><small>Confirmed EMI receipts dated this month</small></article><article className={briefing.shortfallPaise ? "is-attention" : "is-positive"}><span>Shortfall</span><strong>{money(briefing.shortfallPaise)}</strong><small>Target less recorded EMI cash</small></article><article className={briefing.overdueLearners ? "is-attention" : "is-positive"}><span>Overdue learners</span><strong>{briefing.overdueLearners}</strong><small>With an earlier unpaid EMI</small></article></section>
    <section className="executiveTopGrid"><article className="executivePanel"><h3>Exceptions prioritised</h3><p>Each exception opens a real learner record; no hidden risk score is used.</p>{briefing.exceptions.length ? <div className="executiveExceptions">{briefing.exceptions.map((item) => <div key={item.id}><div><strong>{item.label}</strong><small>{item.detail}</small></div><span>{item.learners} learner{item.learners === 1 ? "" : "s"}{item.amountPaise ? ` · ${money(item.amountPaise)}` : ""}</span></div>)}</div> : <p className="analyticsEmpty">No priority exception is recorded in this view.</p>}</article><article className="executivePanel executiveOutlook"><h3>Collections outlook</h3><dl><div><dt>Contractual due</dt><dd>{money(briefing.targetPaise)}</dd></div><div><dt>Recorded receipts</dt><dd className="positive">{money(briefing.actualPaise)}</dd></div><div className={briefing.shortfallPaise ? "is-attention" : "is-positive"}><dt>Follow-up balance</dt><dd>{money(briefing.shortfallPaise)}</dd></div></dl><p>This is not a cash prediction. It is the current contractual position versus receipts already recorded.</p></article></section>
    <section className="executiveHealth" aria-label="Operational health"><article><span>Onboarding</span><strong>{briefing.onboardingRate}%</strong><small>{briefing.onboardingCount} of {briefing.activeLearners} active learners onboarded</small></article><article><span>Owner gaps</span><strong className={briefing.ownerGaps ? "warningText" : "positive"}>{briefing.ownerGaps}</strong><small>Open learners without an Operations owner</small></article><article><span>TrainerCentral access</span><strong>{briefing.learningAccessRate}%</strong><small>{briefing.learningAccessCount} of {briefing.mappedLearners} mapped learners enrolled</small></article></section>
    <section className="tablePanel executiveRecords"><div className="tableHeading"><div><h3>Learner detail</h3><p>Priority learner records for the selected view. Use the ticket to complete the action.</p></div><span className="tableCount">{visibleRows.length}</span></div>{visibleRows.length ? <div className="tableScroll"><table><thead><tr><th>Learner</th><th>Programme</th><th>Owner</th><th>Status</th><th>Next action</th><th /></tr></thead><tbody>{visibleRows.map((row) => <tr key={row.ticketId}><td><strong>{row.learnerName}</strong></td><td>{row.programme}</td><td>{row.owner}</td><td><span className="statusBadge executiveStatus">{row.status}</span></td><td>{row.nextAction}</td><td><a className="button secondary" href={`/tickets/${encodeURIComponent(row.ticketId)}`}>Open ticket</a></td></tr>)}</tbody></table></div> : <div className="analyticsEmpty">No priority learner record matches this saved view.</div>}</section>
  </section>;
}
