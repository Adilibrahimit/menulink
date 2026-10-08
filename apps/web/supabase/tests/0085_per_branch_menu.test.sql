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
-- row is absent, the A4 trigger must be what blocked it - never a silent gap
do $$ begin
  assert exists (select 1 from public.restaurant_admin_branch_access
                  where admin_id = '61f73cb4-7758-4bb5-9d65-0d4a46ea45f1'
                    and branch_id = 'dceee0a5-5f10-4d6c-8ca4-6281c1acdde0')
      or exists (select 1 from pg_trigger
                  where tgrelid = 'public.restaurant_admin_branch_access'::regclass
                    and tgname = 'restaurant_admin_branch_access_same_restaurant'
                    and not tgisinternal),
    'cross-tenant access fixture missing and restaurant_admin_branch_access_same_restaurant does not exist';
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

-- =============================================================================
-- A4 · integrity triggers (as postgres: triggers bind every role)
-- A3 fixtures: Malaz category …01, Malaz items …02 (in shared SC) and …04 (in …01),
-- Malaz variant …03, Aziziah category …06, item …07, variant …08.
-- Every row this section adds is removed (or restored) before its end, so later
-- sections start from the A3 state. now() is the transaction start in this run, so
-- updated_at is proven by sending an old value and reading now() back.
-- =============================================================================
do $$
declare
  v_ki uuid;   -- a SHARED KO-KO item (read only)
  v_kv uuid;   -- one of its variants
begin
  select mi.id, v.id into v_ki, v_kv
    from public.menu_items mi join public.menu_item_variants v on v.menu_item_id = mi.id
   where mi.restaurant_id = '11111111-1111-1111-1111-111111111111' and mi.branch_id is null
   limit 1;
  assert v_ki is not null, 'no shared KO-KO item with a variant to test against';

  -- branch_id never changes, either direction, items and categories
  perform pg_temp.must_fail($q$update public.menu_items set branch_id = '2684a5cc-750c-449a-ba9f-48c7d95d58d9'
    where id = 'fd7cf41d-5458-46ee-b2c5-50d5f702f9ca'$q$, 'branch_id_immutable');
  perform pg_temp.must_fail($q$update public.menu_items set branch_id = null
    where id = '00000000-0085-4000-8000-000000000002'$q$, 'branch_id_immutable');
  perform pg_temp.must_fail($q$update public.menu_categories set branch_id = '2684a5cc-750c-449a-ba9f-48c7d95d58d9'
    where id = '2119aaf8-a0f8-49e2-976d-d60c3d890d3c'$q$, 'branch_id_immutable');
  perform pg_temp.must_fail($q$update public.menu_categories set branch_id = null
    where id = '00000000-0085-4000-8000-000000000001'$q$, 'branch_id_immutable');

  -- an item's category is shared or of the item's own branch
  perform pg_temp.must_fail($q$insert into public.menu_items (restaurant_id, category_id, slug, name_ar)
    values ('c13aa2bf-df82-4c30-810d-f9ea833ed3cc', '00000000-0085-4000-8000-000000000001', 't0085-shared-in-h', 'T')$q$,
    'category_branch_mismatch');                                   -- shared item into a Malaz category
  perform pg_temp.must_fail($q$insert into public.menu_items (restaurant_id, category_id, branch_id, slug, name_ar)
    values ('c13aa2bf-df82-4c30-810d-f9ea833ed3cc', '00000000-0085-4000-8000-000000000006',
            '2684a5cc-750c-449a-ba9f-48c7d95d58d9', 't0085-h-in-az', 'T')$q$,
    'category_branch_mismatch');                                   -- Malaz item into an Aziziah category
  perform pg_temp.must_fail($q$update public.menu_items set category_id = '00000000-0085-4000-8000-000000000001'
    where id = 'fd7cf41d-5458-46ee-b2c5-50d5f702f9ca'$q$, 'category_branch_mismatch');  -- shared item moved in
  perform pg_temp.must_fail($q$update public.menu_items set category_id = '00000000-0085-4000-8000-000000000006'
    where id = '00000000-0085-4000-8000-000000000002'$q$, 'category_branch_mismatch');  -- Malaz item moved to Aziziah's category
  perform pg_temp.must_fail($q$insert into public.menu_items (restaurant_id, category_id, slug, name_ar)
    values ('c13aa2bf-df82-4c30-810d-f9ea833ed3cc', '00000000-0085-4000-8000-0000000000fe', 't0085-nocat', 'T')$q$,
    'invalid_category');                                           -- a category that does not exist: not "shared"

  -- switch states: an item of the branch's restaurant, shared or of that branch
  perform pg_temp.must_fail(format(
    'insert into public.branch_item_state (branch_id, menu_item_id, is_active) values (%L, %L, false)',
    '2684a5cc-750c-449a-ba9f-48c7d95d58d9', v_ki), 'invalid_branch_item');   -- a KO-KO item under a clone branch
  perform pg_temp.must_fail(format(
    'insert into public.branch_item_state (branch_id, menu_item_id, is_active) values (%L, %L, false)',
    'dceee0a5-5f10-4d6c-8ca4-6281c1acdde0', 'bf4248d4-d78e-4fd9-bcc8-ff9cba404873'),
    'invalid_branch_item');                                        -- a clone item under KO-KO's branch
  perform pg_temp.must_fail($q$insert into public.branch_item_state (branch_id, menu_item_id, is_active)
    values ('2684a5cc-750c-449a-ba9f-48c7d95d58d9', '00000000-0085-4000-8000-000000000007', false)$q$,
    'invalid_branch_item');                                        -- an Aziziah-only item under Malaz
  perform pg_temp.must_fail($q$insert into public.branch_item_state (branch_id, menu_item_id, is_active)
    values ('2684a5cc-750c-449a-ba9f-48c7d95d58d9', '00000000-0085-4000-8000-0000000000fe', false)$q$,
    'invalid_branch_item');                                        -- an item that does not exist

  -- branch prices: SHARED items of the branch's restaurant only
  perform pg_temp.must_fail($q$insert into public.branch_variant_price (branch_id, variant_id, price)
    values ('2684a5cc-750c-449a-ba9f-48c7d95d58d9', '00000000-0085-4000-8000-000000000003', 5)$q$,
    'invalid_branch_price');                                       -- a Malaz-only variant under Malaz
  perform pg_temp.must_fail($q$insert into public.branch_variant_price (branch_id, variant_id, price)
    values ('7f60fd2c-effa-4c26-8767-cfb1b915f34d', '00000000-0085-4000-8000-000000000008', 5)$q$,
    'invalid_branch_price');                                       -- an Aziziah-only variant under Aziziah itself
  perform pg_temp.must_fail(format(
    'insert into public.branch_variant_price (branch_id, variant_id, price) values (%L, %L, 5)',
    '2684a5cc-750c-449a-ba9f-48c7d95d58d9', v_kv), 'invalid_branch_price');  -- a KO-KO variant under a clone branch
  perform pg_temp.must_fail($q$insert into public.branch_variant_price (branch_id, variant_id, price)
    values ('dceee0a5-5f10-4d6c-8ca4-6281c1acdde0', '54d5aa94-d0af-49f2-8b36-5ef483de4ca7', 5)$q$,
    'invalid_branch_price');                                       -- a clone variant under KO-KO's branch
  perform pg_temp.must_fail($q$insert into public.branch_variant_price (branch_id, variant_id, price)
    values ('2684a5cc-750c-449a-ba9f-48c7d95d58d9', '00000000-0085-4000-8000-0000000000fe', 5)$q$,
    'invalid_branch_price');                                       -- a variant that does not exist

  -- team access: only branches of the admin's own restaurant. The pre file already
  -- left the Malaz admin (61f73cb4…) linked to KO-KO's branch, so the UPDATE is pinned
  -- to its Malaz row, and the INSERT uses the Aziziah cashier's admin (no fixture row).
  perform pg_temp.must_fail($q$insert into public.restaurant_admin_branch_access (admin_id, branch_id)
    values ('490c315c-6569-45cc-b863-aa8d3853bd95', 'dceee0a5-5f10-4d6c-8ca4-6281c1acdde0')$q$,
    'invalid_branch_access');
  perform pg_temp.must_fail($q$update public.restaurant_admin_branch_access
    set branch_id = 'dceee0a5-5f10-4d6c-8ca4-6281c1acdde0'
    where admin_id = '61f73cb4-7758-4bb5-9d65-0d4a46ea45f1'
      and branch_id = '2684a5cc-750c-449a-ba9f-48c7d95d58d9'$q$, 'invalid_branch_access');
  perform pg_temp.must_fail($q$insert into public.restaurant_admin_branch_access (admin_id, branch_id)
    values ('00000000-0085-4000-8000-0000000000fe', '2684a5cc-750c-449a-ba9f-48c7d95d58d9')$q$,
    'invalid_branch_access');                                      -- an admin that does not exist

  -- updated_at is stamped by the trigger on insert AND update, whatever the client sends
  assert pg_temp.row_count($q$insert into public.branch_item_state (branch_id, menu_item_id, is_active, updated_at)
    values ('2684a5cc-750c-449a-ba9f-48c7d95d58d9', '00000000-0085-4000-8000-000000000002', false, '2000-01-01')$q$) = 1,
    'a branch cannot switch its own branch-only item';
  assert (select updated_at from public.branch_item_state
           where branch_id = '2684a5cc-750c-449a-ba9f-48c7d95d58d9'
             and menu_item_id = '00000000-0085-4000-8000-000000000002') = now(),
    'branch_item_state insert did not stamp updated_at';
  update public.branch_item_state set is_active = true, updated_at = '2000-01-01'
   where branch_id = '2684a5cc-750c-449a-ba9f-48c7d95d58d9'
     and menu_item_id = '00000000-0085-4000-8000-000000000002';
  assert (select updated_at from public.branch_item_state
           where branch_id = '2684a5cc-750c-449a-ba9f-48c7d95d58d9'
             and menu_item_id = '00000000-0085-4000-8000-000000000002') = now(),
    'branch_item_state update did not stamp updated_at';
  insert into public.branch_variant_price (branch_id, variant_id, price, updated_at)
  values ('2684a5cc-750c-449a-ba9f-48c7d95d58d9', '5cd4098b-39ce-4487-b10d-c512b0827f9e', 5, '2000-01-01');
  assert (select updated_at from public.branch_variant_price
           where branch_id = '2684a5cc-750c-449a-ba9f-48c7d95d58d9'
             and variant_id = '5cd4098b-39ce-4487-b10d-c512b0827f9e') = now(),
    'branch_variant_price insert did not stamp updated_at';
  update public.branch_variant_price set price = 6, updated_at = '2000-01-01'
   where branch_id = '2684a5cc-750c-449a-ba9f-48c7d95d58d9'
     and variant_id = '5cd4098b-39ce-4487-b10d-c512b0827f9e';
  assert (select updated_at from public.branch_variant_price
           where branch_id = '2684a5cc-750c-449a-ba9f-48c7d95d58d9'
             and variant_id = '5cd4098b-39ce-4487-b10d-c512b0827f9e') = now(),
    'branch_variant_price update did not stamp updated_at';

  -- leave the A3 state as found
  delete from public.branch_item_state
   where branch_id = '2684a5cc-750c-449a-ba9f-48c7d95d58d9' and menu_item_id = '00000000-0085-4000-8000-000000000002';
  delete from public.branch_variant_price
   where branch_id = '2684a5cc-750c-449a-ba9f-48c7d95d58d9' and variant_id = '5cd4098b-39ce-4487-b10d-c512b0827f9e';
end $$;

-- the Malaz manager hits the same walls (the triggers see rows its RLS hides)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"3dc59d53-f2ac-4854-a437-078b6be6bb29","role":"authenticated"}', true);
do $$ begin
  perform pg_temp.must_fail($q$update public.menu_items set branch_id = null
    where id = '00000000-0085-4000-8000-000000000002'$q$, 'branch_id_immutable');
  perform pg_temp.must_fail($q$insert into public.menu_items (restaurant_id, category_id, branch_id, slug, name_ar)
    values ('c13aa2bf-df82-4c30-810d-f9ea833ed3cc', '971d1472-957d-417a-be41-7fcd3659adf5',
            '2684a5cc-750c-449a-ba9f-48c7d95d58d9', 't0085-h-in-koko', 'T')$q$, '23503');  -- KO-KO category

  -- an item into an Aziziah-only category (invisible to the manager: the trigger is SECURITY DEFINER)
  perform pg_temp.must_fail($q$insert into public.menu_items (restaurant_id, category_id, branch_id, slug, name_ar)
    values ('c13aa2bf-df82-4c30-810d-f9ea833ed3cc', '00000000-0085-4000-8000-000000000006',
            '2684a5cc-750c-449a-ba9f-48c7d95d58d9', 't0085-h-in-az-mgr', 'T')$q$, 'category_branch_mismatch');
  perform pg_temp.must_fail($q$update public.menu_items set category_id = '00000000-0085-4000-8000-000000000006'
    where id = '00000000-0085-4000-8000-000000000002'$q$, 'category_branch_mismatch');
  -- a switch state for an Aziziah-only item, a price for its own branch-only variant
  perform pg_temp.must_fail($q$insert into public.branch_item_state (branch_id, menu_item_id, is_active)
    values ('2684a5cc-750c-449a-ba9f-48c7d95d58d9', '00000000-0085-4000-8000-000000000007', false)$q$, 'invalid_branch_item');
  perform pg_temp.must_fail($q$insert into public.branch_variant_price (branch_id, variant_id, price)
    values ('2684a5cc-750c-449a-ba9f-48c7d95d58d9', '00000000-0085-4000-8000-000000000003', 5)$q$, 'invalid_branch_price');

  -- a legitimate move still works: its own item from its category to a shared one, and back
  assert pg_temp.row_count($q$update public.menu_items set category_id = '2119aaf8-a0f8-49e2-976d-d60c3d890d3c'
    where id = '00000000-0085-4000-8000-000000000004'$q$) = 1, 'manager cannot move its item into a shared category';
  assert pg_temp.row_count($q$update public.menu_items set category_id = '00000000-0085-4000-8000-000000000001'
    where id = '00000000-0085-4000-8000-000000000004'$q$) = 1, 'manager cannot move its item back to its own category';
end $$;
reset role;

-- the owner: the existing owner_manage_branch_access policy lets it write any access row
-- for its own admins, even one pointing at another tenant's branch - the trigger stops that
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"3bfca34a-b605-44cd-bade-1fa135730fb5","role":"authenticated"}', true);
do $$ begin
  assert pg_temp.row_count($q$insert into public.restaurant_admin_branch_access (admin_id, branch_id)
    values ('490c315c-6569-45cc-b863-aa8d3853bd95', '2684a5cc-750c-449a-ba9f-48c7d95d58d9')$q$) = 1,
    'owner cannot link its admin to its own branch';
  assert pg_temp.row_count($q$delete from public.restaurant_admin_branch_access
    where admin_id = '490c315c-6569-45cc-b863-aa8d3853bd95' and branch_id = '2684a5cc-750c-449a-ba9f-48c7d95d58d9'$q$) = 1,
    'owner cannot unlink its admin';
  perform pg_temp.must_fail($q$insert into public.restaurant_admin_branch_access (admin_id, branch_id)
    values ('490c315c-6569-45cc-b863-aa8d3853bd95', 'dceee0a5-5f10-4d6c-8ca4-6281c1acdde0')$q$, 'invalid_branch_access');
  perform pg_temp.must_fail($q$update public.restaurant_admin_branch_access
    set branch_id = 'dceee0a5-5f10-4d6c-8ca4-6281c1acdde0'
    where admin_id = '490c315c-6569-45cc-b863-aa8d3853bd95'
      and branch_id = '7f60fd2c-effa-4c26-8767-cfb1b915f34d'$q$, 'invalid_branch_access');
end $$;
reset role;

select 'A4 ok' as summary;

-- =============================================================================
-- A5 · get_public_menu(p_slug, p_branch_id, p_table_label)
-- =============================================================================
-- KO-KO + koko-test: categories byte-identical on every path; fingerprint unchanged
do $$
declare
  b                 record;
  koko_default      uuid := public.get_default_branch_id('11111111-1111-1111-1111-111111111111');
  koko_test_default uuid := public.get_default_branch_id((select id from public.restaurants where slug = 'koko-test'));
begin
  select * into b from _baseline;
  assert md5((public.get_public_menu('koko') -> 'categories')::text) = b.koko_categories,
    'koko: (slug) categories changed';
  assert md5((public.get_public_menu('koko', null) -> 'categories')::text) = b.koko_categories,
    'koko: (slug, null) categories changed';
  assert md5((public.get_public_menu('koko', koko_default) -> 'categories')::text) = b.koko_categories,
    'koko: (slug, default branch) categories changed';
  assert md5((public.get_public_menu('koko-test') -> 'categories')::text) = b.koko_test_categories,
    'koko-test: (slug) categories changed';
  assert md5((public.get_public_menu('koko-test', null) -> 'categories')::text) = b.koko_test_categories,
    'koko-test: (slug, null) categories changed';
  assert md5((public.get_public_menu('koko-test', koko_test_default) -> 'categories')::text) = b.koko_test_categories,
    'koko-test: (slug, default branch) categories changed';
  assert public.get_export_fingerprint('koko') = b.koko_fingerprint, 'koko: get_export_fingerprint changed';
  assert public.get_public_menu('koko') -> 'branch' = 'null'::jsonb, 'null path must return "branch": null';
  assert public.get_public_menu('koko', koko_default) -> 'branch' ->> 'slug' = 'main', 'koko default branch not resolved';
  assert to_regprocedure('public.get_public_menu(text)') is null, 'the one-arg get_public_menu still exists';
  assert has_function_privilege('anon', 'public.get_public_menu(text, uuid, text)', 'execute'), 'anon cannot run get_public_menu';
end $$;

-- clone fixtures: a Malaz-only item, a Malaz switch-off, a Malaz price, two tables
insert into public.menu_items (id, restaurant_id, category_id, branch_id, slug, name_ar)
values ('00000000-0085-4000-8000-000000000051', 'c13aa2bf-df82-4c30-810d-f9ea833ed3cc',
        '2119aaf8-a0f8-49e2-976d-d60c3d890d3c', '2684a5cc-750c-449a-ba9f-48c7d95d58d9', 't0085-malaz-only', 'T');
insert into public.menu_item_variants (id, menu_item_id, variant_key, price)
values ('00000000-0085-4000-8000-000000000052', '00000000-0085-4000-8000-000000000051', 'single', 12);
insert into public.branch_item_state (branch_id, menu_item_id, is_active)
values ('2684a5cc-750c-449a-ba9f-48c7d95d58d9', '905701d3-4a07-418b-9039-9e7786e76080', false);
insert into public.branch_variant_price (branch_id, variant_id, price)
values ('2684a5cc-750c-449a-ba9f-48c7d95d58d9', '5cd4098b-39ce-4487-b10d-c512b0827f9e', 27);
insert into public.restaurant_tables (id, restaurant_id, label, branch_id)
values ('00000000-0085-4000-8000-000000000053', 'c13aa2bf-df82-4c30-810d-f9ea833ed3cc', 't0085',
        '2684a5cc-750c-449a-ba9f-48c7d95d58d9'),
       ('00000000-0085-4000-8000-000000000054', 'c13aa2bf-df82-4c30-810d-f9ea833ed3cc', 't0085-nobranch', null);

-- shows(menu, id): a category or item with that id is in the payload
create function pg_temp.shows(p_menu jsonb, p_id uuid) returns boolean language sql as $$
  select jsonb_path_exists(p_menu, '$.categories.** ? (@.id == $id)', jsonb_build_object('id', p_id))
$$;
-- price_of(menu, item): the item's first variant price as served
create function pg_temp.price_of(p_menu jsonb, p_item uuid) returns numeric language sql as $$
  select jsonb_path_query_first(p_menu, '$.categories[*].items[*] ? (@.id == $id).variants[0].price',
                                jsonb_build_object('id', p_item))::numeric
$$;

do $$
declare
  v_az    constant uuid := '7f60fd2c-effa-4c26-8767-cfb1b915f34d';  -- Aziziah (default)
  v_ml    constant uuid := '2684a5cc-750c-449a-ba9f-48c7d95d58d9';  -- Malaz
  v_only  constant uuid := '00000000-0085-4000-8000-000000000051';  -- Malaz-only item
  v_off   constant uuid := '905701d3-4a07-418b-9039-9e7786e76080';  -- shared, off in Malaz
  v_px    constant uuid := 'c17604cb-e2da-423a-9f13-5d4b4fcfbb6b';  -- shared, 25 base / 27 in Malaz
  v_hcat  constant uuid := '00000000-0085-4000-8000-000000000001';  -- Malaz-only category (A3)
  m_ml jsonb;
  m_az jsonb;
  m_0  jsonb;
begin
  m_ml := public.get_public_menu('rzrz-bukhari-test', v_ml);
  m_az := public.get_public_menu('rzrz-bukhari-test', v_az);
  m_0  := public.get_public_menu('rzrz-bukhari-test');

  assert pg_temp.shows(m_ml, v_only), 'Malaz-only item missing from the Malaz menu';
  assert not pg_temp.shows(m_az, v_only), 'Malaz-only item shown in Aziziah';
  assert not pg_temp.shows(m_0, v_only), 'Malaz-only item on the shared (null) path';

  assert not pg_temp.shows(m_ml, v_off), 'switched-off item still shown in Malaz';
  assert pg_temp.shows(m_az, v_off) and pg_temp.shows(m_0, v_off), 'Malaz switch-off leaked to other paths';

  assert pg_temp.price_of(m_ml, v_px) = 27, 'Malaz price not applied';
  assert pg_temp.price_of(m_az, v_px) = 25 and pg_temp.price_of(m_0, v_px) = 25, 'Malaz price leaked';

  assert pg_temp.shows(m_ml, v_hcat), 'Malaz-only category missing in Malaz';
  assert not pg_temp.shows(m_0, v_hcat), 'branch-only category on the null path';

  assert m_ml -> 'branch' = jsonb_build_object('id', v_ml, 'slug', 'h', 'table_locked', false),
    'branch key wrong for a branch id';
  assert m_0 -> 'branch' = 'null'::jsonb, 'null path must return "branch": null';
  assert public.get_public_menu('rzrz-bukhari-test', 'dceee0a5-5f10-4d6c-8ca4-6281c1acdde0') -> 'branch' = 'null'::jsonb,
    'another tenant''s branch was accepted';

  -- a table QR pins its branch (over p_branch_id); a table without a branch = default branch
  assert public.get_public_menu('rzrz-bukhari-test', v_az, 't0085') -> 'branch'
         = jsonb_build_object('id', v_ml, 'slug', 'h', 'table_locked', true),
    'Malaz table did not lock to Malaz';
  assert pg_temp.shows(public.get_public_menu('rzrz-bukhari-test', null, 't0085'), v_only),
    'table menu is not the Malaz menu';
  assert public.get_public_menu('rzrz-bukhari-test', null, 't0085-nobranch') -> 'branch'
         = jsonb_build_object('id', v_az, 'slug', 'main', 'table_locked', true),
    'branchless table did not resolve to the default branch';
end $$;

-- A branch price counts for SHARED items only (controller ruling). Nothing stops an owner
-- re-parenting a priced variant onto a branch-only item, and postgres can do it here: the
-- price check trigger fires on the price row, not on the variant, so seed the price while
-- the variant's item is shared, then move the variant onto the Malaz-only item. The stale
-- branch_variant_price row (99) must be ignored: Malaz serves the variant's own price (9).
insert into public.menu_item_variants (id, menu_item_id, variant_key, price)
values ('00000000-0085-4000-8000-000000000055', 'c17604cb-e2da-423a-9f13-5d4b4fcfbb6b', 't0085-rp', 9);
insert into public.branch_variant_price (branch_id, variant_id, price)
values ('2684a5cc-750c-449a-ba9f-48c7d95d58d9', '00000000-0085-4000-8000-000000000055', 99);
update public.menu_item_variants
   set menu_item_id = '00000000-0085-4000-8000-000000000051'
 where id = '00000000-0085-4000-8000-000000000055';

do $$
begin
  assert (select count(*) from public.branch_variant_price
           where variant_id = '00000000-0085-4000-8000-000000000055') = 1,
    'fixture: the stale branch price row is gone';
  assert (select (v ->> 'price')::numeric
            from jsonb_path_query(
                   public.get_public_menu('rzrz-bukhari-test', '2684a5cc-750c-449a-ba9f-48c7d95d58d9'),
                   '$.categories[*].items[*] ? (@.id == "00000000-0085-4000-8000-000000000051").variants[*] ? (@.key == "t0085-rp")'
                 ) v) = 9,
    'a branch price was applied to a variant of a branch-only item';
end $$;

select 'A5 ok' as summary;

-- =============================================================================
-- A6 · submit_order (branch-aware lookup) + build_pos_outbox_payload
-- =============================================================================
-- Pin "open now": '{}' = no day configured = open (is_within_hours), whatever
-- hours the clone's owner sets later. The orders_check_open_hours trigger reads it.
update public.restaurant_branches set hours_json = '{}'::jsonb
 where restaurant_id = 'c13aa2bf-df82-4c30-810d-f9ea833ed3cc';
-- fixtures
insert into public.branch_variant_price (branch_id, variant_id, price)            -- I1: 30 base, 35 in Malaz
values ('2684a5cc-750c-449a-ba9f-48c7d95d58d9', '54d5aa94-d0af-49f2-8b36-5ef483de4ca7', 35);
update public.menu_items set is_active = false
 where id = '54e8fee5-18ed-4ec4-b339-62919a13cc51';                                 -- I7 inactive
update public.menu_categories set is_active = false
 where id = 'bd074f7a-eb00-45cd-94f1-91e5e8dad7ae';                                 -- rice (holds I5) inactive
insert into public.branch_item_state (branch_id, menu_item_id, is_active)          -- I8 off in Malaz
values ('2684a5cc-750c-449a-ba9f-48c7d95d58d9', '3c7d5193-a750-4d92-968a-1f1c6310c114', false);

-- one-line pickup order on the clone; 'variant' omitted on purpose (null)
create function pg_temp.clone_order(p_branch uuid, p_item uuid, p_price numeric) returns jsonb
language sql as $$
  select jsonb_build_object(
    'restaurant_id', 'c13aa2bf-df82-4c30-810d-f9ea833ed3cc',
    'branch_id',     p_branch,
    'phone',         '0500000085',
    'order_type',    'pickup',
    'items', jsonb_build_array(jsonb_build_object(
      'item_id',     p_item,
      'variant_key', 'single',
      'item_name',   (select name_ar from public.menu_items where id = p_item),
      'qty',         1,
      'unit_price',  p_price)))
$$;

do $$
declare
  v_az        constant uuid := '7f60fd2c-effa-4c26-8767-cfb1b915f34d';  -- Aziziah
  v_ml        constant uuid := '2684a5cc-750c-449a-ba9f-48c7d95d58d9';  -- Malaz
  v_i1        constant uuid := 'bf4248d4-d78e-4fd9-bcc8-ff9cba404873';  -- shared, POS-mapped
  v_order     uuid;
  v_name_join bigint;
begin
  -- rejected: item_unavailable:<item_id>
  perform pg_temp.must_fail(format('select public.submit_order(%L::jsonb)',
    pg_temp.clone_order(v_az, '54e8fee5-18ed-4ec4-b339-62919a13cc51', 10)),
    'item_unavailable:54e8fee5-18ed-4ec4-b339-62919a13cc51');                    -- inactive item
  perform pg_temp.must_fail(format('select public.submit_order(%L::jsonb)',
    pg_temp.clone_order(v_az, 'c08b32c5-3197-4552-adaf-e963838d29a1', 8)),
    'item_unavailable:%');                                                       -- inactive category
  perform pg_temp.must_fail(format('select public.submit_order(%L::jsonb)',
    pg_temp.clone_order(v_az, '00000000-0085-4000-8000-000000000051', 12)),
    'item_unavailable:%');                                                       -- Malaz-only item, Aziziah order
  perform pg_temp.must_fail(format('select public.submit_order(%L::jsonb)',
    pg_temp.clone_order(v_ml, '3c7d5193-a750-4d92-968a-1f1c6310c114', 10)),
    'item_unavailable:%');                                                       -- switched off in Malaz
  -- the floor is the branch price
  perform pg_temp.must_fail(format('select public.submit_order(%L::jsonb)',
    pg_temp.clone_order(v_ml, v_i1, 30)), '%below menu price 35.00%');

  -- accepted
  perform public.submit_order(pg_temp.clone_order(v_az, v_i1, 30));                                    -- base price, Aziziah
  perform public.submit_order(pg_temp.clone_order(v_az, '3c7d5193-a750-4d92-968a-1f1c6310c114', 10));  -- only off in Malaz
  perform public.submit_order(pg_temp.clone_order(v_ml, '00000000-0085-4000-8000-000000000051', 12));  -- Malaz-only, Malaz
  v_order := (public.submit_order(pg_temp.clone_order(v_ml, v_i1, 35)) ->> 'order_id')::uuid;          -- Malaz price
  assert (select count(*) from public.order_items
           where order_id = v_order and menu_item_id = v_i1 and variant_key = 'single') = 1,
    'order_items.menu_item_id / variant_key not written';

  -- A5's re-parented variant (t0085-rp: own price 9, stale Malaz price row 99, now on the
  -- Malaz-only item): a branch price counts for shared items only, so the floor is 9 --
  -- the price get_public_menu serves -- and not the stale 99.
  perform public.submit_order(jsonb_set(
    pg_temp.clone_order(v_ml, '00000000-0085-4000-8000-000000000051', 9),
    '{items,0,variant_key}', '"t0085-rp"'));
  perform pg_temp.must_fail(format('select public.submit_order(%L::jsonb)',
    jsonb_set(pg_temp.clone_order(v_ml, '00000000-0085-4000-8000-000000000051', 8),
              '{items,0,variant_key}', '"t0085-rp"')), '%below menu price 9.00%');

  -- POS: the id-first match agrees with today's name join for a mapped shared item ...
  select pim.pos_item_id into v_name_join
    from public.pos_item_map pim
    join public.menu_items mi on mi.id = pim.menu_item_id
   where pim.restaurant_id = 'c13aa2bf-df82-4c30-810d-f9ea833ed3cc'
     and mi.name_ar = (select name_ar from public.menu_items where id = v_i1)
   limit 1;
  assert v_name_join is not null, 'fixture: bf4248d4… should be POS-mapped on the clone';
  assert (public.build_pos_outbox_payload(v_order) #>> '{items,0,pos_item_id}')::bigint = v_name_join,
    'id-first pos_item_id differs from the name join';
  -- ... it is the id that matched: a renamed line still maps
  update public.order_items set item_name = 't0085-renamed' where order_id = v_order;
  assert (public.build_pos_outbox_payload(v_order) #>> '{items,0,pos_item_id}')::bigint = v_name_join,
    'renamed line lost its POS id (id-first match not used)';
  -- old lines (no menu_item_id) keep today's name join
  update public.order_items set menu_item_id = null where order_id = v_order;
  assert public.build_pos_outbox_payload(v_order) #> '{items,0,pos_item_id}' = 'null'::jsonb,
    'a legacy line matched without its name';
  update public.order_items set item_name = (select name_ar from public.menu_items where id = v_i1)
   where order_id = v_order;
  assert (public.build_pos_outbox_payload(v_order) #>> '{items,0,pos_item_id}')::bigint = v_name_join,
    'legacy name join broke';
end $$;

do $$ begin
  assert not has_function_privilege('anon', 'public.build_pos_outbox_payload(uuid)', 'execute'),
    'anon can run build_pos_outbox_payload';
  assert not has_function_privilege('authenticated', 'public.build_pos_outbox_payload(uuid)', 'execute'),
    'authenticated can run build_pos_outbox_payload';
  assert has_function_privilege('anon', 'public.submit_order(jsonb)', 'execute'), 'anon lost submit_order';
end $$;

select 'A6 ok' as summary;
