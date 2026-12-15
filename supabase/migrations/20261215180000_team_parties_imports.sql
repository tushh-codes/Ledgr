-- Phase 7 (Team Invites & Member RPCs) + Phase 8 (Parties/Khata & Excel Import Batches)

-- ============================================================================
-- 1. WORKSPACE INVITES & TEAM MANAGEMENT
-- ============================================================================

create table public.workspace_invites (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  email text not null check (char_length(btrim(email)) between 3 and 254),
  role public.member_role not null check (role in ('admin', 'staff', 'viewer')),
  token_hash text not null unique,
  expires_at timestamptz not null,
  accepted_at timestamptz null,
  accepted_by uuid null references auth.users (id) on delete set null,
  revoked_at timestamptz null,
  invited_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default now()
);

create index idx_workspace_invites_ws
  on public.workspace_invites (workspace_id, created_at desc);

alter table public.workspace_invites enable row level security;

create policy workspace_invites_select_owner
  on public.workspace_invites for select
  to authenticated
  using (public.has_role(workspace_id, array['owner']::public.member_role[]));

create policy workspace_invites_update_owner
  on public.workspace_invites for update
  to authenticated
  using (public.has_role(workspace_id, array['owner']::public.member_role[]))
  with check (public.has_role(workspace_id, array['owner']::public.member_role[]));

create trigger trg_audit_workspace_invites
  after insert or update on public.workspace_invites
  for each row execute function public.write_audit_log();

-- Lists workspace members with profile name and email (members only).
create or replace function public.list_workspace_members(p_workspace_id uuid)
returns table (
  user_id uuid,
  email text,
  full_name text,
  role public.member_role,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.is_workspace_member(p_workspace_id) then
    raise exception 'Insufficient permissions to view workspace members.'
      using errcode = '42501';
  end if;

  return query
  select
    wm.user_id,
    coalesce(u.email::text, '') as email,
    coalesce(p.full_name, '') as full_name,
    wm.role,
    wm.created_at
  from public.workspace_members wm
  left join public.profiles p on p.id = wm.user_id
  left join auth.users u on u.id = wm.user_id
  where wm.workspace_id = p_workspace_id
  order by
    case wm.role
      when 'owner' then 1
      when 'admin' then 2
      when 'staff' then 3
      else 4
    end,
    wm.created_at asc;
end;
$$;

-- Accepts a hashed invite token if unexpired, unrevoked, and email matches caller.
create or replace function public.accept_workspace_invite(p_token_hash text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_user_email text;
  v_invite public.workspace_invites%rowtype;
begin
  if v_user_id is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  select u.email::text into v_user_email
  from auth.users u
  where u.id = v_user_id;

  select * into v_invite
  from public.workspace_invites wi
  where wi.token_hash = p_token_hash
  for update;

  if v_invite.id is null then
    raise exception 'Invite not found or invalid.' using errcode = 'no_data_found';
  end if;

  if v_invite.revoked_at is not null then
    raise exception 'This invite has been revoked.' using errcode = 'check_violation';
  end if;

  if v_invite.accepted_at is not null then
    raise exception 'This invite has already been used.' using errcode = 'check_violation';
  end if;

  if v_invite.expires_at <= now() then
    raise exception 'This invite has expired.' using errcode = 'check_violation';
  end if;

  if lower(btrim(coalesce(v_user_email, ''))) <> lower(btrim(v_invite.email)) then
    raise exception 'Signed-in email does not match the invited email.'
      using errcode = '42501';
  end if;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_invite.workspace_id, v_user_id, v_invite.role)
  on conflict (workspace_id, user_id) do nothing;

  update public.workspace_invites
  set accepted_at = now(),
      accepted_by = v_user_id
  where id = v_invite.id;

  return v_invite.workspace_id;
end;
$$;

-- Owner-only role change (protects single owner).
create or replace function public.change_member_role(
  p_workspace_id uuid,
  p_user_id uuid,
  p_new_role public.member_role
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current_role public.member_role;
begin
  if auth.uid() is null or not public.has_role(p_workspace_id, array['owner']::public.member_role[]) then
    raise exception 'Only the workspace owner can change member roles.'
      using errcode = '42501';
  end if;

  if p_new_role = 'owner' then
    raise exception 'Owner role cannot be assigned to another member.'
      using errcode = 'check_violation';
  end if;

  select wm.role into v_current_role
  from public.workspace_members wm
  where wm.workspace_id = p_workspace_id
    and wm.user_id = p_user_id;

  if v_current_role is null then
    raise exception 'Workspace member not found.' using errcode = 'no_data_found';
  end if;

  if v_current_role = 'owner' then
    raise exception 'Cannot demote the workspace owner.' using errcode = 'check_violation';
  end if;

  update public.workspace_members
  set role = p_new_role
  where workspace_id = p_workspace_id
    and user_id = p_user_id;
end;
$$;

-- Owner-only member removal (last-owner protected).
create or replace function public.remove_workspace_member(
  p_workspace_id uuid,
  p_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current_role public.member_role;
begin
  if auth.uid() is null or not public.has_role(p_workspace_id, array['owner']::public.member_role[]) then
    raise exception 'Only the workspace owner can remove members.'
      using errcode = '42501';
  end if;

  select wm.role into v_current_role
  from public.workspace_members wm
  where wm.workspace_id = p_workspace_id
    and wm.user_id = p_user_id;

  if v_current_role is null then
    raise exception 'Workspace member not found.' using errcode = 'no_data_found';
  end if;

  if v_current_role = 'owner' then
    raise exception 'Cannot remove the workspace owner.' using errcode = 'check_violation';
  end if;

  delete from public.workspace_members
  where workspace_id = p_workspace_id
    and user_id = p_user_id;
end;
$$;

-- ============================================================================
-- 2. PARTIES (KHATA) & EXCEL IMPORT BATCHES
-- ============================================================================

create type public.party_kind as enum ('customer', 'supplier', 'other');
create type public.party_entry_kind as enum ('credit_given', 'payment_received', 'opening_balance');

create table public.parties (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  phone text not null default '' check (char_length(phone) <= 20),
  kind public.party_kind not null default 'customer',
  notes text not null default '' check (char_length(notes) <= 500),
  is_active boolean not null default true,
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index uq_parties_ws_name_ci
  on public.parties (workspace_id, lower(btrim(name)));

create index idx_parties_ws_active
  on public.parties (workspace_id, is_active, name);

create trigger trg_parties_updated_at
  before update on public.parties
  for each row execute function public.set_updated_at();

create trigger trg_audit_parties
  after insert or update or delete on public.parties
  for each row execute function public.write_audit_log();

alter table public.parties enable row level security;

create policy parties_select_member
  on public.parties for select
  to authenticated
  using (public.is_workspace_member(workspace_id));

create policy parties_insert_admin
  on public.parties for insert
  to authenticated
  with check (
    public.has_role(workspace_id, array['owner', 'admin']::public.member_role[])
    and created_by = auth.uid()
  );

create policy parties_update_admin
  on public.parties for update
  to authenticated
  using (public.has_role(workspace_id, array['owner', 'admin']::public.member_role[]))
  with check (public.has_role(workspace_id, array['owner', 'admin']::public.member_role[]));

create table public.import_batches (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete restrict,
  filename text not null check (char_length(btrim(filename)) between 1 and 200),
  row_count integer not null check (row_count >= 0),
  status public.txn_status not null default 'active',
  voided_at timestamptz null,
  voided_by uuid null references auth.users (id) on delete restrict,
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default now()
);

create index idx_import_batches_ws
  on public.import_batches (workspace_id, created_at desc);

alter table public.import_batches enable row level security;

create policy import_batches_select_admin
  on public.import_batches for select
  to authenticated
  using (public.has_role(workspace_id, array['owner', 'admin']::public.member_role[]));

create trigger trg_audit_import_batches
  after insert or update on public.import_batches
  for each row execute function public.write_audit_log();

-- Link transactions to parties and import_batches.
alter table public.transactions
  add column import_batch_id uuid null references public.import_batches (id) on delete restrict;

alter table public.transactions
  add constraint transactions_party_id_fkey
  foreign key (party_id) references public.parties (id) on delete restrict;

create index idx_transactions_party
  on public.transactions (workspace_id, party_id, txn_date desc)
  where party_id is not null;

create index idx_transactions_import_batch
  on public.transactions (import_batch_id)
  where import_batch_id is not null;

create table public.party_entries (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete restrict,
  party_id uuid not null references public.parties (id) on delete restrict,
  entry_date date not null,
  kind public.party_entry_kind not null,
  amount_paise bigint not null check (amount_paise > 0),
  linked_transaction_id uuid null references public.transactions (id) on delete restrict,
  note text not null default '' check (char_length(note) <= 500),
  status public.txn_status not null default 'active',
  voided_at timestamptz null,
  voided_by uuid null references auth.users (id) on delete restrict,
  void_reason text null check (void_reason is null or char_length(btrim(void_reason)) between 1 and 250),
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_party_entries_party_date
  on public.party_entries (workspace_id, party_id, entry_date desc, created_at desc);

create trigger trg_party_entries_updated_at
  before update on public.party_entries
  for each row execute function public.set_updated_at();

create trigger trg_party_entries_no_delete
  before delete on public.party_entries
  for each row execute function public.prevent_transaction_delete();

create trigger trg_audit_party_entries
  after insert or update on public.party_entries
  for each row execute function public.write_audit_log();

alter table public.party_entries enable row level security;

create policy party_entries_select_member
  on public.party_entries for select
  to authenticated
  using (public.is_workspace_member(workspace_id));

-- Security-invoker party balances view.
create view public.party_balances
with (security_invoker = true)
as
select
  p.id as party_id,
  p.workspace_id,
  p.name,
  p.phone,
  p.kind,
  p.notes,
  p.is_active,
  coalesce(sum(case when pe.status = 'active' and pe.kind in ('credit_given', 'opening_balance') then pe.amount_paise else 0 end), 0)::bigint as credit_given_paise,
  coalesce(sum(case when pe.status = 'active' and pe.kind = 'payment_received' then pe.amount_paise else 0 end), 0)::bigint as payment_received_paise,
  (
    coalesce(sum(case when pe.status = 'active' and pe.kind in ('credit_given', 'opening_balance') then pe.amount_paise else 0 end), 0)
    - coalesce(sum(case when pe.status = 'active' and pe.kind = 'payment_received' then pe.amount_paise else 0 end), 0)
  )::bigint as outstanding_paise,
  max(case when pe.status = 'active' then pe.entry_date else null end) as last_activity_date
from public.parties p
left join public.party_entries pe on pe.party_id = p.id
group by p.id;

-- Record credit given (udhar) — optionally also records cash/account outflow if p_account_id is provided.
create or replace function public.record_credit_given(
  p_workspace_id uuid,
  p_party_id uuid,
  p_entry_date date,
  p_amount_paise bigint,
  p_note text default '',
  p_account_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_party_ws uuid;
  v_party_name text;
  v_txn_id uuid := null;
  v_entry_id uuid;
  v_note text := left(btrim(coalesce(p_note, '')), 500);
begin
  if v_user_id is null or not public.has_role(p_workspace_id, array['owner', 'admin']::public.member_role[]) then
    raise exception 'Only owners or admins can record party credit.' using errcode = '42501';
  end if;

  if p_amount_paise is null or p_amount_paise <= 0 then
    raise exception 'Amount must be positive.' using errcode = 'check_violation';
  end if;

  select p.workspace_id, p.name into v_party_ws, v_party_name
  from public.parties p
  where p.id = p_party_id;

  if v_party_ws is null or v_party_ws <> p_workspace_id then
    raise exception 'Party does not belong to this workspace.' using errcode = 'foreign_key_violation';
  end if;

  if p_account_id is not null then
    insert into public.transactions (
      workspace_id, account_id, txn_date, direction, amount_paise, party_id, note, created_by
    ) values (
      p_workspace_id,
      p_account_id,
      p_entry_date,
      'out',
      p_amount_paise,
      p_party_id,
      case when v_note = '' then 'Udhar given to ' || v_party_name else v_note end,
      v_user_id
    )
    returning id into v_txn_id;
  end if;

  insert into public.party_entries (
    workspace_id, party_id, entry_date, kind, amount_paise, linked_transaction_id, note, created_by
  ) values (
    p_workspace_id, p_party_id, p_entry_date, 'credit_given', p_amount_paise, v_txn_id, v_note, v_user_id
  )
  returning id into v_entry_id;

  return v_entry_id;
end;
$$;

-- Record party settlement (udhari vapas): atomically creates a Money In transaction + party_entries row.
create or replace function public.record_party_settlement(
  p_workspace_id uuid,
  p_party_id uuid,
  p_account_id uuid,
  p_entry_date date,
  p_amount_paise bigint,
  p_note text default ''
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_party_ws uuid;
  v_party_name text;
  v_txn_id uuid;
  v_entry_id uuid;
  v_note text := left(btrim(coalesce(p_note, '')), 500);
begin
  if v_user_id is null or not public.has_role(p_workspace_id, array['owner', 'admin']::public.member_role[]) then
    raise exception 'Only owners or admins can record party settlements.' using errcode = '42501';
  end if;

  if p_amount_paise is null or p_amount_paise <= 0 then
    raise exception 'Amount must be positive.' using errcode = 'check_violation';
  end if;

  select p.workspace_id, p.name into v_party_ws, v_party_name
  from public.parties p
  where p.id = p_party_id;

  if v_party_ws is null or v_party_ws <> p_workspace_id then
    raise exception 'Party does not belong to this workspace.' using errcode = 'foreign_key_violation';
  end if;

  insert into public.transactions (
    workspace_id, account_id, txn_date, direction, amount_paise, party_id, note, created_by
  ) values (
    p_workspace_id,
    p_account_id,
    p_entry_date,
    'in',
    p_amount_paise,
    p_party_id,
    case when v_note = '' then 'Settlement from ' || v_party_name else v_note end,
    v_user_id
  )
  returning id into v_txn_id;

  insert into public.party_entries (
    workspace_id, party_id, entry_date, kind, amount_paise, linked_transaction_id, note, created_by
  ) values (
    p_workspace_id, p_party_id, p_entry_date, 'payment_received', p_amount_paise, v_txn_id, v_note, v_user_id
  )
  returning id into v_entry_id;

  return v_entry_id;
end;
$$;

-- Void a party entry (and its linked cash/bank transaction if present).
create or replace function public.void_party_entry(
  p_entry_id uuid,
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
  v_entry public.party_entries%rowtype;
begin
  if v_user_id is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if char_length(v_reason) < 1 or char_length(v_reason) > 250 then
    raise exception 'Void reason must be between 1 and 250 characters.' using errcode = 'check_violation';
  end if;

  select * into v_entry
  from public.party_entries pe
  where pe.id = p_entry_id;

  if v_entry.id is null then
    raise exception 'Party entry not found.' using errcode = 'no_data_found';
  end if;

  if not public.has_role(v_entry.workspace_id, array['owner', 'admin']::public.member_role[]) then
    raise exception 'Only owners or admins can void party entries.' using errcode = '42501';
  end if;

  if v_entry.status = 'void' then
    raise exception 'Party entry is already voided.' using errcode = 'check_violation';
  end if;

  update public.party_entries
  set status = 'void',
      voided_at = now(),
      voided_by = v_user_id,
      void_reason = v_reason
  where id = p_entry_id;

  if v_entry.linked_transaction_id is not null then
    update public.transactions
    set status = 'void',
        voided_at = now(),
        voided_by = v_user_id,
        void_reason = v_reason
    where id = v_entry.linked_transaction_id
      and status = 'active';
  end if;
end;
$$;

-- Atomic Excel import commit RPC (owner/admin only).
create or replace function public.commit_excel_import(
  p_workspace_id uuid,
  p_filename text,
  p_rows jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_batch_id uuid;
  v_row_count integer;
  v_item jsonb;
begin
  if v_user_id is null or not public.has_role(p_workspace_id, array['owner', 'admin']::public.member_role[]) then
    raise exception 'Only owners or admins can commit Excel imports.' using errcode = '42501';
  end if;

  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then
    raise exception 'Import payload must contain at least one row.' using errcode = 'check_violation';
  end if;

  v_row_count := jsonb_array_length(p_rows);

  insert into public.import_batches (workspace_id, filename, row_count, created_by)
  values (p_workspace_id, left(btrim(p_filename), 200), v_row_count, v_user_id)
  returning id into v_batch_id;

  for v_item in select value from jsonb_array_elements(p_rows)
  loop
    insert into public.transactions (
      workspace_id,
      account_id,
      txn_date,
      direction,
      amount_paise,
      category_id,
      note,
      import_batch_id,
      created_by
    ) values (
      p_workspace_id,
      (v_item ->> 'accountId')::uuid,
      (v_item ->> 'txnDate')::date,
      (v_item ->> 'direction')::public.txn_direction,
      (v_item ->> 'amountPaise')::bigint,
      nullif(v_item ->> 'categoryId', '')::uuid,
      left(coalesce(v_item ->> 'note', ''), 500),
      v_batch_id,
      v_user_id
    );
  end loop;

  return v_batch_id;
end;
$$;

-- Undo (void) an entire Excel import batch atomically (owner/admin only).
create or replace function public.undo_import_batch(
  p_batch_id uuid,
  p_reason text default 'Import undone by admin'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_ws_id uuid;
  v_status public.txn_status;
  v_reason text := left(btrim(coalesce(nullif(p_reason, ''), 'Import undone by admin')), 250);
begin
  if v_user_id is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  select ib.workspace_id, ib.status into v_ws_id, v_status
  from public.import_batches ib
  where ib.id = p_batch_id;

  if v_ws_id is null then
    raise exception 'Import batch not found.' using errcode = 'no_data_found';
  end if;

  if not public.has_role(v_ws_id, array['owner', 'admin']::public.member_role[]) then
    raise exception 'Only owners or admins can undo an import batch.' using errcode = '42501';
  end if;

  if v_status = 'void' then
    raise exception 'Import batch is already voided.' using errcode = 'check_violation';
  end if;

  update public.transactions
  set status = 'void',
      voided_at = now(),
      voided_by = v_user_id,
      void_reason = v_reason
  where import_batch_id = p_batch_id
    and workspace_id = v_ws_id
    and status = 'active';

  update public.import_batches
  set status = 'void',
      voided_at = now(),
      voided_by = v_user_id
  where id = p_batch_id;
end;
$$;

-- ============================================================================
-- 3. GRANTS (LEAST PRIVILEGE, ANON BLOCKED)
-- ============================================================================

revoke all on public.workspace_invites, public.parties, public.import_batches, public.party_entries from anon;
revoke all on public.party_balances from anon;

grant all privileges on public.workspace_invites, public.parties, public.import_batches, public.party_entries to service_role;
grant select on public.party_balances to authenticated, service_role;

grant select, update on public.workspace_invites to authenticated;
grant select, insert, update on public.parties to authenticated;
grant select on public.import_batches to authenticated;
grant select on public.party_entries to authenticated;

revoke all on function public.list_workspace_members(uuid) from public, anon;
revoke all on function public.accept_workspace_invite(text) from public, anon;
revoke all on function public.change_member_role(uuid, uuid, public.member_role) from public, anon;
revoke all on function public.remove_workspace_member(uuid, uuid) from public, anon;
revoke all on function public.record_credit_given(uuid, uuid, date, bigint, text, uuid) from public, anon;
revoke all on function public.record_party_settlement(uuid, uuid, uuid, date, bigint, text) from public, anon;
revoke all on function public.void_party_entry(uuid, text) from public, anon;
revoke all on function public.commit_excel_import(uuid, text, jsonb) from public, anon;
revoke all on function public.undo_import_batch(uuid, text) from public, anon;

grant execute on function public.list_workspace_members(uuid) to authenticated;
grant execute on function public.accept_workspace_invite(text) to authenticated;
grant execute on function public.change_member_role(uuid, uuid, public.member_role) to authenticated;
grant execute on function public.remove_workspace_member(uuid, uuid) to authenticated;
grant execute on function public.record_credit_given(uuid, uuid, date, bigint, text, uuid) to authenticated;
grant execute on function public.record_party_settlement(uuid, uuid, uuid, date, bigint, text) to authenticated;
grant execute on function public.void_party_entry(uuid, text) to authenticated;
grant execute on function public.commit_excel_import(uuid, text, jsonb) to authenticated;
grant execute on function public.undo_import_batch(uuid, text) to authenticated;
