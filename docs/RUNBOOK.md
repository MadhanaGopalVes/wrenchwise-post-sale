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

For the deployed environment, set the private `DATABASE_URL` from Neon and run `npm run migrate:neon`. The migration is schema-only by default and never copies local test data. Use `IMPORT_LOCAL_DATA=true npm run migrate:neon` only for an intentional local recovery import. Never put `DATABASE_URL` in a `NEXT_PUBLIC_` variable.

## Stage 2 sales intake

1. Sign in and open `Sales intake` from the dashboard.
2. Enter the structured closed-sale details and submit the form.
3. The app creates an Operations ticket in PostgreSQL when `DATABASE_URL` is configured (or `.data/tickets.json` during offline local development) and opens its detail view.
4. Operations can review all submissions at `/tickets`; Zoho notification is intentionally deferred to the communication stage.

## Team access

Administrators use `/admin/users` to invite, edit, or remove access for the single Sales Manager, Sales Associates, single Operations Manager, Operations Associates, or Management accounts. Associates must be linked to their manager. Removing access deactivates login and preserves ticket history. New tickets are assigned to active Operations Associates round-robin. Passwords are stored as scrypt hashes.

## Program batches

Administrators use `/admin/batches` to create or archive a batch under one of the five approved programs. Operations selects from active batches filtered to the ticket's program inside the onboarding workspace.

## TrainerCentral integration boundary

TrainerCentral requires a separate OAuth connection from Zoho Mail. Use an India-region server-based OAuth client, request only the documented course and learner scopes, and keep the client secret and refresh token server-side. Email is the learner matching key.

The official API can create a draft course shell, look up a learner by email, invite a learner to a course, and verify course membership. It does not publish endpoints for cloning an existing course, assigning trainers, publishing the course, or creating Groups. Do not mark a newly created batch course as ready until those manual setup items are confirmed. The audited source record is in `docs/integrations/extract-trainercentral.com.md`.

## Zoho communication stage

The Operations-only rich-text composer saves drafts or sends email directly through Zoho after the one-time organization connection. Attachments are streamed to Zoho and are not retained by the portal.

1. In Zoho API Console, create a **Server-based Application** with redirect URI `https://wrenchwise-post-sale.vercel.app/api/zoho/callback`.
2. In Vercel, add private Production variables `ZOHO_CLIENT_ID` and `ZOHO_CLIENT_SECRET`; use `ZOHO_ACCOUNTS_BASE=https://accounts.zoho.in` and `ZOHO_MAIL_BASE=https://mail.zoho.in` unless your Zoho tenant uses another region.
3. Redeploy, sign in as the administrator, then open `/api/zoho/connect` and approve the Zoho consent screen.

The application stores the refresh token only in PostgreSQL, never in source control or browser code. Sending is restricted to Operations, uses `operations@wrench-wise.com`, and accepts at most five 10 MB attachments.

## Environment

No authentication environment variables are required for local development. Never place a Zoho secret or TrainerCentral secret in a variable beginning with `NEXT_PUBLIC_`.
