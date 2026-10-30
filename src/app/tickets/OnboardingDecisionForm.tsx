"use client";

import { useState } from "react";

import { updateOnboardingAction } from "@/app/tickets/actions";
import type { Batch } from "@/lib/batches";
import type { TicketOnboarding } from "@/lib/tickets";

function DecisionButton({ name, enabled, title, detail, disabled, onChange }: { name: string; enabled: boolean; title: string; detail: string; disabled: boolean; onChange: (enabled: boolean) => void }) {
  return <div className="deliveryDecision">{enabled && <input type="hidden" name={name} value="on" />}<button type="button" className={enabled ? "deliveryDecisionButton is-active" : "deliveryDecisionButton"} aria-pressed={enabled} disabled={disabled} onClick={() => onChange(!enabled)}><span>{enabled ? "Selected" : "Not selected"}</span><strong>{title}</strong><small>{detail}</small></button></div>;
}

export function OnboardingDecisionForm({ ticketId, programName, onboarding, batches = [], canEdit = true }: { ticketId: string; programName: string; onboarding: TicketOnboarding; batches?: Batch[]; canEdit?: boolean }) {
  const currentMissing = onboarding.batchId && !batches.some((batch) => batch.id === onboarding.batchId);
  const [callCompleted, setCallCompleted] = useState(onboarding.callCompleted);
  const [futureBatch, setFutureBatch] = useState(onboarding.futureBatch);
  const [clarityRequired, setClarityRequired] = useState(onboarding.clarityRequired);

  return <section id="onboarding" className="card onboardingCard"><h2>Onboarding workspace</h2><p className="muted">Operations records the call, follow-ups, batch decision, and any clarity blocker here.</p>{!canEdit && <p className="notice">This ticket is not assigned to you. You can review the matching batches, but the Operations Manager must assign the ticket before you can save onboarding changes.</p>}<form action={updateOnboardingAction}><input type="hidden" name="ticketId" value={ticketId} /><label>Program<input value={programName} readOnly /></label><DecisionButton name="callCompleted" enabled={callCompleted} title="Onboarding call completed" detail="Confirm only after the learner has been contacted." disabled={!canEdit} onChange={setCallCompleted} /><label>Call outcome<textarea name="callOutcome" rows={2} defaultValue={onboarding.callOutcome} placeholder="Outcome of the onboarding call" disabled={!canEdit} /></label><label>Follow-up attempts<input name="followUpAttempts" type="number" min="0" max="100" defaultValue={onboarding.followUpAttempts} disabled={!canEdit} /></label><label>Available batch<select name="batchId" defaultValue={onboarding.batchId} disabled={!canEdit}><option value="">Select a batch</option>{currentMissing && <option value={onboarding.batchId}>{onboarding.batchAssignment} (archived)</option>}{batches.map((batch) => <option key={batch.id} value={batch.id}>{batch.name} · {batch.mode === "online" ? "Online" : "Offline"} · {batch.schedule === "morning" ? "Morning" : "Evening"}</option>)}</select></label>{batches.length === 0 && <p className="muted">No active batches exist for this program. The Operations Manager can create one, or mark Future Batch.</p>}<div className="deliveryDecisionGrid"><DecisionButton name="futureBatch" enabled={futureBatch} title="Hold for a future batch" detail="Keep the learner active but do not start delivery yet." disabled={!canEdit} onChange={setFutureBatch} /><DecisionButton name="clarityRequired" enabled={clarityRequired} title="Needs clarification" detail="Pause the next step until Sales or the learner responds." disabled={!canEdit} onChange={setClarityRequired} /></div><label>Operations notes<textarea name="notes" rows={3} defaultValue={onboarding.notes} placeholder="Notes and next action context" disabled={!canEdit} /></label>{canEdit && <button type="submit">Save onboarding update</button>}</form></section>;
}
