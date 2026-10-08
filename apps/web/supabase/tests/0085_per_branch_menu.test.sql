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

-- =============================================================================
-- A3 · role helpers + team policies (assertions under set local role)
-- manager = user 3dc59d53… (Malaz cashier flipped to branch_manager below)
-- cashier = user e10a2863… (Aziziah) · owner = user 3bfca34a…
-- Aziziah 7f60fd2c… (default) · Malaz 2684a5cc…
-- =============================================================================
-- the pg_temp helpers are owned by postgres: prove roles can still call them
-- (a failure here is loud: the DO block raises, never a silent pass)
set local role authenticated;
do $$ begin
  perform pg_temp.must_fail('select 1/0', '22012');
  assert pg_temp.row_count('select 1 where false') = 0, 'row_count helper not callable as authenticated';
end $$;
reset role;
set local role anon;
do $$ begin
  perform pg_temp.must_fail('select 1/0', '22012');
  assert pg_temp.row_count('select 1 where false') = 0, 'row_count helper not callable as anon';
end $$;
reset role;

-- seed, as postgres
update public.restaurant_admins set role = 'branch_manager'
 where id = '61f73cb4-7758-4bb5-9d65-0d4a46ea45f1';
insert into public.menu_categories (id, restaurant_id, branch_id, slug, name_ar)
values ('00000000-0085-4000-8000-000000000006', 'c13aa2bf-df82-4c30-810d-f9ea833ed3cc',
        '7f60fd2c-effa-4c26-8767-cfb1b915f34d', 't0085-az-cat', 'T');
insert into public.menu_items (id, restaurant_id, category_id, branch_id, slug, name_ar)
values ('00000000-0085-4000-8000-000000000007', 'c13aa2bf-df82-4c30-810d-f9ea833ed3cc',
        '00000000-0085-4000-8000-000000000006', '7f60fd2c-effa-4c26-8767-cfb1b915f34d', 't0085-az-item', 'T');
insert into public.menu_item_variants (id, menu_item_id, variant_key, price)
values ('00000000-0085-4000-8000-000000000008', '00000000-0085-4000-8000-000000000007', 'single', 10);
insert into public.branch_item_state (branch_id, menu_item_id, is_active)
values ('7f60fd2c-effa-4c26-8767-cfb1b915f34d', 'c0c3e264-5c18-4028-9b74-08cc82fffcb6', false);
insert into public.branch_variant_price (branch_id, variant_id, price)
values ('7f60fd2c-effa-4c26-8767-cfb1b915f34d', 'ab1b9884-87f6-4abe-8280-6f8f07d09b3f', 9);
-- an Aziziah photo the Malaz manager must not be able to rename or delete
insert into storage.objects (bucket_id, name)
values ('menu-images', 'c13aa2bf-df82-4c30-810d-f9ea833ed3cc/branches/7f60fd2c-effa-4c26-8767-cfb1b915f34d/t0085-az.webp');
-- the pre file linked the Malaz admin to KO-KO's branch (cross-tenant fixture); if the
-- row is absent, a trigger on the table (A4) must be what blocked it - never a silent gap
do $$ begin
  assert exists (select 1 from public.restaurant_admin_branch_access
                  where admin_id = '61f73cb4-7758-4bb5-9d65-0d4a46ea45f1'
                    and branch_id = 'dceee0a5-5f10-4d6c-8ca4-6281c1acdde0')
      or exists (select 1 from pg_trigger
                  where tgrelid = 'public.restaurant_admin_branch_access'::regclass and not tgisinternal),
    'cross-tenant access fixture missing and no trigger blocks it';
end $$;

-- ----- Malaz manager --------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"3dc59d53-f2ac-4854-a437-078b6be6bb29","role":"authenticated"}', true);

-- may: own-branch category, items (in a shared and in its own category), variant, state, price, photo
insert into public.menu_categories (id, restaurant_id, branch_id, slug, name_ar)
values ('00000000-0085-4000-8000-000000000001', 'c13aa2bf-df82-4c30-810d-f9ea833ed3cc',
        '2684a5cc-750c-449a-ba9f-48c7d95d58d9', 't0085-h-cat', 'T');
insert into public.menu_items (id, restaurant_id, category_id, branch_id, slug, name_ar)
values ('00000000-0085-4000-8000-000000000002', 'c13aa2bf-df82-4c30-810d-f9ea833ed3cc',
        '2119aaf8-a0f8-49e2-976d-d60c3d890d3c', '2684a5cc-750c-449a-ba9f-48c7d95d58d9', 't0085-h-item', 'T'),
       ('00000000-0085-4000-8000-000000000004', 'c13aa2bf-df82-4c30-810d-f9ea833ed3cc',
        '00000000-0085-4000-8000-000000000001', '2684a5cc-750c-449a-ba9f-48c7d95d58d9', 't0085-h-item2', 'T');
insert into public.menu_item_variants (id, menu_item_id, variant_key, price)
values ('00000000-0085-4000-8000-000000000003', '00000000-0085-4000-8000-000000000002', 'single', 11);
insert into public.branch_item_state (branch_id, menu_item_id, is_active)
values ('2684a5cc-750c-449a-ba9f-48c7d95d58d9', 'fd7cf41d-5458-46ee-b2c5-50d5f702f9ca', false)
on conflict (branch_id, menu_item_id) do update set is_active = excluded.is_active;
insert into public.branch_variant_price (branch_id, variant_id, price)
values ('2684a5cc-750c-449a-ba9f-48c7d95d58d9', '817fbf7f-a310-4554-8691-2ed10c93c62a', 9.5)
on conflict (branch_id, variant_id) do update set price = excluded.price;
insert into storage.objects (bucket_id, name)
values ('menu-images', 'c13aa2bf-df82-4c30-810d-f9ea833ed3cc/branches/2684a5cc-750c-449a-ba9f-48c7d95d58d9/t0085.webp');

do $$ begin
  assert pg_temp.row_count($q$update public.menu_items set name_ar = 'T2'
    where id = '00000000-0085-4000-8000-000000000002'$q$) = 1, 'manager cannot edit its own item';
  assert pg_temp.row_count($q$update public.menu_item_variants set price = 12
    where id = '00000000-0085-4000-8000-000000000003'$q$) = 1, 'manager cannot edit its own variant';
  assert (select count(*) from public.menu_items
           where restaurant_id = 'c13aa2bf-df82-4c30-810d-f9ea833ed3cc' and branch_id is null) > 0,
    'manager cannot read shared items';
  assert (select count(*) from public.menu_item_variants where id = '878cd88c-58cb-4b81-9b28-302746db4c74') = 1,
    'manager cannot read shared variants';
  assert (select count(*) from public.menu_items where id = '00000000-0085-4000-8000-000000000007') = 0,
    'manager sees the Aziziah-only item';
  assert (select count(*) from public.menu_categories where id = '00000000-0085-4000-8000-000000000006') = 0,
    'manager sees the Aziziah-only category';
  assert (select count(*) from public.branch_item_state where branch_id = '7f60fd2c-effa-4c26-8767-cfb1b915f34d') = 0,
    'manager sees Aziziah switch states';
  assert (select count(*) from public.branch_variant_price where branch_id = '7f60fd2c-effa-4c26-8767-cfb1b915f34d') = 0,
    'manager sees Aziziah prices';

  -- may not: shared rows
  perform pg_temp.must_fail($q$insert into public.menu_categories (restaurant_id, slug, name_ar)
    values ('c13aa2bf-df82-4c30-810d-f9ea833ed3cc', 't0085-shared-cat', 'T')$q$, '42501');
  perform pg_temp.must_fail($q$insert into public.menu_items (restaurant_id, category_id, slug, name_ar)
    values ('c13aa2bf-df82-4c30-810d-f9ea833ed3cc', '2119aaf8-a0f8-49e2-976d-d60c3d890d3c', 't0085-shared-item', 'T')$q$, '42501');
  perform pg_temp.must_fail($q$insert into public.menu_item_variants (menu_item_id, variant_key, price)
    values ('fd7cf41d-5458-46ee-b2c5-50d5f702f9ca', 't0085', 1)$q$, '42501');
  assert pg_temp.row_count($q$update public.menu_items set name_ar = 'X'
    where id = 'fd7cf41d-5458-46ee-b2c5-50d5f702f9ca'$q$) = 0, 'manager edited a shared item';
  assert pg_temp.row_count($q$delete from public.menu_items
    where id = 'fd7cf41d-5458-46ee-b2c5-50d5f702f9ca'$q$) = 0, 'manager deleted a shared item';
  assert pg_temp.row_count($q$update public.menu_item_variants set price = 1
    where id = '878cd88c-58cb-4b81-9b28-302746db4c74'$q$) = 0, 'manager edited a shared base price';
  assert pg_temp.row_count($q$update public.menu_categories set name_ar = 'X'
    where id = '2119aaf8-a0f8-49e2-976d-d60c3d890d3c'$q$) = 0, 'manager edited a shared category';

  -- may not: move its own variant onto a shared item or onto another branch's item
  perform pg_temp.must_fail($q$update public.menu_item_variants
    set menu_item_id = 'fd7cf41d-5458-46ee-b2c5-50d5f702f9ca', variant_key = 't0085-mv'
    where id = '00000000-0085-4000-8000-000000000003'$q$, '42501');
  perform pg_temp.must_fail($q$update public.menu_item_variants
    set menu_item_id = '00000000-0085-4000-8000-000000000007', variant_key = 't0085-mv'
    where id = '00000000-0085-4000-8000-000000000003'$q$, '42501');

  -- may not: the other branch's rows and overrides
  perform pg_temp.must_fail($q$insert into public.menu_categories (restaurant_id, branch_id, slug, name_ar)
    values ('c13aa2bf-df82-4c30-810d-f9ea833ed3cc', '7f60fd2c-effa-4c26-8767-cfb1b915f34d', 't0085-az-cat2', 'T')$q$, '42501');
  perform pg_temp.must_fail($q$insert into public.menu_items (restaurant_id, category_id, branch_id, slug, name_ar)
    values ('c13aa2bf-df82-4c30-810d-f9ea833ed3cc', '00000000-0085-4000-8000-000000000006',
            '7f60fd2c-effa-4c26-8767-cfb1b915f34d', 't0085-az-item2', 'T')$q$, '42501');
  assert pg_temp.row_count($q$update public.menu_items set name_ar = 'X'
    where id = '00000000-0085-4000-8000-000000000007'$q$) = 0, 'manager edited an Aziziah item';
  assert pg_temp.row_count($q$delete from public.menu_categories
    where id = '00000000-0085-4000-8000-000000000006'$q$) = 0, 'manager deleted an Aziziah category';
  perform pg_temp.must_fail($q$insert into public.branch_item_state (branch_id, menu_item_id, is_active)
    values ('7f60fd2c-effa-4c26-8767-cfb1b915f34d', 'c08b32c5-3197-4552-adaf-e963838d29a1', false)$q$, '42501');
  assert pg_temp.row_count($q$update public.branch_item_state set is_active = true
    where branch_id = '7f60fd2c-effa-4c26-8767-cfb1b915f34d'$q$) = 0, 'manager changed an Aziziah switch';
  assert pg_temp.row_count($q$delete from public.branch_item_state
    where branch_id = '7f60fd2c-effa-4c26-8767-cfb1b915f34d'$q$) = 0, 'manager reset an Aziziah switch';
  perform pg_temp.must_fail($q$insert into public.branch_variant_price (branch_id, variant_id, price)
    values ('7f60fd2c-effa-4c26-8767-cfb1b915f34d', '817fbf7f-a310-4554-8691-2ed10c93c62a', 1)$q$, '42501');
  assert pg_temp.row_count($q$update public.branch_variant_price set price = 1
    where branch_id = '7f60fd2c-effa-4c26-8767-cfb1b915f34d'$q$) = 0, 'manager changed an Aziziah price';

  -- photos: only <restaurant>/branches/<own branch>/
  perform pg_temp.must_fail($q$insert into storage.objects (bucket_id, name) values ('menu-images',
    'c13aa2bf-df82-4c30-810d-f9ea833ed3cc/branches/7f60fd2c-effa-4c26-8767-cfb1b915f34d/t0085.webp')$q$, '42501');
  perform pg_temp.must_fail($q$insert into storage.objects (bucket_id, name) values ('menu-images',
    'c13aa2bf-df82-4c30-810d-f9ea833ed3cc/t0085.webp')$q$, '42501');
  perform pg_temp.must_fail($q$insert into storage.objects (bucket_id, name) values ('menu-images',
    '11111111-1111-1111-1111-111111111111/branches/2684a5cc-750c-449a-ba9f-48c7d95d58d9/t0085.webp')$q$, '42501');

  -- cross-tenant lock: the pre file linked this admin to KO-KO's branch, which grants no role
  assert public.branch_menu_role('dceee0a5-5f10-4d6c-8ca4-6281c1acdde0') is null,
    'manager has a role on another tenant''s branch';
  perform pg_temp.must_fail($q$insert into storage.objects (bucket_id, name) values ('menu-images',
    '11111111-1111-1111-1111-111111111111/branches/dceee0a5-5f10-4d6c-8ca4-6281c1acdde0/t0085.webp')$q$, '42501');

  -- photo UPDATE: rename inside its own folder; may not move out, may not touch the other branch's file
  assert pg_temp.row_count($q$update storage.objects
    set name = 'c13aa2bf-df82-4c30-810d-f9ea833ed3cc/branches/2684a5cc-750c-449a-ba9f-48c7d95d58d9/t0085-b.webp'
    where bucket_id = 'menu-images'
      and name = 'c13aa2bf-df82-4c30-810d-f9ea833ed3cc/branches/2684a5cc-750c-449a-ba9f-48c7d95d58d9/t0085.webp'$q$) = 1,
    'manager cannot rename its own photo';
  perform pg_temp.must_fail($q$update storage.objects
    set name = 'c13aa2bf-df82-4c30-810d-f9ea833ed3cc/branches/7f60fd2c-effa-4c26-8767-cfb1b915f34d/t0085-m.webp'
    where bucket_id = 'menu-images'
      and name = 'c13aa2bf-df82-4c30-810d-f9ea833ed3cc/branches/2684a5cc-750c-449a-ba9f-48c7d95d58d9/t0085-b.webp'$q$, '42501');
  assert pg_temp.row_count($q$update storage.objects set name = name
    where bucket_id = 'menu-images'
      and name = 'c13aa2bf-df82-4c30-810d-f9ea833ed3cc/branches/7f60fd2c-effa-4c26-8767-cfb1b915f34d/t0085-az.webp'$q$) = 0,
    'manager updated an Aziziah photo';

  -- photo DELETE: storage.protect_delete raises 42501 for ANY direct delete unless
  -- storage.allow_delete_query = 'true', so it is switched on here and the policy is
  -- judged by row counts (a must_fail without the switch would pass whatever the policy)
  perform set_config('storage.allow_delete_query', 'true', true);
  assert pg_temp.row_count($q$delete from storage.objects
    where bucket_id = 'menu-images'
      and name = 'c13aa2bf-df82-4c30-810d-f9ea833ed3cc/branches/7f60fd2c-effa-4c26-8767-cfb1b915f34d/t0085-az.webp'$q$) = 0,
    'manager deleted an Aziziah photo';
  assert pg_temp.row_count($q$delete from storage.objects
    where bucket_id = 'menu-images'
      and name = 'c13aa2bf-df82-4c30-810d-f9ea833ed3cc/branches/2684a5cc-750c-449a-ba9f-48c7d95d58d9/t0085-b.webp'$q$) = 1,
    'manager cannot delete its own photo';
  perform set_config('storage.allow_delete_query', 'false', true);

  -- "back to default" = delete own override
  assert pg_temp.row_count($q$delete from public.branch_item_state
    where branch_id = '2684a5cc-750c-449a-ba9f-48c7d95d58d9'
      and menu_item_id = 'fd7cf41d-5458-46ee-b2c5-50d5f702f9ca'$q$) = 1, 'manager cannot reset its own switch';
end $$;
reset role;

-- ----- Aziziah cashier --------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e10a2863-56d9-4d2c-87dc-c115ef975fe7","role":"authenticated"}', true);

-- may: the sold-out switch for its own branch (upsert, both directions)
insert into public.branch_item_state (branch_id, menu_item_id, is_active)
values ('7f60fd2c-effa-4c26-8767-cfb1b915f34d', 'e6c1172f-5989-41d0-bec3-4a882bbf28eb', false)
on conflict (branch_id, menu_item_id) do update set is_active = excluded.is_active;
insert into public.branch_item_state (branch_id, menu_item_id, is_active)
values ('7f60fd2c-effa-4c26-8767-cfb1b915f34d', 'e6c1172f-5989-41d0-bec3-4a882bbf28eb', true)
on conflict (branch_id, menu_item_id) do update set is_active = excluded.is_active;

do $$ begin
  assert (select is_active from public.branch_item_state
           where branch_id = '7f60fd2c-effa-4c26-8767-cfb1b915f34d'
             and menu_item_id = 'e6c1172f-5989-41d0-bec3-4a882bbf28eb'), 'cashier upsert did not update';
  assert pg_temp.row_count($q$delete from public.branch_item_state
    where branch_id = '7f60fd2c-effa-4c26-8767-cfb1b915f34d'
      and menu_item_id = 'e6c1172f-5989-41d0-bec3-4a882bbf28eb'$q$) = 1, 'cashier cannot reset to default';
  assert (select count(*) from public.menu_items
           where restaurant_id = 'c13aa2bf-df82-4c30-810d-f9ea833ed3cc' and branch_id is null) > 0,
    'cashier cannot read shared items';
  assert (select count(*) from public.menu_items where id = '00000000-0085-4000-8000-000000000007') = 1,
    'cashier cannot read its own branch''s item';
  assert (select count(*) from public.menu_items where id = '00000000-0085-4000-8000-000000000002') = 0,
    'cashier sees a Malaz-only item';
  assert (select count(*) from public.branch_variant_price where branch_id = '7f60fd2c-effa-4c26-8767-cfb1b915f34d') = 1,
    'cashier cannot read its own branch''s prices';
  assert (select count(*) from public.branch_item_state where branch_id = '2684a5cc-750c-449a-ba9f-48c7d95d58d9') = 0,
    'cashier sees Malaz switch states';
  assert (select count(*) from public.restaurant_branches
           where restaurant_id = 'c13aa2bf-df82-4c30-810d-f9ea833ed3cc') = 2,
    'team member cannot list the branches';

  -- may not: prices, items, photos
  perform pg_temp.must_fail($q$insert into public.branch_variant_price (branch_id, variant_id, price)
    values ('7f60fd2c-effa-4c26-8767-cfb1b915f34d', 'd618d3a6-2e2c-466f-8344-6b630f2f170d', 7)$q$, '42501');
  assert pg_temp.row_count($q$update public.branch_variant_price set price = 1
    where branch_id = '7f60fd2c-effa-4c26-8767-cfb1b915f34d'$q$) = 0, 'cashier changed a price';
  perform pg_temp.must_fail($q$insert into public.menu_items (restaurant_id, category_id, branch_id, slug, name_ar)
    values ('c13aa2bf-df82-4c30-810d-f9ea833ed3cc', '00000000-0085-4000-8000-000000000006',
            '7f60fd2c-effa-4c26-8767-cfb1b915f34d', 't0085-c-item', 'T')$q$, '42501');
  assert pg_temp.row_count($q$update public.menu_items set name_ar = 'X'
    where id = '00000000-0085-4000-8000-000000000007'$q$) = 0, 'cashier edited an item';
  assert pg_temp.row_count($q$update public.menu_item_variants set price = 1
    where id = '00000000-0085-4000-8000-000000000008'$q$) = 0, 'cashier changed a variant price';
  perform pg_temp.must_fail($q$insert into storage.objects (bucket_id, name) values ('menu-images',
    'c13aa2bf-df82-4c30-810d-f9ea833ed3cc/branches/7f60fd2c-effa-4c26-8767-cfb1b915f34d/t0085-c.webp')$q$, '42501');
end $$;
reset role;

-- ----- owner: every branch, through branch_menu_role() = 'owner' ----------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"3bfca34a-b605-44cd-bade-1fa135730fb5","role":"authenticated"}', true);
do $$ begin
  assert pg_temp.row_count($q$insert into public.branch_variant_price (branch_id, variant_id, price)
    values ('2684a5cc-750c-449a-ba9f-48c7d95d58d9', 'd618d3a6-2e2c-466f-8344-6b630f2f170d', 7)$q$) = 1,
    'owner cannot set a Malaz price';
  assert (select count(*) from public.branch_item_state
           where branch_id = '7f60fd2c-effa-4c26-8767-cfb1b915f34d') = 1, 'owner cannot read Aziziah switch states';
end $$;
reset role;

-- ----- accountant, then viewer (the Aziziah cashier's row, flipped as postgres) -------
update public.restaurant_admins set role = 'accountant' where id = '490c315c-6569-45cc-b863-aa8d3853bd95';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e10a2863-56d9-4d2c-87dc-c115ef975fe7","role":"authenticated"}', true);
do $$ begin
  assert (select count(*) from public.menu_items where restaurant_id = 'c13aa2bf-df82-4c30-810d-f9ea833ed3cc') = 0,
    'accountant reads menu items';
  assert (select count(*) from public.menu_categories where restaurant_id = 'c13aa2bf-df82-4c30-810d-f9ea833ed3cc') = 0,
    'accountant reads menu categories';
  assert (select count(*) from public.branch_item_state) = 0, 'accountant reads switch states';
  perform pg_temp.must_fail($q$insert into public.branch_item_state (branch_id, menu_item_id, is_active)
    values ('7f60fd2c-effa-4c26-8767-cfb1b915f34d', 'e6c1172f-5989-41d0-bec3-4a882bbf28eb', false)$q$, '42501');
end $$;
reset role;
update public.restaurant_admins set role = 'viewer' where id = '490c315c-6569-45cc-b863-aa8d3853bd95';
set local role authenticated;
do $$ begin
  assert (select count(*) from public.menu_items where restaurant_id = 'c13aa2bf-df82-4c30-810d-f9ea833ed3cc') = 0,
    'viewer reads menu items';
  assert (select count(*) from public.menu_item_variants) = 0, 'viewer reads variants';
end $$;
reset role;
update public.restaurant_admins set role = 'cashier' where id = '490c315c-6569-45cc-b863-aa8d3853bd95';

-- ----- any signed-in user (Google customer) and anon: active branches, no menu rows ------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0085-4000-8000-0000000000ff","role":"authenticated"}', true);
do $$ begin
  assert (select count(*) from public.restaurant_branches
           where restaurant_id = 'c13aa2bf-df82-4c30-810d-f9ea833ed3cc') = 2,
    'signed-in customer cannot read active branches';
  assert (select count(*) from public.menu_items where restaurant_id = 'c13aa2bf-df82-4c30-810d-f9ea833ed3cc') = 0,
    'non-member reads menu rows';
end $$;
reset role;
set local role anon;
do $$ begin
  assert (select count(*) from public.restaurant_branches
           where restaurant_id = 'c13aa2bf-df82-4c30-810d-f9ea833ed3cc') = 2, 'anon lost branch read';
end $$;
reset role;

select 'A3 ok' as summary;
