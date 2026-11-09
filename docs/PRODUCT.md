# Product definition

## Purpose

Give an EdTech post-sale team one reliable operational record from confirmed sale through onboarding, LMS activation, student communication, and collection tracking.

## Interface principles

The portal keeps established CRM wording such as Tickets, Operations Queue, Onboarding, Program Batches, and TrainerCentral so experienced support staff do not need to relearn the workflow. Its interface uses a responsive, high-contrast WrenchWise dark-glass visual system: translucent navigation and secondary surfaces create depth, while forms, queue data, and ticket records remain deliberately readable. Motion is subtle, respects reduced-motion settings, and never replaces a status, confirmation, or server-side permission check.

## Users

### Sales

- Submit a structured closed-sale form.
- View owned submissions and their high-level progress.
- Request corrections without silently changing confirmed data.

### Operations

- Receive, validate, assign, and progress tickets.
- Record onboarding calls, attempts, notes, outcomes, and next actions.
- Provision TrainerCentral access and handle exceptions.
- Send and review student communication.
- Maintain payment commitments and collection entries.

### Administrator

- Manage users, roles, programs, batches, course mappings, templates, and rules.
- Use `operations@wrench-wise.com` as the primary administrator account.

### Management

- View operational and collection dashboards without changing records.

## Core workflow

`Closed sale -> Operations ticket -> Validation -> Onboarding -> TrainerCentral access -> Login email -> Active student -> Ongoing communication and collections -> Completion`

## Feature catalogue

### Sales intake

Capture student details, program or approved course bundle, agreed price, initial payment, payment commitment, payment ID, special instructions, trainer expectations, batch expectations, and prerequisites. Submission creates a ticket directly; the Zoho notification to `operations@wrench-wise.com` activates only after the OAuth connection is completed.

Sales Associates can see their submitted records, add comments, and view shared activity. Common search can locate every ticket, but records outside the user's ownership are view-only. The Sales Manager sees the full Sales team queue.

### Ticket and onboarding

Assign an Operations owner, track status, maintain a checklist, record calls and follow-ups, show the next action, and expose exceptions.

The Operations onboarding workspace records call completion and outcome, follow-up attempts, batch assignment, future-batch hold, clarity blockers, and notes. Every Operations user can review the active batches matching the ticket's sold program. Saving these fields derives the ticket status and appends the change to the activity timeline; the Operations Manager can save any ticket and an Operations Associate can save only an assigned ticket.

Ticket statuses are `New` (created and assigned), `Onboarded` (onboarding complete and batch assigned), `Future Onboarding` (learner held for a later batch), and `Pending Clarity` (Sales or customer clarification required). Only Operations and Administrators can change status; Operations Associates can change assigned tickets only.

New tickets are assigned to active Operations Associates automatically in round-robin order. If no onboarding activity is recorded for four hours, the Operations Manager receives a single SLA alert and can reassign the ticket from the ticket detail view.

Operations Associates receive new tickets in round-robin order. The Operations Manager sees every ticket. Sale fields are immutable after submission; comments and activity remain append-only.

### TrainerCentral

Each portal batch stores its dates, college, Live or Pre-recorded delivery format, and student list through assigned tickets, and maps to one published course synchronized from TrainerCentral. The assigned TrainerCentral speaker becomes the portal batch trainer; when no separate speaker is returned, the academy default `ComputerScience Webinars` is used. Multiple portal batches may intentionally share that course. Operations matches learners by email, invites without duplicate enrollment, stores external identifiers, retries failures, and verifies membership. A portal batch never implies creation of a separate LMS batch. A programme bundle is one commercial entitlement in the portal; it requires its own mapped TrainerCentral course until multi-course LMS enrollment is deliberately introduced.

The learner TrainerCentral tab provides a read-only Learning Health summary. An authorized Operations user can explicitly refresh documented course engagement and test-report data for a confirmed course membership; the portal stores only the current operational summary, never raw LMS responses or assessment answers. Attendance is not inferred or scraped. An Operations Manager or Administrator imports a validated, auditable session-attendance workbook, where duplicate learner/course/session rows are rejected and excused sessions do not reduce the calculated percentage. Analytics and CSV exports show `No sync yet` or `No validated attendance imported` when the source does not supply a fact.

### Communication

Send Zoho email from approved company identities, use controlled templates, and record communication alongside calls, notes, and operational effort on a single timeline.

Only Operations can read email bodies, reply content, and attachment metadata. Sales sees only neutral communication activity. The assigned Operations Associate sends from their own Zoho mailbox; Operations Managers and Administrators review and reassign but never impersonate the agent. Customers may use `operations@wrench-wise.com`; exact sender-and-reference matches appear in the correct ticket and notify its assigned associate. Ambiguous messages remain in the Operations inbox for a manager to match manually.

### Payments and commitments

Record manual ledger entries with amount, date, payment ID, method, month, notes, and author. The agreed EMI schedule remains contractual; Operations compares each fixed EMI and the learner's total agreed EMI amount with actual receipts, variance, and remaining balance from the ledger without rewriting a later EMI.

### Visibility

Provide common partial-match search by student name, email, phone number, Student ID, or short ticket reference; filters, role-appropriate dashboards, exports, exception queues, and complete audit history.

Sales Manager workspace contains Sales intake, queue view, Collections, and Common Search. Sales Associate has Sales intake, queue view, and Common Search. Operations Manager has all Operations modules except Team Access. Operations Associate has Operations, Onboarding, TrainerCentral, and Common Search, without Team Access or Collections. Administrator retains full access.

Administrators and managers can view tickets and search customers within their documented workspace scope. Sales and Operations Associates can view and search only learner records assigned to them; the server denies guessed record URLs. Ticket status edits are restricted to Administrators and the Operations Manager for any ticket, and the Operations Associate for tickets assigned to that associate.

### Analytics

Administrators, Operations Managers, and Management can use a read-only analytics workspace. It provides date, programme, batch, sales-agent, Operations-owner, lifecycle, onboarding, TrainerCentral, payment-plan, and learning-health filters; learner and collection KPIs; monthly enrolment and collection trends; conversion funnel; sales performance; batch health; course-progress, attendance, assessment, and rules-based learning-risk metrics; and a drill-down learner table. Clicking a chart month, funnel step, performance row, batch, or learner keeps the selected filter context visible and leads to the existing ticket record. Exports contain only the selected records and are compatible with Excel and Power BI.

Team access is invitation-based: administrators enter a name and company email, the Operations mailbox sends a 48-hour password setup link, and the recipient creates their own password. Sales and Operations managers/associates must connect their own Zoho Mail account before any workspace module is unlocked.

Administrators can edit a team member's name, role, and manager. Removing access is a safe deactivation so ticket ownership and audit history remain intact. Administrators also maintain program-specific Online/Offline, Morning/Evening batches; Operations may assign only an active batch belonging to the learner's sold program.

Operations Managers administer only their own Operations Associate team: they can invite, edit, reactivate, deactivate, and reassign their associates' work. They cannot manage Sales roles, Administrator accounts, integrations, or organisation-wide settings.

## Learner outcome and collections foundation

The ticket workflow, learner outcome, TrainerCentral status, and collections are separate records. A learner outcome is `Not started`, `Active`, `Future Onboarding`, or `Dropped Off`; a dropped-off learner must have one approved reason and date. Approved reasons are payment issue, no response, schedule/batch mismatch, Sales expectation mismatch, personal reason, programme change, or other.

Payments use an append-only ledger in integer paise. Corrections are explicit adjustments or refunds rather than edits to historic amounts. The initial sale payment is a distinct ledger entry, separate from the remaining EMI agreement and its monthly payment entries. EMI plans are versioned: Sales creates the initial plan, an Operations Manager may create a new approved plan when the learner's arrangement changes, and the prior plan remains available for audit. Historic Review normalizes its dates before ticket creation, records the initial payment once, associates historic EMI payments with their actual EMI month, and carries onboarding completion, TrainerCentral access, lifecycle, and drop-off status into the permanent learner record. Repairing a created historic learner reconciles its saved payment rows to the exact ticket installment: a matching pre-existing entry is linked without changing its amount, date, or reference, while a missing saved payment is restored as a distinct audited historic entry. A repeated repair is idempotent: it does not create another identical plan version, and a duplicate system-restored payment is corrected with a separate negative adjustment that preserves the original ledger history. Completed or dropped-off historic learners do not generate false onboarding or LMS SLA alerts. Future collections remain Operations work. Historic Zoho Sheets imports will supply learner outcomes, plans, and individual payment entries through a validated preview before records are written.

### Historic baseline release

Historic Review creates a permanent, unassigned learner ticket when name, valid email, programme, agreed fee, and normally the historic batch are available. A future-onboarding learner can be released without a batch after the completed onboarding status and date are recorded; the ticket clearly identifies its pending batch and, where needed, EMI schedule. A dropped-off learner can be released without a batch or EMI schedule after the drop-off reason and date are recorded; it retains only the confirmed initial payment and needs no further completion action. A bulk release is stored as a resumable ten-ticket run: a browser interruption does not lose its progress, and a record-specific failure remains visible for correction without blocking other ready learners. The ticket retains the historic source context and exposes a role-protected Historic completion strip. Operations completes phone confirmation, batch mapping, EMI tenure/start, onboarding, and learning access through the normal ticket workflows. No schedule is fabricated and no ledger entry is changed; saved historic EMI payments are carried only when the full schedule is available to link them to their actual installments.

## Included scope

- Authentication and role-based access.
- Closed-sale submission.
- Post-sale tickets and onboarding.
- Students and program enrollments.
- TrainerCentral integration.
- Zoho communication.
- Manual and Razorpay Payment Link collections, commitments, and monthly calculations.
- Dashboards, reports, exports, and audit history.

## Excluded scope

- Full payment-gateway checkout, subscriptions, accounting, invoicing, or taxation. Razorpay Payment Links are limited to controlled EMI collection requests and verified receipt posting.
- AI parsing or paid AI services.
- Lead generation or pre-sales CRM.
- Marketing attribution and campaign automation.
- Payment processing, accounting, invoicing, or taxation.
- TrainerCentral replacement.
- Generic visual workflow builder.

## Success measures

- No confirmed sale is lost between Sales and Operations.
- Operations can see the next required action for every open ticket.
- TrainerCentral access is traceable and not duplicated.
- Every student interaction is visible in one timeline.
- Monthly collection and outstanding balance require no spreadsheet formulas.
