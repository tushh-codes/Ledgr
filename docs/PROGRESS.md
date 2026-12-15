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

### Architectural Decisions

- **Tailwind CSS v4 + shadcn/ui primitives** chosen over AntD/MUI for mobile-first speed, zero runtime CSS overhead, and full control over financial tabular typography.
- **No magic numbers or scattered URL strings**: all limits, timeouts, pagination bounds, HTTP statuses, error codes, and route paths live in `@ledgr/shared` constants.
- **Strict integer paise** enforced from input parsing (`parseRupeesToPaise`) through Zod schemas (`PaiseAmountSchema`).

### Open Items / Human Tasks Next

1. Commit & push Phase 2 (`init_core` migration, `pgTAP` suite, updated `database.types.ts`, and updated `AGENTS.md`/`handover.md`).
2. Proceed to **Phase 3 (Auth flows + Workspace onboarding & switching)** and verify live RLS/RPC behavior against the linked dev Supabase project.
