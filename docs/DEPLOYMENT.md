# Ledgr Deployment & Operations Runbook (Render + Supabase)

This document covers deploying Ledgr to production on **Render** (`singapore` region, closest to India) backed by **Supabase** Postgres + Auth.

## 1. Architecture Overview

- **`ledgr-web` (Render Static Site):** Builds `@ledgr/shared` + `apps/web/dist` with SPA rewrite `/* -> /index.html` and PWA service worker (`sw.js`).
- **`ledgr-api` (Render Docker Web Service):** Built from `apps/api/Dockerfile` (Node 22 Alpine, non-root `node` user, `/health` healthcheck).
- **Supabase (Managed Postgres + Auth):** Two separate projects recommended: `ledgr-dev` (testing/local dev) and `ledgr-prod` (live customer data).

## 2. Environment Variables (Never Commit Secrets)

### `ledgr-web` (Static Site Build Env)

- `VITE_SUPABASE_URL`: Public Supabase project URL.
- `VITE_SUPABASE_ANON_KEY`: Public anon/publishable key.
- `VITE_API_URL`: Production API base URL (e.g. `https://ledgr-api.onrender.com`).

> Never place `SUPABASE_SERVICE_ROLE_KEY` in `apps/web` or any `VITE_*` variable.

### `ledgr-api` (Render Web Service)

- `NODE_ENV=production`
- `PORT=4000`
- `SUPABASE_URL`: Production Supabase URL.
- `SUPABASE_ANON_KEY`: Production anon key.
- `SUPABASE_SERVICE_ROLE_KEY`: Production service-role key (used strictly by `apps/api/src/lib/admin.ts` for team invite creation/acceptance & auth email resolution).
- `WEB_APP_URL`: Production frontend origin (e.g. `https://app.yourdomain.com`) for generating invite links.
- `CORS_ORIGIN`: Comma-separated allowed browser origins matching `WEB_APP_URL`.
- `RESEND_API_KEY` & `EMAIL_FROM` _(optional)_: When omitted, invite creation still succeeds and returns a copyable `/accept-invite?token=...` link in the owner UI.

## 3. Supabase Production Auth Settings

1. **Authentication -> URL Configuration:**
   - Site URL: your `WEB_APP_URL` (`https://...`).
   - Additional Redirect URLs: `https://<your-web-domain>/reset-password`, `https://<your-web-domain>/accept-invite`.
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

Verify API `/health` returns `{"status":"ok","db":"ok"}`.

## 6. Backup, Restore & Rollback

- **Supabase Automated Backups / PITR:** Enable daily backups (or Point-in-Time Recovery on Pro) in Supabase Dashboard -> Settings -> Database -> Backups.
- **Monthly Restore Drill:** Restore the latest snapshot into `ledgr-dev` or a scratch project and run `/health` + a read-only balance verification check against `account_balances`.
- **App Rollback:**
  - **Web / API:** Re-deploy the previous successful commit/build from Render Dashboard -> Events -> Rollback.
  - **Database:** Forward-only rollback migration (e.g. add compatibility view/column or revert an RPC body in a new timestamped migration; never delete applied migration files).
