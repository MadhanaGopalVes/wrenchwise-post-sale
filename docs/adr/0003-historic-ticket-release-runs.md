# 0003: Historic ticket release runs

Date: 2026-11-09

## Decision

Historic Review releases are stored in PostgreSQL as one release run with one
item per ready review record. The protected Administrator route claims and
creates at most ten items per request. Each item records its created ticket or
its specific failure; interrupted claims expire and can be resumed safely.

## Context

The previous browser-owned loop made a sequence of bounded requests but had no
durable release state. A page refresh, request timeout, or deployment could
leave an operator unable to tell what was created or what remained.

## Alternatives considered

1. Create every ticket in one request. Rejected because a larger import can
   exceed a serverless request duration.
2. Add an external queue and worker. Rejected because this one-time internal
   migration does not justify another service, credential, or operating path.
3. Persist release runs and items in the existing PostgreSQL database. Chosen.

## Consequences

- A release can be resumed from the Historic Records desk without duplicating a
  ticket or creating an onboarding record.
- A failed learner is visible with a reason while other ready learners continue.
- One active release run prevents two operators from releasing the same ready
  records concurrently.
