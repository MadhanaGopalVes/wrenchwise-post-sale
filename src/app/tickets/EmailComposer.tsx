"use client";

import { useRef, useState } from "react";
import { useFormStatus } from "react-dom";

import { sendTicketEmail } from "@/app/tickets/actions";

function SendButton() {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending}>{pending ? "Sending…" : "Send with Zoho Mail"}</button>;
}

const templates = [
  ["", "Write a custom message", "", ""],
  ["onboarding", "Onboarding welcome", "Welcome to WrenchWise", "<p>Welcome to WrenchWise. We are pleased to begin your onboarding journey.</p><p>Please reply to this email if you need any help.</p>"],
  ["lms", "TrainerCentral access", "Your TrainerCentral access", "<p>Your TrainerCentral course access is ready. Please use your registered email address to sign in.</p>"],
  ["followup", "Onboarding follow-up", "Onboarding follow-up", "<p>We are following up on your onboarding. Please share a convenient time to connect.</p>"],
  ["payment", "Payment reminder", "Payment commitment reminder", "<p>This is a friendly reminder about your upcoming payment commitment. Please reply if you need clarification.</p>"],
  ["clarity", "Clarification required", "Clarification required", "<p>We need a quick clarification before completing your onboarding. Please reply with the requested details.</p>"],
] as const;

export function EmailComposer({ ticketId, studentEmail, studentName, reference, sendAttemptId }: { ticketId: string; studentEmail: string; studentName: string; reference: string; sendAttemptId: string }) {
  const editor = useRef<HTMLDivElement>(null);
  const [bodyHtml, setBodyHtml] = useState("");
  const [attachmentNames, setAttachmentNames] = useState<string[]>([]);
  const [recipient, setRecipient] = useState(studentEmail);
  const [subject, setSubject] = useState("");
  const format = (command: "bold" | "italic" | "insertUnorderedList" | "insertOrderedList") => {
    editor.current?.focus();
    document.execCommand(command);
    setBodyHtml(editor.current?.innerHTML ?? "");
  };
  const applyTemplate = (key: string) => {
    const template = templates.find(([id]) => id === key) ?? templates[0];
    const html = template[3].replaceAll("{{student}}", studentName);
    setSubject(template[2]); setBodyHtml(html);
    if (editor.current) editor.current.innerHTML = html;
  };
  return <form action={sendTicketEmail} className="composer"><input type="hidden" name="ticketId" value={ticketId} /><input type="hidden" name="sendAttemptId" value={sendAttemptId} /><input type="hidden" name="bodyHtml" value={bodyHtml} /><label>Email template<select defaultValue="" onChange={(event) => applyTemplate(event.target.value)}>{templates.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label><label>To<input name="toAddress" type="email" value={recipient} onChange={(event) => setRecipient(event.target.value)} required /></label>{recipient.trim().toLowerCase() !== studentEmail.toLowerCase() && <p className="notice">This recipient differs from the learner&apos;s registered email. The change will be recorded in the ticket.</p>}<label>Subject<input name="subject" value={subject} onChange={(event) => setSubject(event.target.value)} placeholder={`[${reference}] Subject`} required /></label><div><span className="fieldLabel">Message</span><div className="toolbar" aria-label="Rich text formatting"><button type="button" onClick={() => format("bold")}><strong>B</strong></button><button type="button" onClick={() => format("italic")}><em>I</em></button><button type="button" onClick={() => format("insertUnorderedList")}>• List</button><button type="button" onClick={() => format("insertOrderedList")}>1. List</button></div><div ref={editor} className="richEditor" contentEditable role="textbox" aria-multiline="true" onInput={() => setBodyHtml(editor.current?.innerHTML ?? "")} /></div><label>Attachments<input name="attachments" type="file" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.txt,.csv,.zip" onChange={(event) => setAttachmentNames(Array.from(event.target.files ?? []).map((file) => file.name))} /></label>{attachmentNames.length > 0 && <p className="muted">Selected: {attachmentNames.join(", ")}</p>}<p className="muted">Up to 5 approved files, 10 MB each. Your WrenchWise signature is added automatically. Messages are sent immediately; drafts are not stored.</p><SendButton /></form>;
}
