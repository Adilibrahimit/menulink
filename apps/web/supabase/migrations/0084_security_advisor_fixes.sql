-- 0084 — close the two Supabase security-advisor criticals (2026-08-19)
--
-- A) The 08-17 wipe-day backups landed in `public` via CREATE TABLE AS SELECT,
--    which inherits the default anon/authenticated grants and has RLS off.
--    customers_backup holds phone/email/address → this is the PII alert.
--    Lock, don't drop: keep the safety net until the wipe is settled.
-- B) Six analytics views are SECURITY DEFINER (no security_invoker), so they
--    bypass RLS. Every reader is a server component using the caller's JWT and
--    already filters .eq(restaurant_id), but PostgREST is directly reachable:
--    any signed-in customer could GET /rest/v1/v_customer_rfm cross-tenant.
--    Base-table RLS (owns_restaurant / is_platform_admin) covers the app's
--    real access, so flipping the flag is a drop-in.

-- A) backups: no role but service_role touches them
revoke all on public.customers_backup_20260817   from anon, authenticated;
revoke all on public.orders_backup_20260817      from anon, authenticated;
revoke all on public.order_items_backup_20260817 from anon, authenticated;

alter table public.customers_backup_20260817   enable row level security;
alter table public.orders_backup_20260817      enable row level security;
alter table public.order_items_backup_20260817 enable row level security;
-- ponytail: no policies on purpose — RLS on + zero policies = service_role only

-- B) views obey the caller's RLS
alter view public.v_customer_rfm            set (security_invoker = on);
alter view public.v_customer_ltv            set (security_invoker = on);
alter view public.v_dormant_customers       set (security_invoker = on);
alter view public.v_top_items_per_customer  set (security_invoker = on);
alter view public.v_top_items_per_restaurant set (security_invoker = on);
alter view public.v_revenue_daily           set (security_invoker = on);

-- v_tenant_engagement already has security_invoker=true; only /ops reads it
-- server-side with a staff JWT, so anon has no business holding SELECT.
revoke select on public.v_tenant_engagement from anon;
