# Plan: Admin Dashboard (A1–A3)

|                     |                                                                          |
| ------------------- | ------------------------------------------------------------------------ |
| **Status**          | Approved 2026-11-29; A1 complete, A2 next                                |
| **Date**            | 2026-11-29                                                               |
| **Decision record** | [ADR-0003](../ADR/0003-admin-dashboard-authentication.md)                |
| **Scope**           | Frontend only; uses existing backend admin endpoints, no backend changes |
| **Target release**  | v0.2.0                                                                   |

## 1. Goal

Give the candidate (site owner) a secure web interface to manage the
knowledge base the chat answers from, replacing Swagger UI and curl:

- sign in and out securely
- see their documents and what the AI extracted from them
- upload, replace and delete PDF and DOCX documents
- test how the assistant answers before recruiters ask

## 2. Out of scope (and why)

| Not included                                                            | Reason / when                                                                              |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Viewing or editing the structured profile (education, projects, skills) | The backend has no endpoints to read or update the full profile; needs a backend milestone |
| Multiple admins, roles, password reset, sign-up                         | One owner; comes with backend authentication (roadmap item 1)                              |
| Uploads over 4 MB on Vercel                                             | Vercel's 4.5 MB request limit; use local dashboard or Swagger UI (ADR-0003 §5)             |
| Creating or deleting candidates                                         | No backend endpoint; candidates are seeded by script                                       |
| Analytics on recruiter questions                                        | Questions are deliberately not logged (privacy)                                            |

## 3. Backend endpoints used (all existing)

All calls are made **server-side** with `X-Admin-API-Key`.

| Dashboard feature         | Endpoint                                                                                      |
| ------------------------- | --------------------------------------------------------------------------------------------- |
| Candidate list / selector | `GET /api/v1/admin/candidates` → `[{id, full_name}]`                                          |
| Document list             | `GET /api/v1/admin/candidates/{id}/documents`                                                 |
| Upload                    | `POST /api/v1/admin/candidates/{id}/documents` (multipart: `file`, `document_type`, `title?`) |
| Document detail (chunks)  | `GET /api/v1/admin/documents/{id}`                                                            |
| Replace file              | `PUT /api/v1/admin/documents/{id}` (multipart)                                                |
| Delete                    | `DELETE /api/v1/admin/documents/{id}`                                                         |
| Test the assistant        | `POST /api/v1/admin/candidates/{id}/ask` (answer + diagnostics)                               |

Backend errors to handle: `invalid_admin_key`, `admin_api_disabled`,
`candidate_not_found`, `document_not_found`, `document_already_exists`,
`document_limit_exceeded`, `file_too_large`, `unsupported_file_type`,
`invalid_document`, `encrypted_document`, `empty_document`,
`embedding_provider_error`, `embedding_not_configured`,
`embedding_configuration_error`, `rate_limited`, `llm_*`, `validation_error`.
Each maps to a friendly message; none is shown raw.

## 4. Architecture

```text
src/
├── proxy.ts                         # optimistic redirect for /admin/* (no data access)
├── app/admin/
│   ├── login/page.tsx               # login form
│   ├── (protected)/layout.tsx       # verifies session, admin header + logout, noindex
│   ├── (protected)/page.tsx         # documents dashboard
│   ├── (protected)/documents/[id]/page.tsx   # document detail + chunks
│   └── (protected)/test/page.tsx    # "Test the assistant"
├── server/                          # import "server-only": never bundled for browsers
│   ├── adminConfig.ts               # validates ADMIN_* / SESSION_SECRET; fail closed (404)
│   ├── password.ts                  # scrypt hash/verify, constant-time compare
│   ├── session.ts                   # jose sign/verify, cookie set/delete, verifySession()
│   ├── loginRateLimit.ts            # in-memory per-IP limiter (best effort)
│   ├── adminApi.ts                  # Data Access Layer: every call verifies the session
│   └── auditLog.ts                  # structured server logs, no secrets or contents
├── app/admin/actions.ts             # Server Actions: login, logout, upload, replace, delete, ask
└── components/admin/                # LoginForm, DocumentTable, UploadForm, ConfirmDelete, ...
scripts/hash-password.mjs            # npm run admin:hash-password
```

**Rules**

- Only `src/server/adminApi.ts` reads `ADMIN_API_KEY` and calls admin
  endpoints, and every exported function calls `verifySession()` first.
- Client Components never import from `src/server/` (enforced by
  `server-only` at build time).
- Server Actions validate all input with `zod` (file type and size, document
  type, ids as UUIDs) before calling the backend.
- Admin responses are typed and validated with `zod`. Only needed fields go to
  the browser (no `sha256`, no embedding internals).

## 5. Milestones

Each milestone is a separate, reviewable change with tests and docs, and gets
your approval before the next one starts.

### A1 — Secure admin access

**Builds:** server-only admin config (fail closed), password hashing script,
scrypt verification, `jose` session cookie, login/logout Server Actions,
login rate limit, `proxy.ts` redirect, protected `/admin` layout (header,
logout, noindex), audit log for logins.

**Acceptance criteria**

- [ ] With admin variables missing or invalid, `/admin` and `/admin/login`
      return 404.
- [ ] Wrong username or password gets one generic error; the 6th failed
      attempt from an IP within 15 minutes is refused.
- [ ] Correct login sets an `HttpOnly`, `SameSite=Strict` cookie (`Secure` in
      production) expiring in 8 hours, then redirects to `/admin`.
- [ ] Signed-out visitors to `/admin/*` are redirected to `/admin/login`; a
      tampered or expired cookie is treated as signed out.
- [ ] Logout deletes the cookie; going back doesn't show admin data.
- [ ] `ADMIN_API_KEY`, `ADMIN_PASSWORD_HASH` and `SESSION_SECRET` appear in no
      client bundle (checked by searching `.next/static` after build).
- [ ] The chat page stays static, and its CSP and behaviour are unchanged.
- [ ] Unit tests: password hash/verify, session sign/verify/expiry/tamper,
      config validation, rate limiter. Component tests: login form states.

### A2 — Document management

**Builds:** candidate selector (auto-selects when there is only one),
documents table (title, type, file, size, pages, chunks, updated), upload
form (file, type, optional title), replace and delete with a confirmation
dialog, progress and result messages, error mapping, audit log for changes.

**Acceptance criteria**

- [ ] The documents list matches the backend for the selected candidate.
- [ ] Upload accepts only `.pdf`/`.docx` up to `ADMIN_MAX_UPLOAD_MB`, checked
      in the browser and again on the server; the list refreshes on success.
- [ ] While processing (extraction + embedding can take up to a minute), the
      form shows progress and can't be submitted twice.
- [ ] Every backend error (duplicate, too large, encrypted, scanned/empty,
      provider errors, rate limits) shows a specific, friendly message.
- [ ] Replace keeps the document id and updates the metadata; delete requires
      confirmation and removes the row.
- [ ] Every action fails safely when the session has expired (redirects to
      login, no backend call).
- [ ] Tests: Data Access Layer (mocked backend, session enforced),
      validation, components (upload, replace, delete flows, error states).

### A3 — Inspect and test

**Builds:** document detail page (metadata + extracted chunks, so you can
see exactly what the AI reads), "Test the assistant" page using the admin
`/ask` endpoint (answer, status, sources, plus diagnostics: rejected
evidence count, chunks retrieved, model, prompt version, tokens), docs and
release.

**Acceptance criteria**

- [ ] Document detail shows every chunk in order with its location (page or
      section) and token count.
- [ ] The test page shows the same status and sources as the public chat plus
      the diagnostics, and warns that each question uses Groq quota.
- [ ] README, ARCHITECTURE, DEPLOYMENT (new variables and Vercel settings),
      `.env.example` and CHANGELOG (v0.2.0) are updated; ADR-0003 is marked
      Accepted.
- [ ] End-to-end check against the local backend: log in → upload the
      fictional sample document → it appears with chunks → the chat can
      answer from it → delete it → log out.

## 6. Configuration (new, server-only)

| Variable              | Required       | Purpose                                                                                  |
| --------------------- | -------------- | ---------------------------------------------------------------------------------------- |
| `ADMIN_USERNAME`      | Yes            | Admin login name                                                                         |
| `ADMIN_PASSWORD_HASH` | Yes            | scrypt hash from `npm run admin:hash-password` (never the password)                      |
| `SESSION_SECRET`      | Yes            | At least 32 random bytes; signs session cookies. Generate with `openssl rand -base64 32` |
| `ADMIN_API_KEY`       | Yes            | Same value as the backend's `ADMIN_API_KEY`                                              |
| `ADMIN_MAX_UPLOAD_MB` | No (default 4) | Upload cap; keep ≤ 4 on Vercel                                                           |

None of these has the `NEXT_PUBLIC_` prefix, so Next.js never sends them to
browsers. On Vercel, mark them **Sensitive**.

## 7. Security checklist (verified in A1–A3)

- [ ] No secret in any client bundle or `NEXT_PUBLIC_*` variable
- [ ] Session verified in the Data Access Layer for every admin operation
- [ ] Cookies: `HttpOnly`, `SameSite=Strict`, `Secure` (production), 8 h
- [ ] Server Action input validated (zod); uploads type- and size-checked
      twice
- [ ] Generic login errors; per-IP attempt limit; constant-time compares
- [ ] `/admin` fails closed (404) when not configured
- [ ] `noindex` and no caching for admin pages
- [ ] Audit logs without passwords, keys or document contents
- [ ] Backend error details never shown raw

## 8. Risks

| Risk                                                     | Mitigation                                                                                          |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Weak admin password                                      | 12-character minimum enforced by the hash script; recommend a password manager                      |
| In-memory login limit resets across serverless instances | Strong password + scrypt; optional Vercel Firewall rule; documented                                 |
| Next.js server compromise exposes `ADMIN_API_KEY`        | Sensitive env vars, restricted Vercel access, key rotation documented; long-term: backend user auth |
| Slow uploads (embedding with free-tier Voyage)           | Clear progress state; one upload at a time; recommend adding a Voyage payment method                |
| 4.5 MB Vercel limit                                      | Configurable cap with clear message; local/Swagger fallback                                         |

## 9. New dependencies

| Package       | Why                                                              |
| ------------- | ---------------------------------------------------------------- |
| `jose`        | Sign/verify session tokens (Next.js-recommended; no native deps) |
| `server-only` | Build fails if server code is imported into the browser          |
| `zod`         | Validate form input and backend responses on the server          |

## 10. Estimated effort

A1 ≈ 1 session, A2 ≈ 1–2 sessions, A3 ≈ 1 session, each followed by your
review and commit.
