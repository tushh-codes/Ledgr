# Ledgr

Digital cash book, daily ledger, and khata management built as a TypeScript monorepo (`apps/web`, `apps/api`, `packages/shared`).

## Architecture

- **`apps/web`**: Vite + React 19 + TypeScript + Tailwind CSS v4 + shadcn/ui patterns, React Router, TanStack Query, React Hook Form + Zod, `react-i18next`.
- **`apps/api`**: Node + Express 5 + TypeScript (`routes -> controller -> service -> schema`), Zod validation, `pino` structured logging, Helmet, CORS allow-list, rate limiting, user-scoped Supabase client by default.
- **`packages/shared` (`@ledgr/shared`)**: Centralized domain constants, API route constants, error codes, HTTP status constants, money/date invariants, and shared Zod schemas.

## Prerequisites

- Node.js 22 LTS (or newer; tested on v24.18.0)
- `pnpm` 12+ (`npm install -g pnpm`)
- Supabase CLI (when linking database in Phase 1.4+)

## Setup (Windows PowerShell)

1. Install dependencies and build `@ledgr/shared`:

```powershell
pnpm install
pnpm --filter @ledgr/shared build
```

2. Create local environment files from the templates (never commit real secrets):
   - Copy `apps/web/.env.example` to `apps/web/.env.local` and fill `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
   - Copy `apps/api/.env.example` to `apps/api/.env` and fill `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.

3. Start development servers:

```powershell
pnpm dev
```

## Scripts

| Command                          | Description                                                       |
| -------------------------------- | ----------------------------------------------------------------- |
| `pnpm dev`                       | Run `shared` watch, `web`, and `api` in parallel                  |
| `pnpm dev:web`                   | Run Vite dev server only                                          |
| `pnpm dev:api`                   | Run Express API dev server only                                   |
| `pnpm build`                     | Build all packages in topological order                           |
| `pnpm lint`                      | Run ESLint across the monorepo                                    |
| `pnpm typecheck`                 | Run TypeScript type checks across all packages                    |
| `pnpm test`                      | Run Vitest suites across all packages                             |
| `pnpm format`                    | Format codebase with Prettier                                     |
| `pnpm format:check`              | Check formatting with Prettier                                    |
| `pnpm db:start` / `pnpm db:stop` | Start or stop local Docker Supabase stack                         |
| `pnpm db:status`                 | Inspect local Supabase connection status                          |
| `pnpm db:migrate:new <name>`     | Create a new timestamped SQL migration                            |
| `pnpm db:push`                   | Push pending migrations to linked dev Supabase project            |
| `pnpm db:types`                  | Regenerate UTF-8 types in `packages/shared/src/database.types.ts` |
| `pnpm db:test`                   | Run database/RLS tests locally                                    |

## Supabase Workflow & Dev/Prod Separation

- See [supabase/README.md](file:///d:/Ledgr/supabase/README.md) for full details.
- Schema changes must live only in `supabase/migrations/*.sql`; never edit an already-pushed migration.
- The currently linked Supabase project (`xfuljaytreaoqesoupmn`) is treated as **dev**. A separate **production** Supabase project will be introduced in Phase 9 and updated only via CI/manual approval.
  | `pnpm db:start` / `pnpm db:stop` | Start or stop local Docker Supabase stack |
  | `pnpm db:status` | Inspect local Supabase connection status |
  | `pnpm db:migrate:new <name>` | Create a new timestamped SQL migration |
  | `pnpm db:push` | Push pending migrations to linked dev Supabase project |
  | `pnpm db:types` | Regenerate UTF-8 types in `packages/shared/src/database.types.ts` |
  | `pnpm db:test` | Run database/RLS tests locally |

## Supabase Workflow & Dev/Prod Separation

- See [supabase/README.md](file:///d:/Ledgr/supabase/README.md) for full details.
- Schema changes must live only in `supabase/migrations/*.sql`; never edit an already-pushed migration.
- The currently linked Supabase project (`xfuljaytreaoqesoupmn`) is treated as **dev**. A separate **production** Supabase project will be introduced in Phase 9 and updated only via CI/manual approval.
