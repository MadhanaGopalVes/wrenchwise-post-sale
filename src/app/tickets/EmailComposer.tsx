"use client";

import { useRef, useState } from "react";
import { useFormStatus } from "react-dom";

import { sendTicketEmail } from "@/app/tickets/actions";

function SendButton() {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending}>{pending ? "Sending…" : "Send with Zoho Mail"}</button>;
}

export function EmailComposer({ ticketId, studentEmail }: { ticketId: string; studentEmail: string }) {
  const editor = useRef<HTMLDivElement>(null);
  const [bodyHtml, setBodyHtml] = useState("");
  const [attachmentNames, setAttachmentNames] = useState<string[]>([]);
  const format = (command: "bold" | "italic" | "insertUnorderedList" | "insertOrderedList") => {
    editor.current?.focus();
    document.execCommand(command);
    setBodyHtml(editor.current?.innerHTML ?? "");
  };
  return <form action={sendTicketEmail} className="composer"><input type="hidden" name="ticketId" value={ticketId} /><input type="hidden" name="bodyHtml" value={bodyHtml} /><label>To<input name="toAddress" type="email" defaultValue={studentEmail} required /></label><label>Subject<input name="subject" required /></label><div><span className="fieldLabel">Message</span><div className="toolbar" aria-label="Rich text formatting"><button type="button" onClick={() => format("bold")}><strong>B</strong></button><button type="button" onClick={() => format("italic")}><em>I</em></button><button type="button" onClick={() => format("insertUnorderedList")}>• List</button><button type="button" onClick={() => format("insertOrderedList")}>1. List</button></div><div ref={editor} className="richEditor" contentEditable role="textbox" aria-multiline="true" onInput={() => setBodyHtml(editor.current?.innerHTML ?? "")} /></div><label>Attachments<input name="attachments" type="file" multiple onChange={(event) => setAttachmentNames(Array.from(event.target.files ?? []).map((file) => file.name))} /></label>{attachmentNames.length > 0 && <p className="muted">Selected: {attachmentNames.join(", ")}</p>}<p className="muted">Send supports up to 5 attachments, 10 MB each.</p><SendButton /></form>;
}
