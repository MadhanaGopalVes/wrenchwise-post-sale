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

For the deployed environment, set the private `DATABASE_URL` from Neon and run `npm run migrate:neon` once. The migration copies the local users, tickets, comments, activity, and email drafts to Neon; it is idempotent and does not delete the local recovery files. Never put `DATABASE_URL` in a `NEXT_PUBLIC_` variable.

## Stage 2 sales intake

1. Sign in and open `Sales intake` from the dashboard.
2. Enter the structured closed-sale details and submit the form.
3. The app creates an Operations ticket in PostgreSQL when `DATABASE_URL` is configured (or `.data/tickets.json` during offline local development) and opens its detail view.
4. Operations can review all submissions at `/tickets`; Zoho notification is intentionally deferred to the communication stage.

## Team access

Administrators use `/admin/users` to create the single Sales Manager, Sales Associates, single Operations Manager, Operations Associates, or Management accounts. Associates must be linked to their manager. New tickets are assigned to Operations Associates round-robin. Passwords are stored as scrypt hashes in the local auth file.

## Zoho communication stage

The Operations-only rich-text composer saves drafts or sends email directly through Zoho after the one-time organization connection. Attachments are streamed to Zoho and are not retained by the portal.

1. In Zoho API Console, create a **Server-based Application** with redirect URI `https://wrenchwise-post-sale.vercel.app/api/zoho/callback`.
2. In Vercel, add private Production variables `ZOHO_CLIENT_ID` and `ZOHO_CLIENT_SECRET`; use `ZOHO_ACCOUNTS_BASE=https://accounts.zoho.in` and `ZOHO_MAIL_BASE=https://mail.zoho.in` unless your Zoho tenant uses another region.
3. Redeploy, sign in as the administrator, then open `/api/zoho/connect` and approve the Zoho consent screen.

The application stores the refresh token only in PostgreSQL, never in source control or browser code. Sending is restricted to Operations, uses `operations@wrench-wise.com`, and accepts at most five 10 MB attachments.

## Environment

No authentication environment variables are required for local development. Never place a Zoho secret or TrainerCentral secret in a variable beginning with `NEXT_PUBLIC_`.
