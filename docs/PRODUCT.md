# Product definition

## Purpose

Give an EdTech post-sale team one reliable operational record from confirmed sale through onboarding, LMS activation, student communication, and collection tracking.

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

Capture student details, program, agreed price, initial payment, payment commitment, payment ID, special instructions, trainer expectations, batch expectations, and prerequisites. Submission creates a ticket directly; the Zoho notification to `operations@wrench-wise.com` activates only after the OAuth connection is completed.

Sales Associates can see their submitted records, add comments, and view shared activity. Common search can locate every ticket, but records outside the user's ownership are view-only. The Sales Manager sees the full Sales team queue.

### Ticket and onboarding

Assign an Operations owner, track status, maintain a checklist, record calls and follow-ups, show the next action, and expose exceptions.

Ticket statuses are `New` (created and assigned), `Onboarded` (onboarding complete and batch assigned), `Future Onboarding` (learner held for a later batch), and `Pending Clarity` (Sales or customer clarification required). Only Operations and Administrators can change status; Operations Associates can change assigned tickets only.

Operations Associates receive new tickets in round-robin order. The Operations Manager sees every ticket. Sale fields are immutable after submission; comments and activity remain append-only.

### TrainerCentral

Map internal programs to TrainerCentral courses, find or create learners, enroll without duplication, store external identifiers, retry failures, and retrieve available learner information.

### Communication

Send Zoho email from approved company identities, use controlled templates, and record communication alongside calls, notes, and operational effort on a single timeline.

Only Operations can read email bodies, reply content, and attachment metadata. Sales sees only neutral communication activity. Operations Associates can compose for their assigned tickets; Operations Managers can compose for every ticket.

### Payments and commitments

Record manual ledger entries with amount, date, payment ID, method, month, notes, and author. Compare committed and actual monthly amounts and calculate totals and balances from the ledger.

### Visibility

Provide common partial-match search by student name, email, phone number, Student ID, or short ticket reference; filters, role-appropriate dashboards, exports, exception queues, and complete audit history.

Sales Manager workspace contains Sales intake, queue view, Collections, and Common Search. Sales Associate has Sales intake, queue view, and Common Search. Operations Manager has all Operations modules except Team Access. Operations Associate has Operations, Onboarding, TrainerCentral, and Common Search, without Team Access or Collections. Administrator retains full access.

All authenticated team roles can view tickets and search customers by ticket reference, email, phone, name, or Student ID. Ticket status edits are restricted to Administrators and the Operations Manager for any ticket, and the Operations Associate for tickets assigned to that associate.

## Included scope

- Authentication and role-based access.
- Closed-sale submission.
- Post-sale tickets and onboarding.
- Students and program enrollments.
- TrainerCentral integration.
- Zoho communication.
- Manual payments, commitments, and monthly calculations.
- Dashboards, reports, exports, and audit history.

## Excluded scope

- Razorpay or other payment-gateway integration.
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
