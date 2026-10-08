// Pure /admin/menu view logic — no runtime imports (tested with node --test).
import type { MenuRole } from "@/lib/menu-access";

export type MenuView =
  | { mode: "base" }
  | { mode: "branch"; branchId: string; branchName: string };

type BranchOption = { id: string; name_ar: string };

export type ResolvedMenuView =
  | { kind: "ok"; view: MenuView; toggleOnly: boolean; switcher: BranchOption[] }
  | { kind: "off" } // team member, tenant without branch features
  | { kind: "no-branch" }; // team member with no active branch assigned

// Owner: base view unless ?branch= names an active branch (branch features only).
// Manager / cashier: always one of their own active branches (first by sort order
// unless ?branch= picks another of theirs); cashier is toggle-only.
export function resolveMenuView(p: {
  role: MenuRole;
  branchIds: string[] | "all";
  branchFeatures: boolean;
  activeBranches: BranchOption[]; // active branches, in sort order
  requested: string | null; // ?branch=
}): ResolvedMenuView {
  if (p.role === "owner") {
    if (!p.branchFeatures) return { kind: "ok", view: { mode: "base" }, toggleOnly: false, switcher: [] };
    const b = p.activeBranches.find((x) => x.id === p.requested);
    return {
      kind: "ok",
      view: b ? { mode: "branch", branchId: b.id, branchName: b.name_ar } : { mode: "base" },
      toggleOnly: false,
      switcher: p.activeBranches,
    };
  }
  if (!p.branchFeatures) return { kind: "off" };
  const ids = p.branchIds;
  const allowed = p.activeBranches.filter((x) => ids === "all" || ids.includes(x.id));
  if (allowed.length === 0) return { kind: "no-branch" };
  const b = allowed.find((x) => x.id === p.requested) ?? allowed[0];
  return {
    kind: "ok",
    view: { mode: "branch", branchId: b.id, branchName: b.name_ar },
    toggleOnly: p.role === "cashier",
    switcher: allowed.length > 1 ? allowed : [],
  };
}

// Branch price box: empty = back to the base price (null); else a number >= 0.
export function parseBranchPrice(raw: string): number | null | "invalid" {
  const s = raw.trim();
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : "invalid";
}
