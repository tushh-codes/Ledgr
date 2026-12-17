-- Bulk void transactions, void transactions by date, and owner-guarded workspace data reset.
-- Ledger immutability is preserved: entries are marked status = 'void' (never hard-deleted)
-- and all changes are captured in public.audit_log.

-- Allow editing opening balance once all transactions on an account have been voided/reset.
create or replace function public.prevent_opening_balance_edit_after_txns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.opening_balance_paise is distinct from old.opening_balance_paise then
    if exists (
      select 1
      from public.transactions t
      where t.account_id = old.id
        and t.status = 'active'
    ) then
      raise exception 'Opening balance cannot be edited after active transactions exist on this account.'
        using errcode = 'check_violation';
    end if;
  end if;

  if new.workspace_id is distinct from old.workspace_id then
    raise exception 'Account workspace_id cannot be changed.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

-- Atomically void multiple transactions (expanding paired transfer legs and linked party entries).
create or replace function public.bulk_void_transactions(
  p_workspace_id uuid,
  p_transaction_ids uuid[],
  p_reason text
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_reason text := btrim(coalesce(p_reason, ''));
  v_target_ids uuid[];
  v_voided_ids uuid[];
begin
  if v_user_id is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if not public.has_role(p_workspace_id, array['owner', 'admin']::public.member_role[]) then
    raise exception 'Only workspace owners or admins can void transactions.'
      using errcode = '42501';
  end if;

  if char_length(v_reason) < 1 or char_length(v_reason) > 250 then
    raise exception 'Void reason must be between 1 and 250 characters.'
      using errcode = 'check_violation';
  end if;

  if p_transaction_ids is null or coalesce(array_length(p_transaction_ids, 1), 0) = 0 then
    raise exception 'Select at least one transaction to remove.'
      using errcode = 'check_violation';
  end if;

  select coalesce(array_agg(distinct t_all.id), array[]::uuid[])
    into v_target_ids
  from public.transactions t_sel
  join public.transactions t_all
    on t_all.workspace_id = p_workspace_id
   and t_all.status = 'active'
   and (
     t_all.id = t_sel.id
     or (t_sel.transfer_group_id is not null and t_all.transfer_group_id = t_sel.transfer_group_id)
   )
  where t_sel.workspace_id = p_workspace_id
    and t_sel.id = any(p_transaction_ids)
    and t_sel.status = 'active';

  if coalesce(array_length(v_target_ids, 1), 0) = 0 then
    return 0;
  end if;

  with updated as (
    update public.transactions
    set status = 'void',
        voided_at = now(),
        voided_by = v_user_id,
        void_reason = v_reason
    where workspace_id = p_workspace_id
      and id = any(v_target_ids)
      and status = 'active'
    returning id
  )
  select coalesce(array_agg(id), array[]::uuid[])
    into v_voided_ids
  from updated;

  if coalesce(array_length(v_voided_ids, 1), 0) > 0 then
    update public.party_entries
    set status = 'void',
        voided_at = now(),
        voided_by = v_user_id,
        void_reason = v_reason
    where workspace_id = p_workspace_id
      and linked_transaction_id = any(v_voided_ids)
      and status = 'active';
  end if;

  return coalesce(array_length(v_voided_ids, 1), 0);
end;
$$;

-- Atomically void all active transactions for a specific date (optionally scoped to one account).
create or replace function public.void_transactions_by_date(
  p_workspace_id uuid,
  p_txn_date date,
  p_reason text,
  p_account_id uuid default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_reason text := btrim(coalesce(p_reason, ''));
  v_target_ids uuid[];
  v_voided_ids uuid[];
begin
  if v_user_id is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if not public.has_role(p_workspace_id, array['owner', 'admin']::public.member_role[]) then
    raise exception 'Only workspace owners or admins can void transactions.'
      using errcode = '42501';
  end if;

  if p_txn_date is null then
    raise exception 'Transaction date is required.' using errcode = 'check_violation';
  end if;

  if char_length(v_reason) < 1 or char_length(v_reason) > 250 then
    raise exception 'Void reason must be between 1 and 250 characters.'
      using errcode = 'check_violation';
  end if;

  select coalesce(array_agg(distinct t_all.id), array[]::uuid[])
    into v_target_ids
  from public.transactions t_sel
  join public.transactions t_all
    on t_all.workspace_id = p_workspace_id
   and t_all.status = 'active'
   and (
     t_all.id = t_sel.id
     or (t_sel.transfer_group_id is not null and t_all.transfer_group_id = t_sel.transfer_group_id)
   )
  where t_sel.workspace_id = p_workspace_id
    and t_sel.txn_date = p_txn_date
    and (p_account_id is null or t_sel.account_id = p_account_id)
    and t_sel.status = 'active';

  if coalesce(array_length(v_target_ids, 1), 0) = 0 then
    return 0;
  end if;

  with updated as (
    update public.transactions
    set status = 'void',
        voided_at = now(),
        voided_by = v_user_id,
        void_reason = v_reason
    where workspace_id = p_workspace_id
      and id = any(v_target_ids)
      and status = 'active'
    returning id
  )
  select coalesce(array_agg(id), array[]::uuid[])
    into v_voided_ids
  from updated;

  if coalesce(array_length(v_voided_ids, 1), 0) > 0 then
    update public.party_entries
    set status = 'void',
        voided_at = now(),
        voided_by = v_user_id,
        void_reason = v_reason
    where workspace_id = p_workspace_id
      and linked_transaction_id = any(v_voided_ids)
      and status = 'active';
  end if;

  return coalesce(array_length(v_voided_ids, 1), 0);
end;
$$;

-- Owner-only atomic reset of all workspace ledger entries, party entries, imports, and closed days.
-- Preserves workspace, accounts, categories, and audit history.
create or replace function public.reset_workspace_data(
  p_workspace_id uuid,
  p_confirmation_name text,
  p_reset_opening_balances boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_workspace_name text;
  v_reason text := 'Workspace data reset';
  v_reopened_days integer := 0;
  v_voided_party_entries integer := 0;
  v_voided_txns integer := 0;
begin
  if v_user_id is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if not public.has_role(p_workspace_id, array['owner']::public.member_role[]) then
    raise exception 'Only the workspace owner can reset workspace data.'
      using errcode = '42501';
  end if;

  select w.name
    into v_workspace_name
  from public.workspaces w
  where w.id = p_workspace_id;

  if v_workspace_name is null then
    raise exception 'Workspace not found.' using errcode = 'no_data_found';
  end if;

  if lower(btrim(coalesce(p_confirmation_name, ''))) <> lower(btrim(v_workspace_name)) then
    raise exception 'Workspace name confirmation does not match.'
      using errcode = 'check_violation';
  end if;

  -- 1. Reopen any closed days first so transaction updates pass enforce_transaction_rules.
  update public.daily_closings
  set is_closed = false,
      reopened_by = v_user_id,
      reopened_at = now(),
      reopen_reason = v_reason
  where workspace_id = p_workspace_id
    and is_closed = true;
  get diagnostics v_reopened_days = row_count;

  -- 2. Void all active party ledger entries.
  update public.party_entries
  set status = 'void',
      voided_at = now(),
      voided_by = v_user_id,
      void_reason = v_reason
  where workspace_id = p_workspace_id
    and status = 'active';
  get diagnostics v_voided_party_entries = row_count;

  -- 3. Void all active ledger transactions.
  update public.transactions
  set status = 'void',
      voided_at = now(),
      voided_by = v_user_id,
      void_reason = v_reason
  where workspace_id = p_workspace_id
    and status = 'active';
  get diagnostics v_voided_txns = row_count;

  -- 4. Mark active import batches voided.
  update public.import_batches
  set status = 'void',
      voided_at = now(),
      voided_by = v_user_id
  where workspace_id = p_workspace_id
    and status = 'active';

  -- 5. Optionally zero account opening balances so the business starts cleanly at 0.
  if coalesce(p_reset_opening_balances, true) then
    update public.accounts
    set opening_balance_paise = 0
    where workspace_id = p_workspace_id
      and opening_balance_paise <> 0;
  end if;

  return jsonb_build_object(
    'voided_transactions', v_voided_txns,
    'voided_party_entries', v_voided_party_entries,
    'reopened_days', v_reopened_days
  );
end;
$$;

revoke all on function public.bulk_void_transactions(uuid, uuid[], text) from public;
revoke all on function public.void_transactions_by_date(uuid, date, text, uuid) from public;
revoke all on function public.reset_workspace_data(uuid, text, boolean) from public;

grant execute on function public.bulk_void_transactions(uuid, uuid[], text) to authenticated, service_role;
grant execute on function public.void_transactions_by_date(uuid, date, text, uuid) to authenticated, service_role;
grant execute on function public.reset_workspace_data(uuid, text, boolean) to authenticated, service_role;
