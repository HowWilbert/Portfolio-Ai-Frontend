# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.0] - 2026-11-29

First release: the recruiter chat MVP.

### Added — F3: answer trust, errors and deployment

- Status badge on every answer: Verified answer, Partial answer, Not in
  profile, Couldn't verify (with hover descriptions and screen-reader text).
- Expandable verified sources under each answer (native `<details>`): type,
  title, page or section, and the exact quote.
- **Try again** on the latest failed question (when retrying can help); the
  error is replaced by the new attempt.
- `app/error.tsx` (generic fallback with retry) and `app/not-found.tsx`.
- Security headers on all routes: Content Security Policy (scripts from this
  site only; network requests only to this site and the backend), no
  framing, `nosniff`, strict referrer policy, Permissions-Policy
  ([ADR-0002](docs/ADR/0002-security-headers-and-static-csp.md)).
- Reduced-motion support for animations.
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): Vercel setup, environment
  variables, backend CORS, verification checklist, rollback,
  troubleshooting.
- 23 new tests (93 total).

### Verified (F3)

- End to end in headless Chrome against a local backend: a suggested question
  returns a real answer with its status and sources; no console or CSP
  errors; no horizontal scrolling at 390 px (phone) width.
- Security headers present in the production build; unknown URLs return 404
  with the custom page.

### Added — F2: chat interface (2026-11-29)

- Chat panel on the home page: suggested starter questions, conversation
  list, loading indicator ("Searching ...'s profile...") and a sticky
  question input with an AI disclaimer.
- `useChat` hook: conversation state, one question at a time, cancellation on
  unmount, no persistence.
- `ChatInput`: Enter to send, Shift+Enter for a new line, IME-safe,
  1,000-character limit with a counter near the limit; typing allowed while
  an answer is pending.
- Friendly, non-technical messages for every API error
  (`src/lib/errorMessages.ts`), including exact wait times when
  `Retry-After` is readable.
- Accessibility: `role="log"` conversation with speaker prefixes for screen
  readers, `role="status"` loading indicator, labelled input, visible focus.
- 26 new tests (70 total): input behaviour, conversation flow and order,
  single in-flight request, errors, cancellation, HTML never rendered.

### Verified

- Production build: home page still prerendered as static HTML.
- Layout checked in headless Chrome at desktop (1280 px) and narrow (500 px)
  widths, dark mode.

### Added — F1: project setup and backend connection (2026-11-29)

- Next.js 16 (App Router) project with TypeScript strict mode, Tailwind CSS
  4, ESLint and Prettier (with Tailwind class sorting).
- Validated public configuration (`src/lib/config.ts`):
  `NEXT_PUBLIC_API_BASE_URL` and `NEXT_PUBLIC_CANDIDATE_NAME`, documented in
  `.env.example`.
- Typed backend client (`src/lib/api.ts`) for `POST /api/v1/chat` and
  `GET /health`:
  - runtime validation of responses against the backend contract
  - `ApiError` with a `kind` for every failure (rate limited, busy,
    unavailable, provider error, network, timeout, invalid question,
    unexpected, not configured)
  - timeouts, caller cancellation, no credentials, no caching
  - `Retry-After` parsing (seconds or HTTP date)
- Backend connection indicator on the home page (`BackendStatus`).
- Vitest + React Testing Library setup; 44 tests covering the API client,
  configuration and the connection indicator.
- Documentation: README, ARCHITECTURE, ADR-0001 (stack and direct API calls),
  CONTRIBUTING, this changelog.

### Verified

- Production build (`npm run build`): home page prerendered as static HTML.
- Against the local backend: CORS allows `http://localhost:3000`, rejects
  other origins, and a real `POST /api/v1/chat` response matches the
  frontend's types.

### Known limitations

- The backend doesn't expose `Retry-After` through CORS, so exact wait times
  can't be shown yet (generic message used instead).
