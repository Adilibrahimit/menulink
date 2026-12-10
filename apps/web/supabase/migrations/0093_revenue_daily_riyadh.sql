-- 0093 · v_revenue_daily: Riyadh calendar days, cancelled orders left out
--
-- The admin dashboard read "today's revenue" from this view, which
--   * summed every order, cancelled ones included, and
--   * cut days at midnight UTC (03:00 in Riyadh), so the dashboard day
--     disagreed with the orders page, which already uses Asia/Riyadh.
--
-- Same columns, same order, same tenant filter as 0071, so CREATE OR REPLACE
-- keeps the existing grants (authenticated only; anon was revoked in 0071).
-- The admin dashboard is the only reader.

create or replace view public.v_revenue_daily as
select * from (
  select
    restaurant_id,
    (created_at at time zone 'Asia/Riyadh')::date as day,
    count(*)::int                                  as orders,
    count(distinct customer_id)::int               as unique_customers,
    sum(total)::numeric(12,2)                      as revenue,
    avg(total)::numeric(12,2)                      as avg_ticket
  from public.orders
  where status <> 'cancelled'
  group by restaurant_id, (created_at at time zone 'Asia/Riyadh')::date
) _s
where public.has_restaurant_access(_s.restaurant_id) or public.is_platform_admin();
