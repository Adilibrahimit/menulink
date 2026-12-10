import { notFound } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import { createClient } from "@/lib/supabase-server";
import { hasAddon } from "@/lib/addons";
import PosDashboard from "./pos-dashboard";

export default async function AdminPosPage() {
  const me = await requireOwner();
  if (!(await hasAddon(me.restaurant_id, "pos_bridge"))) notFound();

  const sb = createClient();
  const [
    { data: outbox },
    { data: syncEvents },
    { data: posSettings },
    { data: itemMap },
    { data: menuItems },
    { data: branches },
    { data: posCatalog },
  ] = await Promise.all([
    sb
      .from("pos_outbox")
      .select("*")
      .eq("restaurant_id", me.restaurant_id)
      .order("created_at", { ascending: false })
      .limit(100),
    sb
      .from("pos_sync_events")
      .select("*")
      .eq("restaurant_id", me.restaurant_id)
      .order("created_at", { ascending: false })
      .limit(100),
    sb
      .from("pos_settings")
      .select("*")
      .eq("restaurant_id", me.restaurant_id)
      .maybeSingle(),
    sb
      .from("pos_item_map")
      .select("restaurant_id, menu_item_id, pos_item_id, pos_variant_key, pos_item_name, display_name_override, notes")
      .eq("restaurant_id", me.restaurant_id),
    sb
      .from("menu_items")
      .select("id, name_ar, is_active")
      .eq("restaurant_id", me.restaurant_id)
      .eq("is_active", true),
    sb
      .from("restaurant_branches")
      .select("id, name_ar")
      .eq("restaurant_id", me.restaurant_id)
      .eq("is_active", true)
      .order("sort_order"),
    sb
      .from("pos_items_catalog")
      .select("pos_item_id, pos_item_name, pos_category, price, is_active")
      .eq("restaurant_id", me.restaurant_id),
  ]);

  const syncedOutboxIds = (outbox ?? [])
    .filter((r: { status: string; order_id: string }) => r.status === "synced")
    .map((r: { order_id: string }) => r.order_id);

  let heldCount = 0;
  if (syncedOutboxIds.length > 0) {
    const { count } = await sb
      .from("orders")
      .select("id", { count: "exact", head: true })
      .in("id", syncedOutboxIds)
      .eq("status", "submitted");
    heldCount = count ?? 0;
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">مراقبة نقاط البيع</h1>
      <p className="text-sm text-on-surface-variant">
        حالة المزامنة مع نظام نقاط البيع — الطلبات المرسلة، الأخطاء، ربط الأصناف.
      </p>
      <PosDashboard
        restaurantId={me.restaurant_id}
        outbox={outbox ?? []}
        syncEvents={syncEvents ?? []}
        posSettings={posSettings}
        itemMap={itemMap ?? []}
        menuItems={(menuItems ?? []) as { id: string; name_ar: string; is_active: boolean }[]}
        branches={(branches ?? []) as { id: string; name_ar: string }[]}
        posCatalog={(posCatalog ?? []) as { pos_item_id: number; pos_item_name: string | null; pos_category: string | null; price: number | null; is_active: boolean }[]}
        heldInvoiceCount={heldCount}
      />
    </div>
  );
}
