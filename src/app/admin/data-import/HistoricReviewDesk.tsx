"use client";

import { useEffect, useMemo, useState } from "react";

import type { ReviewDraft, ReviewRecord } from "@/lib/historic-review";
import { programs } from "@/lib/programs";

const states: ReviewRecord["state"][] = ["draft", "needs_clarification", "ready"];
const blankPayment = () => ({ label: "Installment", dueAmount: "", receivedAmount: "", status: "pending" as const, paidOn: "", paymentReference: "", note: "" });
const dateForInput = (value: string) => /^([12]\d{3})-\d{2}-\d{2}$/.test(value) ? value : "";

export function HistoricReviewDesk() {
  const [records, setRecords] = useState<ReviewRecord[]>([]);
  const [selected, setSelected] = useState<ReviewRecord | null>(null);
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = async () => { const response = await fetch("/api/admin/historic-review"); const body = await response.json(); if (response.ok) setRecords(body.records); else setMessage(body.error); };

  useEffect(() => { void refresh(); }, []);

  const matchingRecords = useMemo(() => {
    const search = query.trim().toLocaleLowerCase();
    if (!search) return records;
    return records.filter((record) => [record.draft.learnerName, record.draft.studentId, record.draft.email, record.draft.originalSalesEmail].some((value) => value.toLocaleLowerCase().includes(search)));
  }, [query, records]);
  const duplicateCount = (record: ReviewRecord) => records.filter((candidate) => candidate.id !== record.id && ((record.draft.studentId.trim() && candidate.draft.studentId.trim().toLowerCase() === record.draft.studentId.trim().toLowerCase()) || (record.draft.email.trim() && candidate.draft.email.trim().toLowerCase() === record.draft.email.trim().toLowerCase()))).length;

  const upload = async (file?: File) => {
    if (!file) return;
    setBusy(true); setMessage("");
    const form = new FormData(); form.set("workbook", file);
    const response = await fetch("/api/admin/historic-review", { method: "POST", body: form }); const body = await response.json(); setBusy(false);
    if (!response.ok) return setMessage(body.error);
    setRecords(body.records); setMessage(`${String(body.count)} learner row(s) staged for review.`);
  };
  const save = async () => {
    if (!selected) return;
    setBusy(true);
    const response = await fetch("/api/admin/historic-review", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(selected.finalTicketId ? { id: selected.id, draft: selected.draft, updateCreated: true } : { id: selected.id, draft: selected.draft, state: selected.state }) }); const body = await response.json(); setBusy(false);
    if (!response.ok) return setMessage(body.error);
    setRecords(body.records); setSelected(null); setMessage(selected.finalTicketId ? "Learner profile updated. Payment history was not changed." : "Review saved. No learner ticket or notification was created.");
  };
  const startManual = async () => {
    setBusy(true); setMessage("");
    const response = await fetch("/api/admin/historic-review", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ manual: true }) }); const body = await response.json(); setBusy(false);
    if (!response.ok) return setMessage(body.error);
    const record = (body.records as ReviewRecord[]).find((item) => item.id === body.id);
    setRecords(body.records); if (record) setSelected(structuredClone(record));
  };
  const createTicket = async () => {
    if (!selected) return;
    setBusy(true);
    const response = await fetch("/api/admin/historic-review", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: selected.id, draft: selected.draft, create: true }) }); const body = await response.json(); setBusy(false);
    if (!response.ok) return setMessage(body.error);
    setRecords(body.records); setSelected(null); setMessage("Permanent learner ticket created. The learner remains editable from this review desk; payment history stays append-only.");
  };
  const discard = async (record: ReviewRecord) => {
    const identity = record.draft.studentId || record.draft.learnerName || "this staged learner";
    if (!window.confirm(`Delete ${identity} from the staging list? This cannot create or remove a permanent learner ticket.`)) return;
    setBusy(true);
    const response = await fetch("/api/admin/historic-review", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: record.id }) }); const body = await response.json(); setBusy(false);
    if (!response.ok) return setMessage(body.error);
    setRecords(body.records); if (selected?.id === record.id) setSelected(null); setMessage("Duplicate staged learner removed. The audit record is retained.");
  };
  const update = (key: keyof ReviewDraft, value: string) => setSelected((current) => current ? { ...current, draft: { ...current.draft, [key]: value } } : current);
  const updatePayment = (index: number, key: "label" | "receivedAmount" | "paidOn" | "paymentReference", value: string) => setSelected((current) => current ? { ...current, draft: { ...current.draft, payments: current.draft.payments.map((payment, paymentIndex) => paymentIndex === index ? { ...payment, [key]: value, ...(key === "paidOn" && value ? { status: "paid" as const } : {}) } : payment) } } : current);
  const removePayment = (index: number) => setSelected((current) => current ? { ...current, draft: { ...current.draft, payments: current.draft.payments.length === 1 ? [blankPayment()] : current.draft.payments.filter((_, paymentIndex) => paymentIndex !== index) } } : current);

  return <section className="importWorkspace">
    <article className="card importHero"><div><p className="eyebrow">Pilot workspace</p><h2>Historic Learner Review Desk</h2><p className="muted">Find a learner, restore the missing details, then save the record for follow-up.</p></div><div className="buttonRow"><button type="button" onClick={() => void startManual()} disabled={busy}>Add one learner</button><label className="button secondary">Stage Excel rows<input hidden type="file" accept=".xlsx" onChange={(event) => void upload(event.target.files?.[0])} /></label></div></article>
    {message && <p className="notice">{message}</p>}
    <section className="card tablePanel historicReviewList">
      <div className="historicReviewListHeader"><div><p className="eyebrow">Private staging list</p><h2>{records.length} learner{records.length === 1 ? "" : "s"} awaiting review</h2></div><label className="historicSearch"><span>Find learner</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, Student ID, or email" aria-label="Search staged learners" /></label></div>
      {records.length ? <><p className="historicReviewCount">Showing {matchingRecords.length} of {records.length} learners</p><div className="tableScroll historicReviewTable"><table><thead><tr><th>Learner</th><th>Original Sales email</th><th>Review state</th><th><span className="srOnly">Action</span></th></tr></thead><tbody>{matchingRecords.map((record) => { const duplicates = duplicateCount(record); return <tr key={record.id}><td><strong>{record.draft.learnerName || "Unnamed learner"}</strong><small>{record.draft.studentId || "Student ID missing"} · {record.draft.email || "Email missing"}</small>{duplicates > 0 && <small className="historicDuplicate">Possible duplicate: {duplicates} matching staged record{duplicates === 1 ? "" : "s"}.</small>}</td><td>{record.draft.originalSalesEmail || "Not recorded"}</td><td><span className={`statusBadge status-${record.state === "ready" ? "onboarded" : "pending_clarity"}`}>{record.state.replaceAll("_", " ")}</span></td><td><div className="buttonRow"><button className="secondary" type="button" onClick={() => setSelected(structuredClone(record))}>Review</button>{!record.finalTicketId && <button className="secondary dangerButton" type="button" onClick={() => void discard(record)} disabled={busy}>Delete draft</button>}</div></td></tr>; })}</tbody></table></div>{!matchingRecords.length && <p className="emptySearch">No staged learner matches that search.</p>}</> : <p className="muted">Upload the approved historic learner sheet to begin.</p>}
    </section>
    {selected && <><button className="commandDrawerScrim" aria-label="Close review" onClick={() => setSelected(null)} /><aside className="commandDrawer historicReviewDrawer" role="dialog" aria-modal="true" aria-label="Historic learner review">
      <div className="commandDrawerHeader historicReviewHeader"><div><p className="eyebrow">{selected.finalTicketId ? "Edit saved learner" : "Review learner"}</p><h2>{selected.draft.learnerName || "Historic learner"}</h2><span>{selected.sourceRow ? `Source row ${selected.sourceRow}` : "Manual record"} · {selected.finalTicketId ? "Profile corrections are logged" : "Complete what you know"}</span></div><button className="secondary" type="button" onClick={() => setSelected(null)}>Close</button></div>
      <div className="reviewForm">
        <section className="reviewSection"><h3>Record details</h3><div className="reviewGrid">{!selected.finalTicketId && <label>Review state<select value={selected.state} onChange={(event) => setSelected({ ...selected, state: event.target.value as ReviewRecord["state"] })}>{states.map((state) => <option key={state} value={state}>{state.replaceAll("_", " ")}</option>)}</select></label>}<label>Student ID<input value={selected.draft.studentId} readOnly={Boolean(selected.finalTicketId)} onChange={(event) => update("studentId", event.target.value)} /></label><label>Learner name<input value={selected.draft.learnerName} onChange={(event) => update("learnerName", event.target.value)} /></label><label>Email<input value={selected.draft.email} onChange={(event) => update("email", event.target.value)} /></label><label>Programme / bundle<select value={selected.draft.programme} onChange={(event) => update("programme", event.target.value)}><option value="">Select programme or bundle</option>{programs.map((program) => <option key={program.key} value={program.name}>{program.name}</option>)}</select></label><label>Batch<input value={selected.draft.batchName} onChange={(event) => update("batchName", event.target.value)} /></label><label>Sale date<input type="date" value={dateForInput(selected.draft.saleDate)} readOnly={Boolean(selected.finalTicketId)} onChange={(event) => update("saleDate", event.target.value)} /></label><label>Agreed fee (₹)<input inputMode="decimal" value={selected.draft.agreedFee} readOnly={Boolean(selected.finalTicketId)} onChange={(event) => update("agreedFee", event.target.value)} /></label></div></section>
        <section className="reviewSection"><h3>Ownership & context</h3><div className="reviewGrid"><label>Original Sales email<input value={selected.draft.originalSalesEmail} readOnly={Boolean(selected.finalTicketId)} onChange={(event) => update("originalSalesEmail", event.target.value)} /></label><label>Operations owner <small>(optional)</small><input value={selected.draft.operationsOwnerEmail} onChange={(event) => update("operationsOwnerEmail", event.target.value)} /></label></div><label>Notes<textarea value={selected.draft.notes} onChange={(event) => update("notes", event.target.value)} /></label></section>
        {!selected.finalTicketId && <><section className="reviewSection"><h3>Payment commitment</h3><div className="reviewGrid"><label>Payment plan<select value={selected.draft.paymentPlan} onChange={(event) => update("paymentPlan", event.target.value)}><option value="Full payment">Full payment</option><option value="EMI">Monthly EMI</option></select></label>{selected.draft.paymentPlan === "EMI" && <><label>Regular monthly EMI (₹)<input inputMode="decimal" value={selected.draft.monthlyEmi} onChange={(event) => update("monthlyEmi", event.target.value)} /></label><label>EMI tenure (months)<input inputMode="numeric" value={selected.draft.emiTenureMonths} onChange={(event) => update("emiTenureMonths", event.target.value)} /></label><label>First EMI month<input type="date" value={dateForInput(selected.draft.emiStartsOn)} onChange={(event) => update("emiStartsOn", event.target.value)} /></label></>}</div></section><section className="reviewSection"><div className="reviewSectionHeading"><div><h3>Payment history</h3><p>Record confirmed payments. A payment ID is optional.</p></div><button type="button" className="secondary" onClick={() => setSelected({ ...selected, draft: { ...selected.draft, payments: [...selected.draft.payments, blankPayment()] } })}>Add installment</button></div>{selected.draft.payments.map((payment, index) => <div className="reviewPayment" key={index}><input value={payment.label} aria-label="Payment label" onChange={(event) => updatePayment(index, "label", event.target.value)} /><input value={payment.receivedAmount} aria-label="Received amount" placeholder="Amount received" onChange={(event) => updatePayment(index, "receivedAmount", event.target.value)} /><input type="date" value={dateForInput(payment.paidOn)} aria-label="Payment date" onChange={(event) => updatePayment(index, "paidOn", event.target.value)} /><input value={payment.paymentReference} aria-label="Optional payment ID" placeholder="Optional payment ID" onChange={(event) => updatePayment(index, "paymentReference", event.target.value)} /><button type="button" className="secondary paymentRemove" onClick={() => removePayment(index)} aria-label={`Remove ${payment.label || "installment"}`}>Remove</button></div>)}</section></>}
      </div>
      <footer className="historicReviewActions"><div><strong>{selected.finalTicketId ? "Update learner profile" : "Save as staged information"}</strong><p>{selected.finalTicketId ? "The payment ledger is protected and cannot be changed here." : "This does not create a learner ticket or send a notification."}</p></div><div className="buttonRow"><button type="button" className="secondary" onClick={() => void save()} disabled={busy}>{busy ? "Saving…" : selected.finalTicketId ? "Update profile" : "Save review"}</button>{!selected.finalTicketId && <button type="button" onClick={() => void createTicket()} disabled={busy}>{busy ? "Working…" : "Create learner ticket"}</button>}</div></footer>
    </aside></>}
  </section>;
}
