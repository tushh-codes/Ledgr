# Ledgr Progress Log

## 2026-12-15 — Phase 1: Monorepo, Shared, Web & API Foundation

### Completed

- Monorepo root configured (`package.json`, `tsconfig.base.json`, ESLint flat config, Prettier, `.editorconfig`, `.gitignore`, `.gitattributes`, GitHub Actions CI).
- `@ledgr/shared` created with centralized constants (domain invariants, RBAC capability matrix, HTTP statuses, API error codes, API & web route maps, pagination/rate-limit/body-limit constants) and shared Zod schemas.
- `apps/api` scaffolded with Express 5 + TypeScript (`routes -> controller -> service`), Zod env validation, user-scoped Supabase client, isolated `admin.ts`, JWT auth middleware, workspace role middleware, request validation middleware, central error handler, `/health`, `/api/me`, and Supertest integration tests.
- `apps/web` foundation configured with Tailwind CSS v4, CSS design tokens (light & dark mode, tabular numbers), `react-i18next` (`en` + `hi` stub), Zod env validation, integer-paise money utilities (`parseRupeesToPaise`, `formatPaise`), `Asia/Kolkata` date helpers, responsive app shell (desktop sidebar + mobile bottom nav + command/quick-add triggers), shared reusable components (`MoneyText`, `AmountInput`, `EmptyState`, `ConfirmDialog`, `PageHeader`), and unit tests.

### Architectural Decisions

- **Tailwind CSS v4 + shadcn/ui primitives** chosen over AntD/MUI for mobile-first speed, zero runtime CSS overhead, and full control over financial tabular typography.
- **No magic numbers or scattered URL strings**: all limits, timeouts, pagination bounds, HTTP statuses, error codes, and route paths live in `@ledgr/shared` constants.
- **Strict integer paise** enforced from input parsing (`parseRupeesToPaise`) through Zod schemas (`PaiseAmountSchema`).

### Open Items / Human Tasks Next

1. Connect Supabase CLI (`pnpm add -D -w supabase`, `pnpm supabase login`, `pnpm supabase init`, `pnpm supabase link --project-ref <ref>`).
2. Create `apps/web/.env.local` and `apps/api/.env` with project credentials from Supabase Dashboard.
3. Review Open Questions in `handover.md` Section 13 before Phase 2 (Schema & RLS) and Phase 8 (Khata & Import).
4. Commit and push Phase 1 to `origin/main`.
