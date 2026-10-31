import type { TicketCollections as Collections } from "@/lib/ticket-collections";
import type { Ticket } from "@/lib/tickets";
import { recordCollectionAction, reviseEmiPlanAction } from "./actions";

const money = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;
const today = new Date().toISOString().slice(0, 10);

function readableDate(value: string) {
  return new Date(`${value}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

function EmiPlanForm({ ticket, collections, title }: { ticket: Ticket; collections: Collections; title: string }) {
  return <form action={reviseEmiPlanAction} className="collectionPlanForm"><input type="hidden" name="ticketId" value={ticket.id} /><label>Monthly EMI (₹)<input name="monthlyAmount" type="number" min="0.01" step="0.01" required defaultValue={ticket.paymentPlan?.monthlyInstallmentPaise ? (ticket.paymentPlan.monthlyInstallmentPaise / 100).toFixed(2) : ""} placeholder="Example: 10000" /></label><label>EMI tenure (months)<input name="tenureMonths" type="number" min="1" max="120" required defaultValue={ticket.paymentPlan?.tenureMonths ?? ""} placeholder="Example: 6" /><small>Enter the tenure confirmed with the learner.</small></label><label>First EMI month<input name="startsOn" type="date" required defaultValue={ticket.paymentPlan?.startsOn ?? `${today.slice(0, 7)}-01`} /></label><label className="collectionPlanReason">Reason for the schedule change<textarea name="note" rows={2} required placeholder="Example: Revised plan confirmed with learner on call" /></label><p>{title}. The remaining balance of <strong>{money(collections.pendingPaise)}</strong> is scheduled without changing historic payments.</p><button type="submit">Save schedule version</button></form>;
}

function PaymentEntry({ ticket, item, canRecord, pendingPaise }: { ticket: Ticket; item: Collections["installments"][number]; canRecord: boolean; pendingPaise: number }) {
  const remaining = Math.max(0, item.amountPaise - item.receivedPaise);
  const canCollect = canRecord && item.key !== "initial" && remaining > 0 && pendingPaise > 0;
  return <tr>
    <td><strong>{item.key === "initial" ? "Initial Payment" : item.label}</strong><small>{item.key === "initial" ? "Confirmed at sales before onboarding" : `EMI ${item.key.replace("emi-", "")}`}</small></td>
    <td>{readableDate(item.dueOn)}</td>
    <td>{money(item.amountPaise)}</td>
    <td className={item.receivedPaise ? "positive" : ""}>{item.receivedPaise ? money(item.receivedPaise) : "—"}</td>
    <td><strong>{remaining ? money(remaining) : "Paid"}</strong>{item.variancePaise !== 0 && <small className="collectionVariance">{item.variancePaise < 0 ? `${money(Math.abs(item.variancePaise))} short` : `${money(item.variancePaise)} extra`}</small>}</td>
    <td><span className={`statusBadge collection-${item.status}`}>{item.status}</span></td>
    <td>{canCollect ? <details className="collectionEntry"><summary>Record payment</summary><form action={recordCollectionAction}><input type="hidden" name="ticketId" value={ticket.id} /><input type="hidden" name="installmentKey" value={item.key} /><label>Amount received (₹)<input name="amount" type="number" min="0.01" max={(pendingPaise / 100).toFixed(2)} step="0.01" defaultValue={(remaining / 100).toFixed(2)} required /></label><label>Received on<input name="paidOn" type="date" defaultValue={today} required /></label><label>Payment reference<input name="paymentReference" placeholder="Receipt or payment ID" /></label><label>Remark <small>Required when this differs from the agreed EMI.</small><textarea name="note" rows={2} placeholder="Explain the difference or follow-up" /></label><button type="submit">Save payment</button></form></details> : item.key === "initial" ? <small>Sales payment</small> : <small>{canRecord ? "No payment needed" : "View only"}</small>}</td>
  </tr>;
}

export function TicketCollections({ ticket, collections, canRecord }: { ticket: Ticket; collections: Collections; canRecord: boolean }) {
  const initial = collections.installments.find((item) => item.key === "initial");
  const emiSchedule = collections.installments.filter((item) => item.key.startsWith("emi-"));
  const emiOutstanding = emiSchedule.reduce((sum, item) => sum + Math.max(0, item.amountPaise - item.receivedPaise), 0);

  return <section id="collections" className="card collectionsCard collectionsWorkspace"><header className="collectionsWorkspaceHeader"><div><h2>Collections</h2><p>Initial Payment is confirmed at sales. Each EMI is recorded against its agreed month and never changes a later commitment.</p></div><dl><div><dt>Course fee</dt><dd>{money(ticket.agreedPricePaise)}</dd></div><div><dt>Initial Payment</dt><dd className="positive">{money(initial?.receivedPaise ?? ticket.initialPaymentPaise)}</dd></div><div><dt>EMI outstanding</dt><dd className={emiOutstanding ? "warningText" : "positive"}>{money(emiOutstanding)}</dd></div></dl></header>

  {initial && <section className="initialPaymentPanel"><div><h3>Initial Payment</h3><p>Collected by Sales before the learner enters Operations. It is admission cash, not an EMI due.</p></div><dl><div><dt>Confirmed</dt><dd className="positive">{money(initial.receivedPaise)}</dd></div><div><dt>Recorded on</dt><dd>{initial.paidOn ? readableDate(initial.paidOn) : "Not recorded"}</dd></div><div><dt>Reference</dt><dd>{initial.paymentReferences.join(", ") || "Not recorded"}</dd></div></dl></section>}

  {!collections.planAvailable ? <section className="collectionSetup"><div><h3>Set the EMI schedule</h3><p>Keep the sales Initial Payment intact. Add only the learner’s remaining contractual EMI commitments.</p></div>{canRecord && collections.pendingPaise > 0 ? <EmiPlanForm ticket={ticket} collections={collections} title="This creates the agreed EMI schedule" /> : <p className="muted">Only the assigned Operations owner or Operations Manager can set the EMI schedule.</p>}</section> : <><section className="collectionScheduleHeading"><div><h3>Contractual EMI schedule</h3><p>{ticket.paymentPlan?.tenureMonths ?? emiSchedule.length} agreed month{(ticket.paymentPlan?.tenureMonths ?? emiSchedule.length) === 1 ? "" : "s"}. A short or extra payment remains visible on that same EMI.</p></div>{canRecord && collections.pendingPaise > 0 && <details className="collectionPlanEditor"><summary>Revise future schedule</summary><EmiPlanForm ticket={ticket} collections={collections} title="This creates an auditable schedule version for the remaining balance" /></details>}</section><div className="tableScroll collectionScheduleTable"><table><thead><tr><th>Commitment</th><th>Due month</th><th>Agreed</th><th>Received</th><th>Outstanding</th><th>Status</th><th>Action</th></tr></thead><tbody>{emiSchedule.map((item) => <PaymentEntry key={item.key} ticket={ticket} item={item} canRecord={canRecord} pendingPaise={collections.pendingPaise} />)}</tbody></table></div></>}

  <section className="paymentHistoryPanel"><header><div><h3>Payment history</h3><p>Append-only record of confirmed sales and Operations receipts.</p></div></header>{collections.paymentHistory.length ? <div className="tableScroll"><table><thead><tr><th>Payment</th><th>Amount</th><th>Received on</th><th>Reference</th><th>Remark</th></tr></thead><tbody>{collections.paymentHistory.map((entry, index) => <tr key={`${entry.installmentKey}-${entry.paidOn}-${index}`}><td><strong>{entry.label}</strong><small>{entry.source === "sales" ? "Sales record" : "Operations ledger"}</small></td><td className="positive">{money(entry.amountPaise)}</td><td>{readableDate(entry.paidOn)}</td><td>{entry.paymentReference || "—"}</td><td>{entry.note || "—"}</td></tr>)}</tbody></table></div> : <div className="collectionsEmpty"><p>No payment has been recorded for this learner yet.</p></div>}</section>
    <p className="collectionFootnote">Payments are append-only. Corrections create a new ledger entry; an agreed future schedule changes only through a documented plan revision.</p>
  </section>;
}
