-- Ledgr Core Schema, RLS, Audit Triggers, Atomic RPCs, and Security-Invoker Views
-- All monetary values are stored as exact integer paise (bigint).
-- All dates (txn_date, closing_date) are calendar dates evaluated in Asia/Kolkata.

-- ============================================================================
-- 1. ENUMS
-- ============================================================================

create type public.member_role as enum ('owner', 'admin', 'staff', 'viewer');
create type public.account_kind as enum ('cash', 'upi', 'bank', 'other');
create type public.txn_direction as enum ('in', 'out');
create type public.txn_status as enum ('active', 'void');
create type public.category_kind as enum ('income', 'expense');

-- ============================================================================
-- 2. TABLES
-- ============================================================================

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  preferred_language text not null default 'en' check (preferred_language in ('en', 'hi')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is 'User profile linked 1:1 with auth.users.';

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  currency text not null default 'INR' check (char_length(btrim(currency)) = 3),
  fy_start_month smallint not null default 4 check (fy_start_month between 1 and 12),
  staff_backdate_days integer not null default 0 check (staff_backdate_days between 0 and 365),
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.workspaces is 'Business/ledger workspace tenant boundary.';
comment on column public.workspaces.fy_start_month is 'Financial year starting month (4 = April for India).';
comment on column public.workspaces.staff_backdate_days is 'Max days in the past staff can date new transactions (Asia/Kolkata).';

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.member_role not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

-- v1 enforces exactly one owner per workspace.
create unique index uq_workspace_single_owner
  on public.workspace_members (workspace_id)
  where role = 'owner';

create index idx_workspace_members_user_id
  on public.workspace_members (user_id, workspace_id);

comment on table public.workspace_members is 'User membership and RBAC role per workspace.';

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  kind public.account_kind not null,
  opening_balance_paise bigint not null default 0,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_accounts_workspace_name unique (workspace_id, name)
);

create unique index uq_accounts_workspace_name_ci
  on public.accounts (workspace_id, lower(btrim(name)));

create index idx_accounts_workspace_sort
  on public.accounts (workspace_id, sort_order, created_at);

comment on table public.accounts is 'Configurable cash, UPI, bank, and custom accounts per workspace.';
comment on column public.accounts.opening_balance_paise is 'Initial account balance in paise; locked once the account has transactions.';

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  kind public.category_kind not null,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_categories_workspace_kind_name unique (workspace_id, kind, name)
);

create unique index uq_categories_workspace_kind_name_ci
  on public.categories (workspace_id, kind, lower(btrim(name)));

create index idx_categories_workspace_kind_sort
  on public.categories (workspace_id, kind, sort_order, created_at);

comment on table public.categories is 'Configurable income and expense heads per workspace.';

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete restrict,
  account_id uuid not null references public.accounts (id) on delete restrict,
  txn_date date not null,
  direction public.txn_direction not null,
  amount_paise bigint not null check (amount_paise > 0),
  category_id uuid null references public.categories (id) on delete restrict,
  party_id uuid null,
  note text not null default '' check (char_length(note) <= 500),
  transfer_group_id uuid null,
  status public.txn_status not null default 'active',
  voided_at timestamptz null,
  voided_by uuid null references auth.users (id) on delete restrict,
  void_reason text null check (void_reason is null or char_length(btrim(void_reason)) between 1 and 250),
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_transactions_void_consistency check (
    (
      status = 'active'
      and voided_at is null
      and voided_by is null
      and void_reason is null
    )
    or (
      status = 'void'
      and voided_at is not null
      and voided_by is not null
      and void_reason is not null
      and char_length(btrim(void_reason)) > 0
    )
  ),
  constraint chk_transactions_transfer_no_category check (
    transfer_group_id is null or category_id is null
  )
);

create index idx_transactions_keyset
  on public.transactions (workspace_id, txn_date desc, created_at desc, id desc);

create index idx_transactions_account_date
  on public.transactions (workspace_id, account_id, txn_date);

create index idx_transactions_transfer_group
  on public.transactions (transfer_group_id)
  where transfer_group_id is not null;

comment on table public.transactions is 'Append-only ledger entries in integer paise. Never hard-deleted.';
comment on column public.transactions.transfer_group_id is 'Shared UUID linking the out and in legs of an atomic account transfer.';

create table public.daily_closings (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete restrict,
  account_id uuid not null references public.accounts (id) on delete restrict,
  closing_date date not null,
  expected_paise bigint not null,
  counted_paise bigint not null check (counted_paise >= 0),
  difference_paise bigint generated always as (counted_paise - expected_paise) stored,
  note text not null default '' check (char_length(note) <= 500),
  is_closed boolean not null default true,
  closed_by uuid not null references auth.users (id) on delete restrict,
  closed_at timestamptz not null default now(),
  reopened_by uuid null references auth.users (id) on delete restrict,
  reopened_at timestamptz null,
  reopen_reason text null check (reopen_reason is null or char_length(btrim(reopen_reason)) between 1 and 250),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_daily_closings_ws_account_date unique (workspace_id, account_id, closing_date),
  constraint chk_daily_closings_state check (
    (
      is_closed = true
      and reopened_by is null
      and reopened_at is null
      and reopen_reason is null
    )
    or (
      is_closed = false
      and reopened_by is not null
      and reopened_at is not null
      and reopen_reason is not null
      and char_length(btrim(reopen_reason)) > 0
    )
  )
);

create index idx_daily_closings_ws_date
  on public.daily_closings (workspace_id, closing_date desc);

comment on table public.daily_closings is 'Daily physical cash/account reconciliation snapshot and day lock state.';

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete restrict,
  actor_id uuid null references auth.users (id) on delete set null,
  entity_type text not null,
  entity_id uuid not null,
  action text not null,
  before jsonb null,
  after jsonb null,
  created_at timestamptz not null default now()
);

create index idx_audit_log_ws_created
  on public.audit_log (workspace_id, created_at desc, id desc);

create index idx_audit_log_entity
  on public.audit_log (workspace_id, entity_type, entity_id);

comment on table public.audit_log is 'Immutable append-only audit trail written by database triggers and RPCs.';

-- ============================================================================
-- 3. SECURITY DEFINER HELPERS
-- ============================================================================

create or replace function public.ist_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (timezone('Asia/Kolkata', now()))::date;
$$;

create or replace function public.is_workspace_member(ws_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members wm
    where wm.workspace_id = ws_id
      and wm.user_id = auth.uid()
  );
$$;

create or replace function public.workspace_role(ws_id uuid)
returns public.member_role
language sql
stable
security definer
set search_path = ''
as $$
  select wm.role
  from public.workspace_members wm
  where wm.workspace_id = ws_id
    and wm.user_id = auth.uid()
  limit 1;
$$;

create or replace function public.has_role(ws_id uuid, allowed_roles public.member_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members wm
    where wm.workspace_id = ws_id
      and wm.user_id = auth.uid()
      and wm.role = any (allowed_roles)
  );
$$;

revoke all on function public.ist_today() from public, anon;
revoke all on function public.is_workspace_member(uuid) from public, anon;
revoke all on function public.workspace_role(uuid) from public, anon;
revoke all on function public.has_role(uuid, public.member_role[]) from public, anon;

grant execute on function public.ist_today() to authenticated;
grant execute on function public.is_workspace_member(uuid) to authenticated;
grant execute on function public.workspace_role(uuid) to authenticated;
grant execute on function public.has_role(uuid, public.member_role[]) to authenticated;

-- ============================================================================
-- 4. TRIGGERS (TIMESTAMPS, SIGNUP, IMMUTABILITY, BUSINESS RULES, AUDIT)
-- ============================================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger trg_workspaces_updated_at
  before update on public.workspaces
  for each row execute function public.set_updated_at();

create trigger trg_workspace_members_updated_at
  before update on public.workspace_members
  for each row execute function public.set_updated_at();

create trigger trg_accounts_updated_at
  before update on public.accounts
  for each row execute function public.set_updated_at();

create trigger trg_categories_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();

create trigger trg_transactions_updated_at
  before update on public.transactions
  for each row execute function public.set_updated_at();

create trigger trg_daily_closings_updated_at
  before update on public.daily_closings
  for each row execute function public.set_updated_at();

-- Auto-create profile row when a new auth user signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    left(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 120)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger trg_auth_users_create_profile
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Never allow hard deletion of transactions.
create or replace function public.prevent_transaction_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Transactions cannot be hard-deleted; use void_transaction instead.'
    using errcode = '42501';
end;
$$;

create trigger trg_transactions_no_delete
  before delete on public.transactions
  for each row execute function public.prevent_transaction_delete();

-- Never allow update or delete on audit_log.
create or replace function public.prevent_audit_log_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_log is append-only and immutable.'
    using errcode = '42501';
end;
$$;

create trigger trg_audit_log_immutable
  before update or delete on public.audit_log
  for each row execute function public.prevent_audit_log_mutation();

-- Prevent changing opening balance once an account has any transaction.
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
    ) then
      raise exception 'Opening balance cannot be edited after transactions exist on this account.'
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

create trigger trg_accounts_protect_opening_balance
  before update on public.accounts
  for each row execute function public.prevent_opening_balance_edit_after_txns();

-- Enforce transaction integrity: workspace ownership, category direction, closed days, staff backdate window.
create or replace function public.enforce_transaction_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_account_ws uuid;
  v_account_active boolean;
  v_cat_ws uuid;
  v_cat_kind public.category_kind;
  v_role public.member_role;
  v_backdate_days integer;
  v_today_ist date;
begin
  -- Protect immutable identity/audit columns on update.
  if tg_op = 'UPDATE' then
    if new.id is distinct from old.id
      or new.workspace_id is distinct from old.workspace_id
      or new.created_by is distinct from old.created_by
      or new.created_at is distinct from old.created_at
      or new.transfer_group_id is distinct from old.transfer_group_id then
      raise exception 'Immutable transaction columns cannot be modified.'
        using errcode = '42501';
    end if;
  end if;

  -- Verify account belongs to the same workspace (and is active on insert).
  select a.workspace_id, a.is_active
    into v_account_ws, v_account_active
  from public.accounts a
  where a.id = new.account_id;

  if v_account_ws is null or v_account_ws <> new.workspace_id then
    raise exception 'Account does not belong to this workspace.'
      using errcode = 'foreign_key_violation';
  end if;

  if tg_op = 'INSERT' and not v_account_active then
    raise exception 'Cannot add transactions to an archived account.'
      using errcode = 'check_violation';
  end if;

  -- Verify category belongs to workspace and matches direction.
  if new.category_id is not null then
    select c.workspace_id, c.kind
      into v_cat_ws, v_cat_kind
    from public.categories c
    where c.id = new.category_id;

    if v_cat_ws is null or v_cat_ws <> new.workspace_id then
      raise exception 'Category does not belong to this workspace.'
        using errcode = 'foreign_key_violation';
    end if;

    if (new.direction = 'in' and v_cat_kind <> 'income')
      or (new.direction = 'out' and v_cat_kind <> 'expense') then
      raise exception 'Category kind does not match transaction direction.'
        using errcode = 'check_violation';
    end if;
  end if;

  -- Block mutations on closed days (must reopen day first).
  if exists (
    select 1
    from public.daily_closings dc
    where dc.workspace_id = new.workspace_id
      and dc.account_id = new.account_id
      and dc.closing_date = new.txn_date
      and dc.is_closed = true
  ) then
    raise exception 'This day is closed for the selected account. Reopen the day before modifying entries.'
      using errcode = 'check_violation';
  end if;

  if tg_op = 'UPDATE' and (old.txn_date is distinct from new.txn_date or old.account_id is distinct from new.account_id) then
    if exists (
      select 1
      from public.daily_closings dc
      where dc.workspace_id = old.workspace_id
        and dc.account_id = old.account_id
        and dc.closing_date = old.txn_date
        and dc.is_closed = true
    ) then
      raise exception 'Cannot move an entry out of a closed day. Reopen the day first.'
        using errcode = 'check_violation';
    end if;
  end if;

  -- Enforce staff backdate limit on INSERT (evaluated in Asia/Kolkata).
  if tg_op = 'INSERT' and auth.uid() is not null then
    select wm.role into v_role
    from public.workspace_members wm
    where wm.workspace_id = new.workspace_id
      and wm.user_id = auth.uid();

    if v_role = 'staff' then
      select w.staff_backdate_days into v_backdate_days
      from public.workspaces w
      where w.id = new.workspace_id;

      v_today_ist := public.ist_today();

      if new.txn_date > v_today_ist then
        raise exception 'Staff cannot create future-dated transactions.'
          using errcode = 'check_violation';
      end if;

      if new.txn_date < (v_today_ist - coalesce(v_backdate_days, 0)) then
        raise exception 'Transaction date exceeds workspace staff backdate limit.'
          using errcode = 'check_violation';
      end if;
    end if;
  end if;

  return new;
end;
$$;

create trigger trg_transactions_enforce_rules
  before insert or update on public.transactions
  for each row execute function public.enforce_transaction_rules();

-- Append-only audit trigger for workspace entities.
create or replace function public.write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace_id uuid;
  v_entity_id uuid;
  v_action text;
  v_before jsonb;
  v_after jsonb;
  v_record jsonb;
begin
  if tg_op = 'INSERT' then
    v_before := null;
    v_after := to_jsonb(new);
    v_action := case when tg_table_name = 'daily_closings' then 'close' else 'insert' end;
  elsif tg_op = 'UPDATE' then
    v_before := to_jsonb(old);
    v_after := to_jsonb(new);

    if tg_table_name = 'transactions'
      and v_before ->> 'status' = 'active'
      and v_after ->> 'status' = 'void' then
      v_action := 'void';
    elsif tg_table_name = 'daily_closings'
      and v_before ->> 'is_closed' = 'true'
      and v_after ->> 'is_closed' = 'false' then
      v_action := 'reopen';
    elsif tg_table_name = 'daily_closings'
      and v_before ->> 'is_closed' = 'false'
      and v_after ->> 'is_closed' = 'true' then
      v_action := 'close';
    else
      v_action := 'update';
    end if;
  elsif tg_op = 'DELETE' then
    v_before := to_jsonb(old);
    v_after := null;
    v_action := 'delete';
  end if;

  v_record := coalesce(v_after, v_before);
  v_workspace_id := case
    when tg_table_name = 'workspaces' then (v_record ->> 'id')::uuid
    else (v_record ->> 'workspace_id')::uuid
  end;
  v_entity_id := case
    when tg_table_name = 'workspace_members' then (v_record ->> 'user_id')::uuid
    else (v_record ->> 'id')::uuid
  end;

  insert into public.audit_log (
    workspace_id,
    actor_id,
    entity_type,
    entity_id,
    action,
    before,
    after
  ) values (
    v_workspace_id,
    auth.uid(),
    tg_table_name,
    v_entity_id,
    v_action,
    v_before,
    v_after
  );

  return coalesce(new, old);
end;
$$;

create trigger trg_audit_workspaces
  after insert or update on public.workspaces
  for each row execute function public.write_audit_log();

create trigger trg_audit_workspace_members
  after insert or update or delete on public.workspace_members
  for each row execute function public.write_audit_log();

create trigger trg_audit_accounts
  after insert or update or delete on public.accounts
  for each row execute function public.write_audit_log();

create trigger trg_audit_categories
  after insert or update or delete on public.categories
  for each row execute function public.write_audit_log();

create trigger trg_audit_transactions
  after insert or update on public.transactions
  for each row execute function public.write_audit_log();

create trigger trg_audit_daily_closings
  after insert or update on public.daily_closings
  for each row execute function public.write_audit_log();

-- ============================================================================
-- 5. ATOMIC RPC FUNCTIONS
-- ============================================================================

-- Creates a workspace, assigns caller as owner, seeds accounts and default categories.
create or replace function public.create_workspace(
  p_name text,
  p_opening_cash_paise bigint default 0,
  p_accounts jsonb default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_trimmed_name text := btrim(coalesce(p_name, ''));
  v_workspace_id uuid;
  v_item jsonb;
  v_idx integer := 1;
  v_acc_name text;
  v_acc_kind public.account_kind;
  v_acc_opening bigint;
begin
  if v_user_id is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if char_length(v_trimmed_name) < 1 or char_length(v_trimmed_name) > 120 then
    raise exception 'Workspace name must be between 1 and 120 characters.'
      using errcode = 'check_violation';
  end if;

  if p_opening_cash_paise is null or p_opening_cash_paise < 0 then
    raise exception 'Opening cash balance cannot be negative.'
      using errcode = 'check_violation';
  end if;

  insert into public.workspaces (name, created_by)
  values (v_trimmed_name, v_user_id)
  returning id into v_workspace_id;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_workspace_id, v_user_id, 'owner');

  if p_accounts is not null and jsonb_typeof(p_accounts) = 'array' and jsonb_array_length(p_accounts) > 0 then
    for v_item in select value from jsonb_array_elements(p_accounts)
    loop
      v_acc_name := btrim(coalesce(v_item ->> 'name', ''));
      v_acc_kind := coalesce((v_item ->> 'kind')::public.account_kind, 'other');
      v_acc_opening := coalesce((v_item ->> 'opening_balance_paise')::bigint, 0);

      if char_length(v_acc_name) < 1 or char_length(v_acc_name) > 120 then
        raise exception 'Account name must be between 1 and 120 characters.'
          using errcode = 'check_violation';
      end if;

      if v_acc_opening < 0 then
        raise exception 'Account opening balance cannot be negative.'
          using errcode = 'check_violation';
      end if;

      insert into public.accounts (
        workspace_id, name, kind, opening_balance_paise, sort_order, created_by
      ) values (
        v_workspace_id, v_acc_name, v_acc_kind, v_acc_opening, v_idx, v_user_id
      );

      v_idx := v_idx + 1;
    end loop;
  else
    insert into public.accounts (workspace_id, name, kind, opening_balance_paise, sort_order, created_by)
    values
      (v_workspace_id, 'Cash', 'cash', p_opening_cash_paise, 1, v_user_id),
      (v_workspace_id, 'UPI', 'upi', 0, 2, v_user_id),
      (v_workspace_id, 'Bank', 'bank', 0, 3, v_user_id);
  end if;

  insert into public.categories (workspace_id, name, kind, sort_order, created_by)
  values
    (v_workspace_id, 'Sales', 'income', 1, v_user_id),
    (v_workspace_id, 'Other income', 'income', 2, v_user_id),
    (v_workspace_id, 'Rent', 'expense', 1, v_user_id),
    (v_workspace_id, 'Salary', 'expense', 2, v_user_id),
    (v_workspace_id, 'Utilities', 'expense', 3, v_user_id),
    (v_workspace_id, 'Transport', 'expense', 4, v_user_id),
    (v_workspace_id, 'Food', 'expense', 5, v_user_id),
    (v_workspace_id, 'Supplies', 'expense', 6, v_user_id),
    (v_workspace_id, 'Other', 'expense', 7, v_user_id);

  return v_workspace_id;
end;
$$;

-- Atomically records an account-to-account transfer as two linked transactions.
create or replace function public.create_transfer(
  p_workspace_id uuid,
  p_from_account_id uuid,
  p_to_account_id uuid,
  p_amount_paise bigint,
  p_txn_date date,
  p_note text default ''
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_group_id uuid := gen_random_uuid();
  v_note text := left(btrim(coalesce(p_note, '')), 500);
begin
  if v_user_id is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if not public.has_role(p_workspace_id, array['owner', 'admin', 'staff']::public.member_role[]) then
    raise exception 'Insufficient permissions to create a transfer.' using errcode = '42501';
  end if;

  if p_from_account_id is null or p_to_account_id is null or p_from_account_id = p_to_account_id then
    raise exception 'Source and destination accounts must differ.' using errcode = 'check_violation';
  end if;

  if p_amount_paise is null or p_amount_paise <= 0 then
    raise exception 'Transfer amount must be positive.' using errcode = 'check_violation';
  end if;

  insert into public.transactions (
    workspace_id, account_id, txn_date, direction, amount_paise, category_id, note, transfer_group_id, created_by
  ) values
    (p_workspace_id, p_from_account_id, p_txn_date, 'out', p_amount_paise, null, v_note, v_group_id, v_user_id),
    (p_workspace_id, p_to_account_id, p_txn_date, 'in', p_amount_paise, null, v_note, v_group_id, v_user_id);

  return v_group_id;
end;
$$;

-- Voids a transaction (and its linked transfer leg if applicable). Owner/admin only.
create or replace function public.void_transaction(
  p_transaction_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_reason text := btrim(coalesce(p_reason, ''));
  v_ws_id uuid;
  v_transfer_group_id uuid;
  v_status public.txn_status;
begin
  if v_user_id is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if char_length(v_reason) < 1 or char_length(v_reason) > 250 then
    raise exception 'Void reason must be between 1 and 250 characters.'
      using errcode = 'check_violation';
  end if;

  select t.workspace_id, t.transfer_group_id, t.status
    into v_ws_id, v_transfer_group_id, v_status
  from public.transactions t
  where t.id = p_transaction_id;

  if v_ws_id is null then
    raise exception 'Transaction not found.' using errcode = 'no_data_found';
  end if;

  if not public.has_role(v_ws_id, array['owner', 'admin']::public.member_role[]) then
    raise exception 'Only workspace owners or admins can void transactions.'
      using errcode = '42501';
  end if;

  if v_status = 'void' then
    raise exception 'Transaction is already voided.' using errcode = 'check_violation';
  end if;

  if v_transfer_group_id is not null then
    update public.transactions
    set status = 'void',
        voided_at = now(),
        voided_by = v_user_id,
        void_reason = v_reason
    where workspace_id = v_ws_id
      and transfer_group_id = v_transfer_group_id
      and status = 'active';
  else
    update public.transactions
    set status = 'void',
        voided_at = now(),
        voided_by = v_user_id,
        void_reason = v_reason
    where id = p_transaction_id
      and status = 'active';
  end if;
end;
$$;

-- Atomically computes expected closing balance for an account on a date and locks the day.
create or replace function public.close_day(
  p_workspace_id uuid,
  p_account_id uuid,
  p_closing_date date,
  p_counted_paise bigint,
  p_note text default ''
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_note text := left(btrim(coalesce(p_note, '')), 500);
  v_opening_paise bigint;
  v_net_paise bigint;
  v_expected_paise bigint;
  v_existing_id uuid;
  v_existing_closed boolean;
  v_closing_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if not public.has_role(p_workspace_id, array['owner', 'admin']::public.member_role[]) then
    raise exception 'Only workspace owners or admins can close a day.' using errcode = '42501';
  end if;

  if p_counted_paise is null or p_counted_paise < 0 then
    raise exception 'Counted amount cannot be negative.' using errcode = 'check_violation';
  end if;

  select a.opening_balance_paise
    into v_opening_paise
  from public.accounts a
  where a.id = p_account_id
    and a.workspace_id = p_workspace_id;

  if v_opening_paise is null then
    raise exception 'Account not found in workspace.' using errcode = 'foreign_key_violation';
  end if;

  select coalesce(
    sum(case when t.direction = 'in' then t.amount_paise else -t.amount_paise end),
    0
  )::bigint
    into v_net_paise
  from public.transactions t
  where t.workspace_id = p_workspace_id
    and t.account_id = p_account_id
    and t.status = 'active'
    and t.txn_date <= p_closing_date;

  v_expected_paise := v_opening_paise + v_net_paise;

  select dc.id, dc.is_closed
    into v_existing_id, v_existing_closed
  from public.daily_closings dc
  where dc.workspace_id = p_workspace_id
    and dc.account_id = p_account_id
    and dc.closing_date = p_closing_date;

  if v_existing_id is not null and v_existing_closed then
    raise exception 'This day is already closed.' using errcode = 'unique_violation';
  end if;

  if v_existing_id is not null then
    update public.daily_closings
    set expected_paise = v_expected_paise,
        counted_paise = p_counted_paise,
        note = v_note,
        is_closed = true,
        closed_by = v_user_id,
        closed_at = now(),
        reopened_by = null,
        reopened_at = null,
        reopen_reason = null
    where id = v_existing_id
    returning id into v_closing_id;
  else
    insert into public.daily_closings (
      workspace_id, account_id, closing_date, expected_paise, counted_paise, note, is_closed, closed_by
    ) values (
      p_workspace_id, p_account_id, p_closing_date, v_expected_paise, p_counted_paise, v_note, true, v_user_id
    )
    returning id into v_closing_id;
  end if;

  return v_closing_id;
end;
$$;

-- Reopens a closed day for corrections (owner/admin only, audited).
create or replace function public.reopen_day(
  p_closing_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_reason text := btrim(coalesce(p_reason, ''));
  v_ws_id uuid;
  v_is_closed boolean;
begin
  if v_user_id is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if char_length(v_reason) < 1 or char_length(v_reason) > 250 then
    raise exception 'Reopen reason must be between 1 and 250 characters.'
      using errcode = 'check_violation';
  end if;

  select dc.workspace_id, dc.is_closed
    into v_ws_id, v_is_closed
  from public.daily_closings dc
  where dc.id = p_closing_id;

  if v_ws_id is null then
    raise exception 'Daily closing record not found.' using errcode = 'no_data_found';
  end if;

  if not public.has_role(v_ws_id, array['owner', 'admin']::public.member_role[]) then
    raise exception 'Only workspace owners or admins can reopen a day.'
      using errcode = '42501';
  end if;

  if not v_is_closed then
    raise exception 'This day is already open.' using errcode = 'check_violation';
  end if;

  update public.daily_closings
  set is_closed = false,
      reopened_by = v_user_id,
      reopened_at = now(),
      reopen_reason = v_reason
  where id = p_closing_id;
end;
$$;

revoke all on function public.create_workspace(text, bigint, jsonb) from public, anon;
revoke all on function public.create_transfer(uuid, uuid, uuid, bigint, date, text) from public, anon;
revoke all on function public.void_transaction(uuid, text) from public, anon;
revoke all on function public.close_day(uuid, uuid, date, bigint, text) from public, anon;
revoke all on function public.reopen_day(uuid, text) from public, anon;

grant execute on function public.create_workspace(text, bigint, jsonb) to authenticated;
grant execute on function public.create_transfer(uuid, uuid, uuid, bigint, date, text) to authenticated;
grant execute on function public.void_transaction(uuid, text) to authenticated;
grant execute on function public.close_day(uuid, uuid, date, bigint, text) to authenticated;
grant execute on function public.reopen_day(uuid, text) to authenticated;

-- ============================================================================
-- 6. SECURITY-INVOKER VIEWS
-- ============================================================================

create view public.account_balances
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
  )::bigint as current_balance_paise
from public.accounts a
left join public.transactions t on t.account_id = a.id
group by a.id;

create view public.daily_summary
with (security_invoker = true)
as
with daily_activity as (
  select
    t.workspace_id,
    t.account_id,
    t.txn_date as summary_date,
    coalesce(sum(case when t.status = 'active' and t.direction = 'in' then t.amount_paise else 0 end), 0)::bigint as in_paise,
    coalesce(sum(case when t.status = 'active' and t.direction = 'out' then t.amount_paise else 0 end), 0)::bigint as out_paise
  from public.transactions t
  where t.status = 'active'
  group by t.workspace_id, t.account_id, t.txn_date
),
all_dates as (
  select workspace_id, account_id, summary_date from daily_activity
  union
  select workspace_id, account_id, closing_date as summary_date from public.daily_closings
),
daily_with_net as (
  select
    d.workspace_id,
    d.account_id,
    d.summary_date,
    a.opening_balance_paise,
    coalesce(da.in_paise, 0)::bigint as in_paise,
    coalesce(da.out_paise, 0)::bigint as out_paise,
    (coalesce(da.in_paise, 0) - coalesce(da.out_paise, 0))::bigint as net_paise
  from all_dates d
  join public.accounts a on a.id = d.account_id
  left join daily_activity da
    on da.workspace_id = d.workspace_id
   and da.account_id = d.account_id
   and da.summary_date = d.summary_date
)
select
  dn.workspace_id,
  dn.account_id,
  dn.summary_date,
  (
    dn.opening_balance_paise
    + coalesce(
      sum(dn.net_paise) over (
        partition by dn.workspace_id, dn.account_id
        order by dn.summary_date
        rows between unbounded preceding and 1 preceding
      ),
      0
    )
  )::bigint as opening_paise,
  dn.in_paise,
  dn.out_paise,
  (
    dn.opening_balance_paise
    + coalesce(
      sum(dn.net_paise) over (
        partition by dn.workspace_id, dn.account_id
        order by dn.summary_date
        rows between unbounded preceding and current row
      ),
      0
    )
  )::bigint as expected_closing_paise,
  dc.id as closing_id,
  dc.is_closed,
  dc.counted_paise,
  dc.difference_paise
from daily_with_net dn
left join public.daily_closings dc
  on dc.workspace_id = dn.workspace_id
 and dc.account_id = dn.account_id
 and dc.closing_date = dn.summary_date;

create view public.monthly_category_totals
with (security_invoker = true)
as
select
  t.workspace_id,
  date_trunc('month', t.txn_date)::date as month_start,
  c.id as category_id,
  c.name as category_name,
  c.kind as category_kind,
  t.direction,
  coalesce(sum(t.amount_paise), 0)::bigint as total_paise,
  count(*)::bigint as txn_count
from public.transactions t
left join public.categories c on c.id = t.category_id
where t.status = 'active'
  and t.transfer_group_id is null
group by t.workspace_id, date_trunc('month', t.txn_date)::date, c.id, c.name, c.kind, t.direction;

-- ============================================================================
-- 7. ROW LEVEL SECURITY (RLS)
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.accounts enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.daily_closings enable row level security;
alter table public.audit_log enable row level security;

-- profiles: users can read and update only their own profile.
create policy profiles_select_own
  on public.profiles for select
  to authenticated
  using (id = auth.uid());

create policy profiles_update_own
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- workspaces: members can read; only owner can update/delete; insert goes via create_workspace RPC.
create policy workspaces_select_member
  on public.workspaces for select
  to authenticated
  using (public.is_workspace_member(id));

create policy workspaces_update_owner
  on public.workspaces for update
  to authenticated
  using (public.has_role(id, array['owner']::public.member_role[]))
  with check (public.has_role(id, array['owner']::public.member_role[]));

create policy workspaces_delete_owner
  on public.workspaces for delete
  to authenticated
  using (public.has_role(id, array['owner']::public.member_role[]));

-- workspace_members: members can read; mutations happen only via RPCs.
create policy workspace_members_select_member
  on public.workspace_members for select
  to authenticated
  using (public.is_workspace_member(workspace_id));

-- accounts: all members read; owner/admin manage.
create policy accounts_select_member
  on public.accounts for select
  to authenticated
  using (public.is_workspace_member(workspace_id));

create policy accounts_insert_admin
  on public.accounts for insert
  to authenticated
  with check (
    public.has_role(workspace_id, array['owner', 'admin']::public.member_role[])
    and created_by = auth.uid()
  );

create policy accounts_update_admin
  on public.accounts for update
  to authenticated
  using (public.has_role(workspace_id, array['owner', 'admin']::public.member_role[]))
  with check (public.has_role(workspace_id, array['owner', 'admin']::public.member_role[]));

create policy accounts_delete_admin
  on public.accounts for delete
  to authenticated
  using (public.has_role(workspace_id, array['owner', 'admin']::public.member_role[]));

-- categories: all members read; owner/admin manage.
create policy categories_select_member
  on public.categories for select
  to authenticated
  using (public.is_workspace_member(workspace_id));

create policy categories_insert_admin
  on public.categories for insert
  to authenticated
  with check (
    public.has_role(workspace_id, array['owner', 'admin']::public.member_role[])
    and created_by = auth.uid()
  );

create policy categories_update_admin
  on public.categories for update
  to authenticated
  using (public.has_role(workspace_id, array['owner', 'admin']::public.member_role[]))
  with check (public.has_role(workspace_id, array['owner', 'admin']::public.member_role[]));

create policy categories_delete_admin
  on public.categories for delete
  to authenticated
  using (public.has_role(workspace_id, array['owner', 'admin']::public.member_role[]));

-- transactions: all members read (per Q6); owner/admin/staff insert (trigger enforces backdate/closed-day);
-- owner/admin update (includes void via RPC); NO delete policy for anyone.
create policy transactions_select_member
  on public.transactions for select
  to authenticated
  using (public.is_workspace_member(workspace_id));

create policy transactions_insert_writer
  on public.transactions for insert
  to authenticated
  with check (
    public.has_role(workspace_id, array['owner', 'admin', 'staff']::public.member_role[])
    and created_by = auth.uid()
    and status = 'active'
    and transfer_group_id is null
  );

create policy transactions_update_admin
  on public.transactions for update
  to authenticated
  using (public.has_role(workspace_id, array['owner', 'admin']::public.member_role[]))
  with check (public.has_role(workspace_id, array['owner', 'admin']::public.member_role[]));

-- daily_closings: all members read; writes go exclusively through close_day / reopen_day RPCs.
create policy daily_closings_select_member
  on public.daily_closings for select
  to authenticated
  using (public.is_workspace_member(workspace_id));

-- audit_log: owner/admin read only; no insert/update/delete policies for clients.
create policy audit_log_select_admin
  on public.audit_log for select
  to authenticated
  using (public.has_role(workspace_id, array['owner', 'admin']::public.member_role[]));
