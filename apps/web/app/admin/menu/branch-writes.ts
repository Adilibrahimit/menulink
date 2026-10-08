import type { createClient } from "@/lib/supabase-browser";

type Sb = ReturnType<typeof createClient>;

const DENIED = "غير مسموح — لم يُحفظ التغيير";

// Per-branch overrides (migration 0085). A row exists only while the branch
// differs from the base menu; "back to default" deletes it. Every write is
// checked: 0 rows back = not allowed (never a false «تم»).

// is_active=false → upsert the row; true → delete it (on is the default).
export async function setBranchItemActive(
  sb: Sb,
  branchId: string,
  itemId: string,
  active: boolean,
): Promise<string | null> {
  if (active) return resetToBase(sb, "branch_item_state", { branch_id: branchId, menu_item_id: itemId });
  const { data, error } = await sb
    .from("branch_item_state")
    .upsert({ branch_id: branchId, menu_item_id: itemId, is_active: false }, { onConflict: "branch_id,menu_item_id" })
    .select("menu_item_id");
  if (error) return error.message;
  return data && data.length > 0 ? null : DENIED;
}

// price=null → delete the row (customers get the base price again).
export async function setBranchVariantPrice(
  sb: Sb,
  branchId: string,
  variantId: string,
  price: number | null,
): Promise<string | null> {
  if (price === null) return resetToBase(sb, "branch_variant_price", { branch_id: branchId, variant_id: variantId });
  const { data, error } = await sb
    .from("branch_variant_price")
    .upsert({ branch_id: branchId, variant_id: variantId, price }, { onConflict: "branch_id,variant_id" })
    .select("variant_id");
  if (error) return error.message;
  return data && data.length > 0 ? null : DENIED;
}

// Delete is idempotent (0 rows can mean "already default"), so re-read to confirm.
async function resetToBase(sb: Sb, table: string, match: Record<string, string>): Promise<string | null> {
  const { error } = await sb.from(table).delete().match(match);
  if (error) return error.message;
  const { data, error: readErr } = await sb.from(table).select("branch_id").match(match);
  if (readErr) return readErr.message;
  return data && data.length > 0 ? DENIED : null;
}
