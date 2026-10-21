"use client";

import { useRef, useState } from "react";

import type { TicketCommunication } from "@/lib/tickets";

type CommunicationTimelineProps = { messages: TicketCommunication[] };

function senderLabel(message: TicketCommunication) {
  return message.direction === "inbound"
    ? `From: ${message.fromAddress ?? message.actor}`
    : `From: ${message.fromAddress ?? "operations@wrench-wise.com"} · To: ${message.toAddress}`;
}

export function CommunicationTimeline({ messages }: CommunicationTimelineProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<TicketCommunication | null>(null);
  const open = (message: TicketCommunication) => {
    setSelected(message);
    requestAnimationFrame(() => dialog.current?.showModal());
  };
  const close = () => dialog.current?.close();

  return <>
    <div className="communicationList" aria-label="Ticket email history">
      {messages.slice().reverse().map((message) => <button className="communicationItem" type="button" key={message.id} onClick={() => open(message)} aria-label={`Open email: ${message.subject}`}>
        <strong>{message.status.replaceAll("_", " ")} · {senderLabel(message)}</strong>
        <p>{message.subject}</p>
        <span>{message.actor} · {new Date(message.createdAt).toLocaleString("en-IN")}{message.attachmentNames.length ? ` · Attachments: ${message.attachmentNames.join(", ")}` : ""}</span>
      </button>)}
    </div>
    <dialog ref={dialog} className="emailDialog" onClose={() => setSelected(null)} aria-labelledby="email-dialog-subject">
      {selected && <div className="emailDialogContent">
        <div className="emailDialogHeader"><div><p className="eyebrow">{selected.direction === "inbound" ? "Received email" : "Sent email"}</p><h2 id="email-dialog-subject">{selected.subject}</h2></div><button type="button" className="secondary smallButton" onClick={close}>Close</button></div>
        <dl className="emailMetadata"><dt>{selected.direction === "inbound" ? "From" : "From / To"}</dt><dd>{senderLabel(selected)}</dd><dt>Received</dt><dd>{new Date(selected.createdAt).toLocaleString("en-IN")}</dd>{selected.attachmentNames.length > 0 && <><dt>Attachments</dt><dd>{selected.attachmentNames.join(", ")}</dd></>}</dl>
        <div className="emailContent"><p>{selected.bodyText || "No readable email content was returned by Zoho Mail."}</p></div>
        {selected.error && <p className="error">{selected.error}</p>}
      </div>}
    </dialog>
  </>;
}
