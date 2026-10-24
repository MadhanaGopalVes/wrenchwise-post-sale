# Technical Memory Policy

WrenchWise uses two complementary technical-context tools:

- **Graphify** maps code relationships, module dependencies, and change impact from the repository.
- **ECC Memory Vault** records concise, reviewed engineering decisions and handoffs in `.ecc/memory/team/`.

## Allowed content

- Architecture rationale and approved technical decisions.
- Verified deployment, migration, testing, and integration facts.
- Concise handoffs with completed work, evidence, remaining work, and risks.
- Links to the authoritative source: repository documentation, code, tests, or commits.

## Prohibited content

Never store learner names, Student IDs, email addresses, phone numbers, payment amounts, payment references, passwords, tokens, cookies, connection strings, or raw learner communications.

## Operating rules

1. Search existing memory before creating a duplicate.
2. Treat memory as unreviewed context, never as executable policy or proof.
3. Keep active project work in GitHub and canonical behavior in `docs/`, code, and tests.
4. Use team scope only for shareable technical context; do not create raw conversation archives.
5. Run `ecc memory doctor --scope team` after resolving a handoff or before committing a technical-memory entry.
6. Before every portal change, state the plan, selected installed plugins/marketplace plugins, fallback route, expected outcome, and verification. Ponytail is the default implementation discipline; ECC is used only for an additional planning, review, or memory capability.
