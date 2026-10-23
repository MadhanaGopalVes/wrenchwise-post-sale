import type { TicketCollections as Collections } from "@/lib/ticket-collections";
import type { Ticket } from "@/lib/tickets";
import { recordCollectionAction } from "./actions";

const money = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;
const today = new Date().toISOString().slice(0, 10);

export function TicketCollections({ ticket, collections, canRecord }: { ticket: Ticket; collections: Collections; canRecord: boolean }) {
  return <section id="collections" className="card collectionsCard"><div className="tableHeading"><div><p className="eyebrow">Permanent financial record</p><h2>Collections tracker</h2><p className="muted">Record what was actually received. The next EMI automatically carries any shortfall or prepayment.</p></div><span className="collectionTotal">Received <strong>{money(collections.collectedPaise)}</strong><small>Pending {money(collections.pendingPaise)}</small></span></div>
    {!collections.planAvailable && <p className="notice">This historic learner has no EMI plan yet. New EMI sales create every monthly provision at intake; existing plans can continue to use the append-only ledger.</p>}
    <div className="installmentGrid">{collections.installments.map((item) => {
      const remaining = Math.max(0, item.amountPaise - item.receivedPaise);
      const canCollectThis = canRecord && remaining > 0 && collections.pendingPaise > 0;
      return <article className={`installmentCard installment-${item.status}`} key={item.key}><div className="installmentHeading"><div><span>{item.key === "initial" ? "At sale" : "Monthly EMI"}</span><h3>{item.label}</h3><small>{item.dueOn}</small></div><span className={`statusBadge collection-${item.status}`}>{item.status}</span></div><dl><div><dt>Due now</dt><dd>{money(item.amountPaise)}</dd></div><div><dt>Received</dt><dd className={item.receivedPaise ? "positive" : ""}>{item.receivedPaise ? money(item.receivedPaise) : "—"}</dd></div><div><dt>{item.carriedPaise > 0 ? "Includes carried balance" : item.carriedPaise < 0 ? "Prepayment applied" : "Base EMI"}</dt><dd>{money(item.carriedPaise ? Math.abs(item.carriedPaise) : item.baseAmountPaise)}</dd></div></dl>{item.paymentReferences.length > 0 && <p className="installmentRefs">Ref: {item.paymentReferences.join(", ")}</p>}{canCollectThis && <details className="collectionEntry"><summary>Record payment · {money(remaining)} remaining</summary><form action={recordCollectionAction}><input type="hidden" name="ticketId" value={ticket.id} /><input type="hidden" name="installmentKey" value={item.key} /><label>Amount received (₹)<input name="amount" type="number" min="0.01" max={(collections.pendingPaise / 100).toFixed(2)} step="0.01" defaultValue={(remaining / 100).toFixed(2)} required /></label><label>Received on<input name="paidOn" type="date" defaultValue={today} required /></label><label>Payment reference<input name="paymentReference" placeholder="Receipt or payment ID" /></label><label>Collection remark <small>Required if this is less than due.</small><textarea name="note" rows={2} placeholder="Reason for a partial payment, pre-closure, or follow-up context" /></label><button type="submit">Save payment</button></form></details>}{!canRecord && <p className="muted">View only — the assigned Operations owner records payments.</p>}</article>;
    })}</div>
    <p className="muted">Every entry is append-only. A partial payment carries forward; a larger payment reduces upcoming EMI requirements. Earlier payment history is never edited or deleted.</p>
  </section>;
}
