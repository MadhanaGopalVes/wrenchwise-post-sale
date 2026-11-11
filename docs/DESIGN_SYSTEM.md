# WrenchWise portal visual system

## Scope

This document defines the visual-only CRM/helpdesk refresh. It does not change learner records, workflows, permissions, financial ledger behavior, or integrations.

## Interface rules

- Both themes use the same information hierarchy: a neutral application canvas, a persistent module rail, clear work surfaces, and one primary action color.
- Body copy is 15px. Supporting copy is never smaller than 12px, and must remain readable in either theme.
- A panel is separated by a quiet tone step and border. There are no gradients, glass effects, glows, or mixed light/dark panels.
- Blue is the action and information color. Green, amber, and red are reserved for success, attention, and risk states.
- Operational work uses tables, structured record sections, contextual tabs, and concise status indicators instead of decorative cards.
- Drawers are fixed to the viewport. Their heading and actions remain visible while the form area scrolls.

## Page vocabulary

- **Operations Home** replaces Dashboard.
- **Learner queue**, **Learner inbox**, **Attention centre**, **Performance**, **Delivery calendar**, **Learning access**, **Team & roles**, **Historic records**, and **Connections** use human work terms.
- Learner records use **Learner brief**, **Messages**, **Delivery**, **Collections**, and **Learning** tabs.

## Role-aware workspaces

- Administrator sees organisation control: team, historic records, connections, and performance.
- Operations Manager sees team workload, unassigned learners, SLA risks, and allocation work.
- Operations Associate sees only their active learner work, monitoring list, and personal delivery priorities.
- Sales Manager sees recovery and ownership work. Sales Associates see only their learner commitments and requested Sales actions.
- The Learner Queue uses saved views and a table-first priority worklist. A learner record adapts its header and emphasis to the role, while server-side permission rules remain unchanged.

## Shared shell and navigation

- Midnight Black (`#0A0D12`) is the dark workspace ground; Electric Cobalt Blue (`#2563FF`) is the action, current-navigation, link, and keyboard-focus colour; Acid Lime (`#B7F34A`) is reserved for positive readiness and completion states. Light mode uses quiet off-white surfaces with the same Cobalt and Lime meanings.
- The shell uses one readable system font, a 16px default reading size, a consistent 8px spacing rhythm, quiet surface steps, and one Cobalt focus ring. No workflow meaning is carried by colour alone.
- The persistent module rail is the primary desktop navigation. Its first destination names the current role's workspace rather than using a generic dashboard label.
- Navigation is grouped by intent: Daily work, Insights, Delivery, and Control room. Grouping improves scanning only; it never changes the role-based visibility or server-side permission model.
- A workspace bar is present on every authenticated page. It groups the current role context, learner search, permitted quick enrolment, a labelled light/dark control, and notifications in one predictable location.
- Shared controls use a consistent minimum target size, clear keyboard focus, reduced-motion-safe transitions, and restrained card elevation so dense operational screens remain readable without altering their workflow meaning.
- Quick enrolment is shown only to roles that can already submit sales records; the navigation never grants access that server-side rules do not allow.
- On smaller screens, the module rail remains available through the existing menu control while the workspace bar preserves search, theme, and notification access without overflowing the page.
- Global controls belong in the workspace bar, not as detached floating controls in page content. Page modules own only their local actions.

## Operations Home

- Operations Home is a role-aware operating desk, not a generic dashboard. The header names the role's work area, explains its current scope, and places the role's most relevant permitted action beside it.
- Its visual sequence is an operating brief, directly observed learner evidence, a four-signal strip, one clearly marked next move, today’s health, then the available work areas. The screen does not invent performance figures or use decorative summary cards.
- Administrator, Operations Manager, and Operations Associate share the same reporting rhythm while receiving different live figures and workspaces from their existing server-authorized data.
- The home sequence is stable: scope and immediate action, four current measures, one recommended work area, a small operating pulse, then supporting workspaces. Existing notices retain their original meaning and actions.
- Counts remain direct links to the learner queue; the UI does not imply a permission or workflow that the server does not already allow.

## New Enrolment

- New Enrolment is a guided Sales-to-Operations handover. Its form groups learner identity, course agreement, collection commitment, and delivery context in that order.
- The commercial summary remains visible beside the form on desktop and moves below it on smaller screens. It reflects only entered values: catalogue fee, agreed fee, initial collection, remaining commitment, and plan type.
- An initial sales payment and a remaining EMI commitment are visibly distinct. The existing server-side validation and ledger behavior remain the source of truth.
- The final submit bar names the outcome clearly: it creates an Operations ticket using the entered handover details.

## Delivery planning

- Program Batches is a delivery planning workspace. The page begins with active, live, pre-recorded, and assigned-learner counts, followed by batch creation and the current batch register.
- The form treats delivery type as an explicit operational property: every batch is marked Live or Pre-recorded alongside Online or Offline delivery and scheduled timing.
- A published TrainerCentral course remains mandatory for batch creation. The UI makes a missing course catalogue clear and does not suggest that access can be granted before the mapping exists.
- Batch rows group programme, delivery, schedule, faculty, TrainerCentral mapping, learner list, editing, and archive actions without changing the existing permission rules.

## Learning access

- Learning Access is the TrainerCentral control room. It states connection health, the manager's permitted learner scope, active access, learners ready for access, and learners missing a batch before the learner register.
- Learner rows distinguish the required order of work: batch and course mapping first, then TrainerCentral access, then learning review. Each action links to the relevant existing ticket tab.
- Attendance is explicitly an audited workbook import. The page does not represent attendance as a direct TrainerCentral API capability.
- Connection authority remains with the Administrator, while Operations roles retain only their existing permitted learner and attendance actions.

## Learner Inbox and Attention Centre

- Learner Inbox is a message-triage workspace: its summary separates messages needing a learner match, messages already routed, and messages within the viewer’s existing scope. The priority table comes before routed history.
- An administrator or Operations Manager can link an unclear message to an existing ticket through the existing action. Operations Associates retain their original assigned-message scope; no mailbox access or ownership rule is changed.
- Attention Centre is a live exception list, not a dashboard. Its summary differentiates act-now, review-today, and update signals, and every alert links directly to its learner record and existing action.
- Both views render missing or empty data as an explicit empty state and do not infer message, payment, learning, or ownership facts.

## Operations learner-case scan

- Inbox, Attention Centre, Collections, Historic Records, and Learning Access preserve their specialised workflows, but use the same visual scan order: learner identity first, then current state and context, then one permitted next action.
- Dense registers keep learner identity as a short multi-line case summary and keep the permitted action at the far edge. This is presentation-only; it does not change records, routing, permissions, payment logic, or workflow transitions.

## Historic Records

- Historic Records is a controlled migration desk. The visual sequence is: stage or add a learner, verify the private review record, then create or repair a live learner ticket only through the existing server-authorized action.
- The review list distinguishes draft, needs-clarity, and ready records using the existing state values. Search remains learner identity, Student ID, and email only.
- The review drawer is a fixed viewport surface with a scrolling form and an always-visible action bar. Existing learner-ticket repair remains append-only and preserves protected amounts, dates, references, and audit history.
- Workbook import, former-staff ownership continuity, validation preview, completion history, and Neon migration status remain independent panels. Empty and unavailable states are explicit; the UI never infers missing learner, payment, or ownership data.

## Team & Roles

- Team & Roles is an access register rather than a generic account-settings page. It shows only the viewer’s existing authorised scope, then distinguishes active access, connected setup, and inactive-but-restorable accounts.
- The member register keeps identity, role and reporting line, account status, and access actions together. Editing, invitation resend, restoration, and removal use their existing server actions and permission boundaries.
- Administrators retain organisation-wide management; Operations Managers retain management only of their own Operations Associates. The UI does not represent a control as available when server-side access does not permit it.

## Connections

- Connections is an Administrator-only service-health control room. It distinguishes stored ready connections from services requiring action, without rendering or exposing credentials.
- The page separates service status, SLA policy settings, and recoverable ticket work. Every failed email or enrollment action continues to the existing learner ticket, where recovery remains recorded and permission-checked.
- Ready means server-side configuration and a stored connection are present, not that an external provider is permanently available. The UI preserves this distinction explicitly.

## Learner Search

- Learner Search is a permission-aware record directory. It keeps its existing server-side search and access checks while presenting the query, result count, identifiers, contact details, ownership, and lifecycle state in a compact scan path.
- An empty search explains the available search keys, while an empty result gives a concrete recovery path. A learner result always opens the existing ticket workspace; no learner information is editable from search.

## Authentication and account setup

- Sign-in, first administrator setup, and invited-user password setup share the same account-access frame while keeping each state explicit. The forms use native labels, password autocomplete attributes, visible validation guidance, and status or alert semantics.
- The access flow is presentation-only: session creation, password hashing, invitation validation, company-domain checks, and role permissions remain server-side and unchanged.

## Recovery Centre

- Recovery Centre is an Operations-leader workspace for the existing recoverable integration jobs. It separates failed jobs that can be manually retried from work that is pending, retrying, or processing, and makes the affected learner record immediately available.
- Retrying remains limited to the existing server-authorized failed-job action. The page never auto-retries work, resends learner communications, or rewrites communication or delivery history.
- SLA checks record each policy-level target or escalation only once, including when the local fallback store is in use. Existing audit history remains immutable; historical markers are recognised instead of being recreated on page refresh.

## Learner Queue

- The queue answers one question first: which learner needs the user's next action. The worklist appears before manager summaries.
- Five saved views remain count links for live work, learner waiting, ownership recovery or all learners, personal work, and monitoring. Their counts are calculated from the same visible ticket set as the two queue panels.
- The desktop queue presents live work on the left and resolved / monitoring records on the right, using the existing next-action classification. On smaller screens the panels stack without changing their contents.
- Search remains visible as the primary refinement control. Batch, status, ownership, and reply-state controls sit behind a native Filters disclosure and remain open whenever a filter is active.
- Each learner card has three fixed layers: identity and lifecycle status, Delivery / Batch / Owner facts, then one context-appropriate action. The monitoring panel intentionally presents record access rather than an action that would contradict its no-action-due classification. Risk and waiting states are visible in text as well as colour.
- Operations Associates retain a dedicated personal worklist, but use the same count-strip, list-first, and compact panel language as management roles.
- The visual scan order is role context, saved view, refinement controls, current worklist, then manager decision support. This keeps the next learner action ahead of summaries and reporting.
- Each row behaves as a learner case: identity and references, delivery state, the permitted next action, ownership, and status stay in fixed columns. A thin risk edge is only a secondary cue; text remains the primary signal.
- The shared learner-case summary deliberately shows only identity, programme, reference, delivery state, batch, owner, lifecycle status, and the one permitted next action. Full contact, payment, message, and history detail stays in the learner record rather than crowding the worklist.

## Learner Ticket Workspace

- A learner record is a case file: identity and current ownership appear once in the header; section navigation sits in a persistent, accessible tab rail.
- The first case-file view shows only current stage, next action, and batch. Learning access, payment plan, and time in workflow remain available in an explicit More record details disclosure instead of competing with the next action.
- In Collections, one current contractual EMI is visually identified as the collection action. The complete schedule and its append-only receipt history remain available below it; highlighting never changes which payment is recorded or rewrites a past receipt.
- Collections presents each contractual amount, actual receipt, and month-specific shortfall or excess side by side. Later EMI cards do not change after a receipt; changing future commitments is an explicit schedule-revision action.
- Internal work ownership is scoped to its chosen team. Sales clarification lists only active Sales members; Operations and Collections follow-up list only active Operations members, with the same boundary enforced on the server.
- Escalating a comment to Sales is a dedicated confirmation dialog, not a persistent checkbox. Delivery decisions use compact selected/not-selected controls that preserve their existing server fields when saved.
- Learner Brief, Messages, Delivery, Collections, and Learning are independent routes within one stable layout. A tab never duplicates the context rail or changes the underlying ticket permissions.
- The desktop record uses a main work surface and a narrow sticky context rail for identity, responsibility, collections, and learning access. At tablet and phone widths, the rail moves into the content flow without losing any facts.
- The record header is visually distinguished as a case file, while the context rail uses grouped facts rather than repeating the full learner profile.
- The brief and learning summaries use divided fact strips, while operational actions remain in their relevant tab. Status is always named in text as well as shown with colour.

## Performance

- Performance is a decision report rather than a collection of independent cards. A compact report scope controls every KPI, chart, action signal, learning metric, export, and learner record in the page.
- The first view is deliberately ordered: report scope, four core measures, the highest-priority action, the exception pulse, visual evidence, then learner records. Supporting operational detail is available without overwhelming the first screen.
- The report uses documented operational data only. Time charts, batch readiness, collection follow-up, and learning health show an explicit zero or unavailable state when the portal has no source data; no estimate is invented for visual effect.
- Four measures share a single divided strip, charts use their own named data series, and tables preserve enough width for readable learner identity, ownership, payment, learning, and status facts.

## Verification standard

Visual QA must cover light and dark mode on Operations Home, Learner queue, one learner record, Performance, and Historic records. Check viewport fitting, text contrast, focused controls, and the historic-review drawer before release.
