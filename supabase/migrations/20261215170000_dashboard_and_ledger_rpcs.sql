-- Phase 4 & Phase 6 SQL helpers, view enhancements, and RLS-safe dashboard RPCs.
-- All functions use security_invoker = true (or explicit membership checks) and search_path = ''.

-- 1. Extend account_balances view with txn_count so UI knows when opening balance is locked.
create or replace view public.account_balances
with (security_invoker = true)
as
select
  a.id as account_id,
  a.workspace_id,
  a.name,
  a.kind,
  a.opening_balance_paise,
  a.is_active,
  a.sort_order,
  coalesce(sum(case when t.status = 'active' and t.direction = 'in' then t.amount_paise else 0 end), 0)::bigint as total_in_paise,
  coalesce(sum(case when t.status = 'active' and t.direction = 'out' then t.amount_paise else 0 end), 0)::bigint as total_out_paise,
  (
    a.opening_balance_paise
    + coalesce(sum(case when t.status = 'active' and t.direction = 'in' then t.amount_paise else 0 end), 0)
    - coalesce(sum(case when t.status = 'active' and t.direction = 'out' then t.amount_paise else 0 end), 0)
  )::bigint as current_balance_paise,
  count(t.id)::bigint as txn_count
from public.accounts a
left join public.transactions t on t.account_id = a.id
group by a.id;

grant select on public.account_balances to authenticated;

-- 2. Atomic account reorder RPC (owner/admin only).
create or replace function public.reorder_accounts(
  p_workspace_id uuid,
  p_account_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_idx integer := 1;
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if not public.has_role(p_workspace_id, array['owner', 'admin']::public.member_role[]) then
    raise exception 'Only owners or admins can reorder accounts.' using errcode = '42501';
  end if;

  foreach v_id in array p_account_ids
  loop
    update public.accounts
    set sort_order = v_idx
    where id = v_id
      and workspace_id = p_workspace_id;
    v_idx := v_idx + 1;
  end loop;
end;
$$;

-- 3. Dashboard summary RPC (security_invoker, RLS-enforced, excludes transfers from income/expense).
create or replace function public.get_dashboard_summary(
  p_workspace_id uuid,
  p_from date,
  p_to date
)
returns table (
  total_balance_paise bigint,
  today_in_paise bigint,
  today_out_paise bigint,
  month_net_paise bigint,
  period_in_paise bigint,
  period_out_paise bigint,
  period_net_paise bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with today_ref as (
    select public.ist_today() as d,
           date_trunc('month', public.ist_today())::date as m_start
  ),
  bal as (
    select coalesce(sum(ab.current_balance_paise), 0)::bigint as total_balance_paise
    from public.account_balances ab
    where ab.workspace_id = p_workspace_id
      and ab.is_active = true
  ),
  agg as (
    select
      coalesce(sum(case when t.txn_date = tr.d and t.direction = 'in' then t.amount_paise else 0 end), 0)::bigint as today_in_paise,
      coalesce(sum(case when t.txn_date = tr.d and t.direction = 'out' then t.amount_paise else 0 end), 0)::bigint as today_out_paise,
      coalesce(sum(case
        when t.txn_date >= tr.m_start and t.txn_date <= tr.d and t.direction = 'in' then t.amount_paise
        when t.txn_date >= tr.m_start and t.txn_date <= tr.d and t.direction = 'out' then -t.amount_paise
        else 0
      end), 0)::bigint as month_net_paise,
      coalesce(sum(case when t.txn_date between p_from and p_to and t.direction = 'in' then t.amount_paise else 0 end), 0)::bigint as period_in_paise,
      coalesce(sum(case when t.txn_date between p_from and p_to and t.direction = 'out' then t.amount_paise else 0 end), 0)::bigint as period_out_paise
    from public.transactions t
    cross join today_ref tr
    where t.workspace_id = p_workspace_id
      and t.status = 'active'
      and t.transfer_group_id is null
  )
  select
    bal.total_balance_paise,
    agg.today_in_paise,
    agg.today_out_paise,
    agg.month_net_paise,
    agg.period_in_paise,
    agg.period_out_paise,
    (agg.period_in_paise - agg.period_out_paise)::bigint as period_net_paise
  from bal, agg;
$$;

-- 4. Daily time series for charts (in/out excluding transfers + cumulative balance including transfers).
create or replace function public.get_dashboard_series(
  p_workspace_id uuid,
  p_from date,
  p_to date
)
returns table (
  series_date date,
  in_paise bigint,
  out_paise bigint,
  closing_balance_paise bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with base_opening as (
    select
      coalesce(sum(a.opening_balance_paise), 0)::bigint
      + coalesce((
        select sum(case when t.direction = 'in' then t.amount_paise else -t.amount_paise end)
        from public.transactions t
        where t.workspace_id = p_workspace_id
          and t.status = 'active'
          and t.txn_date < p_from
      ), 0)::bigint as opening_before_period
    from public.accounts a
    where a.workspace_id = p_workspace_id
  ),
  days as (
    select gs::date as series_date
    from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') gs
  ),
  daily_txns as (
    select
      t.txn_date,
      coalesce(sum(case when t.transfer_group_id is null and t.direction = 'in' then t.amount_paise else 0 end), 0)::bigint as in_paise,
      coalesce(sum(case when t.transfer_group_id is null and t.direction = 'out' then t.amount_paise else 0 end), 0)::bigint as out_paise,
      coalesce(sum(case when t.direction = 'in' then t.amount_paise else -t.amount_paise end), 0)::bigint as net_all_paise
    from public.transactions t
    where t.workspace_id = p_workspace_id
      and t.status = 'active'
      and t.txn_date between p_from and p_to
    group by t.txn_date
  )
  select
    d.series_date,
    coalesce(dt.in_paise, 0)::bigint as in_paise,
    coalesce(dt.out_paise, 0)::bigint as out_paise,
    (
      bo.opening_before_period
      + coalesce(sum(coalesce(dt.net_all_paise, 0)) over (order by d.series_date rows between unbounded preceding and current row), 0)
    )::bigint as closing_balance_paise
  from days d
  cross join base_opening bo
  left join daily_txns dt on dt.txn_date = d.series_date
  order by d.series_date asc;
$$;

-- 5. Expense breakdown by category (excludes transfers).
create or replace function public.get_expense_by_category(
  p_workspace_id uuid,
  p_from date,
  p_to date
)
returns table (
  category_id uuid,
  category_name text,
  total_paise bigint,
  txn_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    c.id as category_id,
    coalesce(c.name, 'Uncategorized') as category_name,
    coalesce(sum(t.amount_paise), 0)::bigint as total_paise,
    count(*)::bigint as txn_count
  from public.transactions t
  left join public.categories c on c.id = t.category_id
  where t.workspace_id = p_workspace_id
    and t.status = 'active'
    and t.transfer_group_id is null
    and t.direction = 'out'
    and t.txn_date between p_from and p_to
  group by c.id, c.name
  order by total_paise desc, category_name asc;
$$;

-- 6. Income split by account kind (Cash vs UPI vs Bank vs Other, excludes transfers).
create or replace function public.get_income_by_account_kind(
  p_workspace_id uuid,
  p_from date,
  p_to date
)
returns table (
  kind public.account_kind,
  total_paise bigint,
  txn_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    a.kind,
    coalesce(sum(t.amount_paise), 0)::bigint as total_paise,
    count(*)::bigint as txn_count
  from public.transactions t
  join public.accounts a on a.id = t.account_id
  where t.workspace_id = p_workspace_id
    and t.status = 'active'
    and t.transfer_group_id is null
    and t.direction = 'in'
    and t.txn_date between p_from and p_to
  group by a.kind
  order by total_paise desc, a.kind asc;
$$;

-- 7. Days needing attention: closed days with non-zero difference OR days with activity not closed yet.
create or replace function public.get_days_needing_attention(
  p_workspace_id uuid,
  p_limit integer default 10
)
returns table (
  summary_date date,
  account_id uuid,
  account_name text,
  account_kind public.account_kind,
  expected_closing_paise bigint,
  counted_paise bigint,
  difference_paise bigint,
  is_closed boolean,
  issue_type text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    ds.summary_date,
    ds.account_id,
    a.name as account_name,
    a.kind as account_kind,
    ds.expected_closing_paise,
    ds.counted_paise,
    ds.difference_paise,
    coalesce(ds.is_closed, false) as is_closed,
    case
      when coalesce(ds.is_closed, false) = true and coalesce(ds.difference_paise, 0) <> 0 then 'variance'
      else 'unclosed'
    end as issue_type
  from public.daily_summary ds
  join public.accounts a on a.id = ds.account_id
  where ds.workspace_id = p_workspace_id
    and a.is_active = true
    and (
      (coalesce(ds.is_closed, false) = true and coalesce(ds.difference_paise, 0) <> 0)
      or (coalesce(ds.is_closed, false) = false and (ds.in_paise > 0 or ds.out_paise > 0))
    )
  order by ds.summary_date desc, a.sort_order asc
  limit greatest(1, least(coalesce(p_limit, 10), 50));
$$;

revoke all on function public.reorder_accounts(uuid, uuid[]) from public, anon;
revoke all on function public.get_dashboard_summary(uuid, date, date) from public, anon;
revoke all on function public.get_dashboard_series(uuid, date, date) from public, anon;
revoke all on function public.get_expense_by_category(uuid, date, date) from public, anon;
revoke all on function public.get_income_by_account_kind(uuid, date, date) from public, anon;
revoke all on function public.get_days_needing_attention(uuid, integer) from public, anon;

grant execute on function public.reorder_accounts(uuid, uuid[]) to authenticated;
grant execute on function public.get_dashboard_summary(uuid, date, date) to authenticated;
grant execute on function public.get_dashboard_series(uuid, date, date) to authenticated;
grant execute on function public.get_expense_by_category(uuid, date, date) to authenticated;
grant execute on function public.get_income_by_account_kind(uuid, date, date) to authenticated;
grant execute on function public.get_days_needing_attention(uuid, integer) to authenticated;
