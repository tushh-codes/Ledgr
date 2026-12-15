-- Grant explicit least-privilege table, view, sequence, and routine permissions
-- to authenticated and service_role while keeping anon completely blocked.

grant usage on schema public to authenticated, service_role;

-- Ensure anon cannot access any public tables or sequences directly.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

-- Service role (used only on trusted backend admin tasks) gets full access.
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Authenticated role gets only the exact verbs permitted by RLS and RPC design.
grant usage, select on all sequences in schema public to authenticated;

grant select, update on public.profiles to authenticated;
grant select, update, delete on public.workspaces to authenticated;
grant select on public.workspace_members to authenticated;
grant select, insert, update, delete on public.accounts to authenticated;
grant select, insert, update, delete on public.categories to authenticated;
grant select, insert, update on public.transactions to authenticated;
grant select on public.daily_closings to authenticated;
grant select on public.audit_log to authenticated;

grant select on public.account_balances to authenticated;
grant select on public.daily_summary to authenticated;
grant select on public.monthly_category_totals to authenticated;
