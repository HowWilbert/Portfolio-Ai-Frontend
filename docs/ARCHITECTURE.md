# Frontend Architecture

How the Portfolio AI frontend is structured and how it talks to the backend.
Keep this document up to date when the design changes. Decisions with
alternatives are recorded in [ADR/](ADR/README.md).

## 1. Responsibilities

The frontend **presents** answers. It never produces or changes them.

| The frontend does                                         | The frontend does not                     |
| --------------------------------------------------------- | ----------------------------------------- |
| Collect a recruiter's question and send it to the backend | Call AI models or hold any API keys       |
| Show the answer, its status and its verified sources      | Change, summarise or "improve" answers    |
| Explain errors and rate limits in plain language          | Show raw backend errors or stack traces   |
| Make the trust level of each answer visible               | Store questions, answers or personal data |

Grounding, citation verification, rate limiting and data minimisation are
enforced by the backend. The frontend must not weaken them, for example by
hiding an `unverified` status.

## 2. System context

```text
┌────────────────────────┐     HTTPS, JSON, CORS      ┌──────────────────────────┐
│ Recruiter's browser    │ ─────────────────────────▶ │ portfolio-ai-backend     │
│  Next.js app (static   │   GET  /health             │  FastAPI (Render)        │
│  HTML + client JS)     │   POST /api/v1/chat        │  ├─ PostgreSQL+pgvector  │
│  served by Vercel      │ ◀───────────────────────── │  ├─ Voyage (embeddings)  │
└────────────────────────┘   {answer,status,sources}  │  └─ Groq (LLM)           │
                                                       └──────────────────────────┘
```

- The page is **prerendered as static HTML** at build time (`○ Static` in
  `next build`). No server-side code runs per request.
- Interactive parts are Client Components (`"use client"`) that call the
  backend from the browser.
- The browser calls the backend **directly**, not through a Next.js proxy,
  so the backend's per-visitor rate limit sees each visitor's real IP
  ([ADR-0001](ADR/0001-nextjs-frontend-with-direct-api-calls.md)).

## 3. Code organisation

| Layer             | Location            | Rules                                                                                                            |
| ----------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Routes and layout | `src/app/`          | Server Components by default; compose components; no data-fetching logic                                         |
| Components        | `src/components/`   | Presentational and interactive UI; `"use client"` only where needed; tests colocated                             |
| Hooks             | `src/hooks/`        | Stateful client logic shared by components (e.g. `useChat`)                                                      |
| API client        | `src/lib/api.ts`    | The **only** module that calls `fetch`. Typed contract, runtime validation, error mapping                        |
| Configuration     | `src/lib/config.ts` | The **only** module that reads `NEXT_PUBLIC_*` values. Validates values once                                     |
| Server-only code  | `src/server/`       | Admin config, sessions, password hashing, Data Access Layer. Never imported by Client Components (`server-only`) |
| Admin access gate | `src/proxy.ts`      | Runs before rendering for `/admin/*`: 404 / redirects with real status codes                                     |
| Test helpers      | `src/test/`         | Mock config and response builders; never imported by app code                                                    |

## 4. API client (`src/lib/api.ts`)

### Contract

Types mirror the backend's public schema (`portfolio-ai-backend`,
`src/portfolio_ai/schemas/chat.py`, documented in
`docs/06-api/API_SPECIFICATION.md`):

```ts
POST /api/v1/chat   { message: string }            // 1..1000 characters
→ 200 { answer: string,
        status: "answered" | "partially_answered" | "not_found" | "unverified",
        sources: { type: "profile" | "document", title: string,
                   location: string | null, quote: string }[] }
→ error { error: { code: string, message: string, details?: [...] } }
```

**Runtime validation:** TypeScript types disappear at runtime, so
`isChatAnswer()` checks every response before it reaches the UI. A response
that breaks the contract (for example after a backend change) becomes an
`unexpected` error instead of a broken page.

### Request rules

- No cookies or credentials (`credentials: "omit"`): the public chat needs
  none, and the backend disallows them.
- `cache: "no-store"`: answers are never cached by the browser or Next.js.
- Timeouts: chat 60 s, health 10 s (`AbortSignal.timeout`), combined with an
  optional caller signal (`AbortSignal.any`) so unmounted components cancel
  their requests.
- Questions are trimmed and length-checked before sending, matching the
  backend's limit and saving requests.

### Error model

Every failure becomes an `ApiError` with a `kind`. The UI maps kinds to
messages. Backend `message` strings are never shown to users.

| Kind               | Trigger                                               | Meaning for the user                        |
| ------------------ | ----------------------------------------------------- | ------------------------------------------- |
| `not_configured`   | `NEXT_PUBLIC_API_BASE_URL` missing or invalid         | Site misconfigured (operator problem)       |
| `invalid_question` | Empty or too long; HTTP 422                           | Rephrase or shorten the question            |
| `rate_limited`     | HTTP 429                                              | This visitor asked too many questions; wait |
| `busy`             | HTTP 503 `llm_rate_limited`                           | AI capacity used up for now; try later      |
| `unavailable`      | Other HTTP 503                                        | Chat not available (server configuration)   |
| `provider_error`   | HTTP 502                                              | AI provider failed; try again               |
| `network`          | `fetch` rejected (server down, wrong URL, CORS block) | Can't reach the assistant                   |
| `timeout`          | No response within the timeout                        | Took too long; try again                    |
| `unexpected`       | Any other status, or a response breaking the contract | Something went wrong                        |

A request cancelled by the caller (`AbortError`) is re-thrown unchanged so
callers can ignore it.

**Retry-After:** the backend sends `Retry-After` with 429 responses, but its
CORS configuration doesn't expose that header to JavaScript. Until it does,
`retryAfterSeconds` is `null` and the UI uses a generic wait message.

## 5. Chat interface

### Component tree

```text
page.tsx (Server Component, static)
├── BackendStatus              GET /health indicator
└── ChatPanel                  owns useChat()
    ├── SuggestedQuestions     before the first message
    ├── MessageList            role="log"; auto-scrolls; loading indicator
    │   └── MessageItem        user / assistant / error (+ Try again)
    │       ├── StatusBadge    how far to trust the answer
    │       └── SourceList     verified quotes in a <details> disclosure
    └── ChatInput              textarea + Send (sticky at the bottom)
```

### State (`useChat`)

- `messages`: a discriminated union of `user`, `assistant` (the full
  `ChatAnswer`: answer, status and sources) and `error` (friendly text, the
  failed question, and whether retrying can help).
- `pending`: true while one question is in flight.
- **One question at a time.** The in-flight request is tracked in a ref, so
  even two submissions within one render can't start two requests. The
  backend's limits are low (a few questions per minute) and answers would
  otherwise arrive out of order. Users can type the next question while
  waiting.
- **Cancellation.** Unmounting aborts the request, and its late result is
  dropped.
- **No persistence.** The conversation lives only in memory; a reload starts
  over. Nothing is written to `localStorage`, cookies or analytics.
- **No conversation memory on the backend.** Each question is answered on its
  own, so a follow-up like "what about the second one?" lacks context. The UI
  says so under the input, and the suggested questions are self-contained.

### Input behaviour

| Action                  | Result                                                                        |
| ----------------------- | ----------------------------------------------------------------------------- |
| Enter                   | Send (ignored while an IME is composing, e.g. Japanese or Chinese input)      |
| Shift+Enter             | New line                                                                      |
| Empty / whitespace-only | Send disabled                                                                 |
| 800+ characters         | Counter shown (`850 / 1000`); hard limit 1,000 (`maxLength`, matches backend) |
| While pending           | Typing allowed; sending disabled; text kept                                   |

### Answer status and sources

The backend decides each answer's status after verifying its citations. The
UI must always show it (handoff principle: never overstate the candidate):

| Status               | Badge                   | Meaning shown on hover                        |
| -------------------- | ----------------------- | --------------------------------------------- |
| `answered`           | Verified answer (green) | Every claim is supported by the cited sources |
| `partially_answered` | Partial answer (amber)  | Only part of the question is covered          |
| `not_found`          | Not in profile (grey)   | The profile doesn't contain this              |
| `unverified`         | Couldn't verify (red)   | No verifiable support; no answer given        |

Sources are collapsed under "Show N sources" (native `<details>`: keyboard
and screen-reader accessible without JavaScript). Each one shows its type
(Profile / Document), title, location (page or section) and the exact quote
the backend verified.

### Errors and retry

- Failed questions show a friendly message (`errorMessages.ts`).
- **Try again** appears only on the **latest** message, only when it is an
  error that retrying can fix (not `invalid_question` or `not_configured`),
  and only while nothing is pending. Retrying replaces the error with the new
  attempt, so the question isn't duplicated and the answer can't appear out
  of place higher up.
- Unexpected rendering errors are caught by `app/error.tsx` (generic message
  and a retry button; no technical details). Unknown URLs show
  `app/not-found.tsx`.

### Accessibility

- The conversation is an ordered list with `role="log"`, so screen readers
  announce new messages. Each message has a visually hidden speaker prefix
  ("You asked:", "Assistant:", "Error:").
- The loading indicator uses `role="status"`; its animated dots are
  `aria-hidden`.
- The textarea has a (visually hidden) label; buttons have visible focus
  outlines; colours meet contrast in light and dark mode.
- Status badges include visually hidden text ("Answer status: ..."), so the
  meaning doesn't depend on colour.
- Animations (loading dots, connection pulse) run only when the user hasn't
  asked for reduced motion (`motion-safe:`).

## 6. Admin dashboard

The owner's area at `/admin` ([ADR-0003](ADR/0003-admin-dashboard-authentication.md),
[plan](plans/admin-dashboard.md)). Unlike the static chat page, admin routes
are rendered per request (`ƒ` in `next build`).

```text
Browser ──(session cookie)──▶ proxy.ts ──▶ admin page / Server Action ──▶ src/server/adminApi.ts ──(X-Admin-API-Key)──▶ Backend
                              404 / 307     verifySession()                 verifySession() + key
```

### Defence in depth

| Layer                                        | What it checks                                                                                     | Why it exists                                                                                                                        |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `proxy.ts`                                   | Config present (else **404**); session token valid (else **307** to login, invalid cookie cleared) | Runs **before** streaming starts, so status codes are real (a `notFound()` inside a streamed page can't change the 200 already sent) |
| Protected layout and every page              | `verifySession()`                                                                                  | Layouts don't re-run on client navigation; pages must check themselves                                                               |
| Every Server Action                          | Input validation (zod) + `verifySession()` (or credential check for login)                         | Server Actions are public HTTP endpoints                                                                                             |
| `src/server/adminApi.ts` (Data Access Layer) | `verifySession()` before every backend call                                                        | The only holder of `ADMIN_API_KEY`: a missed check elsewhere still can't reach data                                                  |

### Authentication

- **Password:** scrypt (N=2^15, r=8, p=1, 16-byte salt, 32-byte key),
  stored as `scrypt:N:r:p:salt:hash` in `ADMIN_PASSWORD_HASH` (colons, not
  `$`: Next.js expands `$NAME` inside `.env` files). Created with
  `npm run admin:hash-password` (hidden input, minimum 12 characters).
  Verification is constant-time; the slow hash runs even when the username
  is wrong, so timing doesn't reveal which part failed.
- **Errors:** one generic message for any wrong credentials.
- **Rate limit:** 5 failed attempts per IP per 15 minutes (in memory, per
  server instance, best effort).
- **Session:** HS256 JWT (`jose`) with only `sub`, `iss`, `aud`, `iat`,
  `exp` (8 hours, absolute). Verified with a fixed algorithm, issuer,
  audience and username, so changing `ADMIN_USERNAME` or `SESSION_SECRET`
  ends existing sessions.
- **Cookie:** `__Host-admin_session` in production (`admin_session` on
  http://localhost), `HttpOnly`, `Secure` (production), `SameSite=Strict`,
  `Path=/`, `Max-Age` 8 h. Deleted by overwriting it with the same
  attributes and `Max-Age=0`; browsers ignore a `__Host-` deletion without
  `Secure`.
- **CSRF:** Next.js checks that Server Action requests come from the same
  origin; `SameSite=Strict` adds a second layer.

### Document management (A2)

```text
/admin?candidate=<id>
├── CandidateTabs          links, selection in the URL (hidden with one candidate)
├── UploadDocumentForm     file + type + optional title  -> uploadDocumentAction
└── DocumentList           one row per document
    └── DocumentRowActions Replace (new file, same id/title/type) | Delete (inline confirmation)
                           -> replaceDocumentAction / deleteDocumentAction
```

- **Validation twice:** `validateUploadFile()` (`src/lib/documents.ts`)
  checks type (.pdf/.docx) and size (`ADMIN_MAX_UPLOAD_MB`) in the browser,
  so no request is wasted, and again in the Server Action. The actions also
  validate ids (UUID only, so ids can't alter backend URL paths), document
  type and title length (zod). The backend then checks the real file
  contents.
- **Forms aren't cleared on failure:** they submit through
  `startTransition`, because React resets a `<form action>` after every
  submission (even a failed one). They are reset only after success.
- **After a change**, the action calls `refresh()` (`next/cache`), so the
  list re-renders from the backend.
- **Data minimisation:** the Data Access Layer's zod schema keeps only the
  fields the UI shows. `sha256` and the embedding model and dimensions never
  reach the browser.
- **Errors:** every backend error code maps to a specific message
  (`adminErrorMessage()`); raw backend text is never shown. A timeout says
  the change may still complete and suggests refreshing.
- **Limits:** Server Action bodies up to 11 MB (`next.config.ts`; the
  backend's 10 MB plus multipart overhead). The configured cap (default
  4 MB) is enforced in the app, and Vercel caps requests at 4.5 MB.
- **Delete** asks for confirmation inline and focuses Cancel, so Enter can't
  delete by accident.

### Privacy and logging

Admin pages send `X-Robots-Tag: noindex, nofollow` and `Cache-Control:
no-store`. Audit events (`admin.login.succeeded|failed|rate_limited`,
`admin.logout`, `admin.document.uploaded|replaced|deleted` and their
`*_failed` variants with the backend error code) are JSON lines in the
server log with time, client IP or username, and document id and file
name, never passwords, tokens, keys or document contents.

## 7. Configuration

| Variable                     | Read in                | Validation                                                           |
| ---------------------------- | ---------------------- | -------------------------------------------------------------------- |
| `NEXT_PUBLIC_API_BASE_URL`   | `config.apiBaseUrl`    | Must be an `http(s)` URL; trailing slashes removed; otherwise `null` |
| `NEXT_PUBLIC_CANDIDATE_NAME` | `config.candidateName` | Trimmed; empty means `null`                                          |

`NEXT_PUBLIC_*` values are inlined at build time, so each deployment
environment needs its own build. They are visible to anyone, which is
acceptable because they hold no secrets: the backend URL is public by
design.

## 8. Security

- **No secrets in the browser.** Voyage and Groq keys exist only on the
  backend. The admin key and session secret exist only on the Next.js
  server (`src/server/`); a build check confirmed they appear in no browser
  bundle.
- **No HTML injection.** Answers and quotes are rendered as text through
  React's escaping; `dangerouslySetInnerHTML` is not used.
- **CORS is enforced by the backend's allow-list.** The frontend can't
  bypass it, and other websites can't use the API from their pages.
- **No tracking or storage** of questions or answers.
- **Security headers** on every response (`next.config.ts`,
  [ADR-0002](ADR/0002-security-headers-and-static-csp.md)): a Content
  Security Policy limiting scripts to this site and network requests to this
  site and the backend (`connect-src`), no framing (`frame-ancestors 'none'`,
  `X-Frame-Options`), `nosniff`, a strict referrer policy, and a
  Permissions-Policy disabling camera, microphone and geolocation.
- `poweredByHeader: false` hides the framework banner.

## 9. Testing strategy

| Level                | Tooling                          | Scope                                                                                        |
| -------------------- | -------------------------------- | -------------------------------------------------------------------------------------------- |
| Unit                 | Vitest                           | `lib/` logic: configuration parsing, error mapping, Retry-After parsing, contract validation |
| Component            | React Testing Library + jsdom    | Rendering and behaviour of components, with `fetch` mocked                                   |
| Manual integration   | Local backend + `curl` / browser | CORS, real contract, headers, end-to-end flow in headless Chrome (see CHANGELOG)             |
| End-to-end (planned) | Playwright                       | Full user flows against a running backend                                                    |

Tests never use `.env.local` (cleared in `vitest.config.mts`) and never call
the real backend.

## 10. Roadmap

| Step | Scope                                                                                                    |
| ---- | -------------------------------------------------------------------------------------------------------- |
| F1 ✓ | Project setup, configuration, typed API client, connection indicator                                     |
| F2 ✓ | Chat interface: question form, message list, loading state, suggested questions                          |
| F3 ✓ | Status badges, expandable sources, retry, error pages, security headers, accessibility, deployment guide |

Admin dashboard ([plan](plans/admin-dashboard.md),
[ADR-0003](ADR/0003-admin-dashboard-authentication.md)):

| Step | Scope                                                                           |
| ---- | ------------------------------------------------------------------------------- |
| A1 ✓ | Secure admin access: login/logout, sessions, access gate, rate limit, audit log |
| A2 ✓ | Document management: list, upload, replace, delete                              |
| A3   | Document detail (chunks), "Test the assistant", release v0.2.0                  |

Later (product roadmap, needs backend work first): conversation history,
HR-facing profile pages, job-description matching, dashboards, and
Playwright end-to-end tests in CI.
