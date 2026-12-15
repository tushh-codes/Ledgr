# Ledgr Supabase Database Workflow

This directory contains Supabase configuration, SQL migrations, database tests, and local seed fixtures.

## Rules

1. **Schema changes live in migrations only** (`supabase/migrations/*.sql`). Never modify schema directly in the Supabase Dashboard.
2. **Never edit an already-pushed migration.** Create a new migration instead.
3. **Never commit secrets** (`.temp/`, `.env`, or real user/business data).

## Workflow

```powershell
# 1. Create a new migration
pnpm db:migrate:new <migration_name>

# 2. Write and review SQL in supabase/migrations/<timestamp>_<migration_name>.sql

# 3. Test locally against Docker-backed local Supabase (if running locally)
pnpm db:start
pnpm db:test

# 4. Push reviewed migration to linked dev Supabase project (human step)
pnpm db:push

# 5. Regenerate TypeScript database types (UTF-8 safe on Windows PowerShell)
pnpm db:types
```

## Dev vs Production Separation

- The linked project (`xfuljaytreaoqesoupmn`) is treated as **dev** during active development.
- A separate **production** Supabase project will receive migrations only via CI/manual approval in Phase 9.
