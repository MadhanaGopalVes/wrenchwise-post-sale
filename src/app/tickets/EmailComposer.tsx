"use client";

import { useRef, useState } from "react";
import { useFormStatus } from "react-dom";

import { sendTicketEmail } from "@/app/tickets/actions";

function SendButton() {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending}>{pending ? "Sending…" : "Send with Zoho Mail"}</button>;
}

const templates = [
  ["", "Write a custom message", "", "", "Use the ticket facts above. Do not promise an outcome that has not been recorded."],
  ["onboarding", "Onboarding welcome", "Welcome to WrenchWise", "<p>Welcome to WrenchWise. We are pleased to begin your onboarding journey.</p><p>Please reply to this email if you need any help.</p>", "Confirm the learner's preferred contact time before marking the onboarding call complete."],
  ["lms", "TrainerCentral access", "Your TrainerCentral access", "<p>Your TrainerCentral course access is ready. Please use your registered email address to sign in.</p>", "Use only after TrainerCentral shows Invited or Enrolled. Mention the registered email, never a password."],
  ["followup", "Onboarding follow-up", "Onboarding follow-up", "<p>We are following up on your onboarding. Please share a convenient time to connect.</p>", "Include one clear next step and record the follow-up attempt in Onboarding after sending."],
  ["payment", "Payment reminder", "Payment commitment reminder", "<p>This is a friendly reminder about your upcoming payment commitment. Please reply if you need clarification.</p>", "Refer to the agreed commitment only. Payment entries remain manual and must not be implied as received."],
  ["clarity", "Clarification required", "Clarification required", "<p>We need a quick clarification before completing your onboarding. Please reply with the requested details.</p>", "State exactly which detail is needed. Clear the Pending Clarity checkbox only after it is resolved."],
] as const;

function escaped(value: string) { return value.replace(/[&<>\"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[character] ?? character); }

export function EmailComposer({ ticketId, studentEmail, studentName, reference, sendAttemptId, batch, trainerCentralStatus, paymentCommitment }: { ticketId: string; studentEmail: string; studentName: string; reference: string; sendAttemptId: string; batch: string; trainerCentralStatus: string; paymentCommitment: string }) {
  const editor = useRef<HTMLDivElement>(null);
  const [bodyHtml, setBodyHtml] = useState("");
  const [attachmentNames, setAttachmentNames] = useState<string[]>([]);
  const [inlineImageNames, setInlineImageNames] = useState<string[]>([]);
  const [recipient, setRecipient] = useState(studentEmail);
  const [subject, setSubject] = useState("");
  const [guidance, setGuidance] = useState<string>(templates[0][4]);
  const syncBody = () => setBodyHtml(editor.current?.innerHTML ?? "");
  const format = (command: "bold" | "italic" | "insertUnorderedList" | "insertOrderedList") => {
    editor.current?.focus();
    document.execCommand(command);
    syncBody();
  };
  const applyTemplate = (key: string) => {
    const template = templates.find(([id]) => id === key) ?? templates[0];
    const html = template[3].replaceAll("{{student}}", studentName);
    setSubject(template[2]); setBodyHtml(html); setGuidance(template[4]);
    if (editor.current) editor.current.innerHTML = html;
  };
  const embedImages = (files: File[]) => {
    const existing = (editor.current?.innerHTML ?? "").replace(/<p>\s*<span[^>]*data-ww-inline[^>]*>[\s\S]*?<\/span>\s*<\/p>/gi, "");
    const html = `${existing}${files.map((file, index) => `<p><span data-ww-inline="${index}" contenteditable="false">Image: ${escaped(file.name)}</span></p>`).join("")}`;
    if (editor.current) editor.current.innerHTML = html;
    setInlineImageNames(files.map((file) => file.name)); setBodyHtml(html);
  };
  return <form action={sendTicketEmail} className="composer"><input type="hidden" name="ticketId" value={ticketId} /><input type="hidden" name="sendAttemptId" value={sendAttemptId} /><input type="hidden" name="bodyHtml" value={bodyHtml} /><div className="replyContext"><strong>Reply guidance</strong><span>Batch: {batch || "Not assigned"} · TrainerCentral: {trainerCentralStatus.replaceAll("_", " ")} · Payment: {paymentCommitment || "Not recorded"}</span><small>{guidance}</small></div><label>Email template<select defaultValue="" onChange={(event) => applyTemplate(event.target.value)}>{templates.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label><label>To<input name="toAddress" type="email" value={recipient} onChange={(event) => setRecipient(event.target.value)} required /></label>{recipient.trim().toLowerCase() !== studentEmail.toLowerCase() && <p className="notice">This recipient differs from the learner&apos;s registered email. The change will be recorded in the ticket.</p>}<label>Subject<input name="subject" value={subject} onChange={(event) => setSubject(event.target.value)} placeholder={`[${reference}] Subject`} required /></label><div><span className="fieldLabel">Message</span><div className="toolbar" aria-label="Rich text formatting"><button type="button" onClick={() => format("bold")}><strong>B</strong></button><button type="button" onClick={() => format("italic")}><em>I</em></button><button type="button" onClick={() => format("insertUnorderedList")}>• List</button><button type="button" onClick={() => format("insertOrderedList")}>1. List</button></div><div ref={editor} className="richEditor" contentEditable role="textbox" aria-multiline="true" onInput={syncBody} /></div><label>Attachments<input name="attachments" type="file" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.txt,.csv" onChange={(event) => setAttachmentNames(Array.from(event.target.files ?? []).map((file) => file.name))} /></label><label>Images in email body<input name="inlineImages" type="file" multiple accept="image/png,image/jpeg" onChange={(event) => embedImages(Array.from(event.target.files ?? []))} /><small>Choose PNG or JPG images; they are embedded through Zoho and not stored or served by WrenchWise.</small></label>{attachmentNames.length > 0 && <p className="muted">Attachments: {attachmentNames.join(", ")}</p>}{inlineImageNames.length > 0 && <p className="muted">Embedded images: {inlineImageNames.join(", ")}</p>}<p className="muted">Up to 5 files total, including embedded images, at 10 MB each. Your WrenchWise signature is added automatically. Messages are sent immediately; drafts are not stored.</p><SendButton /></form>;
}
