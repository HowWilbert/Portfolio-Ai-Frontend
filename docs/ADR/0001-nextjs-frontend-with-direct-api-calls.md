# ADR-0001: Next.js frontend in a separate repository, calling the backend directly

- **Status:** Accepted
- **Date:** 2026-11-29

## Context

The backend (`portfolio-ai-backend`) is complete for the MVP. It exposes a
public `POST /api/v1/chat` endpoint with per-visitor rate limiting (by client
IP), a CORS allow-list, and a fail-closed configuration (backend ADR-0010).
Recruiters need a web interface. The product handoff specifies Next.js with
TypeScript, hosted on Vercel, with the backend on Render.

Decisions needed: framework and tooling, repository layout, and how the
browser reaches the backend.

## Decision

1. **Next.js 16 (App Router) + TypeScript (strict) + Tailwind CSS 4**,
   generated with `create-next-app@16.4.6`. Keep the generated defaults
   (Cache Components, Partial Prefetching, Turbopack) and add Vitest + React
   Testing Library and Prettier.
2. **Separate repository** (`portfolio-ai-frontend`) next to the backend, with
   its own dependencies, CI and deployment.
3. **The browser calls the backend directly** (cross-origin, CORS), with no
   Next.js API route or rewrite in between.
4. **Configuration through `NEXT_PUBLIC_*` variables**, validated in one module
   (`src/lib/config.ts`); all HTTP in one typed client (`src/lib/api.ts`).

## Alternatives considered

| Option                                                              | Why not chosen                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Next.js Route Handler or rewrite as a proxy (`/api/chat` → backend) | Every request would reach the backend from Vercel's servers, so all visitors would share a few IPs. The per-visitor rate limit would block everyone at once, unless we forwarded and trusted `X-Forwarded-For` (spoofable without extra setup). It also adds latency and a second failure point, for no security gain: the chat endpoint is public and needs no secret. |
| Monorepo (backend and frontend together)                            | Mixed Python and Node tooling in one repo; deployments to Render and Vercel are easier to keep independent. The handoff already separates them.                                                                                                                                                                                                                         |
| Vite + React single-page app                                        | Fine technically, but the handoff specifies Next.js, and Vercel and Next.js give static prerendering, metadata and image optimisation with no setup.                                                                                                                                                                                                                    |
| Jest instead of Vitest                                              | Vitest is faster, needs no Babel config for TypeScript/ESM, and Next.js documents both.                                                                                                                                                                                                                                                                                 |
| Data-fetching or state libraries (React Query, Redux, Zustand)      | A single endpoint and page-local chat state don't justify them. Revisit if the app grows (conversation history, dashboards).                                                                                                                                                                                                                                            |
| Runtime schema library (Zod) for response validation                | One small response shape; a hand-written type guard avoids a dependency. Revisit when the API surface grows.                                                                                                                                                                                                                                                            |

## Consequences

- **Rate limiting works as designed:** the backend sees each visitor's IP.
- **CORS must be configured per environment:** every frontend origin (local,
  preview, production) must be listed in the backend's
  `CORS_ALLOWED_ORIGINS`. Vercel preview URLs change per deployment, so
  previews won't reach the production backend unless added.
- **The backend URL is public.** That's acceptable: the endpoint is public by
  design and protected by rate limits.
- **Response headers are subject to CORS:** `Retry-After` is unreadable until
  the backend exposes it (`expose_headers`); the UI falls back to a generic
  wait message.
- **`NEXT_PUBLIC_*` values are fixed at build time:** changing the backend URL
  needs a rebuild.
- **Next.js 16 is newer than much online guidance:** consult the bundled docs
  in `node_modules/next/dist/docs/` (see `AGENTS.md`).
