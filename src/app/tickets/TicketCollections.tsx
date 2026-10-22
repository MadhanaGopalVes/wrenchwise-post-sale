import type { TicketCollections as Collections } from "@/lib/ticket-collections";
import type { Ticket } from "@/lib/tickets";
import { recordCollectionAction } from "./actions";

const money = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;

export function TicketCollections({ ticket, collections, canRecord }: { ticket: Ticket; collections: Collections; canRecord: boolean }) {
  return <section id="collections" className="card collectionsCard"><div className="tableHeading"><div><p className="eyebrow">Permanent financial record</p><h2>Collections tracker</h2></div><span className="muted">Received {money(collections.collectedPaise)} · Pending {money(collections.pendingPaise)}</span></div>
    {!collections.planAvailable && <p className="notice">No EMI schedule has been recorded for this learner yet. Historic payments remain in the ledger; the Operations Manager can add an EMI plan in the next release.</p>}
    <div className="tableScroll"><table><thead><tr><th>Due</th><th>Amount</th><th>Received</th><th>Status</th><th>Payment reference</th></tr></thead><tbody>{collections.installments.length ? collections.installments.map((item) => <tr key={item.key}><td>{item.label}<small>{item.dueOn}</small></td><td>{money(item.amountPaise)}</td><td>{item.receivedPaise ? money(item.receivedPaise) : "—"}<small>{item.paidOn || ""}</small></td><td><span className={`statusBadge collection-${item.status}`}>{item.status}</span></td><td>{item.paymentReferences.join(", ") || "—"}</td></tr>) : <tr><td colSpan={5}>No payment or EMI schedule recorded yet.</td></tr>}</tbody></table></div>
    {canRecord && collections.installments.length > 0 && <form action={recordCollectionAction} className="statusForm collectionForm"><input type="hidden" name="ticketId" value={ticket.id} /><label>Payment due<select name="installmentKey" required>{collections.installments.filter((item) => item.receivedPaise < item.amountPaise).map((item) => <option key={item.key} value={item.key}>{item.label} · {money(item.amountPaise - item.receivedPaise)} remaining</option>)}</select></label><label>Amount received (₹)<input name="amount" type="number" min="0.01" step="0.01" required /></label><label>Received on<input name="paidOn" type="date" required /></label><label>Payment reference<input name="paymentReference" placeholder="Receipt / Razorpay payment ID" /></label><label>Method<input name="paymentMethod" defaultValue="Manual" /></label><label>Note<input name="note" /></label><button type="submit">Record payment</button></form>}
    <p className="muted">Entries are append-only. A correction must be recorded as a separate adjustment; earlier payment history is never changed.</p>
  </section>;
}
