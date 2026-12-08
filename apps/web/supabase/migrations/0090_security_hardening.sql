-- 0090 — security hardening from the 2026-12-08 audit
-- APPLIED to prod (dhmjrrsynfvomlzhggvu) 2026-12-08 via the Management API.
-- Every statement is idempotent; safe to re-run.

-- 1) The 2026-08-17 wipe-day backup tables were created with CREATE TABLE AS,
--    which kept the default anon/authenticated grants with RLS off.
--    RLS on + zero policies = service_role only. (Same as 0084 part A.)
revoke all on public.customers_backup_20260817   from anon, authenticated;
revoke all on public.orders_backup_20260817      from anon, authenticated;
revoke all on public.order_items_backup_20260817 from anon, authenticated;
alter table public.customers_backup_20260817   enable row level security;
alter table public.orders_backup_20260817      enable row level security;
alter table public.order_items_backup_20260817 enable row level security;

-- 2) Internal helpers had the default PUBLIC execute grant, so PostgREST exposed
--    them as /rest/v1/rpc/*. Their only callers are SECURITY DEFINER functions
--    (submit_order, stamp_menulink_invoice_no, enqueue_pos_outbox), which run as
--    the owner and keep working. Verified with an anonymous order on the clone.
revoke execute on function public.build_pos_outbox_payload(uuid)  from public, anon, authenticated;
revoke execute on function public.claim_menulink_invoice_no(uuid) from public, anon, authenticated;
revoke execute on function public.next_order_number(uuid)         from public, anon, authenticated;

-- 3) Google-signed-in customers are `authenticated` and read 0 branches, so their
--    orders fell back to the default branch. Same definition 0085 recreates.
drop policy if exists "anon_read_branches" on public.restaurant_branches;
create policy "anon_read_branches" on public.restaurant_branches
  for select to anon, authenticated
  using (is_active = true);
