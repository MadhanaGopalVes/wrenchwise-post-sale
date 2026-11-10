# Project instructions

## Primary delivery rule

For every portal update, new feature, correction, or deployment-affecting change, start by stating:

1. the implementation plan and any practical fallback route;
2. the installed plugins, marketplace plugins, and skills selected for the work, with why each is needed;
3. the expected user-visible outcome and the verification to be performed.

Use Ponytail as the default implementation discipline: make the smallest complete, safe change and verify it. Use ECC only for distinct value it adds for the task, such as planning, test/review workflows, durable technical handoffs, or memory; do not duplicate Ponytail’s implementation role. Use Graphify for codebase relationships and impact analysis before non-trivial architectural work. Never use technical memory for learner, payment, communication, or credential data.

Build only the approved module and keep the application deployable after every stage.

## Non-negotiable boundaries

- No AI parsing and no paid AI service.
- No pre-sales CRM, marketing automation, LMS replacement, accounting system, or generic workflow engine.
- Use free-tier-compatible services during development and pilot operation.
- Never store credentials in source control or expose service secrets to the browser.

## Engineering rules

- Use a modular monolith: one TypeScript application and one PostgreSQL database.
- Prefer platform features, database constraints, and existing dependencies over custom abstractions.
- Treat external calls as retryable and idempotent.
- Keep onboarding, payment, and LMS statuses separate.
- Store money as integer paise and calculate totals from ledger entries.
- Never silently overwrite financial entries or audit history.
- Validate all trust boundaries and enforce role access server-side.
- Add the smallest runnable check for each non-trivial rule.
- Update the relevant document in `docs/` whenever behavior or scope changes.

## Delivery stages

1. Foundation, authentication, roles, documentation.
2. Sales submission and Operations ticket creation.
3. Student record, ticket workflow, and onboarding.
4. TrainerCentral enrollment and learner status.
5. Zoho email and communication timeline.
6. Manual payment ledger, commitments, and monthly deductions.
7. Dashboards, reports, exports, and audit history.
8. Security review, end-to-end verification, and deployment.


<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## graphify

This project has a graphify knowledge graph at .graphify/.

Rules:
- For codebase or architecture questions, when `.graphify/graph.json` exists, first run `graphify query "<question>"` (or `graphify path "<A>" "<B>"` / `graphify explain "<concept>"`); these return a scoped subgraph, usually much smaller than `GRAPH_REPORT.md` or raw grep output
- If .graphify/wiki/index.md exists, navigate it instead of reading raw files
- In Codex, the reliable explicit skill invocation is `$graphify ...`; do not rely on `/graphify ...`
- `$graphify ...` is a Codex skill trigger, not a Bash subcommand like `graphify .`
- A successful TypeScript-backed Codex build should leave `.graphify/.graphify_runtime.json` with `runtime: typescript`
- If .graphify/graph.json is missing but graphify-out/graph.json exists, run `graphify migrate-state --dry-run` first; if tracked legacy artifacts are reported, ask before using the recommended `git mv -f graphify-out .graphify` and commit message
- If .graphify/needs_update exists or .graphify/branch.json has stale=true, warn before relying on semantic results and run the graphify skill with --update when appropriate
- If the user asks to build, update, query, path, or explain the graph, use the installed `graphify` skill instead of ad-hoc file traversal
- Before proposing or committing .graphify artifacts, run `graphify portable-check .graphify`; commit-safe graph artifacts must use repo-relative paths, and never commit .graphify/branch.json, .graphify/worktree.json, .graphify/needs_update, or .graphify/cache/. If a repo already tracks any of them, first add them to .gitignore, then propose `git rm --cached .graphify/branch.json .graphify/worktree.json .graphify/needs_update` and `git rm -r --cached .graphify/cache`; never mutate git state without asking
- Before deep graph traversal, prefer `graphify summary --graph .graphify/graph.json` for compact first-hop orientation
- For review impact on changed files, use `graphify review-delta --graph .graphify/graph.json` instead of generic traversal
- Read `.graphify/GRAPH_REPORT.md` only for broad architecture review or when `query` / `path` / `explain` do not surface enough context
- After modifying code files in this session, run `npx graphify hook-rebuild` to keep the graph current

## Agent skills

### Issue tracker

Work is tracked in GitHub Issues for `MadhanaGopalVes/wrenchwise-post-sale`. See `docs/agents/issue-tracker.md`.

### Domain docs

This is a single-context repository. Read `GLOSSARY.md` and relevant `docs/adr/` decisions before changing domain behavior. See `docs/agents/domain.md`.

## WRENCH WISE PROJECT WORKING RULES

### Project context

- This is an existing Wrench Wise Journey Playground.
- Never rebuild the application from scratch.
- Preserve the existing architecture and working functionality.
- Wise and Nova are the approved permanent characters.
- Wise is the narrator and Nova is the employee companion.
- Use the supplied production GLB assets.
- Preserve the current narration and dialogue architecture.

### Development preferences

- Use Ponytail Lite mode when available.
- Prefer the smallest complete implementation.
- Reuse existing components, dependencies and patterns.
- Avoid unnecessary abstractions, additional libraries and architectural changes.
- Do not introduce unsolicited enhancements.
- Do not redesign already approved interfaces.
- Do not repeatedly read or analyse the entire repository when the relevant code is already understood.
- Use the existing Graphify knowledge graph when it helps answer codebase relationship questions. Do not regenerate it unnecessarily.

### Testing and token usage policy

This is an explicit project instruction:

- Do not independently run unit tests or integration tests.
- Do not independently run production builds.
- Do not start development servers for preview.
- Do not launch browser previews.
- Do not generate screenshots for visual quality inspection.
- Do not run autonomous browser QA.
- Do not run additional linting, type checking or quality audits automatically.
- Do not launch review agents or additional subagents for routine changes.
- Do not repeat validation processes already reported as completed.

Only run these activities when I explicitly request them.

Never claim that unexecuted tests or checks have passed.

### Reporting expectations

After completing a task, provide only:

1. What was changed.
2. Files modified.
3. Any remaining blocker.
4. Tests or checks deliberately not run.

Keep implementation reports brief and factual.

### Complete experience gate

- Treat every approved portal update as a request for the complete role-specific experience, not only the literal control or layout named by the user.
- Before implementation, assess information density, hierarchy, responsive behaviour, empty states, accessibility, role visibility, and whether displayed actions contradict the record's workflow state.
- Reuse the existing business classification and permissions; improve presentation without changing data, history, or workflow unless the user explicitly approves that behavioural change.
- Deliver the smallest finished UI: remove repeated information that does not support the next decision, make the primary action obvious, and use distinct presentations when live work and monitoring have different purposes.

### Journey choreography rules

- Keep Journey dialogue in an ordered, stage-specific queue; only one speaker
  and one caption may be active at a time.
- Advance a dialogue queue from audio completion events. Do not use arbitrary
  dwell timers to move between dialogue events or journey stages.
- Reuse Wise and Nova GLB clips first. Their authored `Walk` clips drive upper
  limbs and torso; only use the existing skeleton for a small lower-leg/foot
  overlay where the clip has no tracks.
- Keep the Journey world layout, station positions, navigation, and progress
  relationships intact when correcting visual presentation.
