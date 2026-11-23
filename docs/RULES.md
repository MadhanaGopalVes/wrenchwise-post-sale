# Business rules

## Sales submission

1. Required student, program, price, commitment, and ownership fields must be valid before submission.
2. Potential duplicates are warned using normalized email and phone data.
3. Submission creates a unique ticket before attempting email notification.
4. A confirmed submission is corrected through an audited change, not silent editing.
5. Sales-submission notifications go to `operations@wrench-wise.com` through Zoho Mail.

## Ticket lifecycle

Status values:

- `New`: ticket created and assigned to an Operations Agent.
- `Onboarded`: onboarding activity is complete and the learner is assigned to a batch.
- `Future Onboarding`: learner is onboarded but held for a future batch.
- `Pending Clarity`: Sales clarification, a misleading commitment, or a customer bottleneck must be resolved.

Exceptions include validation required, awaiting student, awaiting Sales, on hold, LMS failed, email failed, and cancelled.

1. Each open ticket has an Operations owner and next action.
2. Only Administrators and Operations users may change status; Operations Agents may change only their assigned tickets.
3. Status changes record actor and time in append-only activity.
4. Payment, onboarding, ticket, and LMS states remain independent.
5. Required onboarding items must be complete before LMS activation.

## Access

1. Administrators create team accounts and assign roles server-side.
2. There is at most one Sales Manager and one Operations Manager.
3. Sales Associates must report to the Sales Manager; Operations Associates must report to the Operations Manager.
4. Sales Managers have Sales intake, Operations queue view, Collections, and Common Search; they have no Team Access, Onboarding, or TrainerCentral access. Sales Associates have Sales intake, Operations queue view, and Common Search only.
5. Operations Managers have Operations, Program Batches, TrainerCentral, Onboarding, Collections, and Common Search access, but no Team Access. They manage batches and learner access for all tickets.
6. Operations Associates have Operations, Program Batches, TrainerCentral, Onboarding, and Common Search access, but no Team Access or Collections access. They view batches and assign/enrol only learners on their assigned tickets.
7. Management access is read-only by product policy; write actions must be enforced when management features are added.

8. Administrators, managers, and legacy Operations users may view tickets and use Common Search by ticket reference, email, phone number, name, or Student ID. Associates may access only records assigned to them; a guessed ticket URL must not reveal another learner's data.
9. Ticket status edits are limited to Administrators and the Operations Manager for all tickets, and the Operations Associate for assigned tickets.
10. Team email identities are immutable. Removing access deactivates login while preserving ticket and activity ownership.
11. Managers with active direct reports cannot be removed or moved to another role until the reports are reassigned.
12. Removing an Operations Associate reassigns owned tickets to another active Operations Associate. When none exists, the tickets are explicitly left unassigned for Operations Manager allocation and the change is recorded.
13. Approved development test learner records are retired from all portal queues, search, reports, and collections views. Their protected audit rows are retained rather than physically deleted.

## Historic learner release

1. A Historic Review record with learner name, valid email, programme, agreed fee, and normally a historic batch creates a permanent learner ticket directly; it never enters the Onboarding Queue. A `Future Onboarding` learner may be released without a batch only after onboarding completion and its date are recorded. A `Dropped Off` learner may be released without a batch when the drop-off reason and date are recorded; any confirmed historic EMI schedule and receipts remain in the permanent learner ledger.
2. Historic tickets are created unassigned when no Operations Associates are active.
3. Removing Sales access preserves the staff member as former Sales context. If no Sales Manager is active, the Administrator or Operations Manager performing the import is used only as the technical recovery owner; the original Sales identity remains recorded as historic context.
4. Bulk validation scans every unresolved historic record. Records missing a baseline fact move to Needs clarity with saved, learner-specific correction instructions. When a corrected Needs clarity record is saved and now meets the release gate, it moves to Ready automatically. Secondary operational facts do not block release: they appear as the Historic completion strip on the created ticket and are edited only by the Operations Manager or the assigned Operations Associate.

## Batches

1. Administrators and Operations Managers create, edit, map, synchronize courses, or archive batches. Operations Associates can view batches but cannot modify the catalogue.
2. Every batch belongs to one approved program or programme bundle and has Live/Pre-recorded, Online/Offline, and Morning/Evening classifications.
3. Operations can assign only an active batch belonging to the ticket's program.
4. Archived batches remain visible on historical onboarding records but cannot receive new learners.
5. A batch stores its dates, trainer, college, delivery classification, and one or more TrainerCentral course mappings. Its student list is derived from assigned tickets so learner ownership is not duplicated.
6. Administrators and Operations Managers may map a batch only to published courses from the latest synchronized TrainerCentral catalogue.
7. The batch trainer is copied from the mapped courses' assigned TrainerCentral speakers and is never typed separately in the portal. When the API returns no separate speaker, the academy default `ComputerScience Webinars` is used.

## Shared ticket

1. Sale fields are immutable after submission.
2. Comments and activity are append-only and visible to authorized Sales and Operations users.
3. New tickets are assigned to Operations Associates in round-robin order when at least one Operations Associate exists.
4. Student ID, name, email, phone, and ticket ownership are searchable through the common search.

## TrainerCentral

1. A program must have a course mapping before activation. Admin authorizes one shared academy connection; its credentials and tokens stay on the server. Operations uses portal permissions without receiving the academy password. Both OAuth start and callback require an Admin session.
2. Student email is the canonical TrainerCentral matching key; phone is never used to infer an LMS identity.
3. Existing learners and course memberships are checked before invitation.
4. Course creation, trainer assignment, content, and publication remain in TrainerCentral. The portal synchronizes the resulting published course for mapping.
5. Multiple portal batches may map to the same TrainerCentral course, and one approved bundle batch may map to multiple published courses. Portal batches remain separate operational cohorts; they do not create separate LMS batches.
6. Granting bundle access checks and creates membership separately for every mapped course using the same learner email. It keeps one learner ticket and never creates a second payment plan or learner record.
7. Overall bundle access is active only when every mapped course is enrolled. A partially enrolled bundle remains visible as a partial access state; a failed course can be retried without repeating a successful course.
8. The login email is triggered only after successful invitation and membership verification.
9. Failures preserve the internal record and produce a retryable exception.

## Communication

1. Only authorized company identities may send email.
2. Every message records its related student, enrollment, ticket, sender, recipients, subject, time, and result.
3. Internal notes are excluded from student communication by default.
4. Only Operations may view email bodies, inbound replies, and attachment metadata; Sales sees a neutral activity event only.
5. Administrators and Operations Managers may send learner email on any ticket; Operations Associates may send only on assigned tickets. Every sender uses their own connected Zoho mailbox and cannot impersonate another employee.
6. The shared `operations@wrench-wise.com` mailbox sends system notifications only: new-sale intake, access invitations, and assignment notices.
7. Learner email and replies use the sender's own connected Zoho mailbox. The OAuth sender must exactly match the employee's portal email. Reply synchronization checks the current owner plus every mailbox with a successful send on that ticket, preserving manager and previous-owner correspondence.
8. Every learner subject includes the short ticket reference. A reply is attached to an existing Zoho thread only when its inbound message belongs to the current sender's mailbox.
9. Send attempts are idempotent, record sending/sent/failed state, and are never silently repeated. The portal does not save email drafts.
10. Inbound replies are synchronized when an Operations user opens a ticket, by an explicit Refresh replies action, and by the daily reconciliation route.
11. Outbound attachments are streamed to Zoho, limited to five approved files of 10 MB each, and are never retained by the portal. PNG and JPG images selected for the email body are sent as Zoho inline images; they are included in the same file limit and are not stored or served by WrenchWise.
12. Mail Centre searches learner recipients server-side, pages results, and returns only learner tickets the sender is authorized to email. Batch selection verifies its eligible count on the server; it never treats the loaded page as the whole batch. It sends separate learner-specific messages to at most fifty selected learners, applies the normal outbound-mail limit to each message, and records each result on that learner's communication timeline. Cc and Bcc can contain only internal WrenchWise company addresses; learner addresses are never exposed to another learner. A successful request is labelled **Accepted by Zoho**, not confirmed inbox delivery. Only failed recipient records without attachments can be retried; attachment retries must be recomposed because WrenchWise does not retain files.
13. New tickets are assigned automatically to Operations Associates in round-robin order. No manager approval is required for initial assignment.
14. If four hours pass without an onboarding update, the Operations Manager receives one alert for that ticket. The manager may then reassign it; reassignment is never automatic.

## Payments

1. Store money as integer paise.
2. The agreed price changes only through an authorized, reasoned adjustment.
3. Payments are ledger entries; totals are never manually overwritten.
4. A supplied payment ID is unique.
5. Incorrect entries are reversed or adjusted with a reason, not deleted.
6. Refunds, discounts, and reversals use explicit entry types.
7. Overpayments remain visible.
8. A historic Pay After Placement (PAP) learner records exactly the confirmed ₹1,000 initial payment while placement is in progress. It has no EMI schedule, current-month target, overdue amount, or collections-worklist entry until a new payment agreement is explicitly recorded.
9. A dropped-off learner is excluded from live queues and new collection actions, but retains the complete historic payment schedule and append-only ledger. Historic imports retain confirmed EMI receipts; an Operations correction is a separate, reasoned adjustment rather than an overwrite.
10. Razorpay may create a hosted Payment Link only for a named active EMI and only from a server-side Operations action. A link may request the exact agreed EMI amount or a different amount within the learner's total contractual pending balance; the latter requires a reason and never changes the contractual schedule.
11. A Razorpay browser redirect is not payment proof. Only a signature-verified captured-payment webhook may append a Razorpay receipt to the ledger. Provider payment IDs and the link/installment mapping make retries idempotent; any mismatched payment is held for Operations review.

Calculations for month `M`:

```text
opening_paid(M) = sum(valid ledger entries before M)
current_paid(M) = sum(valid ledger entries during M)
closing_paid(M) = opening_paid(M) + current_paid(M)
outstanding = agreed_price - total_valid_payments
monthly_variance(M) = actual_receipts_recorded_against_M - agreed_emi_amount(M)
emi_collection_balance = total_agreed_emi_amount - total_emi_receipts
```

Negative outstanding is displayed as overpayment rather than forced to zero.

An EMI schedule is contractual. Lower or higher receipts are visible as actual collection and variance; they never roll into, rewrite, or increase a later agreed EMI amount. A late receipt is recorded against the EMI month it settles, even when the receipt date is later.
