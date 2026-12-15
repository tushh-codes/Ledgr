# Ledgr: Project Handover for Antigravity (Gemini)

> Last updated: 15 Dec 2026 · Owner: Tushar · Repo root: `D:\Ledgr` (Windows, PowerShell)
>
> Save this file in the repo root as `HANDOVER.md`. Start every Antigravity session with:
> **"Read HANDOVER.md fully before doing anything. Follow Section 4 (Working Agreement) strictly."**

---

## 0. How to use this document

1. Work **one prompt at a time** from Section 9. Never paste several phases at once.
2. For every prompt, use **plan-first mode**: the agent writes a plan, you approve it, then it codes.
3. After each prompt, run the quality gates (Section 10), review the diff, then commit.
4. Anything marked **HUMAN TASK** must be done by Tushar in a browser or terminal. The agent cannot do it.
5. The agent keeps `docs/PROGRESS.md` up to date (Section 14), so a new session can resume from it.
6. If the agent's output conflicts with this document, **this document wins**. Tell the agent to re-read it.

If your Antigravity version has workspace Rules, paste **Section 4** into it. Otherwise this file plus the session-start sentence above does the job.

---

## 1. Product summary

**Ledgr** is a digital cash book and record-keeping web app for small businesses and individuals in India. It replaces Excel sheets that track daily money in, money out, balances and credit (udhar).

**Core idea:** an append-only ledger, so balances are always calculated and never typed.

**Primary users:**
- **Owner:** records entries, closes the day, views dashboards, exports reports.
- **Staff:** adds entries only.
- **Viewer/Accountant:** read and export only.

**Must-have features (v1):**
1. Auth (email/password, password reset) and workspaces (one business = one workspace).
2. Accounts: Cash, UPI, Bank (plus custom).
3. Transactions: credit (money in) or debit (money out), category, note, optional party, date, with a fast quick-add flow.
4. Transfers between accounts (e.g. bank → cash).
5. Always-correct balances per account and in total.
6. Daily book with **day-close**: enter the physical cash count, see expected vs actual, and flag the difference.
7. Export to PDF and Excel (date range, filters).
8. Dashboard with charts.
9. RBAC (owner/admin/staff/viewer), member invites, audit log.
10. Party ledger (khata): credit given (udhar) and settlements (udhari vapas).
11. Excel import of old data (column mapping, preview, validation).

**Later:** PWA/offline, mobile app (React Native/Expo), recurring entries, budgets/alerts, receipt attachments, WhatsApp sharing.

**Quality bar:** modern, calm, fast UI. A new user should be able to add an entry in under 5 seconds with no tutorial.

### What the owner's current Excel books show (ground truth for the domain)

`cash.xlsx` is a **daily sheet** with columns: date, BALENS (opening balance), MD, UPI, BANK, total, RD, upi am, upi sa, kharch (expense), balens (closing), plus a free-text side note.
Observed rule: `closing = opening + MD + UPI + BANK − RD − upi am − upi sa − kharch`. Next day's opening = previous closing.

`KHATA_BOOK.xlsx` is a **monthly sheet** (one block per month, one row per day) with columns: MD, UPI, UDHAR, RD, UPI, KHRCHA, UDHARI, UDHARI VAPAS, plus a totals row.

**Data-quality problems found in the sheets** (the app and importer must catch these):
- Two rows have the wrong year (2025 instead of 2026).
- One row repeats the previous day's payout/UPI/expense figures exactly (likely copy-paste).
- Two days where the stored closing balance ≠ computed (off by ₹2,100 and ₹1,070).
- A totals row misplaced in one monthly block.

> The meanings of MD, RD, UDHAR and BANK are **assumed** (MD = money in, RD = money out). See Open Questions (Section 13). Do not hard-code them. Use configurable mappings.

---

## 2. Current state

**Done by the owner:**
- GitHub repository created.
- Supabase project created (treated as **dev**).
- Node installed; `pnpm` installed globally via `npm install -g pnpm`.
- Workspace root initialized at `D:\Ledgr` (`pnpm init`, `pnpm-workspace.yaml`).
- Vite + React + TypeScript app created in `apps/web`.

**Not done yet (verify in Prompt 0):**
- Tailwind / shadcn/ui, routing, TanStack Query.
- `apps/api` (Express), `packages/shared`.
- Supabase CLI init/link, migrations, env files.
- CI, lint/format config, tests.

**Environment notes:**
- OS: Windows with PowerShell. Use PowerShell syntax. Do not chain with `&&`. Use `;` or separate lines.
- Do not create config/env files with `>` redirection in Windows PowerShell 5.1. It writes UTF-16. Create files through the editor.
- Add a `.gitattributes` with `* text=auto eol=lf` to avoid CRLF noise.

---

## 3. Stack and decisions (final unless the owner changes them)

| Area | Decision |
|---|---|
| Monorepo | pnpm workspaces: `apps/web`, `apps/api`, `packages/shared`, `supabase/` |
| Language | TypeScript everywhere, `strict: true` |
| Web | Vite + React 18/19, React Router, TanStack Query, React Hook Form + Zod |
| UI | Tailwind CSS + shadcn/ui (Radix), Lucide icons, Recharts for charts, TanStack Table for tables |
| i18n | `react-i18next`, English + Hindi (start with English strings, but keep every string in a translation file) |
| API | **Node + Express 5 + TypeScript** (NOT NestJS). Used for exports, reports, imports, invites and jobs |
| DB / Auth | Supabase (Postgres, Auth, RLS). Migrations live in git under `supabase/migrations` |
| Validation | Zod schemas shared via `@ledgr/shared` |
| Money | Integer **paise** (`bigint` in DB, `number` safe-integer in JS). Never floats |
| Exports | `exceljs` for Excel, `pdfmake` for PDF |
| Logging | `pino` + `pino-http` |
| Testing | Vitest (unit), Supertest (API), SQL tests for RLS (`supabase test db`/pgTAP or equivalent), Playwright later for e2e |
| Hosting | Decide in Phase 8 (web on Vercel/Netlify/Cloudflare Pages; api on Render/Railway/Fly/AWS ECS) |
| CI | GitHub Actions: lint, typecheck, test, build |

**Why Postgres and not MongoDB:** the data is relational, money needs exact types and ACID transactions, reports are SQL aggregates, and RLS gives built-in multi-tenant security. Do not propose switching.

---

## 4. Working Agreement (paste into Antigravity Rules)

```text
PROJECT: Ledgr (digital cash book). Read HANDOVER.md before every task.

PROCESS
- Plan first. Show a numbered plan and the list of files you will create or change. Wait for approval.
- Small, reviewable diffs. One feature per task. Do not refactor unrelated code.
- Before finishing: run lint, typecheck, test and build. Fix failures. Report results.
- End every task with: what changed, assumptions made, anything left undone, and how I can verify it.
- Ask when something is ambiguous. Do not guess business rules. Check HANDOVER.md Section 13 (Open Questions).
- Do not install dependencies that were not requested without explaining why and getting approval.
- Check the installed version's official docs (shadcn, Tailwind, Express 5, supabase-js) instead of guessing APIs.

SAFETY (NEVER do these)
- Never print, log, or commit .env files or any secret key (.env.example templates only). Local .env / .env.local may be configured for dev testing without exposing secret values.
- Never run destructive commands against the linked Supabase project: db reset, db push --include-all,
  dropping tables, truncating, or editing data. Never use force push or rewrite git history.
- Forward-only `pnpm db:push` and `pnpm db:types` against the linked DEV Supabase project are allowed after writing migrations.
- Never edit the database through the dashboard or ad-hoc SQL. Schema changes only through migration files.
- Never put the Supabase service-role key in apps/web or in any file that is bundled to the browser.

MONEY
- Money is integer paise (bigint in Postgres). Never use float for money. Never compute with 0.1-style decimals.
- Parse user input from strings (no parseFloat * 100). Format with Intl.NumberFormat("en-IN").
- Balances are CALCULATED from transactions. Never store or accept a typed "current balance".
- Transactions are never hard-deleted. Use void (status, reason, who, when). Edits are audited.

DATABASE
- RLS enabled on EVERY table in the public schema. No policy may use `using (true)`.
- SECURITY DEFINER functions must set `search_path = ''`, schema-qualify every object, and check membership/role.
- Views must use `security_invoker = true` so RLS applies.
- Multi-step operations (create workspace, transfer, close day, void) are Postgres functions (RPC), executed atomically.
- Every table has: id uuid PK, workspace_id (where applicable), created_at, and audit columns where relevant.

CODE
- TypeScript strict. No `any` without a comment explaining why. No non-null assertion without a reason.
- Validate every external input with Zod (API bodies/queries, env vars, imported files).
- Shared types and Zod schemas live in packages/shared. Do not duplicate them.
- API: routes -> controllers -> services -> (supabase client). Central error handler. No try/catch in routes (Express 5 handles async errors).
- API uses the USER-SCOPED Supabase client (user JWT) by default so RLS applies. The service-role client is allowed only in apps/api/src/lib/admin.ts for admin tasks.
- All user-visible strings go through i18n. No hard-coded UI text.
- Accessibility: labels, focus states, keyboard navigation, sufficient contrast, no color-only meaning.

WINDOWS / POWERSHELL
- Provide PowerShell commands. No `&&`. Do not create files with `>` redirection.
```

---

## 5. Domain rules

### 5.1 Terminology
- **Credit** = money **in**. **Debit** = money **out** (from the business's point of view).
- In the database use `direction` = `'in' | 'out'`. In the UI show **"Money In (Credit)"** and **"Money Out (Debit)"**, with an arrow icon as well as color (green/red) so it isn't color-only.

### 5.2 Balances
- `account balance = opening_balance + Σ(in) − Σ(out)` over **active** (non-void) transactions of that account.
- Total balance = sum across active accounts.
- **Daily book for account A on date D:**
  - `opening(D)` = opening_balance + net of all active txns with `txn_date < D`.
  - `expected_closing(D)` = `opening(D) + in(D) − out(D)`.
  - Next day's opening always equals this day's expected closing (never typed).

### 5.3 Transfers
- A transfer creates **two** transactions sharing a `transfer_group_id`: an `out` on the source account and an `in` on the destination. It is created atomically by an RPC.
- Transfers are **excluded** from income/expense totals and category charts, but included in account balances.

### 5.4 Voids and edits
- No hard delete. A void sets `status='void'`, `voided_at`, `voided_by`, `void_reason` (required). Voiding one leg of a transfer voids both.
- Edits are allowed for owner/admin and are written to `audit_log` (before/after).

### 5.5 Day-close
- Per (workspace, account, date): record `expected_closing_paise`, `counted_paise`, `difference_paise` (= counted − expected), optional note.
- Once a day is closed, staff cannot insert/edit/void entries dated that day. Owner/admin can **reopen** the day (audited).
- Show the difference clearly (green if 0, amber/red otherwise) with a prompt to add an adjustment entry or a note.

### 5.6 Backdating
- Workspace setting `staff_backdate_days` (default 0): staff may only add entries dated within `[today − N, today]`. Owner/admin may add any date (not in a closed day).
- "Today" is evaluated in **Asia/Kolkata**. `txn_date` is a Postgres `date` (no time zone).

### 5.7 Parties and udhar (Phase 7, design confirmed with owner first)
- Udhar given increases what a party owes. A settlement (udhari vapas) reduces it **and** creates a money-in transaction on a chosen account.
- Whether udhar given also moves cash is an **open question** (Section 13). Do not assume.

### 5.8 Roles

| Capability | Owner | Admin | Staff | Viewer |
|---|:-:|:-:|:-:|:-:|
| View data / dashboard | ✔ | ✔ | ✔ (full workspace view per Q6) | ✔ |
| Add transactions | ✔ | ✔ | ✔ (backdate limit) | ✘ |
| Edit / void transactions | ✔ | ✔ | ✘ | ✘ |
| Close / reopen day | ✔ | ✔ (close/reopen) | close ✘ | ✘ |
| Manage accounts/categories/parties | ✔ | ✔ | ✘ | ✘ |
| Export | ✔ | ✔ | ✘ | ✔ |
| Manage members/roles/invites | ✔ | ✘ | ✘ | ✘ |
| View audit log | ✔ | ✔ | ✘ | ✘ |
| Workspace settings / delete workspace | ✔ | ✘ | ✘ | ✘ |

Enforce in **RLS and RPC functions** (source of truth). The UI only hides what the user can't do.

---

## 6. Data model (v1 outline)

All tables are in `public`, all have RLS, and all tenant tables carry `workspace_id`.

**Enums:** `member_role('owner','admin','staff','viewer')`, `account_kind('cash','upi','bank','other')`, `txn_direction('in','out')`, `txn_status('active','void')`, `category_kind('income','expense')`.

| Table | Key columns / notes |
|---|---|
| `profiles` | `id` (= auth.users.id), `full_name`, `preferred_language` (`en`/`hi`), `created_at`. Auto-created by a trigger on signup. |
| `workspaces` | `id`, `name`, `currency` default `'INR'`, `fy_start_month` default 4, `staff_backdate_days` default 0, `created_by`, `created_at` |
| `workspace_members` | PK (`workspace_id`, `user_id`), `role`, `created_at`. Exactly one owner per workspace (v1). |
| `workspace_invites` | `id`, `workspace_id`, `email`, `role`, `token_hash`, `expires_at`, `accepted_at`, `invited_by` (Phase 6) |
| `accounts` | `id`, `workspace_id`, `name`, `kind`, `opening_balance_paise bigint default 0`, `is_active`, `sort_order`, `created_at`. Unique (`workspace_id`, `name`). |
| `categories` | `id`, `workspace_id`, `name`, `kind`, `is_active`. Unique (`workspace_id`, `kind`, `name`). Seed defaults on workspace creation. |
| `parties` | `id`, `workspace_id`, `name`, `phone`, `kind`, `notes`, `is_active` (Phase 7) |
| `transactions` | `id`, `workspace_id`, `account_id`, `txn_date date`, `direction`, `amount_paise bigint check (amount_paise > 0)`, `category_id null`, `party_id null`, `note`, `transfer_group_id uuid null`, `status`, `voided_at`, `voided_by`, `void_reason`, `created_by`, `created_at`, `updated_at`. Index on (`workspace_id`, `txn_date`, `account_id`). |
| `daily_closings` | `id`, `workspace_id`, `account_id`, `closing_date`, `expected_paise`, `counted_paise`, `difference_paise` (generated), `note`, `closed_by`, `closed_at`, `reopened_at`, `reopened_by`. Unique (`workspace_id`, `account_id`, `closing_date`). |
| `party_entries` | `id`, `workspace_id`, `party_id`, `entry_date`, `kind('credit_given','payment_received', …)`, `amount_paise`, `linked_transaction_id null`, `note` (Phase 7) |
| `audit_log` | `id`, `workspace_id`, `actor_id`, `entity_type`, `entity_id`, `action`, `before jsonb`, `after jsonb`, `created_at`. Insert via trigger/RPC only. No update/delete for anyone. |

**Database objects to create**
- Helper functions (SECURITY DEFINER, `search_path=''`): `is_workspace_member(ws uuid)`, `workspace_role(ws uuid)`, `has_role(ws uuid, roles member_role[])`.
- RPC functions: `create_workspace(name text)` (workspace + owner membership + default accounts + default categories, atomic), `create_transfer(...)`, `void_transaction(id, reason)`, `close_day(account_id, date, counted_paise, note)`, `reopen_day(...)`.
- Views (security_invoker): `account_balances`, `daily_summary` (per account/day: opening, in, out, closing), `monthly_category_totals`.
- Triggers: `updated_at`, signup → `profiles`, audit on `transactions`/`accounts`/`categories`/`workspace_members`, block writes into closed days for non-admins, block hard deletes on `transactions`.

---

## 7. API design (Express)

Most simple CRUD can go **directly from the web app to Supabase** (RLS protects it). Use the Express API for things that need server power:

| Route | Purpose | Roles |
|---|---|---|
| `GET /health` | Liveness | public |
| `GET /api/me` | Verified user + memberships | any signed-in |
| `GET /api/workspaces/:wid/exports/transactions` | `?format=xlsx\|pdf&from&to&accountId&categoryId&direction` | owner, admin, viewer |
| `GET /api/workspaces/:wid/reports/day-book` | `?date=` PDF/XLSX | owner, admin, viewer |
| `GET /api/workspaces/:wid/reports/party-statement/:partyId` | PDF | owner, admin, viewer |
| `POST /api/workspaces/:wid/imports/preview` | Upload xlsx, parse, validate, return preview | owner, admin |
| `POST /api/workspaces/:wid/imports/commit` | Commit the previewed import atomically | owner, admin |
| `POST /api/workspaces/:wid/invites` | Create invite (uses admin client) | owner |

**Middleware order:** `helmet` → `cors` (explicit allow-list from env) → `pino-http` → JSON body limit → rate limit → `auth` (verify JWT, attach user and user-scoped client) → `workspace` (verify membership/role) → `validate` (Zod) → handler → central `errorHandler`.

**Error format:** `{ "error": { "code": "VALIDATION_ERROR", "message": "…", "details": [...] } }` with correct HTTP codes.

---

## 8. Frontend and UX standards

**Structure**
```
apps/web/src/
  app/          (providers, router, layout, theme)
  features/     auth, workspace, accounts, categories, transactions,
                day-close, dashboard, parties, members, imports, settings
  components/   ui (shadcn), shared (MoneyText, AmountInput, EmptyState, ConfirmDialog…)
  lib/          supabase.ts, money.ts, date.ts, i18n/, env.ts, query-client.ts
  hooks/
```

**UX principles**
- **Quick-add everywhere:** a floating "+ Add entry" button and a keyboard shortcut. Fields in order: amount (large, auto-focused, numeric keypad on mobile), in/out toggle, account (defaults to last used), category, note, date (defaults to today). Enter saves; a toast offers Undo (void).
- **Mobile-first, responsive.** Bottom navigation on mobile, sidebar on desktop.
- **Numbers:** tabular numerals, lakh grouping (`₹1,23,456.50`), negative amounts clearly marked.
- **Money in = green + ↑ icon; money out = red + ↓ icon.** Never rely on color alone.
- **Every list has:** loading skeletons, an empty state with a clear call to action, and an error state with retry.
- **Dark mode** and a calm palette. Use CSS variables/design tokens. Font: Inter (or similar) with tabular figures.
- **Forms:** inline validation, clear error text, disabled submit while saving, optimistic updates where safe.
- **Performance:** keyset pagination for transactions (`txn_date desc, created_at desc, id`), debounce search, lazy-load chart code.
- **Accessibility:** WCAG AA contrast, visible focus, labels on all inputs, keyboard-operable dialogs.

---

## 9. Roadmap and prompts

Rough timeline for one developer: ~12 weeks. Each phase ends with its **Done when** criteria met and a merged PR.

| Phase | Goal | Weeks |
|---|---|---|
| 0 | Orient and verify | day 1 |
| 1 | Foundations: monorepo, web, api, Supabase wiring, CI | 1 |
| 2 | Core schema and RLS | 2 |
| 3 | Auth and workspace onboarding | 3 |
| 4 | Accounts, categories, transactions (core ledger) | 4–5 |
| 5 | Daily book, day-close, exports | 6–7 |
| 6 | Dashboard | 8 |
| 7 | RBAC, members, invites, audit | 9 |
| 8 | Parties/khata and Excel import | 10–11 |
| 9 | Hardening, tests, deployment, beta | 12 |
| 10 | PWA / mobile | later |

---

### Phase 0: Orient and verify

**Prompt 0.1: audit (no changes)**
```text
Read HANDOVER.md completely. Do NOT modify, create or delete any files in this task.

Inspect the repository at its current state and report:
1. The folder tree to depth 3 (ignore node_modules).
2. Which items in HANDOVER.md Section 2 ("Current state") are really done and which are not.
3. Installed versions: node, pnpm, and the versions of react, vite, typescript in apps/web/package.json.
4. Anything in the repo that conflicts with HANDOVER.md (wrong folder names, wrong package manager, leftover NestJS files, etc.).
5. A numbered proposal for Phase 1 with the exact files you would create or change.

Stop and wait for my approval. Do not start Phase 1.
```

---

### Phase 1: Foundations

**Prompt 1.1: monorepo foundation**
```text
Task: finish the monorepo foundation for Ledgr, following HANDOVER.md Sections 3 and 4.

Do:
1. Root package.json: private, name "ledgr", "packageManager" set to the installed pnpm version, scripts:
   dev (runs web + api in parallel), build, lint, typecheck, test, format. Use `pnpm -r` or `--filter` appropriately.
2. Verify pnpm-workspace.yaml covers apps/* and packages/*.
3. tsconfig.base.json at the root: strict true, noUncheckedIndexedAccess true, noImplicitOverride true,
   forceConsistentCasingInFileNames true, skipLibCheck true. Each package extends it.
4. ESLint (flat config) + Prettier at the root with TypeScript support. Add .editorconfig.
5. .gitignore (node_modules, dist, .env, .env.*, !.env.example, .DS_Store, supabase/.temp, coverage) and
   .gitattributes with `* text=auto eol=lf`.
6. packages/shared: name "@ledgr/shared". Build with tsup (esm + dts). Export from src/index.ts a placeholder
   (e.g. a `ROLES` constant). Configure watch mode for dev so apps pick up changes.
7. A real README.md: what Ledgr is, prerequisites (Node 22 LTS, pnpm), install and run commands for PowerShell,
   environment variable setup, and the scripts list.
8. docs/PROGRESS.md with a dated log format and the current status.
9. GitHub Actions workflow .github/workflows/ci.yml: on pull_request and push to main: checkout, pnpm setup,
   install --frozen-lockfile, lint, typecheck, test, build.

Constraints: do not touch apps/web source yet beyond what is needed to extend the base tsconfig. Do not create or
read any .env file. PowerShell syntax only.

Show a plan first. When done run: pnpm install, pnpm lint, pnpm typecheck, pnpm build and report results.
```

**Prompt 1.2: web foundation**
```text
Task: set up the frontend foundation in apps/web (Vite + React + TypeScript already exist).

Do:
1. Install and configure Tailwind CSS and shadcn/ui by FOLLOWING THE CURRENT OFFICIAL shadcn "Vite" installation
   guide for the versions installed. Do not guess the setup. Add path alias "@/" -> src/.
2. Add dependencies: react-router-dom, @tanstack/react-query, react-hook-form, zod, @hookform/resolvers,
   @supabase/supabase-js, react-i18next, i18next, lucide-react, recharts, date-fns, sonner (toasts).
3. Create the folder structure in HANDOVER.md Section 8.
4. src/lib/env.ts: validate VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY with Zod and fail loudly if missing.
5. src/lib/supabase.ts: a single Supabase client using those values.
6. src/lib/money.ts (+ unit tests with Vitest):
   - parseRupeesToPaise(input: string): number | null  (string-based parsing; accepts "1,23,456.5"; rejects more than
     2 decimals, negatives, non-numeric; no floating-point multiplication)
   - formatPaise(paise: number, opts?): string  -> "₹1,23,456.50" via Intl.NumberFormat("en-IN")
   - Edge cases: 0, 1 paise, very large values, Number.MAX_SAFE_INTEGER guard.
7. src/lib/date.ts: helpers for "today in Asia/Kolkata" as YYYY-MM-DD and formatting dates for display.
8. src/lib/i18n: English translation file with namespaces common/auth/transactions; Hindi file stubbed.
9. App shell: providers (QueryClient, Router, i18n, theme with light/dark toggle persisted), responsive layout
   (sidebar on desktop, bottom nav on mobile), placeholder routes: /login, /signup, /app (dashboard),
   /app/transactions, /app/accounts, /app/settings. A 404 page.
10. Components: MoneyText (green/red + arrow icon by direction), AmountInput (numeric, large, lakh formatting
    while typing, returns paise), EmptyState, ConfirmDialog, PageHeader.
11. Design tokens in CSS variables: calm neutral palette, green for in, red for out, tabular-nums for amounts,
    Inter font.

Constraints: no auth logic yet. No hard-coded UI strings (use i18n). Create apps/web/.env.example with names only.
Plan first. Run lint, typecheck, test, build when done and report.
```

**Prompt 1.3: API foundation**
```text
Task: create apps/api: Express 5 + TypeScript. Follow HANDOVER.md Sections 4 and 7. Do NOT use NestJS.

Do:
1. package.json named "@ledgr/api". Dependencies: express, cors, helmet, express-rate-limit, zod, pino, pino-http,
   dotenv, @supabase/supabase-js, @ledgr/shared (workspace). Dev: typescript, tsx, tsup, vitest, supertest, and the
   @types packages. Scripts: dev (tsx watch), build (tsup), start, test, typecheck.
2. Files:
   src/config/env.ts       Zod-validated env (PORT, NODE_ENV, SUPABASE_URL, SUPABASE_ANON_KEY,
                           SUPABASE_SERVICE_ROLE_KEY, CORS_ORIGINS comma-separated). Fail fast.
   src/app.ts              builds and exports the Express app (no listen)
   src/server.ts           starts the server, graceful shutdown on SIGTERM/SIGINT
   src/lib/supabase.ts     createUserClient(accessToken): anon key + Authorization header of the user
   src/lib/admin.ts        admin client with the service-role key. The ONLY file allowed to use it.
   src/middleware/auth.ts  read Bearer token, verify with Supabase (use the verification method supported by the
                           installed supabase-js version), attach req.user and req.supabase (user-scoped)
   src/middleware/workspace.ts  requireRole(...roles): load membership for :wid via req.supabase, 403 otherwise
   src/middleware/validate.ts   validate({ body, query, params }) with Zod
   src/middleware/error.ts      central error handler producing the error format in Section 7; never leak stack
                                traces in production; map ZodError to 400
   src/modules/health/         GET /health
   src/modules/me/             GET /api/me (auth required) returning user id/email and workspace memberships
3. Types: extend Express Request via a declaration file.
4. Security: helmet, CORS allow-list from env (no wildcard), JSON body limit 1mb, rate limit on /api, pino-http with
   request id and redaction of authorization headers.
5. Tests with Vitest + Supertest: /health returns 200; /api/me without token returns 401; invalid body returns 400
   with the standard error shape.
6. apps/api/.env.example with names only.

Constraints: do not read or create .env files with real values. Do not implement business endpoints yet.
Plan first. Run typecheck, test and build when done and report.
```

**Prompt 1.4: Supabase wiring**

> **HUMAN TASK first** (the agent cannot do these):
> 1. `pnpm add -D -w supabase`
> 2. `pnpm supabase login` (opens a browser)
> 3. `pnpm supabase init`
> 4. `pnpm supabase link --project-ref <your-ref>` (asks for the DB password)
> 5. Create `apps/web/.env.local` and `apps/api/.env` yourself in the editor with real values from Dashboard → Project Settings → API.
> 6. Dashboard → Authentication: Email provider on; Site URL `http://localhost:5173`; add that same URL to Redirect URLs.

```text
Task: finish the Supabase wiring (supabase init and link have already been run by me).

Do:
1. Review supabase/config.toml and propose sensible local settings (site_url http://localhost:5173, email
   confirmations configuration for local dev). Explain any change before making it.
2. Add root scripts: db:start, db:stop, db:status, db:migrate:new, db:push, db:diff, db:types, db:test.
   - db:types must generate TypeScript types from the LINKED project into packages/shared/src/database.types.ts.
     NOTE: Windows PowerShell 5.1 redirection `>` writes UTF-16. Use a Node script or `Out-File -Encoding utf8`
     so the file is valid UTF-8. Verify it compiles.
3. Create supabase/seed.sql placeholder and a supabase/README.md explaining the migration workflow:
   create migration -> review SQL -> test locally -> push to dev. Production is pushed only through CI/manual
   approval later.
4. Add a section to the root README: Supabase workflow and the dev/prod separation plan.
5. Do NOT run db push, db reset or any command that modifies the remote project. Only show me the commands.

Plan first. Report what you changed.
```

**Done when (Phase 1):** `pnpm dev` runs web + api; `pnpm lint/typecheck/test/build` pass; CI is green on a PR; `pnpm supabase migration list` connects; nothing secret is tracked by git.

---

### Phase 2: Core schema and RLS (highest risk, review every line)

**Prompt 2.1: init_core migration**
```text
Task: write the first database migration for Ledgr. Create it with `pnpm db:migrate:new init_core` and write the SQL.
Follow HANDOVER.md Sections 4, 5 and 6 exactly. Do NOT push it to any remote database. Only create the file.

Include:
1. Enums, tables, constraints, foreign keys (with sensible ON DELETE behavior: never cascade-delete transactions),
   indexes. Use `bigint` paise and `date` for txn_date. Add CHECK constraints (amount_paise > 0, closing and
   status consistency, void_reason required when status = 'void').
2. Enable RLS on every table. Write explicit policies per role according to Section 5.8:
   - read: members of the workspace (staff limited per Section 5.8)
   - insert/update/delete: by role. NO delete policy on transactions, audit_log, daily_closings.
   - audit_log: insert only via trigger/function; select for owner/admin.
   No policy may use `using (true)`.
3. SECURITY DEFINER helpers: is_workspace_member, workspace_role, has_role. Set `search_path = ''`, schema-qualify
   everything, REVOKE EXECUTE from public/anon where appropriate and GRANT only to authenticated.
4. RPC functions: create_workspace, create_transfer, void_transaction, close_day, reopen_day. Each must verify the
   caller's role, validate inputs, run atomically, and write audit_log entries.
5. Triggers: updated_at, signup -> profiles, audit triggers, block hard deletes on transactions, block writes
   into closed days for non-admin roles, enforce staff_backdate_days for staff inserts.
6. Views with `security_invoker = true`: account_balances, daily_summary, monthly_category_totals.
7. Seed default categories inside create_workspace (income: Sales, Other income; expense: Rent, Salary,
   Utilities, Transport, Food, Supplies, Other) and default accounts (Cash, UPI, Bank).
8. Comments on each table/column that is not self-explanatory.

After writing: produce a REVIEW CHECKLIST listing, per table, who can select/insert/update/delete. Highlight any
place where you made an assumption. Wait for my review before anything else.
```

**Prompt 2.2: RLS tests**
```text
Task: write automated database tests for the init_core migration (supabase/tests, pgTAP via `supabase test db`,
or the best supported alternative; explain your choice).

Test at least:
- User A cannot select, insert, update or void anything in User B's workspace (every table and every RPC).
- Each role (owner, admin, staff, viewer) can/cannot do exactly what Section 5.8 says.
- Staff cannot backdate beyond staff_backdate_days, cannot edit or void, and cannot write into a closed day.
- Hard DELETE on transactions is impossible for every role.
- create_transfer produces two linked transactions and balances change correctly; voiding one leg voids both.
- account_balances and daily_summary return correct numbers for a seeded scenario, including voided entries and
  transfers.
- close_day computes difference correctly; reopen_day is admin/owner only and audited.
- anon (not logged-in) role can read nothing.

Run the tests against the LOCAL Supabase instance (`pnpm db:start`), never the remote project. Report results.
```

**HUMAN TASK:** review the SQL and test results yourself. When satisfied run `pnpm db:push` (dev project only), then `pnpm db:types`.

**Done when:** RLS tests pass; types are generated and compile; the isolation test proves a second user sees nothing.

---

### Phase 3: Auth and workspace onboarding

**Prompt 3.1: auth flows**
```text
Task: implement authentication in apps/web using Supabase Auth.

Do:
1. Pages: Sign up (name, email, password), Log in, Forgot password, Reset password, email-confirmation notice.
2. features/auth: AuthProvider (session state via onAuthStateChange), useAuth hook, ProtectedRoute and PublicOnlyRoute.
3. Validation with Zod + React Hook Form (password >= 10 chars, clear error messages), friendly error mapping for
   Supabase errors (wrong credentials, user exists, rate limit).
4. Persist session via Supabase defaults, sign-out button, redirect rules (logged-in users skip /login).
5. UI: clean centered card layout, show/hide password, loading states, fully keyboard accessible, i18n strings.
6. Do not build workspace logic yet.

Tests: unit tests for validation schemas; a component test for the login form if the setup allows.
Plan first. Report how to manually verify (sign up, confirm email, log in, log out, reset password).
```

**Prompt 3.2: workspace onboarding**
```text
Task: workspace onboarding and switching.

Do:
1. After login, if the user has no workspace: a short onboarding wizard: business name, opening cash balance
   (optional), confirm default accounts (Cash/UPI/Bank, can rename or deselect), then call the create_workspace RPC.
2. WorkspaceProvider + useWorkspace hook: current workspace id stored in localStorage (wrapped in try/catch), role
   exposed from workspace_members. Workspace switcher in the header if the user belongs to several.
3. A `usePermissions()` hook mapping role -> capabilities exactly as in HANDOVER.md Section 5.8. The UI uses it to
   hide/disable actions. (RLS remains the real enforcement.)
4. Settings page skeleton: business name, staff_backdate_days.
5. Add the API route and web call so GET /api/me returns the memberships (use it once to verify the API auth path).

Plan first. Run lint, typecheck, tests and report.
```

**Done when:** a new user can sign up, create a workspace and land on an empty dashboard; a second account cannot see the first account's data.

---

### Phase 4: Core ledger

**Prompt 4.1: accounts and categories**
```text
Task: Accounts and Categories management screens.

Do:
1. features/accounts: list with live balances (from the account_balances view), create, rename, archive (is_active),
   reorder. Opening balance editable only until the account has transactions (otherwise show it read-only with a
   tooltip). Total balance card at the top.
2. features/categories: tabs for Income/Expense, create, rename, archive. Archived items hidden from pickers but
   kept on old transactions.
3. Use TanStack Query hooks with query keys scoped by workspace id; invalidate correctly after mutations.
4. Permissions: only owner/admin can modify; others see read-only.
5. All text via i18n; skeleton, empty and error states; AmountInput for opening balance.

Plan first. Add unit tests for any pure logic. Report results.
```

**Prompt 4.2: transactions: quick-add, list, void, transfer**
```text
Task: the core transaction experience. This is the most important screen of the app, so UX quality matters.

Do:
1. Quick-add dialog/drawer (full-screen sheet on mobile), opened by a floating "+ Add entry" button and shortcut "N":
   fields in order: amount (autofocus, large), Money In / Money Out segmented toggle, account (default: last used),
   category (filtered by direction), note, date (default: today in Asia/Kolkata; respect the staff backdate rule).
   Enter submits. After saving show a toast with "Undo" (calls void_transaction with reason "Undone by user")
   and keep the dialog open with "Add another" option.
2. Transaction list page: grouped by date with a daily net total in each group header, infinite scroll using keyset
   pagination (txn_date desc, created_at desc, id). Filters: date range (presets: Today, Yesterday, This week,
   This month, Last month, This FY, Custom), account, category, direction, text search on note, party (later).
   Filters sync to the URL query string. Show a summary bar for the filtered result: total in, total out, net.
3. Row actions (owner/admin): edit (audited), void with required reason (confirm dialog). Voided rows shown with a
   strikethrough + "Void" badge and optional "show voided" toggle.
4. Transfer dialog: from account, to account, amount, date, note -> create_transfer RPC. Transfer rows display as a
   single linked item with both legs.
5. Zod schemas for transaction input in packages/shared, used by web (and later api).
6. Optimistic updates for add/void where safe; correct invalidation of balances and daily_summary queries.

Performance: list should stay smooth with 10,000+ rows (pagination, memoization). Tests: unit tests for filter/URL
state helpers and the Zod schemas. Plan first, and report manual test steps.
```

**Done when:** a full real day of entries can be entered in under 5 minutes; balances match a hand calculation; void/undo/transfer behave per Section 5.

---

### Phase 5: Daily book, day-close, exports

**Prompt 5.1: daily book and day-close**
```text
Task: Daily Book screen and day-close flow.

Do:
1. /app/daily-book: date picker with prev/next day arrows. For the chosen day show per account: Opening, Total In,
   Total Out, Expected Closing (from daily_summary), plus the list of that day's entries.
2. Day-close panel: input "Counted amount" (AmountInput) per account (at minimum Cash), show the difference live
   (green when 0, amber/red otherwise with the amount), optional note, "Close day" button -> close_day RPC.
   After closing, the day shows a locked badge; staff cannot add entries for that date (disable with a clear message).
3. Owner/admin can "Reopen day" (confirm dialog, reason). Show who closed/reopened and when.
4. A "Days needing attention" list: days with non-zero difference or days with entries but never closed.
5. Tests for any helper logic. Manual test script in the report: close a day with zero difference, with a shortage,
   try adding as staff after closing, reopen as owner.

Plan first.
```

**Prompt 5.2: exports (API)**
```text
Task: implement export endpoints in apps/api (Express). Follow HANDOVER.md Section 7.

Do:
1. GET /api/workspaces/:wid/exports/transactions with query params format (xlsx|pdf), from, to, accountId,
   categoryId, direction, includeVoided. Validate with Zod from @ledgr/shared. Roles: owner, admin, viewer.
2. Fetch data through the user-scoped client (RLS applies). Stream large exports; do not load everything in memory
   if avoidable; page through results.
3. Excel (exceljs): sheet "Transactions" with columns Date, Account, Direction, Category, Party, Note, Amount (real
   numeric cells in rupees with Indian number format), Running balance if a single account is selected. A "Summary"
   sheet with totals. Freeze header row, auto-filter, column widths, business name and date range at the top.
4. PDF (pdfmake): header (business name, report title, date range, generated on), table, totals footer, page
   numbers, A4. Use a font that supports the rupee sign and Devanagari if feasible.
5. Day-book report endpoint: GET .../reports/day-book?date=YYYY-MM-DD (PDF/XLSX) showing opening, entries,
   closing, counted, difference.
6. Content-Disposition filenames like ledgr-transactions-2026-12-01_to_2026-12-31.xlsx.
7. Web: an "Export" menu on the transactions page and daily book that downloads via fetch with the user's token
   (blob download), with loading and error toasts. Hide for roles without permission.
8. Tests: Supertest tests for auth failure (401), forbidden role (403), validation (400), and successful export
   (check content type and that the xlsx can be re-read with exceljs and totals match the data).

Plan first. Report results.
```

**Done when:** the exported Excel/PDF totals match the on-screen numbers and open cleanly in Excel and a PDF viewer.

---

### Phase 6: Dashboard

**Prompt 6.1: dashboard**
```text
Task: build the dashboard at /app.

Data: create a migration with SQL views or RPCs (security_invoker, RLS-safe) as needed, such as
get_dashboard_summary(ws, from, to) and daily_totals(ws, from, to). Do not compute heavy aggregates in the browser.
Do not push the migration; I will review it.

UI:
1. Top cards: Total balance, Today in, Today out, This month net. Balance per account as small chips.
2. Date range control (presets like the transactions page) applying to all charts.
3. Charts (Recharts, lazy-loaded): (a) Daily in vs out (bar), (b) Balance trend (line), (c) Expense by category
   (donut + ranked list), (d) Cash vs UPI vs Bank split of income. Exclude transfers from income/expense charts.
4. "Recent entries" and "Days needing attention" widgets.
5. Skeletons, empty states, and a friendly message when there is no data. Charts must be accessible (titles, tooltips,
   a table fallback or aria-labels) and use both color and shape/labels.
6. Numbers must match the transactions list for the same filter. Add tests for any transformation helpers.

Plan first. Report results.
```

---

### Phase 7: RBAC, members, invites, audit

**Prompt 7.1: members and invites**
```text
Task: team management.

Do:
1. Migration (not pushed): workspace_invites table with RLS, RPCs to accept an invite (checks token hash, expiry,
   email match), change member role, and remove a member. Owner-only. Prevent removing or demoting the last owner.
2. API: POST /api/workspaces/:wid/invites (owner only) generates a random token, stores only its hash, and uses the
   admin client where needed. For now return an invite link to copy (email sending is optional and later).
3. Web: Members page listing members with role badges, invite dialog (email + role), pending invites with revoke,
   change role, remove member. An /accept-invite?token= page that signs in/up and accepts.
4. Update usePermissions and the UI so every role matches HANDOVER.md Section 5.8.
5. Tests: invite expiry, wrong email, reuse of a token, last-owner protection, role matrix enforced by RLS.

Plan first. Report results and manual test steps with two real accounts.
```

**Prompt 7.2: audit log screen**
```text
Task: audit log viewer for owner/admin.

Do: a page listing audit_log entries (who, when, entity, action) with filters (date, actor, entity type, action) and
an expandable before/after diff view. Keyset pagination. Make sure transaction edits, voids, day-close/reopen, role
changes and account changes all appear. Add a migration if any audit coverage is missing (not pushed). Tests for the
triggers.
```

---

### Phase 8: Parties (khata) and Excel import

> **Before this phase** answer the Open Questions in Section 13 about UDHAR/UDHARI semantics. Then update Section 5.7.

**Prompt 8.1: parties and party ledger**
```text
Task: party ledger (khata). First, re-read Section 5.7 and Section 13. If anything is still ambiguous, ask me before
writing SQL.

Do:
1. Migration (not pushed): parties and party_entries with RLS and RPCs: record_credit_given, record_settlement
   (creates the linked money-in transaction atomically), and a party_balances view (security_invoker).
2. Web: Parties list with outstanding amount and last activity; party detail with a running statement; add credit /
   receive payment dialogs; link the party picker into quick-add; filter transactions by party.
3. API: GET /api/workspaces/:wid/reports/party-statement/:partyId (PDF) and a shareable text summary format suitable
   for WhatsApp (plain text, copy to clipboard).
4. Tests: balances after credit, partial settlement, full settlement and voids.

Plan first.
```

**Prompt 8.2: Excel import**
```text
Task: import data from Excel (e.g. the owner's cash.xlsx and KHATA_BOOK.xlsx layouts described in HANDOVER.md
Section 1). Do NOT hard-code column meanings: build a generic column-mapping importer with presets.

Do:
1. API: POST /api/workspaces/:wid/imports/preview (multipart upload, size and type limits, exceljs parsing) returns:
   detected sheets/columns, a proposed mapping, parsed rows, and a list of validation issues per row.
2. Web wizard: upload -> choose sheet -> map columns (date, opening, each money-in column, each money-out column,
   expense, note, party/credit columns) to Ledgr concepts and target accounts/categories -> preview table with
   per-row issues -> confirm.
3. Validation rules (these come from real problems in the owner's sheets):
   - dates in an unexpected year or out of order are flagged (suggest the likely fix)
   - rows identical to the previous day's values are flagged as possible duplicates
   - if the sheet has a closing balance column, recompute it from the mapped columns and flag differences
     (show expected vs sheet value)
   - misplaced totals rows are detected and ignored
   - negative or non-numeric amounts flagged
4. POST .../imports/commit: inserts all accepted rows atomically via an RPC (one DB transaction), tags rows with an
   import batch id, writes audit_log, and offers "undo import" (void the batch) for owner/admin.
5. Tests with small fixture workbooks including each problem case above. Never commit the owner's real files.

Plan first. Report results.
```

---

### Phase 9: Hardening, deployment, beta

**Prompt 9.1: hardening and tests**
```text
Task: production hardening.

Do:
1. Security review against HANDOVER.md Section 12: list every table and RPC with its RLS/role summary, confirm no
   service-role key reaches the browser bundle (inspect the build output), check CORS, rate limits, headers, error
   leakage, input validation coverage. Fix issues and list what you changed.
2. Add Playwright e2e tests for the critical paths: sign up -> create workspace -> add entries -> close day ->
   export; and a permission test for a staff user.
3. Coverage report for packages/shared money/date helpers and API services. Raise gaps.
4. Error monitoring hooks (Sentry or equivalent, behind env flags), structured logs, and a /health that checks the DB.
5. Performance pass: indexes verified with EXPLAIN for the main queries on a seeded dataset of 100k transactions;
   bundle size analysis and lazy loading.
Report findings first, then fix after my approval.
```

**Prompt 9.2: deployment**
```text
Task: prepare deployment. Propose options and trade-offs first, then wait for my choice.

Cover: (a) web hosting (static), (b) API hosting with a Dockerfile (multi-stage, non-root, healthcheck),
(c) a SEPARATE production Supabase project with migrations applied via CI on approval only, (d) environment
variables and secrets per environment, (e) custom domain + HTTPS, (f) backups and a restore drill (Supabase backups,
and a periodic export), (g) a release checklist and rollback plan, (h) CI/CD workflow files.
Do not deploy anything or touch real environments yourself. Produce the files and a step-by-step runbook for me.
```

**Beta:** run Ledgr alongside Excel for a month using real entries. Compare daily closings and note every friction point in `docs/FEEDBACK.md`.

---

### Phase 10: PWA and mobile (later)

**Prompt 10.1**
```text
Task: make the web app installable (PWA): manifest, icons, service worker with an app-shell cache, an offline
indicator, and a queued "add entry" flow that syncs when back online using client-generated UUIDs for idempotency.
Explain conflict handling (what happens if the day was closed meanwhile). Propose before coding.
Afterwards, write docs/MOBILE_PLAN.md: React Native/Expo architecture reusing @ledgr/shared (Zod schemas, money
helpers, generated types) and the same Supabase backend.
```

---

## 10. Testing and quality gates

Run before every commit and in CI:

```powershell
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

| Layer | Tooling | What to test |
|---|---|---|
| Money/date helpers | Vitest | Parsing, formatting, rounding edge cases, large values |
| Zod schemas | Vitest | Valid and invalid inputs |
| API | Vitest + Supertest | Auth (401), roles (403), validation (400), export correctness |
| Database | pgTAP / SQL tests | RLS per role, RPCs, balances, day-close, transfers |
| UI | Vitest + Testing Library | Forms, permission-gated UI |
| E2E | Playwright (Phase 9) | Critical user journeys |

**Definition of Done for any task:** code merged via PR, quality gates green, tests added for new logic, no new secrets in git, `docs/PROGRESS.md` updated, and a manual verification note in the PR.

---

## 11. Git workflow

- `main` is always deployable and protected (PR required, CI must pass).
- Branches: `feat/<phase>-<short-name>`, `fix/<short-name>`, `chore/<short-name>`.
- Conventional commits: `feat: add quick-add dialog`, `fix: correct closing balance`, `chore: update deps`.
- One PR per prompt/task. PR description: what, why, how to test, screenshots, and migration notes.
- **Never edit an already-pushed migration.** Add a new migration instead.
- Commit often. If the agent goes wrong, revert instead of patching on top.

---

## 12. Security checklist (verify in every phase)

- [ ] RLS enabled on every table; no `using (true)` policies.
- [ ] SECURITY DEFINER functions set `search_path = ''` and check role/membership.
- [ ] Views are `security_invoker`.
- [ ] `anon` role has no access to tenant data.
- [ ] Service-role key exists only in `apps/api` env and `lib/admin.ts`. It never appears in the web bundle.
- [ ] API uses the user-scoped client by default.
- [ ] All inputs validated with Zod (API, forms, imports, env).
- [ ] CORS uses an explicit allow-list; rate limiting on; `helmet` on.
- [ ] Errors do not leak stack traces or SQL in production.
- [ ] Invite tokens stored hashed with expiry; one-time use.
- [ ] Upload limits and type checks for imports; files are never executed.
- [ ] Audit log is append-only.
- [ ] Dependencies reviewed; lockfile committed; pin versions at least two weeks old for production builds.
- [ ] No real customer data in tests, fixtures, screenshots or commits.

---

## 13. Open questions (owner must answer; agent must not guess)

1. In the Excel sheets, what exactly do **MD**, **RD**, **BANK**, **UDHAR**, **UDHARI** and **UDHARI VAPAS** mean? (Assumed: MD = money in, RD = money out.)
2. Does **udhar given** reduce physical cash on the day (i.e. is it cash out), or is it only a receivable record?
3. Is the **BANK** column a cash deposit, a bank withdrawal brought to cash, or a bank receipt?
4. What do **upi am** and **upi sa** represent (two UPI accounts/people)? Should they be separate accounts?
5. Will there be one business or several per user? Do you need multiple owners?
6. Should staff see the full balance and history, or only the entries they made and today's totals?
7. Is Hindi UI required at launch or later?
8. Preferred hosting budget and region (India)?
9. Is a GST/invoice feature ever planned (affects the data model early)?

Record answers here and update the relevant sections:

```text
Q1: Reference only (post office terms used by a friend). Do not hard-code MD/RD/BANK/UDHAR; keep accounts/categories configurable and generic column mapping for imports.
Q2: Reference only; in Phase 8 udhar/khata will support recording receivables cleanly (with optional cash/account link confirmed before Phase 8 SQL).
Q3: Reference only; treated as a configurable Account in Ledgr.
Q4: Reference only; users can create as many Cash/UPI/Bank/Other accounts as needed.
Q5: Simple option: single owner per workspace, one workspace created at onboarding (workspace switcher supported if invited to others).
Q6: Simple option: staff can view full workspace balances and transaction list (still blocked from edit/void/day-close/export/settings/members and limited by staff_backdate_days).
Q7: English only for launch (keep react-i18next strings centralized; drop Hindi UI toggle for now).
Q8: Hosting on Render (closest region to India, e.g. Singapore).
Q9: No GST/invoice features for v1.
```

---

## 14. Session start and end prompts

**Start of every session**
```text
Read HANDOVER.md and docs/PROGRESS.md. Summarize in 5 lines: the current phase, what is done, what is in progress,
and any blockers. Then propose the next task from the roadmap. Do not change files until I approve.
```

**End of every session**
```text
Update docs/PROGRESS.md with today's date: what was completed, decisions made (with reasons), assumptions, open
issues, and the exact next prompt/task I should run. Then list any uncommitted changes. Do not commit.
```

**If the agent drifts**
```text
Stop. Re-read HANDOVER.md Section 4 (Working Agreement) and Section 5 (Domain rules). List which rule your last
change violated, revert that part, and show me a corrected plan before continuing.
```

---

## Appendix A: PowerShell quick reference

| Need | Use |
|---|---|
| Create nested folders | `New-Item -ItemType Directory -Force apps/api/src, packages/shared/src` |
| Chain commands | Separate lines or `;` (not `&&` in Windows PowerShell 5.1) |
| Create config/env files | Use the editor; avoid `>` (UTF-16 in PS 5.1) |
| Remove a file | `Remove-Item <file>` |
| Allow local scripts once | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |

## Appendix B: Environment variables (names only; never commit values)

`apps/web/.env.local`
```
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
VITE_API_URL=http://localhost:4000
```

`apps/api/.env`
```
PORT=4000
NODE_ENV=development
SUPABASE_URL=
SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
CORS_ORIGINS=http://localhost:5173
```