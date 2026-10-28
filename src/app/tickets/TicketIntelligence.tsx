import { cookies } from "next/headers";

import { TicketLearningHealth } from "@/app/tickets/TicketLearningHealth";
import { readSession } from "@/lib/auth";
import { buildTicketIntelligence } from "@/lib/ticket-intelligence";
import type { Ticket } from "@/lib/tickets";
import { canAccessOperations } from "@/lib/roles";
import { getLearningData } from "@/lib/trainercentral-learning";

export async function TicketIntelligence({ ticket }: { ticket: Ticket }) {
  const intelligence = buildTicketIntelligence(ticket);
  const user = await readSession((await cookies()).get("ww_session")?.value);
  const canViewLearning = Boolean(user && (canAccessOperations(user.role) || user.role === "management"));
  const learning = canViewLearning ? await getLearningData([ticket.id]) : undefined;
  return <><section className="ticketIntelligence" aria-labelledby="ticket-intelligence-title"><div className="intelligenceHeading"><div><p className="eyebrow">Learner record</p><h2 id="ticket-intelligence-title">What needs attention</h2></div><span className="intelligenceLive">Current record</span></div><div className="intelligenceBody"><div><p className="intelligenceLabel">Next action</p><a className="intelligenceAction" href={intelligence.href}>{intelligence.nextAction}<span aria-hidden="true">→</span></a><p className="muted">{intelligence.explanation}</p></div><div className="signalList" aria-label="Current learner signals">{intelligence.signals.map((signal) => <span className={`signal signal-${signal.tone}`} key={signal.label}>{signal.label}</span>)}</div></div></section>{canViewLearning && <TicketLearningHealth ticketId={ticket.id} snapshot={learning?.snapshots.get(ticket.id)} attendance={learning?.attendance.get(ticket.id)} />}</>;
}
