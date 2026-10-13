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

- PostgreSQL stores the operational truth and enforces uniqueness and financial integrity.
- The application stores scrypt password hashes and signed sessions; server-side authorization enforces roles.
- Zoho email is communication and notification, never the ticket source of truth.
- TrainerCentral remains the learning system of record.
- TrainerCentral uses its own server-side OAuth grant. Student email is the canonical LMS identity key; phone is not used for LMS matching.
- Every mutating LMS request is recorded with a local idempotency key and verified by reading course membership before the portal reports success.
- The documented create-course API produces a draft shell only. Course content, trainer assignment, and publishing are not treated as automated until an official endpoint or an approved manual readiness step exists.
- External requests store their outcome and can be retried safely.
- Batch records are normalized in PostgreSQL; ticket onboarding keeps both the batch ID and a display snapshot for audit history.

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
