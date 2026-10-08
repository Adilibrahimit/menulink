-- 0085_per_branch_menu.pre.test.sql
--
-- Runs FIRST, before the migration, in the same rolled-back transaction
-- (apps/web/scripts/sql-test.mjs wraps everything in begin … rollback).
--  1. _baseline: what 0085 must not change, captured from the CURRENT functions.
--  2. Two assertion helpers for the test file (pg_temp: gone with the session).
-- Run alone it prints the baseline (the before/after-apply check in Task A7).

create temp table _baseline as
select md5((public.get_public_menu('koko') -> 'categories')::text)      as koko_categories,
       md5((public.get_public_menu('koko-test') -> 'categories')::text) as koko_test_categories,
       public.get_export_fingerprint('koko')                            as koko_fingerprint;

-- must_fail(sql, pattern): passes only if sql raises an error whose SQLSTATE or
-- message matches the LIKE pattern. Its own failures use errcode assert_failure,
-- which "when others" never catches.
create function pg_temp.must_fail(p_sql text, p_like text) returns void
language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlstate like p_like or sqlerrm like p_like then
      return;
    end if;
    raise exception 'expected [%] from [%], got [%] %', p_like, p_sql, sqlstate, sqlerrm
      using errcode = 'assert_failure';
  end;
  raise exception 'expected [%] from [%], but it succeeded', p_like, p_sql
    using errcode = 'assert_failure';
end $$;

-- row_count(sql): rows the statement touched. RLS turns a forbidden
-- UPDATE/DELETE into a silent 0, so that is what the tests assert.
create function pg_temp.row_count(p_sql text) returns bigint
language plpgsql as $$
declare
  n bigint;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return n;
end $$;

-- Fixture for the cross-tenant lock in branch_menu_role (A3 test): the clone's Malaz
-- admin linked to KO-KO's branch (reads KO-KO's branch id, writes no KO-KO row).
-- Seeded HERE, before the migration, so A4's BEFORE INSERT trigger on
-- restaurant_admin_branch_access cannot block it. Against an already-applied schema
-- (A7 step 6b) that trigger raises 'invalid_branch_access' (P0001): the row is then
-- simply absent, and the A3 assertions hold because nothing can create it.
do $$ begin
  insert into public.restaurant_admin_branch_access (admin_id, branch_id)
  values ('61f73cb4-7758-4bb5-9d65-0d4a46ea45f1', 'dceee0a5-5f10-4d6c-8ca4-6281c1acdde0');
exception when raise_exception then
  null;
end $$;

select * from _baseline;
