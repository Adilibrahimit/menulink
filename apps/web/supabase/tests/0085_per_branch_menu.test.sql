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
