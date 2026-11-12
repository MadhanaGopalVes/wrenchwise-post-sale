"use client";

import { useRef, useState } from "react";
import { useFormStatus } from "react-dom";

import { sendGroupLearnerEmail } from "@/app/dashboard/actions";

type Recipient = { id: string; name: string; email: string; batch: string };

function escaped(value: string) { return value.replace(/[&<>\"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[character] ?? character); }

function SubmitButton({ recipientCount }: { recipientCount: number }) {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending || !recipientCount || recipientCount > 10}>{pending ? "Sending separate learner emails…" : `Send to ${recipientCount} learner${recipientCount === 1 ? "" : "s"}`}</button>;
}

export function GroupMailComposer({ recipients }: { recipients: Recipient[] }) {
  const editor = useRef<HTMLDivElement>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batch, setBatch] = useState("");
  const [bodyHtml, setBodyHtml] = useState("");
  const [attachmentNames, setAttachmentNames] = useState<string[]>([]);
  const [inlineImageNames, setInlineImageNames] = useState<string[]>([]);
  const batches = [...new Set(recipients.map((recipient) => recipient.batch || "Unassigned"))].sort();
  const selected = recipients.filter((recipient) => selectedIds.includes(recipient.id));
  const addBatch = () => setSelectedIds((current) => [...new Set([...current, ...recipients.filter((recipient) => (recipient.batch || "Unassigned") === batch).map((recipient) => recipient.id)])]);
  const addLearner = (id: string) => setSelectedIds((current) => current.includes(id) ? current : [...current, id]);
  const removeLearner = (id: string) => setSelectedIds((current) => current.filter((currentId) => currentId !== id));
  const syncBody = () => setBodyHtml(editor.current?.innerHTML ?? "");
  const format = (command: "bold" | "italic" | "insertUnorderedList" | "insertOrderedList") => { editor.current?.focus(); document.execCommand(command); syncBody(); };
  const embedImages = (files: File[]) => {
    const existing = (editor.current?.innerHTML ?? "").replace(/<p>\s*<span[^>]*data-ww-inline[^>]*>[\s\S]*?<\/span>\s*<\/p>/gi, "");
    const html = `${existing}${files.map((file, index) => `<p><span data-ww-inline="${index}" contenteditable="false">Image: ${escaped(file.name)}</span></p>`).join("")}`;
    if (editor.current) editor.current.innerHTML = html;
    setInlineImageNames(files.map((file) => file.name)); setBodyHtml(html);
  };

  return <section className="groupMailPanel" aria-labelledby="group-mail-title"><div className="workspaceSectionHeading"><div><p className="eyebrow">Operations communication</p><h2 id="group-mail-title">Message a learner group</h2><p>Each learner receives an individual email from your connected Zoho mailbox and gets their own communication timeline entry.</p></div><span className="tableCount">{selected.length}/10 selected</span></div>{recipients.length ? <form action={sendGroupLearnerEmail} className="groupMailForm">{selectedIds.map((id) => <input key={id} type="hidden" name="ticketIds" value={id} />)}<input type="hidden" name="bodyHtml" value={bodyHtml} /><div className="groupRecipientControls"><label>Batch<select value={batch} onChange={(event) => setBatch(event.target.value)}><option value="">Select a batch</option>{batches.map((name) => <option key={name} value={name}>{name}</option>)}</select></label><button type="button" className="secondary" onClick={addBatch} disabled={!batch}>Add batch learners</button><label>Add one learner<select defaultValue="" onChange={(event) => { if (event.target.value) addLearner(event.target.value); event.target.value = ""; }}><option value="" disabled>Select learner</option>{recipients.filter((recipient) => !selectedIds.includes(recipient.id)).map((recipient) => <option key={recipient.id} value={recipient.id}>{recipient.name} · {recipient.batch || "Unassigned"}</option>)}</select></label></div>{selected.length ? <div className="groupRecipients" aria-label="Selected learners">{selected.map((recipient) => <span key={recipient.id}><strong>{recipient.name}</strong><small>{recipient.email} · {recipient.batch || "Unassigned"}</small><button type="button" aria-label={`Remove ${recipient.name}`} onClick={() => removeLearner(recipient.id)}>Remove</button></span>)}</div> : <p className="muted">Choose a batch or add individual learners. Only learners in your Operations email scope are available.</p>}{selected.length > 10 && <p className="error">Choose no more than 10 learners. This matches the portal&apos;s protected outbound-mail limit.</p>}<label>Subject<input name="subject" maxLength={240} required placeholder="Example: Important update for your batch" /></label><div><span className="fieldLabel">Message</span><div className="toolbar" aria-label="Rich text formatting"><button type="button" onClick={() => format("bold")}><strong>B</strong></button><button type="button" onClick={() => format("italic")}><em>I</em></button><button type="button" onClick={() => format("insertUnorderedList")}>• List</button><button type="button" onClick={() => format("insertOrderedList")}>1. List</button></div><div ref={editor} className="richEditor" contentEditable role="textbox" aria-multiline="true" onInput={syncBody} /></div><div className="groupMailUploads"><label>Attachments<input name="attachments" type="file" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.txt,.csv" onChange={(event) => setAttachmentNames(Array.from(event.target.files ?? []).map((file) => file.name))} /></label><label>Images in email body<input name="inlineImages" type="file" multiple accept="image/png,image/jpeg" onChange={(event) => embedImages(Array.from(event.target.files ?? []))} /><small>PNG/JPG only; embedded through Zoho and not stored or served by WrenchWise.</small></label></div>{attachmentNames.length > 0 && <p className="muted">Attachments: {attachmentNames.join(", ")}</p>}{inlineImageNames.length > 0 && <p className="muted">Embedded images: {inlineImageNames.join(", ")}</p>}<p className="muted">Up to 5 files total, including embedded images, at 10 MB each. Messages send immediately; no draft is stored.</p><label className="choiceControl compact"><input type="checkbox" required /><span><strong>Confirm recipients</strong><small>Each selected learner receives a separate message. Successful sends are not repeated if another learner fails.</small></span></label><SubmitButton recipientCount={selected.length} /></form> : <p className="muted">No learner tickets are currently available for group email in your Operations scope.</p>}</section>;
}
