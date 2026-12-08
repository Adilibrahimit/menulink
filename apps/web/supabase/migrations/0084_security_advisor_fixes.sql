-- 0084 — Supabase security-advisor follow-up (written 2026-08-19, applied/decided 2026-12-08/09)
--
-- A) APPLIED 2026-12-08 (also recorded in 0090): the 08-17 wipe-day backup tables
--    were created with CREATE TABLE AS, kept the default anon/authenticated grants
--    and had RLS off. Lock, don't drop: RLS on + zero policies = service_role only.
revoke all on public.customers_backup_20260817   from anon, authenticated;
revoke all on public.orders_backup_20260817      from anon, authenticated;
revoke all on public.order_items_backup_20260817 from anon, authenticated;
alter table public.customers_backup_20260817   enable row level security;
alter table public.orders_backup_20260817      enable row level security;
alter table public.order_items_backup_20260817 enable row level security;

-- B) DECIDED NOT TO APPLY (2026-12-09). The advisor flags six analytics views as
--    SECURITY DEFINER, but every one ends in
--      WHERE has_restaurant_access(restaurant_id) OR is_platform_admin()
--    and auth.uid() inside them is the caller's, so they are not a cross-tenant leak.
--    Measured on prod in a rolled-back transaction: a signed-in stranger reads 0
--    rows; owner = own restaurant only; ops = all. Turning security_invoker on would
--    change one thing only: base-table RLS on orders/customers is owner-only, so
--    team members (cashier, branch_manager) would lose their analytics. Keep as is.
--    alter view public.v_customer_rfm             set (security_invoker = on);
--    alter view public.v_customer_ltv             set (security_invoker = on);
--    alter view public.v_dormant_customers        set (security_invoker = on);
--    alter view public.v_top_items_per_customer   set (security_invoker = on);
--    alter view public.v_top_items_per_restaurant set (security_invoker = on);
--    alter view public.v_revenue_daily            set (security_invoker = on);

-- C) APPLIED 2026-12-09: v_tenant_engagement is read only by /ops with a staff
--    JWT; anon saw names + zero counts. No reason to hold SELECT.
revoke select on public.v_tenant_engagement from anon;
