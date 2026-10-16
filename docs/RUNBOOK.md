# Runbook

## Local development

1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Run `npm run dev` and open `http://localhost:3000/setup`.
4. Create the Operations email and password once; locally, the password is stored as a hash in `.data/auth.json`.

## Verification

```bash
npm test
npm run typecheck
npm run build
```

## First administrator

Use `/setup` once. It creates the local Operations administrator without email links or external authentication. The setup route is disabled after the first account is created.

For the deployed environment, set the private `DATABASE_URL` from Neon. Every Vercel build now runs the idempotent schema migration before `next build` when that variable is present, so application code and database schema ship together. You can still run `npm run migrate:neon` manually when needed. The migration is schema-only by default and never copies local test data. Use `IMPORT_LOCAL_DATA=true npm run migrate:neon` only for an intentional local recovery import. Never put `DATABASE_URL` in a `NEXT_PUBLIC_` variable.

## Stage 2 sales intake

1. Sign in and open `Sales intake` from the dashboard.
2. Enter the structured closed-sale details and submit the form.
3. The app creates an Operations ticket in PostgreSQL when `DATABASE_URL` is configured (or `.data/tickets.json` during offline local development) and opens its detail view.
4. Operations can review all submissions at `/tickets`; Zoho notification is intentionally deferred to the communication stage.

## Team access

Administrators use `/admin/users` to invite, edit, or remove access for the single Sales Manager, Sales Associates, single Operations Manager, Operations Associates, or Management accounts. Associates must be linked to their manager. Removing access deactivates login and preserves ticket history. Inactive users remain visible; submitting their email again with the intended role and manager restores access and sends a fresh password setup link. New tickets are assigned to active Operations Associates round-robin. Passwords are stored as scrypt hashes.

## Program batches

Administrators use `/admin/batches` to create or archive a batch under one of the five approved programs. Operations selects from active batches filtered to the ticket's program inside the onboarding workspace.

Create and publish the course in TrainerCentral first. In `/admin/batches`, click **Sync courses**, then select the published course from the dropdown. The portal copies the assigned TrainerCentral speaker as the batch trainer, or uses the academy default `ComputerScience Webinars` when no separate speaker is returned; manual course IDs and manually typed trainers are not accepted. Reusing a synchronized course across batches is supported. The batch student list is populated from tickets assigned during onboarding.

The shared LMS OAuth grant belongs to the separate TrainerCentral administrator identity, not the Operations Zoho mailbox. Individual Operations users never receive or manage this refresh token.

## TrainerCentral integration boundary

TrainerCentral requires a separate OAuth connection from Zoho Mail. Use an India-region server-based OAuth client, request only the documented course and learner scopes, and keep the client secret and refresh token server-side. Email is the learner matching key.

The official API can list courses, look up a learner by email, invite a learner to a course, and verify course membership. Although it can create a draft course shell, it does not publish endpoints for cloning an existing course, assigning trainers, publishing the course, or creating Groups. Course creation therefore remains manual in TrainerCentral; the portal synchronizes the completed course catalogue. The audited source record is in `docs/integrations/extract-trainercentral.com.md`.

## Zoho communication stage

The shared Operations mailbox sends system notifications only. Each Operations Associate connects their own company mailbox and only the associate assigned to a ticket can send learner email. Administrators and Operations Managers can review the full communication timeline and reassign the ticket, but cannot impersonate the associate. Messages send immediately; the portal does not store drafts. Attachments are streamed to Zoho and are not retained.

1. In Zoho API Console, create a **Server-based Application** with redirect URI `https://wrenchwise-post-sale.vercel.app/api/zoho/callback`.
2. In Vercel, add private Production variables `ZOHO_CLIENT_ID` and `ZOHO_CLIENT_SECRET`; use `ZOHO_ACCOUNTS_BASE=https://accounts.zoho.in` and `ZOHO_MAIL_BASE=https://mail.zoho.in` unless your Zoho tenant uses another region.
3. Add a long random private `CRON_SECRET` for the daily reply reconciliation route.
4. Redeploy, sign in as the administrator, then open `/api/zoho/connect` and approve the Zoho consent screen for `operations@wrench-wise.com`.
5. Every team member signs in and completes the mandatory Zoho connection using their own exact portal email. Existing connections must be authorized again because reply synchronization adds the `ZohoMail.folders.READ` scope.
6. Ticket assignment is automatic. Operations Managers receive the four-hour onboarding SLA alert when the queue/dashboard is opened or during the daily reconciliation check, then use the ticket's assignment control if reassignment is needed.

The application stores refresh tokens only in PostgreSQL, never in source control or browser code. `operations@wrench-wise.com` is used for new-sale, invitation, and assignment notices. Learner messages use the assigned associate's address and accept at most five 10 MB PDF, Word, Excel, PNG, JPG, TXT, CSV, or ZIP attachments.

For local OAuth testing, register `http://localhost:3000/api/zoho/callback` on the Zoho Mail server-based client, add `ZOHO_CLIENT_ID` and `ZOHO_CLIENT_SECRET` to `.env.local`, and restart the development server. Localhost derives its own callback URL and stores the shared token in git-ignored `.data/zoho.json` and individual tokens in `.data/zoho-users.json`; production stores them in Neon. A connection is rejected unless the authorized Zoho account exposes the exact portal email as a send-enabled address.

## Environment

No authentication environment variables are required for local development. Never place a Zoho secret or TrainerCentral secret in a variable beginning with `NEXT_PUBLIC_`.

TrainerCentral enrollment requires `TRAINERCENTRAL_DOMAIN`, `TRAINERCENTRAL_ORG_ID`, `TRAINERCENTRAL_CLIENT_ID`, and `TRAINERCENTRAL_CLIENT_SECRET` in server-side deployment settings. Register `https://wrenchwise-post-sale.vercel.app/api/trainercentral/callback` as the OAuth redirect, run the Neon migration, then use the Administrator's **Connect TrainerCentral** control. `TRAINERCENTRAL_REFRESH_TOKEN` remains an optional emergency fallback; the normal OAuth connection stores it server-side in Neon and never exposes it to the browser.

For local OAuth testing, register `http://localhost:3000/api/trainercentral/callback`, place only `TRAINERCENTRAL_CLIENT_ID` and `TRAINERCENTRAL_CLIENT_SECRET` in `.env.local`, and restart the development server. The academy domain and organisation ID default to the WrenchWise academy. The local refresh token and synchronized course catalogue are written to git-ignored files under `.data/`; production continues to require Neon.
