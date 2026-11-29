# Contributing

## Workflow

1. Work in small, reviewable steps (one milestone or feature per branch).
2. Read the relevant docs first: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md),
   and for Next.js 16 APIs the bundled guides in `node_modules/next/dist/docs/`.
3. Write or update tests with every change.
4. Update documentation in the same change: README (setup, configuration,
   scripts), ARCHITECTURE (design), CHANGELOG (what changed), and an ADR for
   significant decisions.
5. Run `npm run check` before committing. It must pass.

## Code conventions

- **TypeScript strict mode;** avoid `any`. Validate untrusted data (API
  responses) at runtime.
- **Server Components by default;** add `"use client"` only to components that
  need state, effects or browser APIs.
- **One responsibility per module:** only `src/lib/api.ts` calls the public
  API from the browser; only `src/lib/config.ts` reads `NEXT_PUBLIC_*`
  values; only `src/server/adminApi.ts` calls admin endpoints.
- **Server-only code lives in `src/server/`** and starts with
  `import "server-only"` (except the few pure modules `proxy.ts` and scripts
  need). Never import it from a Client Component.
- **Every admin page, Server Action and Data Access Layer function verifies
  the session itself** (`verifySession()`); never rely on `proxy.ts` or a
  layout alone.
- **Secrets never get the `NEXT_PUBLIC_` prefix** and are never logged
  (log variable names, not values).
- **Never show raw errors to users:** map `ApiError.kind` to a friendly
  message.
- **Accessibility:** semantic HTML, labelled controls, `role="status"` /
  `aria-live` for changing content, visible focus, sufficient contrast.
- **Formatting** is automatic (Prettier, with Tailwind class sorting). Don't
  hand-format.
- **No secrets in the frontend.** `NEXT_PUBLIC_*` values are public.

## Tests

- Colocate tests: `Component.tsx` → `Component.test.tsx`.
- Test behaviour through what the user sees (roles, text), not implementation
  details.
- Mock `fetch` with `vi.stubGlobal`, and `@/lib/config` with
  `src/test/mockConfig.ts`. Tests must not need a backend or network.

## Commit messages

Follow [Conventional Commits](https://www.conventionalcommits.org):

```text
<type>(<optional scope>): <summary in the imperative, max ~72 chars>

<optional body: what and why, wrapped at ~72 chars>
```

| Type       | Use for                                                 |
| ---------- | ------------------------------------------------------- |
| `feat`     | A user-visible feature                                  |
| `fix`      | A bug fix                                               |
| `docs`     | Documentation only                                      |
| `test`     | Adding or fixing tests only                             |
| `refactor` | Code change that neither fixes a bug nor adds a feature |
| `chore`    | Tooling, dependencies, configuration                    |
| `style`    | Formatting only                                         |

Examples: `feat(chat): show sources under each answer`,
`fix(api): treat 503 llm_rate_limited as busy`.

## Dependencies

- Install with `npm install` (uses the exact versions in
  `package-lock.json`). Commit `package-lock.json` with any dependency change.
- Prefer the platform and existing dependencies before adding a new one;
  justify additions in the pull request (or an ADR if significant).
