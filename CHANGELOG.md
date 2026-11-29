# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added — A2: document management (2026-11-29)

- Documents page at `/admin`: candidate switcher (`?candidate=<id>`),
  upload form (PDF/DOCX, document type, optional title), document list with
  type, format, pages, size, chunk count and last update.
- Replace (new file; same id, title and type) and Delete (inline
  confirmation, Cancel focused) per document.
- Validation in the browser and again in Server Actions (file type and size,
  UUID ids, document type, title length); forms keep their values on failure.
- Specific messages for every backend error (duplicate, too large, wrong
  type, encrypted, scanned/empty, over processing limits, embedding
  failures, missing documents, credentials, timeouts).
- Data Access Layer: list, upload, replace and delete endpoints; internal
  fields (sha256, embedding details) are dropped before reaching the
  browser.
- Audit log events for uploads, replacements and deletions, including
  failures.
- `serverActions.bodySizeLimit` set to 11 MB; configured cap (default 4 MB)
  enforced in the app.
- 61 new tests (213 total).

### Verified (A2)

- Browser end-to-end against the local backend with a fictional document
  and the Jordan Sample test candidate: 13 checks (client-side rejection of
  a wrong type and an oversized file without any request, upload with real
  embeddings, list update, form reset, duplicate message, replace, delete
  with confirmation), with no browser errors.

### Added — A1: secure admin access (2026-11-29)

- `/admin` area for the site owner, behind a server-side login
  ([ADR-0003](docs/ADR/0003-admin-dashboard-authentication.md)):
  - scrypt password hash (`npm run admin:hash-password`, hidden prompt,
    12+ characters), constant-time checks, one generic error message
  - 8-hour signed session cookie (`jose`, HS256): `__Host-` prefix,
    `HttpOnly`, `Secure`, `SameSite=Strict`
  - login rate limit: 5 failures per IP per 15 minutes
  - `proxy.ts` access gate with real status codes: 404 when not configured,
    307 to the login page without a valid session
  - Data Access Layer (`src/server/adminApi.ts`) as the only holder of the
    backend admin key; every call verifies the session
  - audit log lines for logins, failures, rate limiting and logouts
  - `noindex` and `no-store` on admin pages
- Admin overview page showing the server-side connection to the backend
  admin API.
- New server-only variables documented in `.env.example`, README and
  DEPLOYMENT; new dependencies `jose`, `server-only`, `zod`.
- 57 new tests (150 total).

### Fixed during A1 verification

- Sign out now really deletes the `__Host-` session cookie. Browsers ignore
  a deletion without `Secure`, so it is deleted by overwriting with the same
  attributes and `Max-Age=0`.
- Unconfigured `/admin` returned 200 (streamed 404 content); the access
  check moved into `proxy.ts` so it returns a real 404.
- The password hash uses `:` separators instead of `$`: Next.js expands
  `$NAME` in `.env` files, which cut a `$`-separated hash down to "scrypt".

### Verified (A1)

- No secret values or names in browser bundles (build with sentinel values,
  then searched `.next/static`).
- Browser end-to-end against the local backend: 13 checks (redirects, generic
  error, login, cookie flags, cookie hidden from JavaScript, tampered cookie
  rejected, sign out, rate limit), with no browser errors.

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
