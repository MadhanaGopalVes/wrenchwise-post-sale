# Changelog

- Added a leadership-only Executive Briefing inside Performance. It separates contractual EMI due from recorded receipts, shows the resulting follow-up balance, lists explainable collection, ownership, onboarding, and learning-access exceptions, and exports the current priority learner view. It is read-only and never predicts cash collection or changes any learner/payment record.

- Reworked the Collections Worklist into a clear month-first operations view: non-overlapping contractual/actual/difference KPIs, searchable and filterable learner rows, owner and programme context, total EMI balance, and a direct collection action. Filters change the visible worklist only; contractual monthly totals and the append-only payment ledger remain unchanged.

- Added controlled Razorpay Payment Links for scheduled EMIs. Authorized Operations staff can request the exact outstanding EMI or a documented different amount within the learner’s contractual pending balance, open or cancel an active link, and continue to use the manual ledger. The agreed EMI schedule is never changed by a gateway request or receipt. Only a raw-body HMAC-verified captured-payment webhook can append the idempotent Razorpay receipt to the ledger; browser redirects are not accepted as payment proof.

- Active Razorpay EMI links can now send a learner-specific payment request or reminder through the authorised Operations sender's connected Zoho mailbox. The standard template includes only the learner name, exact requested amount, and hosted link; every send is retained in the existing communication timeline.

- Hardened portal security boundaries: Operations Associates now receive only their assigned learner records even through direct URLs; historic and attendance templates enforce server-side role checks; cookie-authenticated API mutations reject foreign origins; sessions are reduced to one day; new passwords require twelve characters; invitation setup cookies retain only a signed token digest; authenticated portal responses are non-cacheable; production CSP no longer permits `unsafe-eval`; and the free dependency/secret gate now runs for direct `main` deployments as well as pull requests.

- Collections now preserves the agreed amount for every initial payment and EMI month. A short payment or excess receipt is shown only against the month it was recorded; later EMI cards never change automatically. Any future schedule change requires an explicit, auditable revision.

- Corrected Historic Review drawer sizing: it now uses an explicit viewport-fitting header, independently scrolling learner form, and fixed action footer. Opening a learner resets the form to its first field, so review content no longer disappears into an oversized blank drawer.

- Added the TrainerCentral Learning Analytics release. Authorized Operations users can refresh a confirmed learner's documented course-progress and test-report summary, and the ticket now displays Learning Health with clearly labelled unavailable states. Operations leadership can import validated session attendance through a standard workbook; the import is file-audited, protects duplicate sessions, excludes excused sessions from the rate, and does not estimate or scrape attendance. Analytics adds learning health filters, progress, attendance, assessment, batch learning health, rules-based attention states, and CSV fields.

- Fixed a Historic Review repair defect found in the live ledger audit. Neon DATE values are now normalized before both payment-history matching and Collections rendering, repairs do not create a new payment-plan version when the active plan is already identical, and duplicate system-restored historic entries are reversed with auditable adjustments rather than deleted. This restores the correct initial-payment total and maps every saved EMI to its intended monthly card.

- Fixed the Historic Review-to-ticket payment handover. Repairing a created historic learner now matches each saved initial/EMI payment to the exact ticket installment, including older ledger rows without a captured payment ID. It links a matching existing payment rather than duplicating it, restores only a missing saved historic payment, and records the reconciliation in the learner history. The review panel is now a compact, viewport-fitting drawer.

- Clarified Historic Review actions and restored its full-width learner table: staged records now say Review & create, created records expose Open ticket and Repair ticket, and successful creation or repair opens the permanent learner ticket directly.

- Completed the historic learner handover: Historic Review now captures onboarding completion, TrainerCentral access, lifecycle, and approved drop-off information, and maps those states into created and repaired tickets. Onboarded and dropped-off historic learners are protected from false onboarding and LMS SLA alerts while their existing payment ledger remains untouched.

- Corrected the Historic Review financial handover: an initial sale payment is now captured separately from historic EMI collections, Indian-style historic dates are normalized before they reach a payment plan, and valid tenure, first EMI month, and monthly EMI details create the ticket schedule. Operations can correct an already imported learner's schedule through a new plan version without changing the append-only payment ledger.

- Added the Analytics Command Briefing: explainable action, change, collection-exposure, ownership/clarity, learner-waiting, LMS-access, process-friction, and batch-readiness views that always drill down to real learner records.

- Added one-by-one historic learner intake and safe profile correction through the Historic Learner Review Desk; payment history remains append-only. Added an approved AIML + Generative AI & Agentic AI bundle option across Sales Intake, historic review, tickets, batches, and analytics, plus explicit Live/Pre-recorded batch classification.

- Added safe duplicate handling to Historic Learner Review: staged records can be discarded after confirmation with the audit trail retained, and matching Student IDs or emails are flagged before creation.

- Removed the brittle browser-side company-email regex from sign-in and Team access, so valid team addresses are not blocked by an unhelpful native popup. The server still enforces the exact @wrench-wise.com domain, an active account, and a valid password; regression checks cover valid company addresses.

- Added historic ownership continuity for imports: Operations Managers can maintain a Former Sales staff directory without creating staff access, historic tickets retain that original Sales identity, and an active Sales Manager becomes the live Sales recovery owner. Blank Operations ownership remains in the Operations Manager recovery queue.

- Reset the WrenchWise visual system around two semantic daisyUI themes: a crisp neutral light workspace and a premium midnight dark workspace. Rebuilt shared navigation, surfaces, form controls, queue hierarchy, and ticket panels around consistent contrast, spacing, and elevation. The Operations priority view now shows only the four most urgent learners, while its learner briefing opens as a proper scrim-backed overlay drawer rather than competing with the queue layout.

- Established the plugin-led delivery protocol: every portal change now declares its plan and fallback, selected installed or marketplace plugins, expected outcome, and verification. Ponytail remains the implementation discipline; ECC and Graphify add distinct privacy-safe planning, memory, and architecture support.

- Added a privacy-safe technical memory layer: Graphify remains the repository relationship map, while ECC Memory Vault stores reviewed technical decisions and handoffs in team scope. Learner, payment, communication, and credential data are explicitly excluded.

- Reworked Operations task handling for day-to-day clarity: work items now carry an exact due date and time, the assigned owner receives a personal in-app action-centre alert and bottom-corner notification, and requested Sales actions are visible to the Sales owner without adding noise for the wider team. Replaced detached switch controls with readable selected/not-selected choice cards, and simplified Collections into a schedule-first flow: financial summary, one guided payment-schedule setup, then clean monthly payment cards. Manual payments, adjustments, and all financial history remain append-only.

- Added Operations Alerts: a role-aware in-app control feed for learner replies, unassigned tickets, onboarding SLA risk, pending TrainerCentral access, overdue/due EMI, and recent assignments. Alerts derive from the permanent learner record and clear when the underlying action is resolved.
- Operations can now create or revise the remaining EMI plan for historic or changing learner commitments. The new schedule must reconcile exactly to the live remaining balance, captures a reason, versions the payment plan, and never overwrites prior ledger entries.
- Limited Next.js production page-data generation to one worker, trading a little build speed for reliable builds on constrained Windows and CI machines.

- Fixed the ticket email reader contrast regression in daylight mode. The reader now owns its foreground and background colours in both themes, so message content, metadata, and controls remain readable instead of inheriting conflicting page colours.

- Refined Operations-led learner work: Common Search now provides Operations Associates a view-only complete learner history without requiring a personal mailbox connection, while every write action (comment, reply refresh, onboarding change, collection entry, status change) remains server-enforced to the owner, Operations Manager, or Admin.
- Reworked ticket controls into labelled toggle cards, corrected TrainerCentral guidance so an existing invitation is verified rather than sent again, strengthened the daylight theme contrast, and rebuilt collections into individual monthly payment cards. New EMI sales automatically show every monthly provision; short payments require a reason and carry forward, while prepayments reduce the later amounts due without rewriting the ledger.

- Added the Secure Operations Core: direct server-enforced learner-record ownership for associates, optimistic ticket revision protection, Neon-backed append-only audit events (including a safe historic backfill), durable work-item and SLA records, two-level SLA escalation (owner then Manager, or Admin when unassigned), and a Manager Integration Recovery view. Failed portal notification email is retained as a retryable, capped job; customer messages are never resent automatically.

- Added focused Operations control layers: capacity-aware least-live-work routing for new and reassigned learners, accountable ticket work items across Sales/Operations/Collections, and administrator-managed SLA targets for onboarding, learner replies and TrainerCentral access. Work items and SLA alerts are retained in the permanent learner record.

- Rebuilt the Operations Associate landing experience as a personal learner workbench: private assigned-learner metrics, a left-side Active learners list, a separate Resolved / monitoring list, and personal onboarding and TrainerCentral progress. Associates never see unassigned learner work; awaiting assignment remains an Operations Manager responsibility. Reworked light-theme contrast and replaced the browser icon with a WrenchWise cap-and-lightbulb mark.

- Team access is now restricted server-side to exact `@wrench-wise.com` addresses across provisioning, invitation setup, login, and signed-session validation. Password setup returns the member to Login with their company email prefilled; no automatic sign-in is created.

- Restructured the ticket interface into a focused learner workspace: persistent Live/Resolved/All queue views, a compact ticket header, section tabs for Overview, Communication, Onboarding, Collections and TrainerCentral, and a responsive learner-context rail. The permanent record, ownership, permissions, payment ledger, and existing operations flow remain unchanged.

- Began the permanent learner-record and collections stage: every ticket remains a lifelong learner record, the Operations queue now separates live work from resolved/monitoring records, and Sales intake captures either a full-payment or reconciled monthly-EMI commitment. Ticket collections derive their total from the append-only Neon ledger and show an Initial plus month-by-month schedule; Operations Managers record a new manual payment entry rather than changing history. Internal comments now notify only the Operations owner/manager or, when explicitly requested, the Sales owner.

- Added Ticket Intelligence: transparent next-step guidance, live ticket signals, and an Operations Manager workload view. Operations work, batch assignment, TrainerCentral access, and ticket viewing no longer require a staff member's personal Zoho connection; only sending learner email does.

- Added Analytics Intelligence: private, data-driven exception cards for unassigned tickets, onboarding work, LMS access, collections, and drop-offs. Each card filters the existing charts and learner table to the supporting records; no external AI service or learner-content processing is used.

- Added the Operations Command Center: a ranked journey view with click-to-open learner briefings, ticket handover summaries, related-ticket warnings, guided communication templates, EMI collections attention, drop-off patterns, and Operations quality measures derived only from recorded portal activity.

- Removed the failing manual Operations-inbox OAuth poll. Incoming customer email is now handled only through Zoho's signed outgoing webhook, persisted before acknowledgement, and visible to Operations staff without requiring each staff member to connect the shared mailbox.

## 2026-10-21

- Prevented duplicate learner replies when Zoho exposes one message through multiple authorized Operations mailboxes. The ticket-wide Zoho message ID is now the idempotency key, automatic page-load polling was removed, and existing identical duplicate rows are hidden from both the communication view and onboarding activity. Ticket emails now open in a focused read-only dialog with sender, recipient, time, attachments, and full readable content.
- Changed the shared Operations webhook to match its authenticated Zoho event directly, rather than making a second inbox API request before routing the customer email. Manual inbox refresh remains a fallback and now surfaces Zoho's returned error detail when it cannot complete.
- Made the Zoho shared-inbox webhook acknowledge its configuration request before mailbox reconciliation. A short-lived Zoho or Neon delay can no longer cause Zoho to reject the webhook setup; the secured daily and manual inbox reconciliation paths remain available. It now enrolls Zoho's first signed-webhook secret through a one-time protected bootstrap request and verifies HMAC signatures thereafter, removing credentials from the permanent webhook URL.
- Added a secure shared Operations inbox flow: customer mail sent to `operations@wrench-wise.com` is reconciled idempotently, matched only by ticket reference and registered learner email, placed in the ticket timeline, and surfaced to the assigned Operations owner.
- Added an Operations Manager manual-matching queue for uncertain customer messages and a visible `Customer waiting` state in the Operations queue.
- Kept agent replies on their own connected Zoho mailbox; no global Zoho Reply-To setting is changed.

## Unreleased

- Made learner collections action-first: the active contractual EMI is surfaced as a compact collection brief and highlighted in the schedule, while agreed EMI values, actual receipts, and append-only payment history remain unchanged.

- Refined the shared portal presentation without changing any workflow: navigation is now grouped by operator intent, control targets and content gutters are more consistent, and shared operational surfaces use quieter, more legible elevation and spacing.

- Clarified the operational handoff path without changing its rules: Sales Intake now explains the required handover details and pre-ticket outcome; the Onboarding call desk shows the saved conversion checklist for the permanent learner ticket; and Learner and Onboarding Analytics identifies unavailable learning sources, unassigned Operations ownership, and absent payment plans rather than silently treating those records as complete.

- Added the Wise/Nova Journey character manifest, generic-rig fallback, visual identity placeholders, data-driven stage dialogue, a cloud-style Wise narrator, independent reactions, and backend-only cloud-audio boundary with controllable browser-speech fallback. The existing island, stations, path, progress, and training-only safeguards are preserved.
- Replaced the Journey Playground’s mixed illustration and primitive-mesh scene with a cohesive local-asset 3D training world: animated learner and guide avatars, seven GLB station landmarks, a moving river, bridge, trees, rocks, fixed cinematic framing, and one external stage rail. Device narration now has an interruption-safe caption fallback, so the guided journey cannot stall if browser speech stops unexpectedly. The security policy permits `blob:` only for the local GLB texture decoder’s image display and in-memory fetch; script, frame, worker, and external connection policies remain restricted. The asset origin, CC0 license, source path, and checksum for each bundled model are recorded in `docs/THIRD_PARTY_ASSETS.md`.
- Rebuilt the Journey Playground scene as an original 3D island journey with distinct stage landmarks and visible learner and Operations-guide characters. Added deterministic, optional browser narration with captions and voice controls; it is read-only and sends no learner data to an AI or speech service.
- Reworked Journey Playground into guided-only Operations training: it no longer reads learner tickets, displays a persistent caption bar, advances only after each enabled narration finishes, and uses a local 3D journey world with animated water, lights, trees, and a foreground learner/guide pair.

- Rebuilt the role-aware, read-only Journey Playground as an original Three.js scene: a learner character moves through low-poly journey stations while an Operations guide explains the active stage. Guided mode is fictional; Live mode projects only recorded ticket, onboarding, training-access, and collections facts. Operations Associates see only their assigned learners; the scene does not create tickets, change learner data, call external services, or expose credentials.

- Reworked the Admin Integration Centre to use provider-identifiable Razorpay, Zoho Mail, and TrainerCentral service rows, plus a recorded-event feed and a safe failed-job handoff to Recovery Centre. The page reads persisted readiness and job outcomes only; it does not show secrets, provider-error payloads, invented event times, or make provider calls on page load.

- Added the Operations Reporting Centre inside Performance. Administrators and Operations Managers can select a reporting month, export the current priority learner list, compare fixed contractual EMI due with recorded collections over six months, and see onboarding, learning-access, and ownership gaps. It is read-only: it does not predict cash, assign work, send messages, or amend the payment ledger.

- Reworked the Administrator Connections page into an Integration Centre. It now presents stored Razorpay, Zoho, TrainerCentral, team-mailbox, and database readiness plus controlled recovery work, without exposing credentials, raw provider error payloads, or triggering provider requests on page load.

- Made EMI tenures genuinely custom across Sales Intake and the learner Collections workspace. Operations can now choose any approved tenure from 1–120 months; the regular EMI is applied through the schedule and the final EMI reconciles the exact remaining paise without changing payment history.

- Replaced the conflicting light-mode overrides with two named daisyUI WrenchWise themes. Light mode now uses a clean neutral canvas, white operational surfaces, readable navy text, and restrained green actions; dark mode uses the same semantic tokens without leaking dark cards or pale text into light mode.

- Added a leadership-only Analytics workspace built from live ticket, batch, learner outcome, payment-plan, and ledger data. It supports date and operational filters, KPI cards, monthly trend drill-downs, funnel, sales performance, batch health, learner detail panel, ticket links, and CSV export without duplicating financial or learner records.

- Send the root URL directly to the maintained sign-in screen, preventing the obsolete landing card from appearing in production previews.
- Show a clear Neon migration notice on Data Import instead of a server error when its audit table has not been created yet.

- Reorganized sign-in into a responsive WrenchWise brand panel and a focused, accessible authentication form while keeping the existing setup, error, and password behaviour unchanged.
- Began the historic learner and analytics foundation: added database constraints for separate learner outcomes, versioned EMI plans, and append-only payment ledger entries; defined approved drop-off reasons; and gave Operations Managers restricted server-enforced administration of their own Operations Associates.
- Rebuilt the portal's visual system with the free Tailwind CSS and daisyUI foundation, using a custom WrenchWise dark-glass theme rather than a stock component theme. Navigation, forms, filters, queue tables, ticket sections, batch/admin lists, statuses, alerts, and mobile layouts now share one responsive visual language; existing labels, role access, workflows, and integrations are unchanged.
- Made matching program batches visible inside every Operations ticket's onboarding workspace. An unassigned Operations Associate sees the same batch list in read-only mode, while the Operations Manager and the ticket's assigned associate retain the only save controls.
- Separated the shared Operations mailbox from learner communication: system notices remain on `operations@wrench-wise.com`, while assigned Operations Associates send and receive through their own verified Zoho mailbox.
- Added strict ticket ownership for sending, manager/admin reassignment, assignment notifications, enforced ticket references and approved signatures, immediate-send templates, recipient warnings, attachment allow-list validation, persisted duplicate-send protection, and sending/sent/failed audit states.
- Added inbound Zoho reply synchronization on ticket open, a manual Refresh replies action, a secured daily Vercel reconciliation route, Operations-only message visibility, and an Administrator communication-health summary.
- Removed new email-draft creation; learner messages now send immediately or remain visibly failed for a deliberate retry.
- Kept ticket assignment automatic round-robin and added a persisted four-hour onboarding SLA alert to the Operations Manager; reassignment remains a manager-only action.
- Fixed local Zoho OAuth with environment-derived callbacks, localhost-safe verification cookies, git-ignored local token storage, strict Operations-sender validation, and cached access tokens to remove duplicate token/account lookups during email sending.
- Removed the obsolete `work/stale-runtime` Next.js cache and excluded the ignored `work/` tree from TypeScript verification so generated archives cannot break local builds again.
- Treated TrainerCentral courses without a separate speaker record as assigned to the academy default trainer, `ComputerScience Webinars`, so they remain selectable for batch mapping.
- Fixed TrainerCentral OAuth and course synchronization on localhost with a request-derived callback, localhost-compatible verification cookie, and git-ignored local token/catalogue storage.
- Replaced manual TrainerCentral course IDs and trainer entry with an administrator course sync, published-course dropdown, and speaker-derived trainer mapping.
- Extended portal batches with dates, trainer, college, student lists, and reusable TrainerCentral course mappings; added duplicate-safe one-click learner enrollment and verification on Operations tickets.

## 2026-10-12

- Completed the TrainerCentral public-API review and documented the supported course-shell, email-based learner matching, invitation, and membership-verification contract plus the missing clone/trainer/publish/group endpoints.
- Made the Neon migration schema-only by default so production migration cannot import local test users or tickets accidentally.
- Removed the duplicate Onboarding dashboard card; onboarding remains inside each Operations ticket where its context and audit activity belong.
- Added Administrator batch management with program-filtered Online/Offline and Morning/Evening assignments.
- Added safe team-member editing and access removal while preserving historical ticket ownership.
- Reworked the Operations queue into a cleaner status, contact, owner, and date layout.

- Replaced admin-created team passwords with secure 48-hour setup invitations and resend links.
- Added a mandatory per-user Zoho connection gate for managers and associates while preserving the shared Operations mailbox sender.

- Added the Operations onboarding workspace with call outcome, follow-up attempts, batch assignment, future-batch hold, clarity blocker, notes, derived status, and append-only activity.

## 2026-10-12

- Added server-enforced ticket statuses: New, Onboarded, Future Onboarding, and Pending Clarity, with append-only status activity and Operations-only updates.
- Applied the approved role matrix to dashboard modules and Sales intake: Sales roles get intake/queue/search; Operations roles get Operations modules; Operations Associates do not get Collections or Team Access.

## 2026-09-23

- Added shared read-only ticket visibility for Sales and Operations, partial-match search across all tickets, short ticket references, and Operations mailbox notifications for every submitted sale.

- Added Stage 2 sales intake with server-validated structured submissions and local Operations ticket creation/list/detail views.
- Stored money as paise in the ticket record and rejected duplicate payment IDs at intake.
- Added administrator-created team access with Sales-only dashboard visibility and Operations/Admin access to the wider workspace.
- Added Sales Manager/Sales Associate and Operations Manager/Operations Associate hierarchy, immutable shared tickets with comments/activity, round-robin Ops assignment, Student IDs, and common customer search.
- Began Stage 5 with Operations-only rich-text email drafts, attachment selection, and restricted communication timeline visibility; Zoho sending remains blocked until secure OAuth storage is deployed.
- Replaced the unreliable Supabase Auth invite/recovery path with a local first-run admin setup and signed session cookie for Stage 1.
- Kept password material local as a scrypt hash; no password or Supabase Auth state is stored in source control.
- Approved baseline product definition.
- Began Stage 1 using VS Code; Antigravity is no longer part of the delivery workflow.
- Added the Next.js application foundation, Supabase-ready authentication, roles, database migration, and role checks.
- Created and connected the free `wrenchwise-post-sale` Supabase project.
- Applied and verified profiles, audit events, row-level security, signup profile creation, and the self-profile policy.
- Made `operations@wrench-wise.com` the sole invited administrator and removed the personal bootstrap account.
- Set `operations@wrench-wise.com` as the future Zoho destination for Sales-submission notifications.
- Added the first-login password setup flow for invited users.
- Corrected invitation and recovery handling for Supabase's free default email links; server-side PKCE remains the production SMTP upgrade path.
- Fixed the callback deadlock and return users to SSR login after setting a password.
- Removed Razorpay integration; collections will use a manual audited ledger.
- Removed AI email parsing; Sales will submit structured closed-sale records.
- Confirmed Zoho Mail for notifications and student communication.
- Confirmed TrainerCentral for LMS provisioning and learner information.
- Adopted a modular-monolith architecture and staged delivery plan.

## 2026-09-26

- Created the free Neon PostgreSQL project `wrenchwise-postsale` in Singapore.
- Added an idempotent Neon migration for local users and ticket records, including comments, activity, and saved email drafts.
- Switched production data access to `DATABASE_URL`; offline local development retains the existing file store as a recovery fallback.
- Added the Zoho OAuth connection flow, direct Operations email sending, and temporary attachment streaming to Zoho Mail.
- Made the Historic Learner Review Desk easier to operate: searchable staged-learner list, independently scrollable results, and a screen-contained review panel with fixed identity and save areas.
