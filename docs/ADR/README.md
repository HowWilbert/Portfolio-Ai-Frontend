# Architecture Decision Records (ADRs)

An ADR records **one significant technical decision**: the context that forced
it, what was decided, the alternatives considered, and the consequences we
accept. ADRs explain _why_ the frontend looks the way it does.

## Rules

- One decision per file, numbered sequentially: `NNNN-short-title.md`.
- Accepted ADRs are not edited. To change a decision, write a new ADR that
  supersedes the old one, and mark the old one `Superseded by ADR-NNNN`.
- Write an ADR before a substantial change to the stack, architecture, API
  integration or hosting.

The backend has its own ADR series (`portfolio-ai-backend/docs/02-architecture/ADR/`).
The numbers are independent.

## Index

| ADR                                                   | Title                                                                   | Status   |
| ----------------------------------------------------- | ----------------------------------------------------------------------- | -------- |
| [0001](0001-nextjs-frontend-with-direct-api-calls.md) | Next.js frontend in a separate repository, calling the backend directly | Accepted |
| [0002](0002-security-headers-and-static-csp.md)       | Security headers and a static Content Security Policy (no nonces)       | Accepted |
| [0003](0003-admin-dashboard-authentication.md)        | Admin dashboard in the Next.js app, behind a server-side login          | Accepted |

## Template

```markdown
# ADR-NNNN: Title

- **Status:** Proposed | Accepted | Superseded by ADR-NNNN
- **Date:** YYYY-MM-DD

## Context

## Decision

## Alternatives considered

## Consequences
```
