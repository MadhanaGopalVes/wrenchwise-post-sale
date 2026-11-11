"use client";

import { useMemo, useState } from "react";

import type { AnalyticsData, AnalyticsRecord } from "@/lib/analytics";
import { getAnalyticsInsights, matchesAnalyticsInsight, type AnalyticsInsightId } from "@/lib/analytics-intelligence";
import { collectionAttention, dropOffInsights, operationsQuality, type CollectionGroupBy } from "@/lib/analytics-boards";
import { getCommandBriefing, matchesCommandFocus, type AnalyticsCommandFocus } from "@/lib/analytics-command";
import { LearningAnalytics } from "@/app/analytics/LearningAnalytics";
import { CollectionsCommandCentre } from "@/app/analytics/CollectionsCommandCentre";
import { OperationsReportingCentre } from "@/app/analytics/OperationsReportingCentre";
import { LearnerOnboardingIntelligence } from "@/app/analytics/LearnerOnboardingIntelligence";

type Filters = {
  from: string;
  to: string;
  programme: string;
  batch: string;
  salesAgent: string;
  operationsOwner: string;
  lifecycle: string;
  onboarding: string;
  trainerCentral: string;
  paymentPlan: string;
  collectionStatus: string;
  emiTenure: string;
  learningRisk: string;
};

const initialFilters: Filters = { from: "", to: "", programme: "", batch: "", salesAgent: "", operationsOwner: "", lifecycle: "", onboarding: "", trainerCentral: "", paymentPlan: "", collectionStatus: "", emiTenure: "", learningRisk: "" };

function money(paise: number) { return `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`; }
function label(value: string) { return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase()); }
function monthKey(date: string) { return date ? `${date.slice(0, 7)}-01` : ""; }
function displayMonth(date: string) { return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" }); }

function matches(record: AnalyticsRecord, filters: Filters) {
  return (!filters.from || record.saleDate >= filters.from)
    && (!filters.to || record.saleDate <= filters.to)
    && (!filters.programme || record.programmeKey === filters.programme)
    && (!filters.batch || record.batchId === filters.batch)
    && (!filters.salesAgent || record.salesAgentEmail === filters.salesAgent)
    && (!filters.operationsOwner || record.operationsOwnerEmail === filters.operationsOwner)
    && (!filters.lifecycle || record.lifecycle === filters.lifecycle)
    && (!filters.onboarding || record.onboardingStatus === filters.onboarding)
    && (!filters.trainerCentral || record.trainerCentralStatus === filters.trainerCentral)
    && (!filters.paymentPlan || record.paymentPlan === filters.paymentPlan)
    && (!filters.collectionStatus || record.collectionStatus === filters.collectionStatus)
    && (!filters.emiTenure || String(record.emiTenureMonths) === filters.emiTenure)
    && (!filters.learningRisk || record.learningRisk === filters.learningRisk);
}

function downloadCsv(records: AnalyticsRecord[]) {
  const headers = ["Student ID", "Learner", "Email", "Sale date", "Programme", "Batch", "Sales agent", "Operations owner", "Lifecycle", "Onboarding", "TrainerCentral", "Learning progress", "Attendance", "Latest test", "Learning risk", "Payment plan", "EMI tenure", "Collection status", "Agreed fee (INR)", "Collected (INR)", "Pending (INR)", "Ticket reference"];
  const rows = records.map((record) => [record.studentId, record.learnerName, record.email, record.saleDate, record.programme, record.batchName, record.salesAgentName, record.operationsOwnerName, label(record.lifecycle), label(record.onboardingStatus), label(record.trainerCentralStatus), record.learningProgressPercent === undefined ? "" : String(record.learningProgressPercent), record.attendancePercent === undefined ? "" : String(record.attendancePercent), record.latestTestScorePercent === undefined ? "" : String(record.latestTestScorePercent), record.learningRisk ? label(record.learningRisk) : "", record.paymentPlan, String(record.emiTenureMonths), label(record.collectionStatus), String(record.agreedFeePaise / 100), String(record.collectedPaise / 100), String(record.pendingPaise / 100), record.reference]);
  const csv = [headers, ...rows].map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = `wrenchwise-analytics-${new Date().toISOString().slice(0, 10)}.csv`; anchor.click(); URL.revokeObjectURL(url);
}

function Kpi({ label: title, value, detail, tone = "teal" }: { label: string; value: string; detail: string; tone?: "teal" | "green" | "amber" | "blue" }) {
  return <article className={`analyticsKpi analyticsKpi-${tone}`}><span>{title}</span><strong>{value}</strong><small>{detail}</small></article>;
}

function TrendChart({ records, onSelectMonth }: { records: AnalyticsRecord[]; onSelectMonth: (month: string) => void }) {
  const months = useMemo(() => {
    const values = new Map<string, { learners: number; collected: number }>();
    for (const record of records) { const key = monthKey(record.saleDate); if (!key) continue; const point = values.get(key) ?? { learners: 0, collected: 0 }; point.learners += 1; point.collected += record.collectedPaise; values.set(key, point); }
    return [...values].sort(([a], [b]) => a.localeCompare(b)).slice(-12);
  }, [records]);
  const maxLearners = Math.max(1, ...months.map(([, point]) => point.learners));
  const maxCollected = Math.max(1, ...months.map(([, point]) => point.collected));
  if (!months.length) return <div className="analyticsEmpty">Upload/import learners or create sales tickets to see the trend.</div>;
  return <div className="trendChart" role="img" aria-label="Enrolment and collection trend. Select a month to view matching learners."><div className="chartLegend"><span><i className="legendLearners" />Enrolments</span><span><i className="legendCollections" />Collections</span></div><div className="trendBars">{months.map(([month, point]) => <button type="button" key={month} className="trendColumn" onClick={() => onSelectMonth(month)} title={`View learners sold in ${displayMonth(month)}`}><span className="trendValue">{point.learners}</span><i className="learnerBar" style={{ height: `${Math.max(10, point.learners / maxLearners * 100)}%` }} /><i className="collectionBar" style={{ height: `${Math.max(7, point.collected / maxCollected * 100)}%` }} /><small>{displayMonth(month)}</small></button>)}</div></div>;
}

function Funnel({ records, onSelect }: { records: AnalyticsRecord[]; onSelect: (status: string) => void }) {
  const steps = [
    ["All sales", records.length, ""], ["Onboarding started", records.filter((record) => record.onboardingStatus !== "not_started").length, "started"], ["Onboarded", records.filter((record) => record.onboardingStatus === "onboarded").length, "onboarded"], ["TrainerCentral active", records.filter((record) => record.trainerCentralStatus === "enrolled").length, "enrolled"],
  ] as const;
  const max = Math.max(1, records.length);
  return <div className="analyticsFunnel">{steps.map(([name, count, key], index) => <button type="button" onClick={() => key && onSelect(key)} key={name} className="funnelStep" style={{ width: `${Math.max(42, 100 - index * 16)}%` }}><span>{name}</span><strong>{count}</strong><small>{Math.round(count / max * 100)}%</small></button>)}</div>;
}

export default function AnalyticsWorkspace({ data }: { data: AnalyticsData }) {
  const [workspace, setWorkspace] = useState<"learner" | "collections" | "executive">("learner");
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [selectedMonth, setSelectedMonth] = useState("");
  const [selected, setSelected] = useState<AnalyticsRecord | null>(null);
  const [selectedInsight, setSelectedInsight] = useState<AnalyticsInsightId | null>(null);
  const [commandFocus, setCommandFocus] = useState<AnalyticsCommandFocus | null>(null);
  const [collectionGroup, setCollectionGroup] = useState<CollectionGroupBy>("programme");
  const filteredRecords = useMemo(() => data.records.filter((record) => matches(record, filters) && (!selectedMonth || monthKey(record.saleDate) === selectedMonth)), [data.records, filters, selectedMonth]);
  const records = useMemo(() => selectedInsight ? filteredRecords.filter((record) => matchesAnalyticsInsight(record, selectedInsight)) : commandFocus ? filteredRecords.filter((record) => matchesCommandFocus(record, commandFocus)) : filteredRecords, [filteredRecords, selectedInsight, commandFocus]);
  const insights = useMemo(() => getAnalyticsInsights(filteredRecords).filter((insight) => insight.count > 0), [filteredRecords]);
  const collectionGroups = useMemo(() => collectionAttention(records, collectionGroup), [records, collectionGroup]);
  const dropOffGroups = useMemo(() => dropOffInsights(records), [records]);
  const quality = useMemo(() => operationsQuality(records), [records]);
  const briefing = useMemo(() => getCommandBriefing(filteredRecords), [filteredRecords]);
  const programmes = useMemo(() => [...new Map(data.records.map((record) => [record.programmeKey, record.programme])).entries()], [data.records]);
  const emiTenures = useMemo(() => [...new Set(data.records.map((record) => record.emiTenureMonths).filter(Boolean))].sort((a, b) => a - b), [data.records]);
  const onboarded = records.filter((record) => record.onboardingStatus === "onboarded").length;
  const collected = records.reduce((sum, record) => sum + record.collectedPaise, 0);
  const open = records.filter((record) => record.openTicket).length;
  const coverage = {
    learningUnavailable: records.filter((record) => record.learningRisk === "unavailable").length,
    unassignedOperations: records.filter((record) => !record.operationsOwnerEmail).length,
    paymentPlanMissing: records.filter((record) => record.paymentPlan === "Not recorded").length,
  };
  const groupedAgents = useMemo(() => [...new Map(records.map((record) => [record.salesAgentEmail, { name: record.salesAgentName, learners: 0, collected: 0, onboarded: 0 }])).entries()].map(([email, item]) => { const owned = records.filter((record) => record.salesAgentEmail === email); return [email, { ...item, learners: owned.length, collected: owned.reduce((sum, record) => sum + record.collectedPaise, 0), onboarded: owned.filter((record) => record.onboardingStatus === "onboarded").length }] as const; }).sort((a, b) => b[1].learners - a[1].learners).slice(0, 5), [records]);
  const batchHealth = useMemo(() => data.batchNames.map((batch) => { const learners = records.filter((record) => record.batchId === batch.id); const rate = learners.length ? Math.round(learners.filter((record) => record.onboardingStatus === "onboarded").length / learners.length * 100) : 0; return { ...batch, learners, rate, collected: learners.reduce((sum, record) => sum + record.collectedPaise, 0) }; }).filter((batch) => batch.learners.length > 0).sort((a, b) => b.learners.length - a.learners.length), [data.batchNames, records]);
  const update = (key: keyof Filters, value: string) => setFilters((current) => ({ ...current, [key]: value }));
  const clear = () => { setFilters(initialFilters); setSelectedMonth(""); setSelectedInsight(null); setCommandFocus(null); setSelected(null); };
  const selectFunnel = (key: string) => { if (key === "onboarded") update("onboarding", "onboarded"); if (key === "enrolled") update("trainerCentral", "enrolled"); if (key === "started") setFilters((current) => ({ ...current, onboarding: "" })); };

  return <div className="analyticsWorkspace">
    <nav className="analyticsWorkspaceTabs" aria-label="Analytics workspace"><button type="button" className={workspace === "learner" ? "is-active" : ""} aria-pressed={workspace === "learner"} onClick={() => setWorkspace("learner")}>Learner and onboarding</button><button type="button" className={workspace === "collections" ? "is-active" : ""} aria-pressed={workspace === "collections"} onClick={() => setWorkspace("collections")}>Collections command</button><button type="button" className={workspace === "executive" ? "is-active" : ""} aria-pressed={workspace === "executive"} onClick={() => setWorkspace("executive")}>Operations reporting</button></nav>
    {workspace === "collections" ? <CollectionsCommandCentre data={data.collections} /> : workspace === "executive" ? <OperationsReportingCentre data={data} /> : <>
    <section className="analyticsFilterPanel" aria-label="Report scope">
      <div className="analyticsFilterHeading"><div><h2>Report scope</h2><p>Choose the population first. Every figure and drill-down below uses this same view.</p></div><div className="analyticsFilterActions"><button type="button" className="secondary" onClick={clear}>Reset view</button><button type="button" onClick={() => downloadCsv(records)}>Export CSV</button></div></div>
      <div className="analyticsFilterPrimary">
        <label>From<input type="date" value={filters.from} onChange={(event) => update("from", event.target.value)} /></label><label>To<input type="date" value={filters.to} onChange={(event) => update("to", event.target.value)} /></label>
        <label>Programme<select value={filters.programme} onChange={(event) => update("programme", event.target.value)}><option value="">All programmes</option>{programmes.map(([key, name]) => <option value={key} key={key}>{name}</option>)}</select></label>
        <label>Batch<select value={filters.batch} onChange={(event) => update("batch", event.target.value)}><option value="">All batches</option>{data.batchNames.map((batch) => <option value={batch.id} key={batch.id}>{batch.name}</option>)}</select></label>
      </div>
      <details className="analyticsAdvancedFilters"><summary>More filters</summary><div>
        <label>Sales agent<select value={filters.salesAgent} onChange={(event) => update("salesAgent", event.target.value)}><option value="">All sales agents</option>{data.salesAgents.map((agent) => <option value={agent.email} key={agent.email}>{agent.name}</option>)}</select></label>
        <label>Operations owner<select value={filters.operationsOwner} onChange={(event) => update("operationsOwner", event.target.value)}><option value="">All owners</option>{data.operationsOwners.map((owner) => <option value={owner.email} key={owner.email}>{owner.name}</option>)}</select></label>
        <label>Lifecycle<select value={filters.lifecycle} onChange={(event) => update("lifecycle", event.target.value)}><option value="">All lifecycle</option>{["active", "future_onboarding", "dropped_off", "not_started"].map((value) => <option value={value} key={value}>{label(value)}</option>)}</select></label>
        <label>Onboarding<select value={filters.onboarding} onChange={(event) => update("onboarding", event.target.value)}><option value="">All stages</option>{["not_started", "in_progress", "onboarded", "future_onboarding", "pending_clarity"].map((value) => <option value={value} key={value}>{label(value)}</option>)}</select></label>
        <label>LMS access<select value={filters.trainerCentral} onChange={(event) => update("trainerCentral", event.target.value)}><option value="">All access</option>{["not_enrolled", "invited", "enrolled", "failed"].map((value) => <option value={value} key={value}>{label(value)}</option>)}</select></label>
        <label>Payment plan<select value={filters.paymentPlan} onChange={(event) => update("paymentPlan", event.target.value)}><option value="">All plans</option><option>EMI</option><option>Full payment</option><option>Not recorded</option></select></label>
        <label>Collection<select value={filters.collectionStatus} onChange={(event) => update("collectionStatus", event.target.value)}><option value="">All collection states</option>{["completed", "part_paid", "not_received"].map((value) => <option value={value} key={value}>{label(value)}</option>)}</select></label>
        <label>EMI tenure<select value={filters.emiTenure} onChange={(event) => update("emiTenure", event.target.value)}><option value="">All tenures</option>{emiTenures.map((value) => <option value={String(value)} key={value}>{value} months</option>)}</select></label>
        <label>Learning health<select value={filters.learningRisk} onChange={(event) => update("learningRisk", event.target.value)}><option value="">All learning health</option>{["on_track", "attention", "critical", "unavailable"].map((value) => <option value={value} key={value}>{label(value)}</option>)}</select></label>
      </div></details>
    </section>
    {(selectedMonth || selectedInsight || commandFocus) && <div className="analyticsSelection"><span>{commandFocus ? <>Showing <strong>learner records behind this Command Briefing signal</strong>.</> : selectedInsight ? <>Showing <strong>{insights.find((insight) => insight.id === selectedInsight)?.label.toLowerCase() ?? "selected records"}</strong>{selectedMonth ? ` sold in ${displayMonth(selectedMonth)}` : ""}.</> : <>Showing learners sold in <strong>{displayMonth(selectedMonth)}</strong>.</>}</span><button type="button" onClick={() => { setSelectedMonth(""); setSelectedInsight(null); setCommandFocus(null); }}>Clear selected view</button></div>}
    <LearnerOnboardingIntelligence records={records} />
    <section className="analyticsKpis"><Kpi label="Learners in view" value={String(records.length)} detail={`${onboarded} onboarded`} /><Kpi label="Collection received" value={money(collected)} detail={`${money(records.reduce((sum, record) => sum + record.pendingPaise, 0))} pending`} tone="green" /><Kpi label="Onboarding completion" value={records.length ? `${Math.round(onboarded / records.length * 100)}%` : "—"} detail={`${onboarded} learner${onboarded === 1 ? "" : "s"} completed`} tone="blue" /><Kpi label="Open tickets" value={String(open)} detail={`${records.filter((record) => record.onboardingStatus === "pending_clarity").length} pending clarity`} tone="amber" /></section>
    <section className="analyticsCoverage" aria-label="Reporting data coverage"><div><span className="sectionLabel">Reporting data coverage</span><h2>What this report can confirm</h2><p>Figures use recorded portal data only. Missing sources stay visible and are never estimated.</p></div><ul><li><strong>{coverage.learningUnavailable}</strong><span>Learning source unavailable</span></li><li><strong>{coverage.unassignedOperations}</strong><span>Without Operations owner</span></li><li><strong>{coverage.paymentPlanMissing}</strong><span>Without recorded payment plan</span></li></ul></section>
    <section className="analyticsFocusGrid" aria-label="Priority decision and exceptions"><article className="analyticsPriority"><span>Priority action</span><h2>{briefing.priority.title}</h2><p>{briefing.priority.detail}</p><button type="button" onClick={() => { setCommandFocus(briefing.priority.focus); setSelectedInsight(null); }}>Review affected learners</button><dl><div><dt>What changed</dt><dd>{briefing.change.label}</dd></div><div><dt>Without action</dt><dd>{briefing.outlook.label}</dd></div></dl></article><article className="analyticsExceptions"><div><h2>Exception pulse</h2><p>Live, rules-based signals from this report scope.</p></div><div className="analyticsExceptionList"><button type="button" onClick={() => { setCommandFocus("urgent"); setSelectedInsight(null); }}><strong>{briefing.urgent}</strong><span>Open work at risk</span><small>Unassigned, waiting, or clarity-blocked</small></button><button type="button" onClick={() => { setCommandFocus("waiting"); setSelectedInsight(null); }}><strong>{briefing.waiting}</strong><span>Learners waiting</span><small>Needs an Operations response</small></button><button type="button" onClick={() => { setCommandFocus("lms"); setSelectedInsight(null); }}><strong>{briefing.lmsGaps}</strong><span>Access gaps</span><small>Batch assigned, LMS not active</small></button><button type="button" onClick={() => { setCommandFocus("collections"); setSelectedInsight(null); }}><strong>{money(briefing.collectionExposurePaise)}</strong><span>Collection exposure</span><small>Active learner balance pending</small></button></div></article></section>
    <section className="analyticsGrid analyticsVisualGrid"><article className="card analyticsPanel analyticsTrend"><div className="analyticsPanelHeading"><div><h2>Enrolment and collections</h2><p>Monthly intake and confirmed receipts. Select a month to inspect its learners.</p></div></div><TrendChart records={records} onSelectMonth={setSelectedMonth} /></article><article className="card analyticsPanel analyticsFunnelPanel"><div className="analyticsPanelHeading"><div><h2>Journey completion</h2><p>From confirmed sale to active learning access. Select a stage to drill down.</p></div></div><Funnel records={records} onSelect={selectFunnel} /></article></section>
    <section className="analyticsGrid analyticsReportGrid"><article className="card analyticsPanel analyticsBatchPanel"><div className="analyticsPanelHeading"><div><h2>Batch readiness</h2><p>Onboarding completion, confirmed collection, and open work by batch.</p></div></div>{batchHealth.length ? <div className="tableScroll"><table><thead><tr><th>Batch</th><th>Learners</th><th>Collections</th><th>Onboarding</th><th>Open work</th></tr></thead><tbody>{batchHealth.map((batch) => <tr key={batch.id} onClick={() => update("batch", batch.id)}><td><strong>{batch.name}</strong></td><td>{batch.learners.length}</td><td>{money(batch.collected)}</td><td><span className="statusBadge status-onboarded">{batch.rate}%</span></td><td>{batch.learners.filter((record) => record.openTicket).length}</td></tr>)}</tbody></table></div> : <div className="analyticsEmpty">Assign learners to a batch to calculate readiness.</div>}</article><article className="card analyticsPanel"><div className="analyticsPanelHeading"><div><h2>Collection attention</h2><p>EMI learners with an outstanding balance. This is a follow-up view only.</p></div><select value={collectionGroup} onChange={(event) => setCollectionGroup(event.target.value as CollectionGroupBy)} aria-label="Group collections by"><option value="programme">Programme</option><option value="salesAgent">Sales agent</option><option value="batch">Batch</option><option value="month">Sale month</option></select></div>{collectionGroups.length ? <div className="insightTable">{collectionGroups.slice(0, 5).map((group) => <div key={group.label}><strong>{group.label}</strong><span>{group.learners} learner{group.learners === 1 ? "" : "s"} · {money(group.pendingPaise)} pending</span><small>{group.overdue ? `${group.overdue} with no collection recorded` : "Part-payment follow-up"}</small></div>)}</div> : <div className="analyticsEmpty">No EMI collection follow-up is required in this view.</div>}</article></section>
    <LearningAnalytics records={records} />
    <details className="analyticsDetails"><summary>Open operational detail</summary><div className="analyticsDetailsBody"><section className="analyticsGrid"><article className="card analyticsPanel"><div className="analyticsPanelHeading"><div><h2>Operations friction</h2><p>Where repeated human attention is required.</p></div></div>{briefing.friction.length ? <div className="insightTable">{briefing.friction.map((item) => <button type="button" key={item.label} className="insightRowButton" onClick={() => { setCommandFocus(item.focus); setSelectedInsight(null); }}><strong>{item.label}</strong><span>{item.count} learner{item.count === 1 ? "" : "s"} affected</span><small>Review records</small></button>)}</div> : <div className="analyticsEmpty">No repeated friction is detected in this view.</div>}</article><article className="card analyticsPanel"><div className="analyticsPanelHeading"><div><h2>Sales ownership</h2><p>Sales volumes, confirmed collections, and completed onboarding.</p></div></div>{groupedAgents.length ? <div className="leaderboard">{groupedAgents.map(([email, item], index) => <button type="button" key={email} onClick={() => update("salesAgent", email)}><span>{index + 1}</span><strong>{item.name}</strong><small>{item.learners} learners · {money(item.collected)} · {item.learners ? Math.round(item.onboarded / item.learners * 100) : 0}% onboarded</small></button>)}</div> : <div className="analyticsEmpty">No sales-agent data for these filters.</div>}</article></section><section className="card analyticsIntelligence" aria-label="Operational insights"><div className="analyticsPanelHeading"><div><h2>Records needing attention</h2><p>Select a signal to see the related learners in the table.</p></div></div>{insights.length ? <div className="analyticsInsightGrid">{insights.map((insight) => <button type="button" className={`analyticsInsight analyticsInsight-${insight.tone}${selectedInsight === insight.id ? " is-selected" : ""}`} key={insight.id} onClick={() => { setSelectedInsight((current) => current === insight.id ? null : insight.id); setSelected(null); }}><strong>{insight.count}</strong><span>{insight.label}</span><small>{insight.detail}</small></button>)}</div> : <div className="analyticsInsightClear"><strong>All clear for this view.</strong><span>No unassigned work, onboarding, LMS, collection, or drop-off exception is currently detected.</span></div>}</section><section className="analyticsGrid analyticsOperationsBoards"><article className="card analyticsPanel"><div className="analyticsPanelHeading"><div><h2>Drop-off patterns</h2><p>Recorded reasons only; no inferred cause.</p></div></div>{dropOffGroups.length ? <div className="insightTable">{dropOffGroups.slice(0, 5).map((group) => <div key={group.reason}><strong>{group.reason}</strong><span>{group.learners} learner{group.learners === 1 ? "" : "s"} · {group.programmes.join(", ")}</span><small>{group.agents.join(", ")} · {group.batches.join(", ")}</small></div>)}</div> : <div className="analyticsEmpty">No recorded drop-offs in this view.</div>}</article><article className="card analyticsPanel"><div className="analyticsPanelHeading"><div><h2>Operations quality</h2><p>Documented response, onboarding, access, waiting, and reopening measures.</p></div></div>{quality.length ? <div className="insightTable">{quality.slice(0, 5).map((person) => <div key={person.name}><strong>{person.name}</strong><span>{person.learners ? `${Math.round(person.onboarded / person.learners * 100)}% onboarded · ${Math.round(person.lmsActive / person.learners * 100)}% LMS active` : "No assigned learners"}</span><small>{person.firstResponseMinutes === undefined ? "No sent-response time recorded" : `${person.firstResponseMinutes} min average first reply`} · {person.waiting} learner waiting · {person.reopened} reopened</small></div>)}</div> : <div className="analyticsEmpty">No Operations ownership data for this view.</div>}</article></section></div></details>
    <section className="card analyticsPanel analyticsRecords"><div className="analyticsPanelHeading"><div><h2>Learner records</h2><p>{records.length} matching learner{records.length === 1 ? "" : "s"}. Click a row to inspect the underlying record.</p></div><button type="button" className="secondary" onClick={() => downloadCsv(records)}>Export current view</button></div>{records.length ? <div className="tableScroll"><table><thead><tr><th>Learner</th><th>Programme / batch</th><th>Sales / Operations</th><th>Payments</th><th>Learning</th><th>Onboarding</th><th>Ticket</th></tr></thead><tbody>{records.map((record) => <tr key={record.ticketId} tabIndex={0} onClick={() => setSelected(record)} onKeyDown={(event) => event.key === "Enter" && setSelected(record)}><td><strong>{record.learnerName}</strong><small>{record.studentId} · {record.saleDate}</small></td><td>{record.programme}<small>{record.batchName}</small></td><td>{record.salesAgentName}<small>{record.operationsOwnerName}</small></td><td>{money(record.collectedPaise)} collected<small>{money(record.pendingPaise)} pending · {record.paymentPlan}{record.emiTenureMonths ? ` (${record.emiTenureMonths} months)` : ""}</small></td><td>{record.learningRisk === "unavailable" ? <small>No sync yet</small> : <><span className={`statusBadge learningRisk-${record.learningRisk}`}>{label(record.learningRisk ?? "unavailable")}</span><small>{record.learningProgressPercent ?? "—"}% progress · {record.attendancePercent ?? "—"}% attendance</small></>}</td><td><span className={`statusBadge status-${record.ticketStatus}`}>{label(record.onboardingStatus)}</span><small>{label(record.trainerCentralStatus)}</small></td><td><a href={`/tickets/${encodeURIComponent(record.ticketId)}`} onClick={(event) => event.stopPropagation()}>{record.reference}</a></td></tr>)}</tbody></table></div> : <div className="analyticsEmpty"><h3>No learner records match this view</h3><p>Clear a filter or import your historic learner workbook when it is ready.</p></div>}</section>
    {selected && <aside className="analyticsDrawer" aria-label="Selected learner details"><div className="analyticsDrawerHeading"><div><span className="analyticsKicker">Learner record</span><h2>{selected.learnerName}</h2></div><button type="button" className="secondary" onClick={() => setSelected(null)}>Close</button></div><dl><dt>Student ID</dt><dd>{selected.studentId}</dd><dt>Programme</dt><dd>{selected.programme}</dd><dt>Batch</dt><dd>{selected.batchName}</dd><dt>Sales agent</dt><dd>{selected.salesAgentName}</dd><dt>Operations owner</dt><dd>{selected.operationsOwnerName}</dd><dt>Collection</dt><dd>{money(selected.collectedPaise)} received · {money(selected.pendingPaise)} pending</dd><dt>Onboarding</dt><dd>{label(selected.onboardingStatus)}</dd><dt>TrainerCentral</dt><dd>{label(selected.trainerCentralStatus)}</dd>{selected.dropOffReason && <><dt>Drop-off</dt><dd>{label(selected.dropOffReason)} · {selected.dropOffDate}</dd></>}</dl><a className="button" href={`/tickets/${encodeURIComponent(selected.ticketId)}`}>Open ticket</a></aside>}
    </>}
  </div>;
}
