# Portfolio AI — Frontend

The recruiter-facing web app for **Portfolio AI**, an evidence-based assistant
that answers questions about a candidate's professional background. Every
answer comes from the candidate's verified profile and documents, with
sources.

This repository is the user interface only. Answers are produced by the
backend, [`portfolio-ai-backend`](../portfolio-ai-backend) (FastAPI,
PostgreSQL + pgvector, Voyage embeddings, Groq LLM).

> **Status:** v0.1.0 recruiter chat MVP complete. Admin dashboard in
> progress: A1 (secure sign-in) and A2 (document management) done, A3
> (inspect and test) next. See
> [CHANGELOG.md](CHANGELOG.md).

## Tech stack

| Concern   | Choice                                                          |
| --------- | --------------------------------------------------------------- |
| Framework | [Next.js 16](https://nextjs.org) (App Router, Cache Components) |
| Language  | TypeScript (strict)                                             |
| UI        | React 19, Tailwind CSS 4                                        |
| Tests     | Vitest, React Testing Library, jsdom                            |
| Quality   | ESLint (`eslint-config-next`), Prettier                         |
| Hosting   | Vercel ([deployment guide](docs/DEPLOYMENT.md))                 |

The reasoning behind these choices is in
[docs/ADR](docs/ADR/README.md).

## Prerequisites

- **Node.js 24 or newer** (`node -v`) and npm
- A running `portfolio-ai-backend` (see its README), configured with:
  - `CORS_ALLOWED_ORIGINS=http://localhost:3000`, so the browser may call it
  - `PUBLIC_CANDIDATE_ID` set to the candidate the chat answers about

## Getting started

```bash
npm install                    # install dependencies (exact versions from package-lock.json)
cp .env.example .env.local     # create local configuration, then edit it
npm run dev                    # http://localhost:3000
```

Open http://localhost:3000. The indicator under the heading shows
**Assistant online** when the backend is reachable.

## Configuration

Set in `.env.local` for development, or in the hosting provider's settings
for deployments. `.env.local` is git-ignored; `.env.example` documents every
variable.

| Variable                     | Required | Example                 | Purpose                                                   |
| ---------------------------- | -------- | ----------------------- | --------------------------------------------------------- |
| `NEXT_PUBLIC_API_BASE_URL`   | Yes      | `http://127.0.0.1:8000` | Base URL of the backend, without a trailing slash         |
| `NEXT_PUBLIC_CANDIDATE_NAME` | No       | `Jordan Sample`         | Name shown in the page text (defaults to "the candidate") |

> `NEXT_PUBLIC_*` values are built into the JavaScript sent to browsers.
> They are **public** (never put secrets here) and fixed at **build time**:
> restart `npm run dev` or rebuild after changing them.

### Admin dashboard (optional)

The owner's area at **`/admin`**: sign in, then upload, replace and delete
the PDF/DOCX documents the assistant answers from (up to 4 MB each by
default; see [the plan](docs/plans/admin-dashboard.md)). It is disabled
(404) until these **server-only** variables are set:

| Variable              | Purpose                                                                              |
| --------------------- | ------------------------------------------------------------------------------------ |
| `ADMIN_USERNAME`      | Admin login name                                                                     |
| `ADMIN_PASSWORD_HASH` | scrypt hash from `npm run admin:hash-password` (never the password)                  |
| `SESSION_SECRET`      | 32+ random bytes for signing sessions: `openssl rand -base64 32`                     |
| `ADMIN_API_KEY`       | Same value as the backend's `ADMIN_API_KEY`                                          |
| `API_BASE_URL`        | Optional; backend URL for server-side calls (defaults to `NEXT_PUBLIC_API_BASE_URL`) |
| `ADMIN_MAX_UPLOAD_MB` | Optional; upload cap, default 4                                                      |

Set up locally:

```bash
npm run admin:hash-password          # prompts twice (hidden), prints ADMIN_PASSWORD_HASH=...
openssl rand -base64 32              # value for SESSION_SECRET
# add the four variables to .env.local, restart npm run dev, open /admin
```

How it is secured: [ADR-0003](docs/ADR/0003-admin-dashboard-authentication.md)
and [ARCHITECTURE § Admin dashboard](docs/ARCHITECTURE.md#6-admin-dashboard).

## Scripts

| Command                           | What it does                                                     |
| --------------------------------- | ---------------------------------------------------------------- |
| `npm run dev`                     | Development server with hot reload                               |
| `npm run build`                   | Production build (also type-checks)                              |
| `npm start`                       | Serve the production build                                       |
| `npm test`                        | Run all tests once                                               |
| `npm run test:watch`              | Run tests on every change                                        |
| `npm run lint`                    | ESLint                                                           |
| `npm run typecheck`               | TypeScript compiler, no output                                   |
| `npm run format` / `format:check` | Format with Prettier / check formatting                          |
| `npm run check`                   | Lint, typecheck, format check and tests: run before every commit |
| `npm run admin:hash-password`     | Generate `ADMIN_PASSWORD_HASH` (hidden prompt)                   |

## Project structure

```text
src/
├── app/                  # Next.js App Router: routes, layout, global styles
│   ├── layout.tsx        # HTML shell, fonts, page metadata
│   ├── page.tsx          # Home page (/)
│   ├── error.tsx         # Fallback for unexpected rendering errors
│   ├── not-found.tsx     # 404 page
│   ├── globals.css       # Tailwind and theme variables (light/dark)
│   └── admin/            # Owner area: login, protected pages, Server Actions (actions.ts)
├── components/           # React components (+ colocated *.test.tsx)
│   ├── BackendStatus.tsx # Backend connection indicator
│   ├── admin/            # Admin UI (LoginForm, ...)
│   └── chat/             # ChatPanel, MessageList, MessageItem, StatusBadge, SourceList,
│                         # ChatInput, SuggestedQuestions
├── hooks/
│   └── useChat.ts        # Conversation state and the single in-flight request
├── lib/                  # Framework-independent logic
│   ├── api.ts            # Typed backend client: requests, errors, validation
│   ├── config.ts         # Validated public configuration
│   ├── errorMessages.ts  # Friendly wording for every API error
│   └── suggestions.ts    # Starter questions
├── server/               # SERVER-ONLY: admin config, password, sessions, rate limit,
│                         # audit log, adminApi.ts (Data Access Layer: only holder of the admin key)
├── proxy.ts              # Admin access gate (404 / redirect before rendering)
└── test/                 # Test helpers (mock config, admin env, JSON responses)
scripts/
└── hash-password.ts      # npm run admin:hash-password
docs/
├── ARCHITECTURE.md       # How the frontend works and talks to the backend
├── DEPLOYMENT.md         # Vercel deployment, CORS, verification, rollback
├── plans/                # Plans for upcoming work (admin dashboard)
└── ADR/                  # Architecture Decision Records
next.config.ts            # Security headers (CSP etc.) and Next.js options
```

## How it connects to the backend

The browser calls the backend directly. There is no server-side proxy:

```text
Browser (Next.js page) ──HTTPS + CORS──▶ portfolio-ai-backend
   GET  /health          connection indicator
   POST /api/v1/chat     questions
```

Every failure (backend down, rate limit, timeout, malformed response) becomes
a typed `ApiError` with a `kind`. The UI shows its own friendly message and
never the raw error. Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Testing

```bash
npm test
```

Tests run in jsdom with `fetch` mocked: no backend or network needed. They
never read `.env.local`. They cover the API client (every backend error code,
timeouts, network failures, contract validation), configuration parsing, and
components.

## Troubleshooting

| Symptom                                   | Likely cause and fix                                                                                                                                                                                                           |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| "Backend URL not configured"              | `NEXT_PUBLIC_API_BASE_URL` is missing or invalid in `.env.local`; fix it and restart `npm run dev`                                                                                                                             |
| "Assistant offline"                       | Backend not running, wrong URL, or CORS. Check `curl http://127.0.0.1:8000/health`, and that the backend's `CORS_ALLOWED_ORIGINS` includes `http://localhost:3000` exactly (`localhost` and `127.0.0.1` are different origins) |
| Browser console: "blocked by CORS policy" | The page's origin isn't in the backend's `CORS_ALLOWED_ORIGINS`; restart the backend after changing it                                                                                                                         |

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): design, data flow, error handling
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): deploying to Vercel
- [docs/plans/](docs/plans/admin-dashboard.md): plans for upcoming work (admin dashboard)
- [docs/ADR/](docs/ADR/README.md): architecture decisions
- [CONTRIBUTING.md](CONTRIBUTING.md): workflow, conventions, commit messages
- [CHANGELOG.md](CHANGELOG.md): changes per milestone
- Backend integration contract: `portfolio-ai-backend/docs/07-frontend/README.md`
