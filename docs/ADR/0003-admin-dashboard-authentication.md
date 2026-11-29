# ADR-0003: Admin dashboard in the Next.js app, behind a server-side login

- **Status:** Accepted
- **Date:** 2026-11-29

## Context

The candidate (the site owner) needs a web interface to manage the knowledge
base: list, upload, replace and delete documents (PDF, DOCX), and check how
the assistant answers. Today this is only possible through the backend's
admin API (Swagger UI or curl).

The backend protects its admin endpoints with one shared secret in the
`X-Admin-API-Key` header (backend ADR-0005, "interim"). Anyone holding this
key can change or delete the candidate's profile and documents. The backend
deliberately doesn't allow this header in cross-origin browser requests
(CORS allows only `Content-Type`).

Constraints:

- The key **must never reach a browser**. `NEXT_PUBLIC_*` variables are
  public (ADR-0001), so the key can't be a frontend variable, and the browser
  can't call admin endpoints directly.
- There is **one admin** (the candidate). Multi-user accounts and roles are
  roadmap items that need backend work.
- **No backend changes** for this step (product owner decision, 2026-11-29).
- Hosting is Vercel: server code runs as Vercel Functions, which accept
  request bodies of at most **4.5 MB** by default
  ([Vercel limits](https://vercel.com/docs/functions/limitations)). The
  backend accepts uploads up to 10 MB.

## Decision

Build the admin dashboard **inside this Next.js app** under `/admin`. Every
backend admin call is made **from the Next.js server**, never from the
browser:

```text
Browser ──(HTTPS, session cookie)──▶ Next.js server (Vercel) ──(X-Admin-API-Key)──▶ Backend
          Server Actions / pages      verifies the session          admin endpoints
                                       holds ADMIN_API_KEY (server-only)
```

### 1. Login: one admin account, password-based

- Credentials come from server-only environment variables:
  `ADMIN_USERNAME` and `ADMIN_PASSWORD_HASH`. Only a **hash** is stored,
  never the password itself.
- The hash uses **scrypt** (built into Node's `crypto`; memory-hard, so
  guessing passwords is slow and expensive) with a random salt.
  `npm run admin:hash-password` generates it.
- Verification compares in constant time (`crypto.timingSafeEqual`). Failures
  get one generic message ("Incorrect username or password").
- **Brute-force protection:** a minimum password length of 12, scrypt's cost,
  and a best-effort in-memory limit of 5 failed attempts per IP per 15
  minutes. The limit is per server instance, so the strong password is the
  real defence. A Vercel Firewall rate-limit rule can be added for more.

### 2. Sessions: stateless, signed, short-lived cookie

- After login, the server sets a session cookie holding a token signed with
  `SESSION_SECRET` (HS256 JWT via [`jose`](https://github.com/panva/jose), as
  recommended by the Next.js authentication guide). The token holds only
  `sub` (the username), `iat` and `exp`. No API key or personal data.
- Cookie flags: `HttpOnly` (JavaScript can't read it), `Secure` (HTTPS only;
  relaxed on `localhost` in development), `SameSite=Strict` (not sent with
  requests from other sites), `Path=/`, **8-hour** absolute expiry.
- **Logout** deletes the cookie. Rotating `SESSION_SECRET` logs out every
  session immediately (the emergency switch).

### 3. Authorization: checked on the server, at the data layer

- A server-only **Data Access Layer** (`src/server/`, modules marked
  `import "server-only"` so importing them into browser code fails the
  build) is the only code that holds `ADMIN_API_KEY` and calls admin
  endpoints. **Every** function in it verifies the session first.
- Admin pages and Server Actions call it; they never read the key
  themselves.
- `proxy.ts` (Next.js 16's renamed middleware) redirects signed-out visitors
  from `/admin/*` to `/admin/login` as a convenience. It is an _optimistic_
  check only: the real check is the Data Access Layer, so a proxy bug can't
  expose data.
- Server Actions are protected against CSRF by Next.js (the `Origin` header
  must match the host) and by `SameSite=Strict`.

### 4. Fail closed and stay private

- If `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH`, `SESSION_SECRET` (at least 32
  bytes) or `ADMIN_API_KEY` is missing or invalid, `/admin` returns **404**.
  The dashboard doesn't exist on that deployment.
- Admin pages send `X-Robots-Tag: noindex` and are rendered per request
  (never cached or prerendered).
- Admin actions are logged on the server (Vercel logs) without secrets or
  document contents: login success/failure (with IP, never the password),
  upload/replace/delete with document id and file name.

### 5. Upload size

- Uploads go browser → Next.js Server Action → backend. On Vercel the
  request is capped at 4.5 MB, so the dashboard limits files to
  **`ADMIN_MAX_UPLOAD_MB` (default 4 MB)**, checked in the browser before
  sending and again on the server. `serverActions.bodySizeLimit` is set to
  match.
- Larger files (up to the backend's 10 MB): run the dashboard locally (no
  Vercel limit; raise `ADMIN_MAX_UPLOAD_MB`) or use the backend's Swagger UI.
  Typical resumes and reports are well under 4 MB.

## Alternatives considered

| Option                                                                                                        | Why not chosen                                                                                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Admin key in the browser (`NEXT_PUBLIC_ADMIN_API_KEY`)                                                        | Anyone could read it from the page's JavaScript and take over the knowledge base. Unacceptable.                                                                                                                                          |
| **Backend user authentication** (accounts, hashed passwords, tokens in FastAPI; backend ADR-0005's successor) | The right long-term design (enables multiple candidates and roles), but needs backend milestones; the owner chose no backend changes now. This ADR's Data Access Layer keeps the switch small: replace the key header with a user token. |
| Sign in with GitHub/Google (Auth.js, restricted to one account id)                                            | No password to guess, and the provider's 2FA protects it. But it needs an OAuth app and callback URL per environment and a larger dependency. A good **upgrade path** if the dashboard gets more use.                                    |
| HTTP Basic auth in `proxy.ts`                                                                                 | No logout, the password is sent with every request, poor UX, and browsers cache credentials.                                                                                                                                             |
| Vercel Deployment Protection / password protection                                                            | Production password protection is a paid add-on, and it protects the whole site, not just `/admin` (recruiters must reach the chat freely).                                                                                              |
| Separate admin app or repository                                                                              | Duplicates tooling, configuration and deployment for a few pages.                                                                                                                                                                        |
| Direct browser → backend uploads (to avoid the 4.5 MB limit)                                                  | Needs a backend change (short-lived upload tokens and CORS for the admin header). Revisit with backend authentication.                                                                                                                   |
| Database-backed sessions                                                                                      | Needs a database for the frontend; stateless signed cookies are enough for one admin with 8-hour sessions.                                                                                                                               |

## Implementation notes (A1, 2026-11-29)

Refinements found while implementing and verifying A1. The decision itself
is unchanged:

- **`proxy.ts` verifies the session token and returns 404 when admin isn't
  configured**, instead of only checking whether the cookie exists. Pages
  stream, so a `notFound()` or `redirect()` during rendering can't change
  the HTTP status (it stays 200). The proxy runs before rendering and so
  sends real 404/307 responses. The page, Server Action and Data Access
  Layer checks remain.
- **The session cookie is deleted by overwriting it** with the same
  attributes and `Max-Age=0`. Browsers ignore a `__Host-` Set-Cookie without
  `Secure`, so a plain delete left the session active.
- **The password hash format is `scrypt:N:r:p:salt:hash`** (colons). Next.js
  expands `$NAME` inside `.env` files, so the usual `$`-separated format was
  silently truncated.

## Consequences

- The admin key stays on servers (backend and Next.js server). A browser
  only ever holds a short-lived session cookie that can't call the backend
  directly.
- **Compromise of the Next.js server environment = admin access.** Treat
  Vercel environment variables as secrets (restricted team access, mark them
  Sensitive).
- Admin pages are dynamic (they read cookies), unlike the static chat page;
  the chat's static prerendering and CSP are unaffected.
- New server-only environment variables: `ADMIN_USERNAME`,
  `ADMIN_PASSWORD_HASH`, `SESSION_SECRET`, `ADMIN_API_KEY`, optional
  `ADMIN_MAX_UPLOAD_MB`. These are documented in `.env.example` and
  `DEPLOYMENT.md`.
- New dependencies: `jose` (session tokens) and `server-only` (build-time
  guard). `zod` is added for validating form input and backend responses on
  the server; ADR-0001 deferred it until the API surface grew, and this is
  that point.
- One admin, no password reset flow: changing the password means generating
  a new hash and updating the environment variable.
- When backend authentication arrives, this ADR is superseded. The Data
  Access Layer is the single place to change.
