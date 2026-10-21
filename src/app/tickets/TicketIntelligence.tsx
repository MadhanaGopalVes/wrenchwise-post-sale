import { buildTicketIntelligence } from "@/lib/ticket-intelligence";
import type { Ticket } from "@/lib/tickets";

export function TicketIntelligence({ ticket }: { ticket: Ticket }) {
  const intelligence = buildTicketIntelligence(ticket);
  return <section className="ticketIntelligence" aria-labelledby="ticket-intelligence-title"><div className="intelligenceHeading"><div><p className="eyebrow">Operational guidance</p><h2 id="ticket-intelligence-title">Ticket intelligence</h2></div><span className="intelligenceLive">Live ticket record</span></div><div className="intelligenceBody"><div><p className="intelligenceLabel">Recommended next step</p><a className="intelligenceAction" href={intelligence.href}>{intelligence.nextAction}<span aria-hidden="true">→</span></a><p className="muted">{intelligence.explanation}</p></div><div className="signalList" aria-label="Current ticket signals">{intelligence.signals.map((signal) => <span className={`signal signal-${signal.tone}`} key={signal.label}>{signal.label}</span>)}</div></div></section>;
}
