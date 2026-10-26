"use client";

import { useEffect, useMemo, useState } from "react";

import type { ReviewDraft, ReviewRecord } from "@/lib/historic-review";

const states: ReviewRecord["state"][] = ["draft", "needs_clarification", "ready"];
const blankPayment = () => ({ label: "Installment", dueAmount: "", receivedAmount: "", status: "pending" as const, paidOn: "", paymentReference: "", note: "" });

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
    const response = await fetch("/api/admin/historic-review", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: selected.id, draft: selected.draft, state: selected.state }) }); const body = await response.json(); setBusy(false);
    if (!response.ok) return setMessage(body.error);
    setRecords(body.records); setSelected(null); setMessage("Review saved. No learner ticket or notification was created.");
  };
  const update = (key: keyof ReviewDraft, value: string) => setSelected((current) => current ? { ...current, draft: { ...current.draft, [key]: value } } : current);
  const updatePayment = (index: number, key: "label" | "receivedAmount" | "paidOn" | "paymentReference", value: string) => setSelected((current) => current ? { ...current, draft: { ...current.draft, payments: current.draft.payments.map((payment, paymentIndex) => paymentIndex === index ? { ...payment, [key]: value, ...(key === "paidOn" && value ? { status: "paid" as const } : {}) } : payment) } } : current);

  return <section className="importWorkspace">
    <article className="card importHero"><div><p className="eyebrow">Pilot workspace</p><h2>Historic Learner Review Desk</h2><p className="muted">Find a learner, restore the missing details, then save the record for follow-up.</p></div><label className="button">Stage Excel rows<input hidden type="file" accept=".xlsx" onChange={(event) => void upload(event.target.files?.[0])} /></label></article>
    {message && <p className="notice">{message}</p>}
    <section className="card tablePanel historicReviewList">
      <div className="historicReviewListHeader"><div><p className="eyebrow">Private staging list</p><h2>{records.length} learner{records.length === 1 ? "" : "s"} awaiting review</h2></div><label className="historicSearch"><span>Find learner</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, Student ID, or email" aria-label="Search staged learners" /></label></div>
      {records.length ? <><p className="historicReviewCount">Showing {matchingRecords.length} of {records.length} learners</p><div className="tableScroll historicReviewTable"><table><thead><tr><th>Learner</th><th>Original Sales email</th><th>Review state</th><th><span className="srOnly">Action</span></th></tr></thead><tbody>{matchingRecords.map((record) => <tr key={record.id}><td><strong>{record.draft.learnerName || "Unnamed learner"}</strong><small>{record.draft.studentId || "Student ID missing"} · {record.draft.email || "Email missing"}</small></td><td>{record.draft.originalSalesEmail || "Not recorded"}</td><td><span className={`statusBadge status-${record.state === "ready" ? "onboarded" : "pending_clarity"}`}>{record.state.replaceAll("_", " ")}</span></td><td><button className="secondary" type="button" onClick={() => setSelected(structuredClone(record))}>Review</button></td></tr>)}</tbody></table></div>{!matchingRecords.length && <p className="emptySearch">No staged learner matches that search.</p>}</> : <p className="muted">Upload the approved historic learner sheet to begin.</p>}
    </section>
    {selected && <><button className="commandDrawerScrim" aria-label="Close review" onClick={() => setSelected(null)} /><aside className="commandDrawer historicReviewDrawer" role="dialog" aria-modal="true" aria-label="Historic learner review">
      <div className="commandDrawerHeader historicReviewHeader"><div><p className="eyebrow">Review learner</p><h2>{selected.draft.learnerName || "Historic learner"}</h2><span>Source row {selected.sourceRow} · Complete what you know</span></div><button className="secondary" type="button" onClick={() => setSelected(null)}>Close</button></div>
      <div className="reviewForm">
        <section className="reviewSection"><h3>Record details</h3><div className="reviewGrid"><label>Review state<select value={selected.state} onChange={(event) => setSelected({ ...selected, state: event.target.value as ReviewRecord["state"] })}>{states.map((state) => <option key={state} value={state}>{state.replaceAll("_", " ")}</option>)}</select></label><label>Student ID<input value={selected.draft.studentId} onChange={(event) => update("studentId", event.target.value)} /></label><label>Learner name<input value={selected.draft.learnerName} onChange={(event) => update("learnerName", event.target.value)} /></label><label>Email<input value={selected.draft.email} onChange={(event) => update("email", event.target.value)} /></label><label>Programme<input value={selected.draft.programme} onChange={(event) => update("programme", event.target.value)} /></label><label>Batch<input value={selected.draft.batchName} onChange={(event) => update("batchName", event.target.value)} /></label><label>Sale date<input type="date" value={selected.draft.saleDate} onChange={(event) => update("saleDate", event.target.value)} /></label><label>Agreed fee (₹)<input inputMode="decimal" value={selected.draft.agreedFee} onChange={(event) => update("agreedFee", event.target.value)} /></label></div></section>
        <section className="reviewSection"><h3>Ownership & context</h3><div className="reviewGrid"><label>Original Sales email<input value={selected.draft.originalSalesEmail} onChange={(event) => update("originalSalesEmail", event.target.value)} /></label><label>Operations owner <small>(optional)</small><input value={selected.draft.operationsOwnerEmail} onChange={(event) => update("operationsOwnerEmail", event.target.value)} /></label></div><label>Notes<textarea value={selected.draft.notes} onChange={(event) => update("notes", event.target.value)} /></label></section>
        <section className="reviewSection"><div className="reviewSectionHeading"><div><h3>Payment history</h3><p>Record confirmed payments. A payment ID is optional.</p></div><button type="button" className="secondary" onClick={() => setSelected({ ...selected, draft: { ...selected.draft, payments: [...selected.draft.payments, blankPayment()] } })}>Add installment</button></div>{selected.draft.payments.map((payment, index) => <div className="reviewPayment" key={index}><input value={payment.label} aria-label="Payment label" onChange={(event) => updatePayment(index, "label", event.target.value)} /><input value={payment.receivedAmount} aria-label="Received amount" placeholder="Amount received" onChange={(event) => updatePayment(index, "receivedAmount", event.target.value)} /><input type="date" value={payment.paidOn} aria-label="Payment date" onChange={(event) => updatePayment(index, "paidOn", event.target.value)} /><input value={payment.paymentReference} aria-label="Optional payment ID" placeholder="Optional payment ID" onChange={(event) => updatePayment(index, "paymentReference", event.target.value)} /></div>)}</section>
      </div>
      <footer className="historicReviewActions"><div><strong>Save as staged information</strong><p>This does not create a learner ticket or send a notification.</p></div><button type="button" onClick={() => void save()} disabled={busy}>{busy ? "Saving…" : "Save review"}</button></footer>
    </aside></>}
  </section>;
}
