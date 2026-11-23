# Runbook

## Local development

1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Run `npm run dev` and open `http://localhost:3000/setup`.
4. Create the Operations email and password once; locally, the password is stored as a hash in `.data/auth.json`.

## Verification

```bash
npm run verify
```

## First administrator

Use `/setup` once. It creates the local Operations administrator without email links or external authentication. The setup route is disabled after the first account is created.

For the deployed environment, set the private `DATABASE_URL` from Neon. Vercel builds only compile and test the application; they never alter production data. Before merging a schema change, run `npm run migrate:neon` once from a protected environment that has the intended `DATABASE_URL`, confirm the migration result, then merge the application release. The migration is schema-only by default and never copies local test data. Use `IMPORT_LOCAL_DATA=true npm run migrate:neon` only for an intentional local recovery import. Never put `DATABASE_URL` in a `NEXT_PUBLIC_` variable.

## Safe release path

1. Work on a branch, not directly on `main`.
2. Run `npm run verify`. It type-checks, runs the test suite, and performs a clean production build without changing Neon.
3. Push the branch and open a pull request. GitHub Actions repeats the same verification before approval.
4. Merge the approved pull request into `main`. The free **Deploy production** workflow verifies again, runs the idempotent Neon migration, builds through Vercel CLI, then uploads the verified artifact to Vercel.
5. After deployment, sign in and open **Integration health**. Resolve any action-required state before asking Operations to use the affected feature.

### Free release-gate setup

GitHub Free cannot enforce a branch-protection rule for this private personal repository. Use the included **Deploy production** workflow as the release gate instead: a failed test or failed migration leaves the current Vercel production deployment unchanged.

1. In GitHub **Settings → Secrets and variables → Actions**, add private repository secrets: `NEON_DATABASE_URL`, `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID`. `NEON_DATABASE_URL` is the same private connection string already used by Vercel; never use a `NEXT_PUBLIC_` name.
2. In Vercel **Project Settings → Git**, disconnect the connected repository after this workflow is present. This prevents Vercel from deploying before GitHub Actions has verified the release.
3. Keep the Vercel project connected only through the GitHub Actions CLI deployment. The workflow pulls Vercel's existing production environment variables at release time, so Zoho and TrainerCentral secrets remain in Vercel rather than source control.
4. A direct push to `main` still cannot be blocked on GitHub Free, but it cannot reach Vercel production unless this workflow completes. Use pull requests for every change.

The `.gitattributes` file keeps Windows and GitHub line endings consistent so normal changes do not become false merge conflicts.

## Stage 2 sales intake

1. Sign in and open `Sales intake` from the dashboard.
2. Enter the structured closed-sale details and submit the form.
3. The app creates an Operations ticket in PostgreSQL when `DATABASE_URL` is configured (or `.data/tickets.json` during offline local development) and opens its detail view.
4. Operations can review all submissions at `/tickets`; Zoho notification is intentionally deferred to the communication stage.

## Team access

Administrators use `/admin/users` to invite, edit, or remove access for the single Sales Manager, Sales Associates, single Operations Manager, Operations Associates, or Management accounts. Associates must be linked to their manager. Removing access deactivates login and preserves ticket history. Inactive users remain visible; submitting their email again with the intended role and manager restores access and sends a fresh password setup link. New tickets are assigned to active Operations Associates round-robin. Passwords are stored as scrypt hashes.

## Program batches

Administrators use `/admin/batches` to create or archive a batch under an approved program or bundle, and explicitly mark it Live or Pre-recorded. Operations selects from active batches filtered to the learner's sold program or bundle inside the onboarding workspace.

Create and publish every required course in TrainerCentral first. In `/admin/batches`, click **Sync courses**, then select every published course included in the programme or bundle. The portal copies the mapped TrainerCentral speakers as the batch trainer, or uses the academy default `ComputerScience Webinars` when no separate speaker is returned; manual course IDs and manually typed trainers are not accepted. Reusing a synchronized course across batches is supported. Granting access from one learner ticket processes each mapped course separately, so an individual failed course can be retried without changing the learner's commercial record. The batch student list is populated from tickets assigned during onboarding.

The shared LMS OAuth grant belongs to the separate TrainerCentral administrator identity, not the Operations Zoho mailbox. Individual Operations users never receive or manage this refresh token.

## Historic learner data import

The Historic Learner Review Desk also supports **Add one learner**. It opens the same staged review form used for spreadsheet rows: complete the learner, ownership, programme/bundle, batch, payment commitment, and confirmed payment fields, save as needed, then choose **Create learner ticket** only when the record is ready. Created records remain searchable in the desk and can receive later profile corrections; Student ID, sale date, agreed fee, and payment history remain protected so financial history is never overwritten.

Before creation, a duplicate staged row can be removed with **Delete draft** after confirmation. The record disappears from the review list but is marked discarded with an audit event; permanent learner tickets cannot be deleted through this tool. Matching Student IDs or registered emails are flagged as possible duplicates before either record is created. Saving a corrected Needs clarity record returns it to Ready automatically when it meets the release gate. Ready records are released in stored runs of ten and can be resumed safely if interrupted.

For a learner who is dropped off, use **Learner queue → Mark as dropped off** or the learner record's status control and enter the approved reason and date. The learner moves to Monitoring, while the Collections tab remains available as read-only payment history. To record a late receipt, open its original EMI month; to correct an amount, use **Correct recorded amount**, which appends a reasoned adjustment instead of editing the prior receipt.

Only an Administrator can open **Administration → Data import**. Download the approved Excel template from that page, preserve the two sheet names and headers, then replace its mock records. The Student ID is the only link from each Collections row to its Learners row. Put the joining amount once in Learners; put only monthly EMI collections in Collections. Use `DD-MMM-YYYY` for dates and `MMM YYYY` for collection months—times are not captured.

Select **Verify learner data** before importing. The preview validates learner identity, portal programme/batch, active Sales and Operations owners, duplicate IDs/emails, and basic collections safety. It intentionally does not require equal monthly payment values or the same number of collection rows for every learner. Correct all listed issues in Excel, re-upload, then select **Confirm and import**. Confirmation does not send Zoho email, assign staff, or enroll a learner in TrainerCentral; it imports history only and records an Administrator audit entry.

## TrainerCentral integration boundary

TrainerCentral requires a separate OAuth connection from Zoho Mail. Use an India-region server-based OAuth client, request only the documented course and learner scopes, and keep the client secret and refresh token server-side. Email is the learner matching key.

The official API can list courses, look up a learner by email, invite a learner to a course, and verify course membership. Although it can create a draft course shell, it does not publish endpoints for cloning an existing course, assigning trainers, publishing the course, or creating Groups. Course creation therefore remains manual in TrainerCentral; the portal synchronizes the completed course catalogue. The audited source record is in `docs/integrations/extract-trainercentral.com.md`.

## Zoho communication stage

The shared Operations mailbox sends system notifications and is the one published customer address. Each Operations person who sends learner email connects their own company mailbox. Operations Associates can send only for their assigned tickets; Operations Managers and Administrators can send from their own connected mailbox but cannot impersonate an associate. Messages send immediately; the portal does not store drafts. Attachments are streamed to Zoho and are not retained.

1. In Zoho API Console, create a **Server-based Application** with redirect URI `https://wrenchwise-post-sale.vercel.app/api/zoho/callback`.
2. In Vercel, add private Production variables `ZOHO_CLIENT_ID` and `ZOHO_CLIENT_SECRET`; use `ZOHO_ACCOUNTS_BASE=https://accounts.zoho.in` and `ZOHO_MAIL_BASE=https://mail.zoho.in` unless your Zoho tenant uses another region.
3. Add a long random private `CRON_SECRET` for the daily reply reconciliation route.
4. Redeploy, sign in as the administrator, then open `/api/zoho/connect` and approve the Zoho consent screen for `operations@wrench-wise.com`.
5. Every team member signs in and completes the mandatory Zoho connection using their own exact portal email. Existing connections must be authorized again because reply synchronization adds the `ZohoMail.folders.READ` scope.
6. Ticket assignment is automatic. Operations Managers receive the four-hour onboarding SLA alert when the queue/dashboard is opened or during the daily reconciliation check, then use the ticket's assignment control if reassignment is needed.

### Shared customer inbox

1. Publish `operations@wrench-wise.com` as the learner-facing support address. Do **not** change an associate's account-wide Zoho Reply-To setting.
2. Add a long random `ZOHO_SHARED_INBOX_WEBHOOK_SECRET` in Vercel (Production and Preview if previews are used). It is a one-time bootstrap secret, is private, and must never start with `NEXT_PUBLIC_`.
3. In Zoho Mail **Settings → Developer Space → Webhooks**, create an outgoing webhook for incoming mail in the Operations inbox. Select **Mail**, use an incoming-mail condition that includes customer mail addressed to `operations@wrench-wise.com`, and leave **Limited Data List** unchecked. The portal requires Zoho's full payload and message ID to route each email safely. For its first save only, set its target to `https://wrenchwise-post-sale.vercel.app/api/zoho/shared-inbox?bootstrap=YOUR_SECRET`. The endpoint captures Zoho's first `x-hook-secret` only after validating this bootstrap secret, then acknowledges the request immediately so a temporary provider delay does not block configuration.
4. Edit the saved Zoho webhook and change its target to the clean permanent URL: `https://wrenchwise-post-sale.vercel.app/api/zoho/shared-inbox`. From then on the portal validates Zoho's signed `x-hook-signature` header; the URL contains no secret. Rotate the Vercel bootstrap secret after this step.
5. Send one *new* test email from a registered learner address to `operations@wrench-wise.com`. The webhook puts it in **Customer inbox** automatically; do not use a manual mailbox refresh. Exact reference/email matches reach the ticket and assigned Operations Associate. Messages with no safe match stay in **Customer inbox → Unmatched customer messages** until an Administrator or Operations Manager chooses the ticket manually.

The application stores refresh tokens only in PostgreSQL, never in source control or browser code. `operations@wrench-wise.com` is used for new-sale, invitation, and assignment notices. Learner messages use the assigned associate's address and accept at most five 10 MB PDF, Word, Excel, PNG, JPG, TXT, or CSV attachments. PNG and JPG files can instead be embedded in the email body through Zoho; they count toward the same five-file limit and are not stored or served by the portal.

The Integration Centre shows the stored Zoho status for every active Admin or Operations sender. It does not call Zoho or expose credentials when opened. If the portal user is the shared `operations@wrench-wise.com` sender, the shared connection is also recognised for that user's Mail Centre and learner-ticket email.

**Mail Centre** is the Operations communication workspace. Search authorised learners by name, email, learner ID, or reference, then refine by batch or programme without loading the learner database into the browser. Search results are paged server-side and selections remain while the query changes. Batch selection obtains the eligible count on the server rather than assuming the visible page is the entire batch. One deliberate send can contain up to fifty learner deliveries and is protected by a fifty-message-per-ten-minute outbound limit. Each learner receives a separate message and ticket-timeline entry. Cc and Bcc are supported only for internal `@wrench-wise.com` addresses; learner email addresses are never shared between learners. Delivery activity shows **Accepted by Zoho** or failure; the current integration does not claim inbox-delivery confirmation. Retry only a failed recipient without attachments. Re-compose the update when it originally included files because WrenchWise intentionally does not retain attachments.

For local OAuth testing, register `http://localhost:3000/api/zoho/callback` on the Zoho Mail server-based client, add `ZOHO_CLIENT_ID` and `ZOHO_CLIENT_SECRET` to `.env.local`, and restart the development server. Localhost derives its own callback URL and stores the shared token in git-ignored `.data/zoho.json` and individual tokens in `.data/zoho-users.json`; production stores them in Neon. A connection is rejected unless the authorized Zoho account exposes the exact portal email as a send-enabled address.

## Environment

No authentication environment variables are required for local development. Never place a Zoho secret or TrainerCentral secret in a variable beginning with `NEXT_PUBLIC_`.

## API abuse and upload protection

The application applies durable Neon-backed limits to historic workbook intake, historic-review operations, narration, reply refresh, signed webhooks, outbound email, and TrainerCentral enrollment. IP addresses and user emails are hashed before they are written to the rate-limit event table. Run `npm run migrate:neon` before releasing this change so limits are shared across serverless instances; the in-memory fallback is only a short availability guard.

Also configure one project-wide edge rule in **Vercel → Project → Firewall → Configure → New Rule**: match **all requests**, choose **Rate Limit**, use a fixed 60-second window with **100 requests per IP**, use the default 429 action, then **Review changes → Publish**. Start with **Log** if the team needs to observe normal traffic first. Vercel currently permits one rate-limit rule per Hobby project, so use this broad baseline while the application limits protect the costly routes. See [Vercel WAF rate limiting](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting).

Historic `.xlsx` uploads are parsed only in request memory, never stored as files. Before ExcelJS reads them, the portal rejects non-OOXML data, macros, unsafe archive paths, more than 1,000 archive entries, and workbooks expanding beyond 25 MB. Learner email attachments continue to require allowed extensions, size limits, and matching byte signatures before forwarding to Zoho. This is intake hardening, not antivirus scanning: add a server-compatible malware/quarantine service before accepting arbitrary external files if full malware detection is required.

## Razorpay Payment Links

1. Add `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and a long random `RAZORPAY_WEBHOOK_SECRET` as private Vercel environment variables. Never use `NEXT_PUBLIC_` names and never commit them.
2. Run `npm run migrate:neon` once against production Neon before deploying the application release.
3. In Razorpay Dashboard, create a webhook for `https://wrenchwise-post-sale.vercel.app/api/razorpay/webhook`, configure `payment_link.paid`, and use the same webhook secret stored in Vercel.
4. Start in Razorpay test mode. A completed test payment must create exactly one ledger entry against the selected EMI. Re-send the same webhook and confirm no second entry is created before live-mode activation.
5. An authorised Operations user may send the learner-specific payment-request email or reminder from the active EMI link. It uses the sender's connected Zoho mailbox, inserts the exact requested amount and hosted link, and is recorded in the learner communication timeline. Never send the link through an unconnected mailbox or paste a gateway secret into an email.


TrainerCentral enrollment requires `TRAINERCENTRAL_DOMAIN`, `TRAINERCENTRAL_ORG_ID`, `TRAINERCENTRAL_CLIENT_ID`, and `TRAINERCENTRAL_CLIENT_SECRET` in server-side deployment settings. Register `https://wrenchwise-post-sale.vercel.app/api/trainercentral/callback` as the OAuth redirect, run the Neon migration, then use the Administrator's **Connect TrainerCentral** control. `TRAINERCENTRAL_REFRESH_TOKEN` remains an optional emergency fallback; the normal OAuth connection stores it server-side in Neon and never exposes it to the browser.

For local OAuth testing, register `http://localhost:3000/api/trainercentral/callback`, place only `TRAINERCENTRAL_CLIENT_ID` and `TRAINERCENTRAL_CLIENT_SECRET` in `.env.local`, and restart the development server. The academy domain and organisation ID default to the WrenchWise academy. The local refresh token and synchronized course catalogue are written to git-ignored files under `.data/`; production continues to require Neon.


## Team access restoration

Inactive accounts remain visible to Administrators. Add the same email using its intended role and manager to restore access and email a new password-setup link.
