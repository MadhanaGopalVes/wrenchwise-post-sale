# Business rules

## Sales submission

1. Required student, program, price, commitment, and ownership fields must be valid before submission.
2. Potential duplicates are warned using normalized email and phone data.
3. Submission creates a unique ticket before attempting email notification.
4. A confirmed submission is corrected through an audited change, not silent editing.
5. Sales-submission notifications go to `operations@wrench-wise.com` through Zoho Mail.

## Ticket lifecycle

Default path:

`Submitted -> New -> Assigned -> Onboarding Scheduled -> Onboarding In Progress -> Onboarding Completed -> LMS Provisioning -> Active -> Completed`

Exceptions include validation required, awaiting student, awaiting Sales, on hold, LMS failed, email failed, and cancelled.

1. Each open ticket has an Operations owner and next action.
2. Status changes record actor and time.
3. Payment, onboarding, ticket, and LMS states remain independent.
4. Required onboarding items must be complete before LMS activation.

## Access

1. Administrators create team accounts and assign roles server-side.
2. There is at most one Sales Manager and one Operations Manager.
3. Sales Associates must report to the Sales Manager; Operations Associates must report to the Operations Manager.
4. Sales Associates can see only their own tickets; Sales Managers can see all Sales tickets.
5. Operations Associates can see only tickets assigned to them; Operations Managers can see every ticket.
6. Management access is read-only by product policy; write actions must be enforced when management features are added.

## Shared ticket

1. Sale fields are immutable after submission.
2. Comments and activity are append-only and visible to authorized Sales and Operations users.
3. New tickets are assigned to Operations Associates in round-robin order when at least one Operations Associate exists.
4. Student ID, name, email, phone, and ticket ownership are searchable through the common search.

## TrainerCentral

1. A program must have a course mapping before activation.
2. Existing learners and enrollments are checked before creation.
3. The login email is triggered only after successful enrollment.
4. Failures preserve the internal record and produce a retryable exception.

## Communication

1. Only authorized company identities may send email.
2. Every message records its related student, enrollment, ticket, sender, recipients, subject, time, and result.
3. Internal notes are excluded from student communication by default.
4. Only Operations may view email bodies, inbound replies, and attachment metadata; Sales sees a neutral activity event only.
5. Operations Associates may compose only for their assigned tickets; Operations Managers and Administrators may compose for all tickets.
6. Until the Zoho OAuth connection is active, email drafts may be saved but never sent.
7. Outbound attachments are streamed to Zoho, limited to five files of 10 MB each, and are never retained by the portal.

## Payments

1. Store money as integer paise.
2. The agreed price changes only through an authorized, reasoned adjustment.
3. Payments are ledger entries; totals are never manually overwritten.
4. A supplied payment ID is unique.
5. Incorrect entries are reversed or adjusted with a reason, not deleted.
6. Refunds, discounts, and reversals use explicit entry types.
7. Overpayments remain visible.

Calculations for month `M`:

```text
opening_paid(M) = sum(valid ledger entries before M)
current_paid(M) = sum(valid ledger entries during M)
closing_paid(M) = opening_paid(M) + current_paid(M)
outstanding = agreed_price - total_valid_payments
monthly_variance(M) = current_paid(M) - expected_amount(M)
```

Negative outstanding is displayed as overpayment rather than forced to zero.
