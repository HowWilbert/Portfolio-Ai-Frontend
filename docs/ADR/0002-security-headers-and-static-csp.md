# ADR-0002: Security headers and a static Content Security Policy (no nonces)

- **Status:** Accepted
- **Date:** 2026-11-29

## Context

The recruiter chat is public. It renders text produced by an LLM from
documents (which could contain hostile content such as prompt injections),
and calls a backend API from the browser. Browsers support response headers
that limit the damage if something goes wrong: a Content Security Policy
(CSP), framing protection, MIME-sniffing protection and others.

Next.js offers two CSP approaches:

1. **Nonces:** a fresh random value per request, added to every script. This
   is the strictest option, but it requires **dynamic rendering** of every
   page (no static HTML, no CDN caching).
2. **A static policy** in `next.config.ts`. This keeps static prerendering,
   but needs `'unsafe-inline'` for Next.js's inline bootstrap scripts.

## Decision

Set these headers on all routes via `headers()` in `next.config.ts`:

| Header                                             | Value / purpose                                                                                                                                                                                                                                                  |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Content-Security-Policy`                          | `default-src 'self'`; scripts and styles only from this site (plus inline); `connect-src 'self' <backend origin>`; `object-src 'none'`; `base-uri 'self'`; `form-action 'self'`; `frame-ancestors 'none'`; `upgrade-insecure-requests` when the backend is HTTPS |
| `X-Frame-Options: DENY`                            | Clickjacking protection for older browsers (`frame-ancestors` covers modern ones)                                                                                                                                                                                |
| `X-Content-Type-Options: nosniff`                  | No MIME-type guessing                                                                                                                                                                                                                                            |
| `Referrer-Policy: strict-origin-when-cross-origin` | Don't leak full URLs to other sites                                                                                                                                                                                                                              |
| `Permissions-Policy`                               | Camera, microphone, geolocation and topics disabled                                                                                                                                                                                                              |

Use the **static policy without nonces**. `'unsafe-eval'` is added only in
development (React needs it there). The backend origin comes from
`NEXT_PUBLIC_API_BASE_URL` at build time.

## Alternatives considered

| Option                                 | Why not chosen                                                                                                                                                                                                                                                                                   |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Nonce-based CSP via `proxy.ts`         | Forces dynamic rendering of a page that is otherwise static HTML; more cost and latency and no CDN caching, to defend against injected scripts that React's escaping already prevents (`dangerouslySetInnerHTML` isn't used). Revisit if the app starts rendering HTML or Markdown from answers. |
| No CSP                                 | Loses the network allow-list (`connect-src`), which limits where any injected script could send data, and loses framing protection.                                                                                                                                                              |
| `Strict-Transport-Security` in the app | Vercel already sends HSTS on its domains; setting it in the app could conflict with custom-domain setup.                                                                                                                                                                                         |

## Consequences

- The page stays statically prerendered and CDN-cacheable.
- `'unsafe-inline'` scripts are allowed, so the CSP doesn't stop an inline
  script injection by itself. The defence is React's escaping plus never
  rendering raw HTML; the CSP still limits network destinations, framing,
  plugins and base-URL tricks.
- **The backend URL is part of the CSP.** Changing it needs a rebuild (it
  already does, because of `NEXT_PUBLIC_*`); a mismatch shows up as CSP
  violations in the browser console.
- New third-party resources (analytics, fonts from a CDN, images) must be
  added to the policy deliberately.
