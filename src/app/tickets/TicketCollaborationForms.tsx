"use client";

import { useEffect, useRef, useState } from "react";

type WorkItemType = "sales_clarification" | "operations_follow_up" | "collections_follow_up";
type TeamMember = { email: string; fullName: string; role: string };
type ServerAction = (formData: FormData) => void | Promise<void>;

const teams: Array<{ value: WorkItemType; label: string; detail: string }> = [
  { value: "sales_clarification", label: "Sales clarification", detail: "Sales team members" },
  { value: "operations_follow_up", label: "Operations follow-up", detail: "Operations team members" },
  { value: "collections_follow_up", label: "Collections follow-up", detail: "Operations team members handling collections" },
];

export function TicketWorkItemForm({ ticketId, membersByTeam, action }: { ticketId: string; membersByTeam: Record<WorkItemType, TeamMember[]>; action: ServerAction }) {
  const [team, setTeam] = useState<WorkItemType>("operations_follow_up");
  const members = membersByTeam[team];

  return <form action={action} className="workItemForm"><input type="hidden" name="ticketId" value={ticketId} /><div className="workItemFormHeading"><div><h3>Create internal work</h3><p>Assign one accountable next step without creating another learner record.</p></div></div><label className="workItemTitle">Work item<input name="title" maxLength={240} required placeholder="Example: Confirm weekend batch expectation" /></label><label>Team<select name="type" value={team} onChange={(event) => setTeam(event.target.value as WorkItemType)}>{teams.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}</select></label><label>Owner<select name="ownerEmail" required defaultValue="" key={team} disabled={!members.length}><option value="" disabled>{members.length ? "Select team member" : "No active members in this team"}</option>{members.map((member) => <option value={member.email} key={member.email}>{member.fullName} · {member.role.replaceAll("_", " ")}</option>)}</select><small>{teams.find((option) => option.value === team)?.detail} only.</small></label><label>Due date &amp; time<input name="dueAt" type="datetime-local" /><small>Appears in the owner’s action centre.</small></label><button type="submit" disabled={!members.length}>Create work item</button></form>;
}

export function TicketCommentComposer({ ticketId, canRequestSalesAction, action }: { ticketId: string; canRequestSalesAction: boolean; action: ServerAction }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [isRequestOpen, setIsRequestOpen] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isRequestOpen && !dialog.open) dialog.showModal();
    if (!isRequestOpen && dialog.open) dialog.close();
  }, [isRequestOpen]);

  return <div className="commentComposer"><form action={action} className="commentForm"><input type="hidden" name="ticketId" value={ticketId} /><label>Internal comment<textarea name="body" rows={3} required placeholder="Record a handover, clarification, or internal update" /></label><div className="commentActions"><button type="submit">Add internal comment</button>{canRequestSalesAction && <button type="button" className="secondary" onClick={() => setIsRequestOpen(true)}>Request Sales action</button>}</div></form>{canRequestSalesAction && <dialog ref={dialogRef} className="actionRequestDialog" onClose={() => setIsRequestOpen(false)} aria-labelledby="sales-action-title"><form action={action} className="actionRequestForm"><input type="hidden" name="ticketId" value={ticketId} /><input type="hidden" name="requestSalesAction" value="on" /><div><p className="queueContext">Sales escalation</p><h2 id="sales-action-title">Request a Sales action</h2><p>Sales receives an in-app alert and email only when a response is required.</p></div><label>What does Sales need to do?<textarea name="body" rows={4} required placeholder="Example: Confirm the agreed discount with the learner" /></label><div className="dialogActions"><button type="button" className="secondary" onClick={() => setIsRequestOpen(false)}>Cancel</button><button type="submit">Send Sales request</button></div></form></dialog>}</div>;
}
