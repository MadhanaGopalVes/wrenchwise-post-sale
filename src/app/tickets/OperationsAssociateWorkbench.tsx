import { isCustomerWaiting, isOnboardingSlaBreached, type Ticket } from "@/lib/tickets";
import { rankCommandCards } from "@/lib/operations-command";

function Metric({ label, value, detail, tone }: { label: string; value: number; detail: string; tone: "teal" | "amber" | "blue" | "rose" }) {
  return <article className={`agentMetric agentMetric-${tone}`}><span>{label}</span><strong>{value}</strong><small>{detail}</small></article>;
}

function LearnerRow({ ticket, names }: { ticket: Ticket; names: Map<string, string> }) {
  const [card] = rankCommandCards([ticket], names);
  return <a className={`agentLearnerRow agentLearnerRow-${card.tone}`} href={card.href}><span className="avatar">{ticket.studentName.slice(0, 1).toUpperCase()}</span><span className="agentLearnerIdentity"><strong>{ticket.studentName}</strong><small>{ticket.program}</small><em>{card.reason}</em></span><span className="agentLearnerTime">{card.elapsed}</span><span className="agentLearnerAction">{card.recommendedAction}</span></a>;
}

function MonitoringRow({ ticket }: { ticket: Ticket }) {
  return <a className="agentMonitoringRow" href={`/tickets/${ticket.id}`}><span className="avatar">{ticket.studentName.slice(0, 1).toUpperCase()}</span><span><strong>{ticket.studentName}</strong><small>{ticket.program}</small></span><em>{ticket.status === "onboarded" ? "Onboarding complete" : "No action due"}</em></a>;
}

/** Associates work only their assigned learner records; unassigned allocation remains a manager responsibility. */
export function OperationsAssociateWorkbench({ userName, assigned, live, monitoring, names }: { userName: string; assigned: Ticket[]; live: Ticket[]; monitoring: Ticket[]; names: Map<string, string> }) {
  const priority = rankCommandCards(live, names);
  const priorityTickets = priority.map((card) => live.find((ticket) => ticket.id === card.id)).filter((ticket): ticket is Ticket => Boolean(ticket));
  const waiting = assigned.filter(isCustomerWaiting);
  const onboardingDue = assigned.filter((ticket) => isOnboardingSlaBreached(ticket.createdAt, Boolean(ticket.onboarding.updatedAt)) || ticket.status === "new" || ticket.status === "pending_clarity");
  const lmsPending = assigned.filter((ticket) => ticket.onboarding.batchId && ticket.trainerCentral.status !== "enrolled");
  const onboarded = assigned.filter((ticket) => ticket.status === "onboarded").length;
  const activePercent = assigned.length ? Math.round(onboarded / assigned.length * 100) : 0;
  const stage = [["New / clarity", onboardingDue.length, "agentBar-amber"], ["Batch & LMS ready", assigned.filter((ticket) => ticket.onboarding.batchId && ticket.trainerCentral.status === "enrolled").length, "agentBar-teal"], ["Onboarded", onboarded, "agentBar-blue"]] as const;
  const maxStage = Math.max(1, ...stage.map(([, count]) => count));

  return <main className="shell agentWorkbench"><header className="agentWorkbenchHeader"><div><p className="queueContext">Assigned learner work</p><h1>My learner work</h1><p>Only learners assigned to you are shown here, {userName}.</p></div><span className="agentRecordCount">{assigned.length} learner record{assigned.length === 1 ? "" : "s"}</span></header>
    <section className="agentMetrics" aria-label="My learner metrics"><Metric label="My active learners" value={live.length} detail="Current action required" tone="teal" /><Metric label="Customer waiting" value={waiting.length} detail="Reply required" tone="rose" /><Metric label="Onboarding due" value={onboardingDue.length} detail="New, clarity, or SLA risk" tone="amber" /><Metric label="Resolved / monitoring" value={monitoring.length} detail="No action due today" tone="blue" /></section>
    <section className="agentWorkGrid"><article className="agentListPanel"><div className="agentPanelHeading"><div><h2>My active learners</h2><p>Learners that need your next action.</p></div><span>{live.length} active</span></div>{priorityTickets.length ? <div className="agentLearnerList">{priorityTickets.slice(0, 8).map((ticket) => <LearnerRow key={ticket.id} ticket={ticket} names={names} />)}</div> : <div className="agentEmpty"><strong>No active learners right now.</strong><span>When a learner replies or a delivery task becomes due, it appears here automatically.</span></div>}</article><aside className="agentMonitoringPanel"><div className="agentPanelHeading"><div><h2>Resolved / monitoring</h2><p>Current work is complete. History stays available.</p></div><span>{monitoring.length} records</span></div>{monitoring.length ? <div className="agentMonitoringList">{monitoring.slice(0, 6).map((ticket) => <MonitoringRow key={ticket.id} ticket={ticket} />)}</div> : <div className="agentEmpty"><strong>No resolved learners yet.</strong><span>Completed learners stay here for future reference and return to Active when new work arises.</span></div>}</aside></section>
    <section className="agentProgress"><div className="agentPanelHeading"><div><h2>My learner progress</h2><p>Your assigned records across every current stage.</p></div><span>{activePercent}% onboarded</span></div><div className="agentProgressGrid"><article><h3>Onboarding stage</h3><div className="agentStageBars">{stage.map(([label, count, tone]) => <div key={label}><span>{label}</span><strong>{count}</strong><i><b className={tone} style={{ width: `${count / maxStage * 100}%` }} /></i></div>)}</div></article><article><h3>TrainerCentral status</h3><div className="agentStageBars"><div><span>Access active</span><strong>{assigned.filter((ticket) => ticket.trainerCentral.status === "enrolled").length}</strong><i><b className="agentBar-teal" style={{ width: `${assigned.length ? assigned.filter((ticket) => ticket.trainerCentral.status === "enrolled").length / assigned.length * 100 : 0}%` }} /></i></div><div><span>Invite / pending</span><strong>{assigned.filter((ticket) => ["invited", "not_enrolled"].includes(ticket.trainerCentral.status)).length}</strong><i><b className="agentBar-amber" style={{ width: `${assigned.length ? assigned.filter((ticket) => ["invited", "not_enrolled"].includes(ticket.trainerCentral.status)).length / assigned.length * 100 : 0}%` }} /></i></div></div></article><article><h3>Work guide</h3><p>Learner replies return a record to Active automatically. Update onboarding, assign the batch, then grant TrainerCentral access from the learner record.</p><a href="/tickets?queue=all">Browse my learner records</a></article></div></section>
  </main>;
}
