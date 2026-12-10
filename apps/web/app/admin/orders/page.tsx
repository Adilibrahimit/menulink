import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase-server";
import { hasAddon } from "@/lib/addons";
import OrdersLive from "./orders-live";

export default async function OrdersPage() {
  const me = await requireAdmin();
  const sb = createClient();

  // Pull last 200 to cover several days of today-filter switching without re-fetching.
  // The OrdersLive client component then filters in-memory based on the toggle state.
  const [{ data: orders }, { data: rest }, { data: branchRows }, excelEnabled, pushEnabled, driversEnabled] = await Promise.all([
    sb
      .from("orders")
      .select("id, customer_id, order_type, channel, status, subtotal, delivery_fee, total, address, notes, car_plate, car_color, car_arrived_at, table_label, driver_id, branch_id, created_at, customers(name, phone), order_items(id, item_name, variant, qty, unit_price, line_total)")
      .eq("restaurant_id", me.restaurant_id)
      .order("created_at", { ascending: false })
      .limit(200),
    sb
      .from("restaurants")
      .select("slug")
      .eq("id", me.restaurant_id)
      .single(),
    sb
      .from("restaurant_branches")
      .select("id, name_ar")
      .eq("restaurant_id", me.restaurant_id)
      .eq("is_active", true)
      .order("sort_order"),
    hasAddon(me.restaurant_id, "excel_export"),
    hasAddon(me.restaurant_id, "push_marketing"),
    hasAddon(me.restaurant_id, "drivers"),
  ]);

  const branches = (branchRows ?? []) as { id: string; name_ar: string }[];

  let drivers: { id: string; name: string; branch_id: string | null }[] = [];
  if (driversEnabled) {
    const { data } = await sb
      .from("drivers")
      .select("id, name, branch_id")
      .eq("restaurant_id", me.restaurant_id)
      .eq("is_active", true)
      .order("name");
    drivers = (data ?? []) as typeof drivers;
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">الطلبات</h1>
      <p className="text-sm text-on-surface-variant">
        التحديث مباشر — كل طلب جديد يظهر تلقائياً. فعّل الصوت لتلقي إشعارات صوتية.
      </p>
      <OrdersLive
        restaurantId={me.restaurant_id}
        restaurantSlug={rest?.slug ?? "report"}
        initial={orders ?? []}
        excelEnabled={excelEnabled}
        pushEnabled={pushEnabled}
        drivers={drivers}
        branches={branches}
      />
    </div>
  );
}
