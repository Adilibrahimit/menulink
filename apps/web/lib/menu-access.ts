import { redirect } from "next/navigation";
import { requireAdmin, type AuthedUser } from "./auth";
import { createClient } from "./supabase-server";
import { hasAddon } from "./addons";

export type MenuRole = "owner" | "branch_manager" | "cashier";

export type BranchRef = { id: string; name_ar: string; slug: string };

// Guard for /admin/menu. Owner = JWT restaurant_owner. Team role + branches are
// read from the live tables for THIS restaurant (a user can belong to several),
// not from the JWT. accountant / viewer / team 'owner' rows → /admin.
export async function requireMenuAccess(): Promise<{
  me: AuthedUser & { restaurant_id: string };
  role: MenuRole;
  branchIds: string[] | "all";
}> {
  const me = await requireAdmin();
  if (me.role === "restaurant_owner") return { me, role: "owner", branchIds: "all" };

  const sb = createClient();
  const { data } = await sb
    .from("restaurant_admins")
    .select("role, restaurant_admin_branch_access(branch_id)")
    .eq("user_id", me.id)
    .eq("restaurant_id", me.restaurant_id)
    .eq("is_active", true)
    .maybeSingle();
  if (!data || (data.role !== "branch_manager" && data.role !== "cashier")) redirect("/admin");

  return {
    me,
    role: data.role as MenuRole,
    branchIds: ((data.restaurant_admin_branch_access ?? []) as { branch_id: string }[]).map((a) => a.branch_id),
  };
}

// Admin branch features = multi_branch addon AND more than one active branch.
// `branches` = active branches in sort order (returned either way).
export async function getBranchFeatures(
  restaurantId: string,
): Promise<{ on: boolean; branches: BranchRef[] }> {
  const sb = createClient();
  const [{ data }, multi] = await Promise.all([
    sb
      .from("restaurant_branches")
      .select("id, name_ar, slug")
      .eq("restaurant_id", restaurantId)
      .eq("is_active", true)
      .order("sort_order"),
    hasAddon(restaurantId, "multi_branch"),
  ]);
  const branches = (data ?? []) as BranchRef[];
  return { on: multi && branches.length > 1, branches };
}
