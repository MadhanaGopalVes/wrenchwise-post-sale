"use client";

import { useState } from "react";

type Issue = { sheet: string; row: number; field: string; message: string };
type Preview = { valid: boolean; learnerCount: number; collectionCount: number; paidCollectionCount: number; pendingCollectionCount: number; issues: Issue[] };
type Result = { importId: string; learnerCount: number; collectionCount: number };

async function requestImport(file: File, mode: "preview" | "confirm") {
  const form = new FormData();
  form.set("workbook", file);
  form.set("mode", mode);
  const response = await fetch("/api/admin/historic-import", { method: "POST", body: form });
  const payload = await response.json() as { error?: string; preview?: Preview; result?: Result };
  if (!response.ok) throw Object.assign(new Error(payload.error ?? "Unable to process workbook."), { preview: payload.preview });
  return payload;
}

export function HistoricImportWorkspace() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"preview" | "confirm" | null>(null);

  async function previewWorkbook() {
    if (!file) { setError("Choose the completed .xlsx workbook first."); return; }
    setBusy("preview"); setError(""); setResult(null);
    try { const response = await requestImport(file, "preview"); setPreview(response.preview ?? null); }
    catch (caught) { const issuePreview = caught as Error & { preview?: Preview }; setPreview(issuePreview.preview ?? null); setError(issuePreview.message); }
    finally { setBusy(null); }
  }

  async function confirmImport() {
    if (!file || !preview?.valid) return;
    setBusy("confirm"); setError("");
    try { const response = await requestImport(file, "confirm"); setResult(response.result ?? null); setPreview(null); }
    catch (caught) { const issuePreview = caught as Error & { preview?: Preview }; setPreview(issuePreview.preview ?? null); setError(issuePreview.message); }
    finally { setBusy(null); }
  }

  return <section className="importWorkspace workbookImportWorkspace">
    <div className="importHero workbookImportHero"><div><span className="workspaceOverline">Workbook migration</span><h2>Import historic learner data</h2><p>Use only the approved WrenchWise workbook. Validation runs before any learner, plan, or payment history is written.</p></div><a className="button secondary" href="/api/admin/historic-import/template">Download template</a></div>
    <article className="formCard importUpload"><div><span className="sectionLabel">Workbook intake</span><h2>Upload and validate</h2></div><label>Completed Excel file<input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(event) => { setFile(event.target.files?.[0] ?? null); setPreview(null); setResult(null); setError(""); }} /></label><p>Maximum 5 MB. Student ID links the Learners and Collections sheets. Sales Agent email may match an active Sales user or Former Sales staff. Leave Operations owner blank for the Operations Manager’s unassigned view.</p><button type="button" onClick={previewWorkbook} disabled={!file || busy !== null}>{busy === "preview" ? "Verifying workbook…" : "Verify learner data"}</button></article>
    {error && <p className="error">{error}</p>}
    {preview && <article className="importPreview"><div className="tableHeading"><div><span className="sectionLabel">Validation preview</span><h2>{preview.valid ? "Ready for confirmation" : "Corrections required"}</h2></div><span className={preview.valid ? "statusBadge status-onboarded" : "statusBadge status-pending_clarity"}>{preview.valid ? "Valid" : `${preview.issues.length} issue${preview.issues.length === 1 ? "" : "s"}`}</span></div><div className="statsRow"><div className="stat"><span>Learners</span><strong>{preview.learnerCount}</strong></div><div className="stat"><span>Collection rows</span><strong>{preview.collectionCount}</strong></div><div className="stat"><span>Paid / part paid</span><strong>{preview.paidCollectionCount}</strong></div><div className="stat"><span>Pending months</span><strong>{preview.pendingCollectionCount}</strong></div></div>{preview.issues.length > 0 && <div className="tableScroll"><table><thead><tr><th>Sheet</th><th>Row</th><th>Field</th><th>What to fix</th></tr></thead><tbody>{preview.issues.map((issue, index) => <tr key={`${issue.sheet}-${issue.row}-${issue.field}-${index}`}><td>{issue.sheet}</td><td>{issue.row}</td><td>{issue.field}</td><td>{issue.message}</td></tr>)}</tbody></table></div>}{preview.valid && <div className="importConfirm"><p>Confirmation creates historic learner records, payment plans, and append-only collection ledger entries. It will not send email or grant TrainerCentral access.</p><button type="button" onClick={confirmImport} disabled={busy !== null}>{busy === "confirm" ? "Importing verified data…" : "Confirm and import"}</button></div>}</article>}
    {result && <article className="importSuccess"><span className="sectionLabel">Import complete</span><h2>Historic data was imported safely</h2><p>{result.learnerCount} learner{result.learnerCount === 1 ? "" : "s"} and {result.collectionCount} paid collection{result.collectionCount === 1 ? "" : "s"} were added. Import reference: <strong>{result.importId}</strong>.</p><a className="button secondary" href="/tickets">Open learner queue</a></article>}
  </section>;
}
