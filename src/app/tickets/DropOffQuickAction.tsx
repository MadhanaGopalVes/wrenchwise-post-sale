import { updateStatus } from "./actions";

const reasons = [
  ["payment_issue", "Payment issue"], ["no_response", "No response"], ["schedule_or_batch_mismatch", "Schedule or batch mismatch"], ["sales_expectation_mismatch", "Sales expectation mismatch"], ["personal_reason", "Personal reason"], ["program_change", "Program change"], ["other", "Other"],
] as const;

export function DropOffQuickAction({ ticketId }: { ticketId: string }) {
  return <details className="learnerQueueQuickAction"><summary>Mark as dropped off</summary><form action={updateStatus}><input type="hidden" name="ticketId" value={ticketId} /><input type="hidden" name="status" value="dropped_off" /><label>Reason<select name="dropOffReason" required defaultValue=""><option value="" disabled>Select reason</option>{reasons.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>Date<input name="dropOffDate" type="date" required /></label><label>Note<textarea name="dropOffNotes" rows={2} /></label><button type="submit">Confirm drop-off</button></form></details>;
}
