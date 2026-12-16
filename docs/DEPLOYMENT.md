# Ledgr Deployment & Operations Runbook (Render + Supabase)

> For a click-by-click Render Dashboard walkthrough (starting from creating the Web Service & Static Site), see [`RENDER_DEPLOYMENT_GUIDE.md`](./RENDER_DEPLOYMENT_GUIDE.md).

This document covers the production architecture, environment configuration, Supabase setup, and rollback procedures on **Render** (`singapore` region, closest to India) backed by **Supabase** Postgres + Auth.

## 1. Architecture Overview

- **`ledgr-web` (Render Static Site):** Builds `@ledgr/shared` + `apps/web/dist` with SPA rewrite `/* -> /index.html` and PWA service worker (`sw.js`).
- **`ledgr-api` (Render Docker or Node Web Service):** Runs `apps/api/dist/server.js` (`apps/api/Dockerfile` with Node 22 Alpine, non-root `node` user, `/health` healthcheck).
- **Supabase (Managed Postgres + Auth):** Two separate projects recommended: `ledgr-dev` (testing/local dev) and `ledgr-prod` (live customer data).

## 2. Environment Variables (Never Commit Secrets)

### `ledgr-web` (Static Site Build Env)

- `VITE_SUPABASE_URL`: Public Supabase project URL.
- `VITE_SUPABASE_ANON_KEY`: Public publishable key (`sb_publishable_...`, or legacy anon key).
- `VITE_API_URL`: Production API base URL (e.g. `https://ledgr-api.onrender.com`).

> Never place `SUPABASE_SERVICE_ROLE_KEY` in `apps/web` or any `VITE_*` variable.

### `ledgr-api` (Render Web Service)

- `NODE_ENV=production`
- `PORT=4000`
- `SUPABASE_URL`: Production Supabase URL.
- `SUPABASE_ANON_KEY`: Public publishable key (`sb_publishable_...`, or legacy anon key).
- `SUPABASE_SERVICE_ROLE_KEY`: Production Supabase secret key (`sb_secret_...`, or legacy service-role key; used strictly by `apps/api/src/lib/admin.ts` for `/health` connectivity check — never commit to Git or place in `apps/web`).
- `CORS_ORIGINS`: Comma-separated allowed browser origins matching your Render web URL (e.g. `https://ledgr-web.onrender.com`).

## 3. Supabase Production Auth Settings

1. **Authentication -> URL Configuration:**
   - **Site URL:** `https://<your-web-domain>`
   - **Redirect URLs:** `https://<your-web-domain>/reset-password`
2. **Authentication -> Providers -> Email:**
   - Enable Email + Password login and password confirmation emails.
   - Set minimum password length to `10` (matches `MIN_PASSWORD_LENGTH` in `@ledgr/shared`).

## 4. Database Migrations & CI

- Schema changes are strictly forward-only SQL files in `supabase/migrations/*.sql`.
- Never run `db reset`, `db push --include-all`, or table drops in production.
- **Automated Deployment:** Use the manual GitHub Action workflow [`.github/workflows/deploy-migrations.yml`](../.github/workflows/deploy-migrations.yml) protected by a GitHub `production` Environment approval gate (`SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF`, `SUPABASE_DB_PASSWORD` stored in GitHub Environment Secrets).

## 5. Pre-Release Verification Checklist

Run locally before tagging any release:

```powershell
pnpm lint
pnpm format:check
pnpm build
pnpm typecheck
pnpm test
```

Check bundle safety (must return zero matches):

```powershell
Select-String -Path apps/web/dist/assets/*.js -Pattern "SERVICE_ROLE" -SimpleMatch
```

Verify API `/health` returns `{"status":"ok","service":"ledgr-api","db":"ok"}`.

## 6. Backup, Restore & Rollback

- **Supabase Automated Backups / PITR:** Enable daily backups (or Point-in-Time Recovery on Pro) in Supabase Dashboard -> Settings -> Database -> Backups.
- **Monthly Restore Drill:** Restore the latest snapshot into `ledgr-dev` or a scratch project and run `/health` + a read-only balance verification check against `account_balances`.
- **App Rollback:**
  - **Web / API:** Re-deploy the previous successful commit/build from Render Dashboard -> Events -> Rollback.
  - **Database:** Forward-only rollback migration (e.g. add compatibility view/column or revert an RPC body in a new timestamped migration; never delete applied migration files).
