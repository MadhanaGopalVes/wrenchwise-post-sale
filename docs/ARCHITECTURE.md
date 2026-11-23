# Architecture

## Shape

Use a modular monolith: one TypeScript web application backed by one Neon PostgreSQL database.

```text
Browser
  -> Web application
       -> Authentication and authorization
       -> Sales submissions
       -> Tickets and onboarding
       -> Program batch catalogue
       -> Students and enrollments
       -> TrainerCentral adapter
       -> Zoho Mail adapter
       -> Payment ledger
       -> Reports and audit history
  -> Neon PostgreSQL
```

## Responsibilities

- Header notifications show a bell and unread count. The alert list opens only when the user clicks the bell; page loads and incoming alerts never automatically open a popup over the workspace. Learner links and dismissal remain available inside the list.
- PostgreSQL stores the operational truth and enforces uniqueness and financial integrity.
- Sales Intake creates the single learner handover record: learner identity, programme or approved bundle, agreed fee, Sales Initial Payment, any remaining contractual EMI plan, and delivery context. Its handover preview is a browser-only reflection of form inputs; server validation remains the source of truth before the Operations ticket is created.
- Sales Intake now persists an Onboarding Queue record before ticket creation. It captures all five selected-programme readiness questions (ten for the approved AIML + Generative AI bundle) as non-blocking context, assigns the least-loaded active Operations Associate, and lets that Agent start onboarding then convert the record into one live learner ticket. Sales selects only Initial Payment, EMI tenure, and first EMI month; the server calculates the contractual monthly EMI from the remaining agreement, with the final installment absorbing paise rounding. Conversion preserves the assigned Agent as sole Operations owner and copies the readable readiness snapshot into the ticket's Sales handover notes.
- Onboarding Queue is a pre-ticket call workspace: the assigned Agent records the call outcome, notes, follow-up date, and four handover confirmations. Pending and unreachable calls remain in the queue. The server permits conversion only after a saved completed call and every confirmation; the UI cannot bypass that rule.
- A payment schedule is contractual: each initial payment or EMI retains its agreed month and amount. Ledger receipts record the actual amount received for that month, including a late receipt allocated to an earlier EMI; shortfalls and excess receipts remain visible and never silently carry into or reduce later EMIs. An incorrect receipt is corrected through a reasoned append-only adjustment, and any future-schedule change is an explicit, auditable plan revision.
- The application stores scrypt password hashes and signed sessions; server-side authorization enforces roles.
- Team & Roles is the scoped administration surface for account access and reporting lines; Connections is the Administrator-only view of stored system readiness, SLA controls, and recoverable provider work. Neither page reveals credentials or weakens server-side authorization.
- The ticket Collections workspace presents the Sales-confirmed Initial Payment separately from the EMI schedule. When a legacy ticket has a confirmed sales initial amount but no matching old ledger row, the read-only projection shows one sales-source payment for reconciliation; it does not write or duplicate a ledger entry. Operations receipts remain append-only, and payment history always identifies its sales or Operations source.
- Razorpay is limited to server-created Payment Links for a named active EMI. The requested amount may be the exact EMI outstanding amount or an authorized different amount with a reason; it never rewrites the contractual schedule. The portal stores provider identifiers and link state, but never card, UPI, or gateway credentials. A raw-body HMAC-verified captured-payment webhook claims the provider event and appends exactly one ledger entry in the same database transaction; redirects never post receipts.
- Sign-in failures are rate-limited by hashed email and ingress IP in PostgreSQL. Successful sign-in clears its own old failure count, preventing a malicious lockout from persisting. Sessions are signed, HttpOnly, high-priority cookies with a one-day maximum lifetime; an inactive account is rejected on every request. Password setup email links are exchanged once into a ten-minute HttpOnly setup cookie containing only a signed token digest, then redirect to a token-free form URL. New passwords require at least twelve characters.
- Server-side authorization is the source of truth. Administrators and managers have their documented scope; Sales and Operations Associates may retrieve only learner records assigned to them, including when a ticket URL is guessed directly. Browser-facing cookie-authenticated API mutations reject a foreign origin before reading request data. OAuth callbacks, webhooks, and scheduled jobs use their own state, signature, or bearer-secret controls instead.
- Responses carrying portal content are marked `private, no-store`; security headers deny framing, reduce referrer leakage, disable unused browser capabilities and DNS prefetching, isolate the browsing context, and omit `unsafe-eval` from the production CSP.
- The free security gate runs on both pull requests and direct pushes to `main`: `npm audit --omit=dev --audit-level=high` blocks known high/critical production dependency vulnerabilities, and Gitleaks blocks committed credentials. Neither check requires a paid API key or sends portal records to an AI service.
- Zoho email is communication and notification, never the ticket source of truth.
- Customer Inbox is the controlled shared-mail review surface: it separates messages that require a human routing decision from messages already linked to a learner ticket. Attention Centre is a separate, derived priority surface for live ticket, SLA, learning, access, and collection signals. Neither page creates a second message or alert state; operators complete the action in the linked learner ticket, which removes the derived signal naturally.
- Zoho OAuth derives the callback from the current environment, keeps local development tokens in git-ignored storage, and stores production refresh tokens in PostgreSQL. The shared `operations@wrench-wise.com` grant is reserved for system notifications. Each team identity has a separate OAuth record; learner communication resolves the ticket owner and requires that Zoho expose that exact address as send-enabled. Short-lived access tokens are cached per mailbox until near expiry.
- Outbound learner sends use a unique persisted attempt ID from the assigned associate's connected Zoho mailbox. Customers may also write to `operations@wrench-wise.com`: Zoho's signed outgoing webhook triggers an idempotent shared-inbox reconciliation, with the daily secured route as fallback. The first webhook request is protected by a one-time bootstrap secret and enrolls Zoho's `x-hook-secret` in PostgreSQL; all later calls verify Zoho's HMAC `x-hook-signature` header, so the permanent webhook URL holds no credential. The portal matches the ticket reference and registered learner email, routes an exact match to the assigned associate, and exposes uncertain messages only to Operations leadership for manual matching. It never guesses. Shared-inbox message IDs make retries safe.
- Round-robin assignment happens synchronously at ticket creation. A four-hour SLA check runs when the Operations queue/dashboard is opened and through the secured daily free-tier reconciliation route; the alert is persisted on the ticket so it is sent once, and reassignment remains a manager decision.
- TrainerCentral remains the learning system of record.
- TrainerCentral uses its own server-side OAuth grant. Student email is the canonical LMS identity key; phone is not used for LMS matching.
- A ticket-level learning snapshot uses only TrainerCentral's documented read-only course-engagement and test-report endpoints. It is refreshed on an authorized operator request and stores a bounded summary (progress, lesson counts, completion, score aggregates, and refresh time), not raw API payloads or assessment answers.
- TrainerCentral has no published attendance endpoint in the integration scope. Attendance is therefore a manager-approved XLSX import with a documented template, exact Student ID/course/session matching, source-file hash audit, duplicate-session rejection, and a transparent calculated percentage. The portal never estimates attendance or scrapes the TrainerCentral UI.
- PostgreSQL caches the synchronized TrainerCentral course catalogue so batch forms use published courses and their assigned speakers without a live LMS request on every page load.
- Program Batches is the delivery-control register for course mappings, cohort format (live or pre-recorded), schedule, faculty, and assigned learners. A bundle batch can map multiple published TrainerCentral courses while retaining a primary mapping for older projections. Learning Access creates one separately tracked TrainerCentral membership per mapped course under the same learner ticket; enrollment remains an authorized learner-ticket action.
- Every mutating LMS request is recorded with a local idempotency key and verified by reading course membership before the portal reports success.
- The documented create-course API produces a draft shell only. Course content, trainer assignment, and publishing are not treated as automated until an official endpoint or an approved manual readiness step exists.
- Journey Playground is a browser-only training visual. Its island, seven stations, route, vegetation and waterway render from core procedural geometry so an optional bridge or character asset cannot blank the world; Wise and Nova narration resolves distinct named browser voices when available, while cloud narration remains server-configured only.
- External requests store their outcome and can be retried safely.
- Deployment is intentionally separate from schema migration: builds are read-only, the free GitHub Actions production workflow verifies first, runs the idempotent Neon migration second, then uploads a Vercel build artifact. This keeps the current Vercel release live if verification or migration fails.
- The Administrator-only Integration health page reports stored database/OAuth readiness and ticket-level failed email or LMS enrollment work. It is intentionally not a live provider probe, preventing a slow or unavailable provider from blocking normal portal navigation.
- Batch records are normalized in PostgreSQL; ticket onboarding keeps both the batch ID and a display snapshot for audit history.
- Batch-to-course mapping is many-to-many: operational cohorts can share a TrainerCentral course, and a bundle cohort can require multiple courses. The ticket's assigned batch is the single source for the portal student list and every enrollment target.
- Historic learner migration is an Administrator-only, one-time workflow. A server-side Excel parser verifies Student IDs, learner ownership, programme/batch mappings, and basic payment safety before a final confirmation creates ticket records, immutable payment-ledger entries, payment plans, learner outcomes, and an import audit record. The importer never sends email or changes TrainerCentral access.
- Historic Records presents that workflow as a migration-control desk: staged records remain editable and reviewable before ticket creation; former Sales ownership is retained as history only; completed workbook imports remain visible in audit history. Dropped-off records remain outside live work while preserving their historic payment plan and ledger.
- Ready historic releases are persisted as an Administrator-only Neon release run. The portal claims and creates ten permanent, unassigned learner tickets at a time; an interrupted request resumes from the stored run, and any per-record failure is retained with its reason without blocking other ready records. No release creates onboarding records or reprocesses an already-created ticket.
- Analytics is a read-only projection of those same ticket, batch, learner-outcome, payment-plan, append-only ledger, learning-snapshot, and attendance records. It does not create a second learner store. Administrator, Operations Manager, and Management roles can filter by dates, ownership, programme, batch, lifecycle, onboarding, LMS, payment-plan, and learning risk; each chart selection narrows the underlying learner table and the current view exports as CSV. Learner and Onboarding Intelligence separately reports active learner movement, onboarding completion, ownership, batch access gaps, and documented learning-health follow-up. It excludes dropped-off learners from active workload and preserves unavailable learning data rather than estimating it. The Collections Command Centre separately totals contractual EMIs due in a reporting month, actual EMI cash recorded in that month, unpaid current-month commitments, earlier unpaid commitments, late recovery, and Initial Payment admission cash. A receipt never carries into a later EMI; plans or payment links that cannot be validated are excluded from targets and presented as data-quality exceptions.

## Initial deployment

- Pilot application hosting: Vercel or Render.
- Database: Neon PostgreSQL free plan, in Singapore for lower latency to India.
- Source control and deployment configuration remain provider-portable.

## Scaling path

Scale the database and application instance first. Add a background worker only when measured workload or external API latency requires one. Do not split services speculatively.

## Security baseline

- Secrets only in server-side environment variables.
- Least-privilege roles and database policies.
- Input validation at every public endpoint.
- Immutable audit records for sensitive actions.
- Idempotency for submission, email, LMS, and payment operations.
- No real student data in automated tests.
