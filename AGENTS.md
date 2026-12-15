# Ledgr Project Rules

Read `handover.md` before every task.

- **No magic numbers or hard-coded route/code literals**: Centralize constants in `@ledgr/shared` (`src/constants/*`) and package-level `constants.ts` files.
- **Money representation**: Store and compute all monetary amounts as integer paise (`bigint` in Postgres, safe integer `number` in TypeScript). Parse string input via `parseRupeesToPaise`; format via `Intl.NumberFormat('en-IN')`. Never use floats for money and never store mutable running balances.
- **Immutability & audit**: Ledger transactions are never hard-deleted. Use void (`status = 'void'`, `void_reason`, `voided_by`, `voided_at`).
- **Database & RLS**: Schema changes live in `supabase/migrations/*.sql`. Enable RLS on every public table; no `using (true)` policies; views use `security_invoker = true`; multi-step writes use atomic RPCs. Forward-only `pnpm db:push` and `pnpm db:types` against the linked **dev** Supabase project are allowed; never run destructive commands (`db reset`, `db push --include-all`, dropping/truncating tables) or push directly to production.
- **Security & keys**: Never print secrets or commit `.env` / `.env.*` files (`.env.example` only). Never expose `SUPABASE_SERVICE_ROLE_KEY` in `apps/web`. Keep `apps/api` using the user-scoped Supabase client by default; restrict service-role access to `apps/api/src/lib/admin.ts`. Local `.env` / `.env.local` files may be read/updated by tooling only for local dev/testing when needed, without ever logging or exposing values.
- **API architecture**: Express 5 + TypeScript with `routes -> controller -> service -> schema`. Validate all inputs with Zod.
- **Frontend**: Use `react-i18next` for all user-visible strings; never hard-code UI copy. Maintain accessible focus states, labels, and non-color-only indicators.
