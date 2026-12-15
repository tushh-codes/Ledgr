# Ledgr Progress Log

## 2026-12-15 — Phase 1: Monorepo, Shared, Web, API & Supabase Wiring

### Completed

- Monorepo root configured (`package.json`, `tsconfig.base.json`, ESLint flat config, Prettier, `.editorconfig`, `.gitignore`, `.gitattributes`, GitHub Actions CI).
- `@ledgr/shared` created with centralized constants (domain invariants, RBAC capability matrix, HTTP statuses, API error codes, API & web route maps, pagination/rate-limit/body-limit constants) and shared Zod schemas.
- `apps/api` scaffolded with Express 5 + TypeScript (`routes -> controller -> service`), Zod env validation, user-scoped Supabase client, isolated `admin.ts`, JWT auth middleware, workspace role middleware, request validation middleware, central error handler, `/health`, `/api/me`, and Supertest integration tests.
- `apps/web` foundation configured with Tailwind CSS v4, CSS design tokens (light & dark mode, tabular numbers), `react-i18next` (`en` default), Zod env validation, integer-paise money utilities (`parseRupeesToPaise`, `formatPaise`), `Asia/Kolkata` date helpers, responsive app shell (desktop sidebar + mobile bottom nav + quick-add preview), shared reusable components (`MoneyText`, `AmountInput`, `EmptyState`, `ConfirmDialog`, `PageHeader`), and unit tests.
- Phase 1 committed and pushed to `origin/main` (`2b3fc77`).
- Supabase CLI authenticated and linked to `Ledgr` (`xfuljaytreaoqesoupmn`, `eu-west-1`, Postgres 17); `supabase/config.jsonc` configured (`http://localhost:5173`, min password length 10), `supabase/seed.sql`, `supabase/README.md`, `scripts/generate-db-types.mjs`, and `db:*` root scripts added.
- Open Questions in `handover.md` Section 13 answered by owner (single owner per workspace, full staff read visibility, English UI for launch, Render hosting, no GST for v1).
- Phase 2 (`init_core` + `pgTAP` tests):
  - Created and pushed `supabase/migrations/20261215144123_init_core.sql` to the linked **dev** Supabase project (`xfuljaytreaoqesoupmn`). Includes enums, 8 core tables, `SECURITY DEFINER` helpers, triggers (updated_at, signup profile, no hard-delete transactions, immutable audit_log, opening balance lock, closed-day & `Asia/Kolkata` staff backdate enforcement), atomic RPCs (`create_workspace`, `create_transfer`, `void_transaction`, `close_day`, `reopen_day`), and `security_invoker` views (`account_balances`, `daily_summary`, `monthly_category_totals`).
  - Regenerated UTF-8 `packages/shared/src/database.types.ts` via `pnpm db:types` (`34.75 KB` `.d.ts` bundle verified).
  - Created 38-assertion `pgTAP` database test suite in `supabase/tests/00001_init_core_rls_and_rpcs.test.sql` (local execution requires Docker Desktop; live dev integration verification available via Supabase client tests).
- Phase 2.3 (`grant_role_privileges`) + Env Wiring:
  - Added and pushed `supabase/migrations/20261215151450_grant_role_privileges.sql` granting least-privilege table/view/sequence access to `authenticated` and `service_role` while revoking `anon` table access.
  - Verified live dev Supabase connectivity (`service_role` 200 OK, `anon` 401 blocked) and configured `apps/web/.env.local` + `apps/api/.env` cleanly without committing secrets.
- Phase 3.1 (Auth flows):
  - Added shared Zod auth schemas (`LoginSchema`, `SignupSchema`, `ForgotPasswordSchema`, `ResetPasswordSchema`) in `@ledgr/shared`.
  - Implemented `AuthProvider`, `useAuth`, `ProtectedRoute`, `PublicOnlyRoute`, `mapAuthErrorKey`, `LoginPage`, `SignupPage` (with email confirmation state), `ForgotPasswordPage`, `ResetPasswordPage`, sign-out actions in `AppLayout`, and unit/component tests (`f4fcf15`).
- Phase 3.2 (Workspace onboarding, switching & permissions):
  - Typed Supabase clients in `apps/web` and `apps/api` with `Database` from `@ledgr/shared`; added `CreateWorkspaceSchema`, `UpdateWorkspaceSettingsSchema`, and `DEFAULT_ACCOUNT_TEMPLATES`.
  - Implemented `fetchMe()` calling Express `GET /api/me`, `WorkspaceProvider`, `useWorkspace`, `usePermissions` (Section 5.8 matrix), `OnboardingWizard` (`create_workspace` RPC), `WorkspaceSwitcher`, `SettingsPage` skeleton (business name + `staff_backdate_days`), and unit tests (`9566f1e`).
- Phase 4 (Core Ledger — Accounts, Categories, Transactions):
  - Added `20261215170000_dashboard_and_ledger_rpcs.sql` (`account_balances` `txn_count`, `reorder_accounts` RPC, and RLS-safe dashboard SQL RPCs) and pushed to dev Supabase.
  - Built `AccountsPage` (live balances, total balance card, create/edit/archive/reorder, locked opening balance once transactions exist) + `CategoriesPanel` (Income/Expense tabs, create/rename/archive).
  - Built `QuickAddDialog` (global `+ Add entry` & `N` shortcut, `AmountInput`, direction toggle, last-used account default, filtered categories, staff backdate validation, Save & Add Another, Undo toast via `void_transaction`), `TransferDialog` (`create_transfer` RPC), `EditTransactionDialog`, `VoidTransactionDialog`, and keyset-paginated date-grouped `TransactionsPage` with URL-synced filters and summary bar.
- Phase 5 (Daily Book, Day-Close & API Exports):
  - Built `DailyBookPage` (prev/next date picker, per-account opening/in/out/expected closing, live physical cash count difference indicator, `close_day` & `reopen_day` RPCs, staff lock banner, and "Days needing attention" list).
  - Implemented `apps/api/src/modules/exports/` (`GET /api/workspaces/:wid/exports/transactions` and `GET /api/workspaces/:wid/reports/day-book`) with `exceljs` (multi-sheet Indian number format + running balance) and `pdfmake` (A4 report with `₹` font support), role-gated to `owner/admin/viewer`, tested via Supertest.
- Phase 6 (Dashboard):
  - Built `OverviewPage` (`/app`) with top KPI cards, clickable account balance chips, date range presets, lazy-loaded accessible `Recharts` visualizations (Daily In vs Out, Balance Trend, Expense by Category donut + list, Income by Account Mode), Recent Entries, and Days Needing Attention widgets.
- Phase 7 (RBAC Team Management, Invites & Audit Log):
  - Added `20261215180000_team_parties_imports.sql` migration with `workspace_invites`, hashed SHA-256 invite tokens, `SECURITY DEFINER` RPCs (`list_workspace_members`, `accept_workspace_invite`, `change_member_role`, `remove_workspace_member`), and least-privilege `GRANT`s.
  - Built Express `invites` module (`POST /api/workspaces/:wid/invites`, isolated `getAdminClient()`), unit/Supertest tests (`invites.test.ts`), `MembersPage` (`/app/members`), `AcceptInvitePage` (`/accept-invite`), and role-filtered sidebar/mobile navigation.
  - Built `AuditLogPage` (`/app/audit`, `owner`/`admin`) with entity & action filters, pagination (`AUDIT_PAGE_SIZE = 50`), and collapsible JSON before/after diffs.
- Phase 8 (Parties / Khata Ledger & Generic Excel Importer):
  - Added `parties`, `party_entries`, `party_balances` (`security_invoker = true`), `import_batches`, `transactions.party_id`, `transactions.import_batch_id`, and atomic RPCs (`record_credit_given`, `record_party_settlement`, `void_party_entry`, `commit_excel_import`, `undo_import_batch`).
  - Built `PartiesPage` (`/app/parties`) and `PartyDetailPage` (`/app/parties/:partyId`) with Udhar Given / Payment Received dialogs, optional linked cash/bank entries, WhatsApp text summary copy, and `GET /api/workspaces/:wid/reports/party-statement/:partyId` PDF export.
  - Wired optional Party selector into `QuickAddDialog` & `EditTransactionDialog` and Party filter + badge into `TransactionsPage`.
  - Built Express `imports` module (`POST .../imports/preview` using `multer` + `exceljs` validating wrong year, out-of-order date, possible duplicates, total rows, invalid amounts, and closing mismatches; `POST .../imports/commit`), `imports.test.ts`, and `ImportPage` (`/app/import`).
- Phase 9 (Hardening & Render Deployment Prep):
  - Upgraded `/health` endpoint with Supabase connectivity status (`db: 'ok' | 'unconfigured' | 'error'`).
  - Added `apps/api/Dockerfile`, `render.yaml` (`singapore` region), `.github/workflows/deploy-migrations.yml` (manual approval gate), and `docs/DEPLOYMENT.md`.
- Phase 10 (PWA & Mobile Plan):
  - Added `apps/web/public/manifest.webmanifest`, `apps/web/public/sw.js`, production service worker registration in `main.tsx`, and `docs/MOBILE_PLAN.md`.
  - Built idempotent client-UUID offline Quick-Add queue (`apps/web/src/lib/offline-queue.ts` + `offline-queue.test.ts`) with offline status banner and automatic reconnect sync in `AppLayout`.

### Architectural Decisions

- **Tailwind CSS v4 + shadcn/ui primitives** chosen over AntD/MUI for mobile-first speed, zero runtime CSS overhead, and full control over financial tabular typography.
- **No magic numbers or scattered URL strings**: all limits, timeouts, pagination bounds, HTTP statuses, error codes, and route paths live in `@ledgr/shared` constants.
- **Strict integer paise** enforced from input parsing (`parseRupeesToPaise`) through Zod schemas (`PaiseAmountSchema`).

### Next Steps

1. Deploy `ledgr-api` and `ledgr-web` on Render using `render.yaml` + Supabase environment secrets (`docs/DEPLOYMENT.md`).
2. Perform end-to-end smoke verification of team invites, party khata PDF statements, Excel import + undo, and offline sync in staging/dev.
