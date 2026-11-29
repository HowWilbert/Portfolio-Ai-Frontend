# Deployment

How to deploy the frontend to **Vercel** and connect it to the backend on
**Render**. Backend deployment is covered in
`portfolio-ai-backend/docs/09-deployment/DEPLOYMENT_NOTES.md`; deploy the
backend first.

## Overview

```text
https://<project>.vercel.app  ──(browser, CORS)──▶  https://<backend>.onrender.com
   static Next.js page                                FastAPI + PostgreSQL
```

The frontend is a static site plus client-side JavaScript. It holds no
secrets. Everything it needs is two public build-time variables.

## 1. Before the first deployment

- [ ] The backend is deployed and `https://<backend>/health` returns
      `{"status":"healthy",...}`.
- [ ] The backend's `PUBLIC_CANDIDATE_ID` points at the **reviewed** candidate
      profile. The chat shows this profile to anyone on the internet.
- [ ] `npm run check` and `npm run build` pass locally.

## 2. Create the Vercel project

1. Push this repository to GitHub.
2. In Vercel: **Add New → Project**, then import the repository.
3. Framework preset: **Next.js** (detected automatically). Keep the default
   build command (`next build`) and output settings.
4. **Settings → General → Node.js Version:** 24.x (matches `engines` in
   `package.json`).

## 3. Environment variables

**Settings → Environment Variables:**

| Variable                     | Production                       | Preview                    | Notes                                             |
| ---------------------------- | -------------------------------- | -------------------------- | ------------------------------------------------- |
| `NEXT_PUBLIC_API_BASE_URL`   | `https://<backend>.onrender.com` | same, or a staging backend | No trailing slash. Must be `https` in production. |
| `NEXT_PUBLIC_CANDIDATE_NAME` | e.g. `Jordan Sample`             | same                       | Optional                                          |

> These values are **built into the JavaScript** at build time. After
> changing one, **redeploy** (Deployments → ⋯ → Redeploy). Saving the
> variable alone doesn't change the live site.

The backend URL also goes into the Content Security Policy (`connect-src`)
at build time (`next.config.ts`), so the browser may only send requests to
this site and that backend.

### Admin dashboard variables (optional, server-only)

Leave them all unset to disable `/admin` (it returns 404). To enable it, set
all four for **Production only** and mark each one **Sensitive**:

| Variable              | Value                                                                                           |
| --------------------- | ----------------------------------------------------------------------------------------------- |
| `ADMIN_USERNAME`      | Your admin login name                                                                           |
| `ADMIN_PASSWORD_HASH` | Output of `npm run admin:hash-password` (run locally; never paste the password itself anywhere) |
| `SESSION_SECRET`      | `openssl rand -base64 32` (use a different value per environment)                               |
| `ADMIN_API_KEY`       | The backend's `ADMIN_API_KEY`                                                                   |
| `ADMIN_MAX_UPLOAD_MB` | Optional, default `4`. Keep at 4 or less on Vercel (4.5 MB request limit)                       |

These are read at **request time**, so a change takes effect after a
redeploy or restart, without a rebuild. Server-side admin calls go
server-to-server, so they don't need the backend's CORS settings.

**Uploads take time:** extracting text and creating embeddings can take up
to a minute (longer when Voyage's free-tier rate limit triggers retries).
Check that the project's function **max duration** (Settings → Functions)
allows at least 120 seconds.

**Emergency sign-out of all sessions:** change `SESSION_SECRET` and
redeploy. **Change the password:** generate a new hash, replace
`ADMIN_PASSWORD_HASH` and redeploy.

## 4. Allow the frontend in the backend's CORS list

On Render, set the backend's `CORS_ALLOWED_ORIGINS` to the exact frontend
origin(s), comma-separated, with no trailing slash:

```text
CORS_ALLOWED_ORIGINS=https://<project>.vercel.app
```

Add a custom domain here too if you configure one later. Restart the backend
after changing it.

**Preview deployments** get a new URL per deployment
(`https://<project>-<hash>-<team>.vercel.app`). The backend allows exact
origins only, so previews can't call the production backend unless their
origin is added. Options: test previews against a staging backend that lists
them, or accept that previews show "Assistant offline".

## 5. Verify the deployment

Open the production URL and check:

- [ ] The indicator shows **Assistant online**. If it shows _offline_, the
      cause is usually CORS (step 4) or a wrong `NEXT_PUBLIC_API_BASE_URL`;
      the browser console names the problem.
- [ ] A suggested question returns an answer with a **status label** and
      expandable **sources**.
- [ ] The browser console shows no errors, including no
      `Content-Security-Policy` violations.
- [ ] Security headers are present (command below).
- [ ] `https://<project>.vercel.app/does-not-exist` shows the "Page not
      found" page.
- [ ] On a phone: the layout fits the screen and the input stays at the
      bottom.
- [ ] Admin (if enabled): `/admin` redirects to `/admin/login`; signing in
      shows the Documents page with your documents; signing out returns to
      the login page. If admin is disabled, `/admin` returns 404.

Check the security headers:

```bash
curl -sI https://<project>.vercel.app | grep -iE "content-security|x-frame|x-content|referrer|permissions"
```

## 6. Operations

| Task                   | How                                                                                                   |
| ---------------------- | ----------------------------------------------------------------------------------------------------- |
| Deploy a change        | Push to `main`: Vercel builds and deploys automatically                                               |
| Roll back              | Vercel → Deployments → choose a previous deployment → **Promote to Production** (instant; no rebuild) |
| Change the backend URL | Update the variable, update backend CORS, then **redeploy**                                           |
| HTTPS / HSTS           | Provided by Vercel on `*.vercel.app` and custom domains                                               |
| Logs                   | Vercel only serves static files here; application logs are on the backend (Render)                    |

## Troubleshooting

| Symptom                                                                         | Cause and fix                                                                                   |
| ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| "Backend URL not configured"                                                    | `NEXT_PUBLIC_API_BASE_URL` missing or invalid at build time; set it and redeploy                |
| "Assistant offline" + console "blocked by CORS policy"                          | Frontend origin not in the backend's `CORS_ALLOWED_ORIGINS` (exact match, including `https://`) |
| Console "violates the following Content Security Policy directive: connect-src" | The site was built with a different backend URL; redeploy after fixing the variable             |
| "The assistant isn't available right now"                                       | Backend returns 503: `PUBLIC_CANDIDATE_ID` not set, or AI keys missing                          |
| Frequent "handling a lot of questions"                                          | Groq free-tier capacity; the backend's global limit protects the daily quota                    |
| First question slow after a quiet period                                        | Render free instances sleep when idle and take ~30–60 s to wake                                 |
