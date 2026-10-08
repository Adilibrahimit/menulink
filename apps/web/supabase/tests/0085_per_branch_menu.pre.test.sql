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

select * from _baseline;
