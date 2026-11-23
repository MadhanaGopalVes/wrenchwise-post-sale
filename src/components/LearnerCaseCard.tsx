import type { Ticket } from "@/lib/tickets";
import type { ReactNode } from "react";

type LearnerCaseCardProps = {
  ticket: Ticket;
  batch: string;
  owner: string;
  deliveryState: string;
  nextAction: string;
  supportingDetail: string;
  priority: "normal" | "risk" | "waiting";
  monitoring: boolean;
  statusLabel: string;
  quickAction?: ReactNode;
};

/** A compact, reusable case summary for worklists; the ticket remains the source of full detail. */
export function LearnerCaseCard({ ticket, batch, owner, deliveryState, nextAction, supportingDetail, priority, monitoring, statusLabel, quickAction }: LearnerCaseCardProps) {
  return <><a className={`learnerQueueItem learnerQueueItem-${priority}`} href={`/tickets/${ticket.id}`}>
    <span className="learnerQueueIdentity">
      <span className="avatar" aria-hidden="true">{ticket.studentName.slice(0, 1).toUpperCase()}</span>
      <span>
        <strong>{ticket.studentName}</strong>
        <small className="learnerCaseReference">{ticket.reference} · {ticket.studentId}</small>
        <em>{ticket.program}</em>
      </span>
    </span>
    <span className="learnerQueueFacts">
      <span><small>Delivery</small><strong>{deliveryState}</strong></span>
      <span><small>Batch</small><strong>{batch}</strong></span>
      <span><small>Owner</small><strong>{owner}</strong></span>
    </span>
    <span className="learnerQueueAction">
      <span className={`statusBadge status-${ticket.status}`}>{statusLabel}</span>
      <strong>{monitoring ? "Open learner record" : nextAction}<span aria-hidden="true"> →</span></strong>
      <small>{supportingDetail}</small>
    </span>
  </a>{quickAction}</>;
}
