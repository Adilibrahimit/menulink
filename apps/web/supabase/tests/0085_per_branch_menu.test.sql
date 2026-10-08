-- 0085_per_branch_menu.test.sql
--
-- Assertions for migration 0085. Runs AFTER the pre file and the migration, in
-- ONE transaction that always rolls back (apps/web/scripts/sql-test.mjs).
-- One section per task, appended in order; each ends with select '<task> ok'
-- (the API prints only the last result set that has rows).
-- Fixtures only on rzrz-bukhari-test (c13aa2bf-…); KO-KO is only read.
-- RLS checks run under "set local role": postgres bypasses RLS.

-- =============================================================================
-- A1 · harness: the runner reaches the DB and its rollback leaves nothing.
-- The probe table must be absent at the start of EVERY run (run twice).
-- =============================================================================
do $$ begin
  assert to_regclass('public.zz_sql_test_probe') is null,
    'zz_sql_test_probe exists: a previous sql-test run COMMITTED';
  assert (select count(*) from public.restaurants
           where id = 'c13aa2bf-df82-4c30-810d-f9ea833ed3cc' and slug = 'rzrz-bukhari-test') = 1,
    'test tenant rzrz-bukhari-test not found';
end $$;
create table public.zz_sql_test_probe (id int);

select 'A1 ok' as summary;

-- =============================================================================
-- A2 · schema: RLS on the override tables, anon locked out, composite FKs
-- =============================================================================
do $$ begin
  assert (select bool_and(relrowsecurity) from pg_class
           where oid in ('public.branch_item_state'::regclass, 'public.branch_variant_price'::regclass)),
    'RLS must be enabled on branch_item_state and branch_variant_price';
  assert (select count(*) from information_schema.columns
           where table_schema = 'public' and table_name = 'order_items'
             and column_name in ('menu_item_id', 'variant_key')) = 2,
    'order_items.menu_item_id / variant_key missing';
end $$;

-- anon: no read, no write on either override table
set local role anon;
do $$ begin
  perform pg_temp.must_fail('select 1 from public.branch_item_state', '42501');
  perform pg_temp.must_fail('select 1 from public.branch_variant_price', '42501');
  perform pg_temp.must_fail($q$insert into public.branch_item_state (branch_id, menu_item_id, is_active)
    values ('7f60fd2c-effa-4c26-8767-cfb1b915f34d', 'fd7cf41d-5458-46ee-b2c5-50d5f702f9ca', false)$q$, '42501');
  perform pg_temp.must_fail($q$insert into public.branch_variant_price (branch_id, variant_id, price)
    values ('7f60fd2c-effa-4c26-8767-cfb1b915f34d', '878cd88c-58cb-4b81-9b28-302746db4c74', 0)$q$, '42501');
end $$;
reset role;

-- composite FKs hold for every role, postgres included
do $$ begin
  -- a clone item inside a KO-KO category (cross-tenant category injection)
  perform pg_temp.must_fail($q$insert into public.menu_items (restaurant_id, category_id, slug, name_ar)
    values ('c13aa2bf-df82-4c30-810d-f9ea833ed3cc', '971d1472-957d-417a-be41-7fcd3659adf5', 't0085-xtenant', 'T')$q$, '23503');
  -- a clone category on a KO-KO branch
  perform pg_temp.must_fail($q$insert into public.menu_categories (restaurant_id, branch_id, slug, name_ar)
    values ('c13aa2bf-df82-4c30-810d-f9ea833ed3cc', 'dceee0a5-5f10-4d6c-8ca4-6281c1acdde0', 't0085-xtenant', 'T')$q$, '23503');
end $$;

select 'A2 ok' as summary;
