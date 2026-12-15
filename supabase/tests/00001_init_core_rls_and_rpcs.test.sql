-- pgTAP Database Test Suite for init_core migration
-- Run locally via: pnpm db:start ; pnpm db:test
-- Never run against the remote/production project.

begin;

create extension if not exists pgtap;

select plan(38);

-- Helper functions scoped to this test transaction only.
create or replace function pg_temp.set_anon()
returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claims', '{}', true);
  perform set_config('request.jwt.claim.sub', '', true);
  execute 'set local role anon';
end;
$$;

create or replace function pg_temp.set_auth_user(p_uid uuid)
returns void
language plpgsql
as $$
begin
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', p_uid::text, 'role', 'authenticated')::text,
    true
  );
  perform set_config('request.jwt.claim.sub', p_uid::text, true);
  execute 'set local role authenticated';
end;
$$;

-- Seed test users in auth.users as postgres (triggers profile creation).
do $$
declare
  v_owner_a uuid := '11111111-1111-4111-8111-111111111111';
  v_admin_a uuid := '22222222-2222-4222-8222-222222222222';
  v_staff_a uuid := '33333333-3333-4333-8333-333333333333';
  v_viewer_a uuid := '44444444-4444-4444-8444-444444444444';
  v_owner_b uuid := '55555555-5555-4555-8555-555555555555';
begin
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    (v_owner_a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'owner_a@ledgr.test', 'hash', now(), '{}', '{"full_name":"Owner A"}', now(), now()),
    (v_admin_a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin_a@ledgr.test', 'hash', now(), '{}', '{"full_name":"Admin A"}', now(), now()),
    (v_staff_a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'staff_a@ledgr.test', 'hash', now(), '{}', '{"full_name":"Staff A"}', now(), now()),
    (v_viewer_a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'viewer_a@ledgr.test', 'hash', now(), '{}', '{"full_name":"Viewer A"}', now(), now()),
    (v_owner_b, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'owner_b@ledgr.test', 'hash', now(), '{}', '{"full_name":"Owner B"}', now(), now());
end;
$$;

-- Create Workspace A (opening cash 10,000 paise) as Owner A and Workspace B as Owner B.
select pg_temp.set_auth_user('11111111-1111-4111-8111-111111111111');
select set_config('ledgr.ws_a', public.create_workspace('Shop Alpha', 10000)::text, true);

select pg_temp.set_auth_user('55555555-5555-4555-8555-555555555555');
select set_config('ledgr.ws_b', public.create_workspace('Shop Beta', 5000)::text, true);

-- Add admin_a, staff_a, viewer_a to Workspace A (as postgres for test setup).
reset role;
insert into public.workspace_members (workspace_id, user_id, role)
values
  (current_setting('ledgr.ws_a')::uuid, '22222222-2222-4222-8222-222222222222', 'admin'),
  (current_setting('ledgr.ws_a')::uuid, '33333333-3333-4333-8333-333333333333', 'staff'),
  (current_setting('ledgr.ws_a')::uuid, '44444444-4444-4444-8444-444444444444', 'viewer');

-- Store account/category IDs for Workspace A in transaction settings.
select set_config(
  'ledgr.ws_a_cash',
  (select id::text from public.accounts where workspace_id = current_setting('ledgr.ws_a')::uuid and name = 'Cash'),
  true
);
select set_config(
  'ledgr.ws_a_upi',
  (select id::text from public.accounts where workspace_id = current_setting('ledgr.ws_a')::uuid and name = 'UPI'),
  true
);
select set_config(
  'ledgr.ws_a_sales',
  (select id::text from public.categories where workspace_id = current_setting('ledgr.ws_a')::uuid and name = 'Sales'),
  true
);
select set_config(
  'ledgr.ws_a_rent',
  (select id::text from public.categories where workspace_id = current_setting('ledgr.ws_a')::uuid and name = 'Rent'),
  true
);

-- Seed one initial active transaction & one voided transaction in Workspace A as Owner A.
select pg_temp.set_auth_user('11111111-1111-4111-8111-111111111111');

with ins as (
  insert into public.transactions (workspace_id, account_id, txn_date, direction, amount_paise, category_id, note, created_by)
  values (
    current_setting('ledgr.ws_a')::uuid,
    current_setting('ledgr.ws_a_cash')::uuid,
    public.ist_today(),
    'in',
    5000,
    current_setting('ledgr.ws_a_sales')::uuid,
    'Morning sales',
    '11111111-1111-4111-8111-111111111111'
  )
  returning id
)
select set_config('ledgr.txn_sales', (select id::text from ins), true);

with ins_void as (
  insert into public.transactions (workspace_id, account_id, txn_date, direction, amount_paise, category_id, note, created_by)
  values (
    current_setting('ledgr.ws_a')::uuid,
    current_setting('ledgr.ws_a_cash')::uuid,
    public.ist_today(),
    'out',
    9999,
    current_setting('ledgr.ws_a_rent')::uuid,
    'Mistake entry',
    '11111111-1111-4111-8111-111111111111'
  )
  returning id
)
select set_config('ledgr.txn_voidable', (select id::text from ins_void), true);

select public.void_transaction(current_setting('ledgr.txn_voidable')::uuid, 'Entered in error');

-- ============================================================================
-- TESTS 1–4: ANON ROLE ACCESS
-- ============================================================================
select pg_temp.set_anon();

select is_empty(
  $$ select id from public.workspaces $$,
  '1. anon sees zero rows in workspaces'
);

select is_empty(
  $$ select id from public.transactions $$,
  '2. anon sees zero rows in transactions'
);

select is_empty(
  $$ select account_id from public.account_balances $$,
  '3. anon sees zero rows in account_balances view'
);

select throws_ok(
  $$ select public.create_workspace('Anon Hack', 0) $$,
  '42501',
  null,
  '4. anon cannot execute create_workspace'
);

-- ============================================================================
-- TEST 5: DEFAULT SEEDING FROM create_workspace
-- ============================================================================
select pg_temp.set_auth_user('11111111-1111-4111-8111-111111111111');

select is(
  (select count(*) from public.accounts where workspace_id = current_setting('ledgr.ws_a')::uuid),
  3::bigint,
  '5. create_workspace seeds 3 default accounts'
);

-- ============================================================================
-- TESTS 6–12: CROSS-WORKSPACE ISOLATION (OWNER B vs WORKSPACE A)
-- ============================================================================
select pg_temp.set_auth_user('55555555-5555-4555-8555-555555555555');

select is_empty(
  $$ select id from public.transactions where workspace_id = current_setting('ledgr.ws_a')::uuid $$,
  '6. User B cannot select transactions from Workspace A'
);

select throws_ok(
  $$
    insert into public.transactions (workspace_id, account_id, txn_date, direction, amount_paise, created_by)
    values (
      current_setting('ledgr.ws_a')::uuid,
      current_setting('ledgr.ws_a_cash')::uuid,
      current_date,
      'in',
      100,
      '55555555-5555-4555-8555-555555555555'
    )
  $$,
  '42501',
  null,
  '7. User B cannot insert transaction into Workspace A'
);

with upd as (
  update public.accounts
  set name = 'Hacked'
  where workspace_id = current_setting('ledgr.ws_a')::uuid
  returning id
)
select is((select count(*) from upd), 0::bigint, '8. User B cannot update Workspace A accounts');

select throws_ok(
  $$
    select public.create_transfer(
      current_setting('ledgr.ws_a')::uuid,
      current_setting('ledgr.ws_a_cash')::uuid,
      current_setting('ledgr.ws_a_upi')::uuid,
      100,
      current_date,
      'hack'
    )
  $$,
  '42501',
  null,
  '9. User B cannot call create_transfer on Workspace A'
);

select throws_ok(
  $$ select public.void_transaction(current_setting('ledgr.txn_sales')::uuid, 'hack') $$,
  '42501',
  null,
  '10. User B cannot void Workspace A transaction'
);

select throws_ok(
  $$
    select public.close_day(
      current_setting('ledgr.ws_a')::uuid,
      current_setting('ledgr.ws_a_cash')::uuid,
      current_date,
      1000,
      'hack'
    )
  $$,
  '42501',
  null,
  '11. User B cannot close day on Workspace A'
);

select throws_ok(
  $$ select public.reopen_day(gen_random_uuid(), 'hack') $$,
  'P0002',
  null,
  '12. User B cannot reopen arbitrary closing'
);

-- ============================================================================
-- TESTS 13–15: VIEWER ROLE
-- ============================================================================
select pg_temp.set_auth_user('44444444-4444-4444-8444-444444444444');

select ok(
  (select count(*) >= 1 from public.account_balances where workspace_id = current_setting('ledgr.ws_a')::uuid),
  '13. Viewer can read workspace account_balances'
);

select throws_ok(
  $$
    insert into public.transactions (workspace_id, account_id, txn_date, direction, amount_paise, created_by)
    values (
      current_setting('ledgr.ws_a')::uuid,
      current_setting('ledgr.ws_a_cash')::uuid,
      current_date,
      'in',
      100,
      '44444444-4444-4444-8444-444444444444'
    )
  $$,
  '42501',
  null,
  '14. Viewer cannot insert transactions'
);

select is_empty(
  $$ select id from public.audit_log where workspace_id = current_setting('ledgr.ws_a')::uuid $$,
  '15. Viewer cannot read audit_log'
);

-- ============================================================================
-- TESTS 16–24: STAFF ROLE (BACKDATE, NO EDIT/VOID, NO MASTERS, NO CLOSE, NO AUDIT)
-- ============================================================================
select pg_temp.set_auth_user('33333333-3333-4333-8333-333333333333');

select ok(
  (select count(*) >= 1 from public.transactions where workspace_id = current_setting('ledgr.ws_a')::uuid),
  '16. Staff can read workspace transactions per Q6'
);

select lives_ok(
  $$
    insert into public.transactions (workspace_id, account_id, txn_date, direction, amount_paise, category_id, note, created_by)
    values (
      current_setting('ledgr.ws_a')::uuid,
      current_setting('ledgr.ws_a_cash')::uuid,
      public.ist_today(),
      'out',
      2000,
      current_setting('ledgr.ws_a_rent')::uuid,
      'Staff expense today',
      '33333333-3333-4333-8333-333333333333'
    )
  $$,
  '17. Staff can insert active transaction dated today (IST)'
);

select throws_ok(
  $$
    insert into public.transactions (workspace_id, account_id, txn_date, direction, amount_paise, created_by)
    values (
      current_setting('ledgr.ws_a')::uuid,
      current_setting('ledgr.ws_a_cash')::uuid,
      public.ist_today() - 1,
      'out',
      500,
      '33333333-3333-4333-8333-333333333333'
    )
  $$,
  '23514',
  null,
  '18. Staff cannot backdate beyond staff_backdate_days (0)'
);

select throws_ok(
  $$
    insert into public.transactions (workspace_id, account_id, txn_date, direction, amount_paise, created_by)
    values (
      current_setting('ledgr.ws_a')::uuid,
      current_setting('ledgr.ws_a_cash')::uuid,
      public.ist_today() + 1,
      'out',
      500,
      '33333333-3333-4333-8333-333333333333'
    )
  $$,
  '23514',
  null,
  '19. Staff cannot insert future-dated transactions'
);

with upd as (
  update public.transactions
  set note = 'Staff edit'
  where id = current_setting('ledgr.txn_sales')::uuid
  returning id
)
select is((select count(*) from upd), 0::bigint, '20. Staff cannot edit transactions');

select throws_ok(
  $$ select public.void_transaction(current_setting('ledgr.txn_sales')::uuid, 'staff void') $$,
  '42501',
  null,
  '21. Staff cannot void transactions'
);

select throws_ok(
  $$
    insert into public.accounts (workspace_id, name, kind, created_by)
    values (current_setting('ledgr.ws_a')::uuid, 'Petty', 'cash', '33333333-3333-4333-8333-333333333333')
  $$,
  '42501',
  null,
  '22. Staff cannot create accounts'
);

select throws_ok(
  $$
    select public.close_day(
      current_setting('ledgr.ws_a')::uuid,
      current_setting('ledgr.ws_a_cash')::uuid,
      public.ist_today(),
      13000,
      ''
    )
  $$,
  '42501',
  null,
  '23. Staff cannot close day'
);

select is_empty(
  $$ select id from public.audit_log where workspace_id = current_setting('ledgr.ws_a')::uuid $$,
  '24. Staff cannot read audit_log'
);

-- ============================================================================
-- TESTS 25–27: ADMIN ROLE
-- ============================================================================
select pg_temp.set_auth_user('22222222-2222-4222-8222-222222222222');

with upd as (
  update public.workspaces
  set name = 'Admin Rename'
  where id = current_setting('ledgr.ws_a')::uuid
  returning id
)
select is((select count(*) from upd), 0::bigint, '25. Admin cannot update workspace settings');

select lives_ok(
  $$
    insert into public.categories (workspace_id, name, kind, created_by)
    values (current_setting('ledgr.ws_a')::uuid, 'Packaging', 'expense', '22222222-2222-4222-8222-222222222222')
  $$,
  '26. Admin can create custom categories'
);

select ok(
  (select count(*) > 0 from public.audit_log where workspace_id = current_setting('ledgr.ws_a')::uuid),
  '27. Admin can read audit_log'
);

-- ============================================================================
-- TESTS 28–30: IMMUTABILITY (NO HARD DELETE, IMMUTABLE AUDIT LOG, OPENING LOCK)
-- ============================================================================
select pg_temp.set_auth_user('11111111-1111-4111-8111-111111111111');

select throws_ok(
  $$ delete from public.transactions where id = current_setting('ledgr.txn_sales')::uuid $$,
  '42501',
  null,
  '28. Hard DELETE on transactions is blocked even for owner'
);

reset role;
select throws_ok(
  $$ delete from public.audit_log where workspace_id = current_setting('ledgr.ws_a')::uuid $$,
  '42501',
  null,
  '29. audit_log cannot be deleted'
);

select pg_temp.set_auth_user('11111111-1111-4111-8111-111111111111');
select throws_ok(
  $$
    update public.accounts
    set opening_balance_paise = 50000
    where id = current_setting('ledgr.ws_a_cash')::uuid
  $$,
  '23514',
  null,
  '30. Account opening_balance_paise cannot change once transactions exist'
);

-- ============================================================================
-- TESTS 31–33: TRANSFERS, LINKED VOID, AND VIEW MATH
-- ============================================================================
select set_config(
  'ledgr.transfer_group',
  public.create_transfer(
    current_setting('ledgr.ws_a')::uuid,
    current_setting('ledgr.ws_a_cash')::uuid,
    current_setting('ledgr.ws_a_upi')::uuid,
    3000,
    public.ist_today(),
    'Cash deposit to UPI'
  )::text,
  true
);

-- Cash: 10000 + 5000 - 2000 - 3000 = 10000; UPI: 0 + 3000 = 3000
select is(
  (select current_balance_paise from public.account_balances where account_id = current_setting('ledgr.ws_a_cash')::uuid),
  10000::bigint,
  '31. create_transfer updates source account balance accurately'
);

-- Void one leg of the transfer and assert both legs become void.
select public.void_transaction(
  (select id from public.transactions where transfer_group_id = current_setting('ledgr.transfer_group')::uuid limit 1),
  'Revert transfer'
);

select is(
  (select count(*) from public.transactions where transfer_group_id = current_setting('ledgr.transfer_group')::uuid and status = 'void'),
  2::bigint,
  '32. void_transaction on one transfer leg voids both legs atomically'
);

-- Re-check Cash balance (10000 + 5000 - 2000 = 13000) and daily_summary expected_closing_paise
select is(
  (select expected_closing_paise from public.daily_summary where account_id = current_setting('ledgr.ws_a_cash')::uuid and summary_date = public.ist_today()),
  13000::bigint,
  '33. daily_summary expected_closing_paise matches active cash math (13000)'
);

-- ============================================================================
-- TESTS 34–36: DAY-CLOSE, CLOSED-DAY LOCK, AND REOPEN AUDIT
-- ============================================================================
select set_config(
  'ledgr.closing_id',
  public.close_day(
    current_setting('ledgr.ws_a')::uuid,
    current_setting('ledgr.ws_a_cash')::uuid,
    public.ist_today(),
    12500,
    'Short by 5 rupees'
  )::text,
  true
);

select is(
  (select difference_paise from public.daily_closings where id = current_setting('ledgr.closing_id')::uuid),
  (-500)::bigint,
  '34. close_day computes difference_paise = counted - expected (-500)'
);

select throws_ok(
  $$
    insert into public.transactions (workspace_id, account_id, txn_date, direction, amount_paise, created_by)
    values (
      current_setting('ledgr.ws_a')::uuid,
      current_setting('ledgr.ws_a_cash')::uuid,
      public.ist_today(),
      'in',
      100,
      '11111111-1111-4111-8111-111111111111'
    )
  $$,
  '23514',
  null,
  '35. Closed day blocks new transactions until reopened'
);

-- Staff cannot reopen; Admin can reopen and audit_log records 'reopen'.
select pg_temp.set_auth_user('33333333-3333-4333-8333-333333333333');
select throws_ok(
  $$ select public.reopen_day(current_setting('ledgr.closing_id')::uuid, 'staff try') $$,
  '42501',
  null,
  '36. Staff cannot reopen a closed day'
);

select pg_temp.set_auth_user('22222222-2222-4222-8222-222222222222');
select lives_ok(
  $$ select public.reopen_day(current_setting('ledgr.closing_id')::uuid, 'Need to adjust cash') $$,
  '37. Admin can reopen a closed day with reason'
);

select ok(
  exists (
    select 1
    from public.audit_log
    where workspace_id = current_setting('ledgr.ws_a')::uuid
      and entity_type = 'daily_closings'
      and entity_id = current_setting('ledgr.closing_id')::uuid
      and action = 'reopen'
  ),
  '38. reopen_day writes a reopen entry to audit_log'
);

select * from finish();

rollback;
