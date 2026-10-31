"use client";

import { useMemo, useState } from "react";

import type { AnalyticsRecord } from "@/lib/analytics";
import { getLearnerOnboardingSummary, type LearnerCommandFocus } from "@/lib/learner-onboarding-command";

const focusLabels: Array<{ id: LearnerCommandFocus; label: string }> = [
  { id: "all", label: "All action" },
  { id: "waiting", label: "Learner replies" },
  { id: "ownership", label: "Ownership" },
  { id: "onboarding", label: "Onboarding" },
  { id: "access", label: "Learning access" },
  { id: "learning", label: "Learning health" },
];

export function LearnerOnboardingIntelligence({ records }: { records: AnalyticsRecord[] }) {
  const [focus, setFocus] = useState<LearnerCommandFocus>("all");
  const summary = useMemo(() => getLearnerOnboardingSummary(records), [records]);
  const actionRows = useMemo(() => focus === "all" ? summary.actions : summary.actions.filter((item) => item.focus === focus), [focus, summary.actions]);
  const completion = summary.activeLearners ? Math.round(summary.onboardedLearners / summary.activeLearners * 100) : 0;

  return <section className="learnerCommand" aria-label="Learner and onboarding intelligence">
    <header className="learnerCommandHeader">
      <div><h2>Learner and onboarding intelligence</h2><p>Live learner movement, accountable onboarding, learning access, and documented learning health.</p></div>
      <div className="learnerCommandScope"><strong>{summary.activeLearners}</strong><span>active learner{summary.activeLearners === 1 ? "" : "s"} in this report scope</span></div>
    </header>

    <section className="learnerCommandScorecard" aria-label="Learner journey position">
      <article><span>Onboarded</span><strong>{summary.onboardedLearners}</strong><small>{completion}% of active learners</small></article>
      <article className={summary.onboardingNeedsAction ? "is-attention" : "is-positive"}><span>Onboarding needs action</span><strong>{summary.onboardingNeedsAction}</strong><small>Not complete or pending clarity</small></article>
      <article className={summary.accessGaps ? "is-attention" : "is-positive"}><span>Learning access gaps</span><strong>{summary.accessGaps}</strong><small>Batch assigned, access not active</small></article>
      <article className={summary.learnersWaiting ? "is-attention" : "is-positive"}><span>Learners waiting</span><strong>{summary.learnersWaiting}</strong><small>Needs an Operations reply</small></article>
      <article><span>Learning data available</span><strong>{summary.learningSynced}</strong><small>{summary.learningNeedsAttention} require follow-up</small></article>
    </section>

    <section className="learnerCommandJourney" aria-label="Learner journey completion">
      <div><span>Active learners</span><strong>{summary.activeLearners}</strong></div>
      <div><span>Onboarding complete</span><strong>{summary.onboardedLearners}</strong></div>
      <div><span>Access active</span><strong>{summary.activeLearners - summary.accessGaps}</strong></div>
      <div><span>Learning data synced</span><strong>{summary.learningSynced}</strong></div>
    </section>

    <section className="learnerCommandGrid">
      <article className="learnerActionPanel">
        <header><div><h3>Action queue</h3><p>One accountable next action per learner, ordered by operational urgency.</p></div></header>
        <nav className="learnerActionFilters" aria-label="Filter learner action queue">{focusLabels.map((item) => <button key={item.id} type="button" className={focus === item.id ? "is-active" : ""} aria-pressed={focus === item.id} onClick={() => setFocus(item.id)}>{item.label}</button>)}</nav>
        {actionRows.length ? <ul className="learnerActionList">{actionRows.slice(0, 8).map((item) => <li key={item.ticketId}><div><strong>{item.learnerName}</strong><span>{item.studentId} · {item.ownerName}</span><p>{item.reason}</p></div><a className="secondary button" href={`/tickets/${encodeURIComponent(item.ticketId)}`}>Open</a></li>)}</ul> : <div className="learnerCommandEmpty"><h3>No learner action in this view</h3><p>There is no recorded learner issue in the selected action category.</p></div>}
      </article>
      <article className="learnerHealthPanel">
        <h3>Delivery health</h3>
        <dl><div><dt>Unassigned learners</dt><dd>{summary.unassignedLearners}</dd><small>Need an Operations owner</small></div><div><dt>Learning follow-up</dt><dd>{summary.learningNeedsAttention}</dd><small>From synced source data only</small></div><div><dt>Onboarding completion</dt><dd>{completion}%</dd><small>Active learners only</small></div></dl>
        <p>TrainerCentral engagement is shown only after a documented learner refresh. Missing source data stays visible as unavailable.</p>
      </article>
    </section>

    <section className="learnerCommandReports">
      <article><header><h3>Batch readiness</h3><p>Delivery readiness by active learner cohort.</p></header>{summary.batches.length ? <div className="tableScroll"><table><thead><tr><th>Batch</th><th>Learners</th><th>Onboarded</th><th>Access gaps</th><th>Learning follow-up</th></tr></thead><tbody>{summary.batches.map((batch) => <tr key={batch.name}><td><strong>{batch.name}</strong></td><td>{batch.learners}</td><td>{batch.onboarded}</td><td>{batch.accessGaps}</td><td>{batch.learningNeedsAttention}</td></tr>)}</tbody></table></div> : <div className="learnerCommandEmpty"><p>Assign learners to a batch to see delivery readiness.</p></div>}</article>
      <article><header><h3>Owner workload</h3><p>Accountability across active learner records.</p></header>{summary.owners.length ? <div className="tableScroll"><table><thead><tr><th>Owner</th><th>Learners</th><th>Onboarding</th><th>Waiting</th></tr></thead><tbody>{summary.owners.map((owner) => <tr key={owner.name}><td><strong>{owner.name}</strong></td><td>{owner.learners}</td><td>{owner.onboardingNeedsAction}</td><td>{owner.waiting}</td></tr>)}</tbody></table></div> : <div className="learnerCommandEmpty"><p>No active learner ownership is recorded in this report scope.</p></div>}</article>
    </section>
  </section>;
}
