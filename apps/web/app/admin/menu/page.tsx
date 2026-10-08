import { requireMenuAccess, getBranchFeatures } from "@/lib/menu-access";
import { createClient } from "@/lib/supabase-server";
import MenuEditor from "./menu-editor";
import CashierList from "./cashier-list";
import BranchSwitcher from "./branch-switcher";
import { resolveMenuView } from "./menu-view";
import type { Category, MenuItem, Variant } from "@/lib/types";

export type CategoryWithItems = Category & {
  items: (MenuItem & { variants: Variant[] })[];
};

export default async function MenuPage({
  searchParams,
}: {
  searchParams: { branch?: string | string[] };
}) {
  const access = await requireMenuAccess();
  const rid = access.me.restaurant_id;
  const features = await getBranchFeatures(rid);
  const resolved = resolveMenuView({
    role: access.role,
    branchIds: access.branchIds,
    branchFeatures: features.on,
    activeBranches: features.branches,
    requested: typeof searchParams.branch === "string" ? searchParams.branch : null,
  });

  if (resolved.kind !== "ok") {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-bold">القائمة</h1>
        <p className="text-sm text-neutral-500 bg-white border border-neutral-200 rounded-xl p-6">
          {resolved.kind === "off"
            ? "تعديل القائمة حسب الفرع غير مفعّل لهذا المطعم. تواصل مع المالك."
            : "لا يوجد فرع نشط مرتبط بحسابك. اطلب من المالك ربطك بفرع."}
        </p>
      </div>
    );
  }

  const { view } = resolved;
  const branchId = view.mode === "branch" ? view.branchId : null;
  const sb = createClient();

  // Base view = shared rows only (branch_id null). Branch view = shared + this
  // branch's own rows, plus its overrides. RLS narrows team members further.
  // Variants come embedded, so they are exactly the variants of the loaded items.
  const scope = `branch_id.is.null,branch_id.eq.${branchId}`;
  const cats = sb.from("menu_categories").select("*").eq("restaurant_id", rid);
  const items = sb.from("menu_items").select("*, menu_item_variants(*)").eq("restaurant_id", rid);
  const [cr, ir, sr, pr] = await Promise.all([
    (branchId ? cats.or(scope) : cats.is("branch_id", null)).order("sort"),
    (branchId ? items.or(scope) : items.is("branch_id", null))
      .order("sort")
      .order("sort", { referencedTable: "menu_item_variants" }),
    branchId
      ? sb.from("branch_item_state").select("menu_item_id, is_active").eq("branch_id", branchId)
      : Promise.resolve({ data: [], error: null }),
    branchId
      ? sb.from("branch_variant_price").select("variant_id, price").eq("branch_id", branchId)
      : Promise.resolve({ data: [], error: null }),
  ]);
  // A failed query must surface (error boundary), never render as an empty / "no overrides" menu.
  for (const r of [cr, ir, sr, pr]) if (r.error) throw r.error;
  const categories = cr.data, itemRows = ir.data, states = sr.data, prices = pr.data;

  const branchState: Record<string, boolean> = {};
  for (const s of (states ?? []) as { menu_item_id: string; is_active: boolean }[]) branchState[s.menu_item_id] = s.is_active;
  const branchPrices: Record<string, number> = {};
  for (const p of (prices ?? []) as { variant_id: string; price: number }[]) branchPrices[p.variant_id] = Number(p.price);

  const byCategory: CategoryWithItems[] = (categories ?? []).map((c: any) => ({
    ...c,
    items: (itemRows ?? [])
      .filter((it: any) => it.category_id === c.id)
      .map(({ menu_item_variants, ...it }: any) => ({
        ...it,
        variants: menu_item_variants ?? [],
      })),
  }));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className="text-xl font-bold">القائمة</h1>
        {resolved.switcher.length > 0 && (
          <BranchSwitcher branches={resolved.switcher} current={branchId} allowBase={access.role === "owner"} />
        )}
      </div>
      <p className="text-sm text-neutral-500">
        أي تعديل ينطبق فوراً على صفحة العميل. الأسعار بالريال السعودي.
      </p>
      {view.mode === "branch" && !resolved.toggleOnly && (
        <p className="text-sm text-blue-800 bg-blue-50 border border-blue-200 rounded-lg p-3">
          قائمة {view.branchName}: التوفر والأسعار هنا تخص هذا الفرع فقط. الأصناف المشتركة تُعدَّل من القائمة الأساسية.
        </p>
      )}
      {/* key: remount on branch switch so inputs/state don't keep the other branch's values */}
      {resolved.toggleOnly && view.mode === "branch" ? (
        <CashierList
          key={view.branchId}
          branchId={view.branchId}
          branchName={view.branchName}
          initial={byCategory}
          branchState={branchState}
        />
      ) : (
        <MenuEditor
          key={branchId ?? "base"}
          restaurantId={rid}
          initial={byCategory}
          view={view}
          branchState={branchState}
          branchPrices={branchPrices}
        />
      )}
    </div>
  );
}
