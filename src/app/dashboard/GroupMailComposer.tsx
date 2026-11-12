"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";

import { sendGroupLearnerEmail } from "@/app/dashboard/actions";

type Recipient = { id: string; name: string; email: string; studentId: string; reference: string; batch: string; program: string };
type SearchResult = { recipients: Recipient[]; total: number; hasMore: boolean };

function escaped(value: string) { return value.replace(/[&<>\"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[character] ?? character); }
function replaceFiles(input: HTMLInputElement | null, files: File[]) { if (!input) return; const transfer = new DataTransfer(); files.forEach((file) => transfer.items.add(file)); input.files = transfer.files; }
function SubmitButton({ count }: { count: number }) { const { pending } = useFormStatus(); return <button type="submit" disabled={pending || !count}>{pending ? "Sending learner updates…" : `Review and send to ${count} learner${count === 1 ? "" : "s"}`}</button>; }

export function GroupMailComposer({ senderEmail, batches, programs }: { senderEmail: string; batches: string[]; programs: string[] }) {
  const editor = useRef<HTMLDivElement>(null); const attachmentInput = useRef<HTMLInputElement>(null); const inlineImageInput = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState<Recipient[]>([]); const [query, setQuery] = useState(""); const [batch, setBatch] = useState(""); const [program, setProgram] = useState("");
  const [search, setSearch] = useState<SearchResult>({ recipients: [], total: 0, hasMore: false }); const [loading, setLoading] = useState(false); const [searchError, setSearchError] = useState(""); const [selectionMessage, setSelectionMessage] = useState(""); const [page, setPage] = useState(0);
  const [bodyHtml, setBodyHtml] = useState(""); const [attachments, setAttachments] = useState<File[]>([]); const [inlineImages, setInlineImages] = useState<File[]>([]);

  const load = async (nextPage = 0, append = false) => {
    setLoading(true); setSearchError("");
    try {
      const params = new URLSearchParams({ q: query, batch, program, page: String(nextPage) });
      const response = await fetch(`/api/mail-centre/recipients?${params}`, { cache: "no-store" });
      const payload = await response.json() as SearchResult & { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Learners could not be loaded.");
      setSearch((current) => append ? { ...payload, recipients: [...current.recipients, ...payload.recipients] } : payload); setPage(nextPage);
    } catch (error) { setSearchError(error instanceof Error ? error.message : "Learners could not be loaded."); } finally { setLoading(false); }
  };
  useEffect(() => { const timer = window.setTimeout(() => void load(), 250); return () => window.clearTimeout(timer); // Recipient choices intentionally persist while search results change.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, batch, program]);
  const add = (recipients: Recipient[]) => {
    const additions = recipients.filter((candidate) => !selected.some((current) => current.id === candidate.id));
    if (selected.length + additions.length > 10) { setSelectionMessage("Choose up to 10 learners per immediate Mail Centre send."); return; }
    setSelected((current) => [...current, ...additions]); setSelectionMessage("");
  };
  const selectBatch = async () => {
    if (!batch) return; setSelectionMessage("");
    try {
      const params = new URLSearchParams({ batch, program, page: "0", pageSize: "10" }); const response = await fetch(`/api/mail-centre/recipients?${params}`, { cache: "no-store" }); const payload = await response.json() as SearchResult & { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Batch learners could not be loaded.");
      if (payload.total > 10) { setSelectionMessage(`${payload.total} eligible learners are in this batch. Select up to 10 individual learners for one immediate send.`); return; }
      add(payload.recipients);
    } catch (error) { setSelectionMessage(error instanceof Error ? error.message : "Batch learners could not be loaded."); }
  };
  const syncBody = () => setBodyHtml(editor.current?.innerHTML ?? "");
  const format = (command: "bold" | "italic" | "insertUnorderedList" | "insertOrderedList") => { editor.current?.focus(); document.execCommand(command); syncBody(); };
  const keyFormat = (event: React.KeyboardEvent<HTMLDivElement>) => { if (!(event.ctrlKey || event.metaKey)) return; if (event.key.toLowerCase() === "b") { event.preventDefault(); format("bold"); } if (event.key.toLowerCase() === "i") { event.preventDefault(); format("italic"); } };
  const updateInlineImages = (files: File[]) => { const existing = (editor.current?.innerHTML ?? "").replace(/<p>\s*<span[^>]*data-ww-inline[^>]*>[\s\S]*?<\/span>\s*<\/p>/gi, ""); const html = `${existing}${files.map((file, index) => `<p><span data-ww-inline="${index}" contenteditable="false">Image: ${escaped(file.name)}</span></p>`).join("")}`; if (editor.current) editor.current.innerHTML = html; setInlineImages(files); replaceFiles(inlineImageInput.current, files); setBodyHtml(html); };

  return <section className="groupMailPanel mailCentreCompose" aria-labelledby="group-mail-title"><header className="workspaceSectionHeading"><div><p className="eyebrow">Compose learner update</p><h2 id="group-mail-title">Create a traceable learner communication</h2><p>Sent as <strong>{senderEmail}</strong>. Every selected learner receives a separate email and their own learner-timeline entry.</p></div><span className="tableCount">{selected.length}/10 selected</span></header><form action={sendGroupLearnerEmail} className="groupMailForm">{selected.map((recipient) => <input key={recipient.id} type="hidden" name="ticketIds" value={recipient.id} />)}<input type="hidden" name="bodyHtml" value={bodyHtml} />
    <section className="mailRecipientWorkspace" aria-labelledby="recipient-heading"><div><span className="fieldLabel" id="recipient-heading">Recipients</span><p className="muted">Search only learners you are permitted to email. Selection remains while you refine the search.</p></div><div className="groupRecipientControls"><label>Batch<select value={batch} onChange={(event) => setBatch(event.target.value)}><option value="">All eligible batches</option>{batches.map((name) => <option key={name} value={name}>{name}</option>)}</select></label><label>Programme<select value={program} onChange={(event) => setProgram(event.target.value)}><option value="">All programmes</option>{programs.map((name) => <option key={name} value={name}>{name}</option>)}</select></label><button type="button" className="secondary" onClick={() => void selectBatch()} disabled={!batch}>Select eligible batch</button></div><label className="mailRecipientSearch">Find learner<input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, email, learner ID, or ticket reference" /></label>{selectionMessage && <p className="notice">{selectionMessage}</p>}{searchError && <p className="error">{searchError}</p>}<div className="mailSearchResults" aria-live="polite">{loading && !search.recipients.length ? <p className="muted">Searching authorised learners…</p> : search.recipients.length ? <>{search.recipients.map((recipient) => { const isSelected = selected.some((current) => current.id === recipient.id); return <div key={recipient.id} className="mailRecipientResult"><div><strong>{recipient.name}</strong><span>{recipient.email} · {recipient.studentId}</span><small>{recipient.program} · {recipient.batch || "No batch assigned"}</small></div><button type="button" className="secondary" disabled={isSelected} onClick={() => add([recipient])}>{isSelected ? "Selected" : "Add"}</button></div>; })}{search.hasMore && <button type="button" className="secondary" onClick={() => void load(page + 1, true)} disabled={loading}>{loading ? "Loading…" : "Load more learners"}</button>}</> : !loading ? <p className="muted">No authorised learner matches these filters.</p> : null}</div>{selected.length ? <div className="groupRecipients" aria-label="Selected learners">{selected.map((recipient) => <span key={recipient.id}><strong>{recipient.name}</strong><small>{recipient.email} · {recipient.batch || "Unassigned"}</small><button type="button" aria-label={`Remove ${recipient.name}`} onClick={() => setSelected((current) => current.filter((item) => item.id !== recipient.id))}>Remove</button></span>)}</div> : <p className="muted">Add one or more learners before composing the update.</p>}</section>
    <label>Subject<input name="subject" maxLength={240} required placeholder="Example: Important update for your batch" /></label><div><span className="fieldLabel">Message</span><div className="toolbar" aria-label="Rich text formatting"><button type="button" aria-label="Bold" title="Bold (Ctrl+B)" onClick={() => format("bold")}><strong>B</strong></button><button type="button" aria-label="Italic" title="Italic (Ctrl+I)" onClick={() => format("italic")}><em>I</em></button><button type="button" onClick={() => format("insertUnorderedList")}>• List</button><button type="button" onClick={() => format("insertOrderedList")}>1. List</button></div><div ref={editor} className="richEditor mailCentreEditor" contentEditable role="textbox" aria-multiline="true" aria-label="Email message" onInput={syncBody} onKeyDown={keyFormat} /></div><div className="groupMailUploads"><label>File attachments<input ref={attachmentInput} name="attachments" type="file" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.txt,.csv" onChange={(event) => setAttachments(Array.from(event.target.files ?? []))} /><small>PDF, Word, Excel, PNG, JPG, TXT, or CSV.</small></label><label>Images in email body<input ref={inlineImageInput} name="inlineImages" type="file" multiple accept="image/png,image/jpeg" onChange={(event) => updateInlineImages(Array.from(event.target.files ?? []))} /><small>PNG/JPG only. Embedded through Zoho and never stored by WrenchWise.</small></label></div>{(attachments.length || inlineImages.length) ? <div className="mailAttachmentList">{attachments.map((file, index) => <span key={`attachment-${file.name}-${index}`}>{file.name}<button type="button" aria-label={`Remove ${file.name}`} onClick={() => { const next = attachments.filter((_, itemIndex) => itemIndex !== index); setAttachments(next); replaceFiles(attachmentInput.current, next); }}>Remove</button></span>)}{inlineImages.map((file, index) => <span key={`image-${file.name}-${index}`}>{file.name} <small>inline image</small><button type="button" aria-label={`Remove ${file.name}`} onClick={() => updateInlineImages(inlineImages.filter((_, itemIndex) => itemIndex !== index))}>Remove</button></span>)}</div> : null}<p className="muted">Up to 5 files total, including embedded images, at 10 MB each. The immediate-send cap is 10 learners; messages are individual and no draft is stored.</p><label className="choiceControl compact"><input type="checkbox" required /><span><strong>Confirm recipients</strong><small>Each selected learner receives a separate message. A failed learner does not repeat successful sends.</small></span></label><SubmitButton count={selected.length} />
  </form></section>;
}
