"use client";

import { useMemo, useState } from "react";

import type { AnalyticsData } from "@/lib/analytics";
import { getOperationsReport } from "@/lib/operations-reporting";

function money(paise: number) { return `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`; }
function displayMonth(value: string) { return new Date(`${value}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }); }
function latestMonth(data: AnalyticsData) { return data.collections.installments.map((item) => item.dueOn.slice(0, 7)).sort().at(-1) ?? new Date().toISOString().slice(0, 7); }
function escapeCell(value: string) { return `"${value.replaceAll('"', '""')}"`; }

export function OperationsReportingCentre({ data }: { data: AnalyticsData }) {
  const [month, setMonth] = useState(() => latestMonth(data));
  const report = useMemo(() => getOperationsReport(data.records, data.collections, month), [data, month]);
  const maxValue = Math.max(1, ...report.trend.flatMap((point) => [point.targetPaise, point.actualPaise]));
  const exportCsv = () => {
    const headers = ["Learner", "Programme", "Operations owner", "Status", "Next action"];
    const csv = [headers, ...report.rows.map((row) => [row.learnerName, row.programme, row.owner, row.status, row.nextAction])].map((row) => row.map(escapeCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = `wrenchwise-operations-report-${month.slice(0, 7)}.csv`; anchor.click(); URL.revokeObjectURL(url);
  };
  return <section className="operationsReporting">
    <header className="operationsReportingHeader"><h2>Operations reporting</h2><div><label className="srOnly" htmlFor="operations-report-month">Reporting month</label><input id="operations-report-month" type="month" value={month} onChange={(event) => setMonth(event.target.value)} /><button type="button" onClick={exportCsv}>Export CSV</button></div></header>
    <section className="operationsReportKpis" aria-label="Monthly operations summary"><article><span>Contractual EMI due</span><strong>{money(report.targetPaise)}</strong></article><article className="positive"><span>Recorded collections</span><strong>{money(report.actualPaise)}</strong></article><article className="attention"><span>Follow-up balance</span><strong>{money(report.shortfallPaise)}</strong></article><article className="attention"><span>Learners needing action</span><strong>{report.rows.length}</strong></article></section>
    <section className="operationsReportMain"><article className="operationsReportTable"><header><h3>Priority learner work</h3><p>Contractual due and recorded receipts for {displayMonth(month)}. Open the ticket to complete the next action.</p></header>{report.rows.length ? <div className="tableScroll"><table><thead><tr><th>Learner</th><th>Owner</th><th>Programme</th><th>Status</th><th>Next action</th><th /></tr></thead><tbody>{report.rows.map((row) => <tr key={row.ticketId}><td><strong>{row.learnerName}</strong></td><td>{row.owner}</td><td>{row.programme}</td><td><span className="statusBadge executiveStatus">{row.status}</span></td><td>{row.nextAction}</td><td><a className="button secondary" href={`/tickets/${encodeURIComponent(row.ticketId)}`}>Open</a></td></tr>)}</tbody></table></div> : <p className="analyticsEmpty">No priority learner work is recorded for this reporting month.</p>}</article><aside className="operationsHealth"><h3>Operational health</h3><dl><div><dt>Onboarding SLA</dt><dd className={report.onboardingRate >= 95 ? "positive" : "attention"}>{report.onboardingRate}%</dd><small>{report.onboardingCount} of {report.activeLearners} active learners onboarded</small></div><div><dt>Learning access</dt><dd className={report.learningAccessRate >= 98 ? "positive" : "attention"}>{report.learningAccessRate}%</dd><small>{report.learningAccessCount} of {report.mappedLearners} mapped learners enrolled</small></div><div><dt>Unassigned work</dt><dd className={report.ownerGaps ? "attention" : "positive"}>{report.ownerGaps}</dd><small>Open learner records without an Operations owner</small></div></dl></aside></section>
    <section className="operationsTrend"><header><h3>Contractual vs actual (month-by-month)</h3><p>Blue is contractual EMI due. Green is cash already recorded. This comparison does not predict collections.</p></header><div className="operationsTrendPlot" role="img" aria-label="Six month comparison of contractual EMI due and recorded collections">{report.trend.map((point) => <div className="operationsTrendColumn" key={point.month}><div className="operationsTrendBars"><i className="operationsTargetBar" style={{ height: `${Math.max(2, point.targetPaise / maxValue * 100)}%` }} /><i className="operationsActualBar" style={{ height: `${Math.max(2, point.actualPaise / maxValue * 100)}%` }} /></div><small>{displayMonth(point.month)}</small></div>)}</div><div className="operationsTrendLegend"><span><i className="operationsTargetBar" /> Contractual EMI</span><span><i className="operationsActualBar" /> Recorded collections</span></div></section>
  </section>;
}
