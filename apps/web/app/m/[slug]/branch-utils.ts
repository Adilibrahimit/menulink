// Branch-mode helpers for /m/[slug] (spec §3). Pure — type-only imports — so
// `node --test` runs them without the bundler.
import type { OrderType, PublicBranch } from "./types";

/** localStorage: slug of the branch this device viewed last (spec §3.3). */
export function branchKey(restaurantId: string): string {
  return `menulink:branch:${restaurantId}`;
}

/** localStorage: the persisted cart — multi-branch tenants only (spec §3.4). */
export function cartKey(restaurantId: string): string {
  return `menulink:cart:${restaurantId}`;
}

/**
 * Which branch to ask get_public_menu for. A `?b=` naming an active branch
 * wins. Outside branch mode (0-1 active branches) it is always the default
 * branch — the one submit_order falls back to — so the menu shown matches what
 * the order check enforces. Branch mode without a valid `?b=` → null: the
 * choose-branch screen, unless a table QR resolves a branch inside the RPC.
 */
export function requestedBranchId(branches: PublicBranch[], b: string | null): string | null {
  const named = b ? branches.find((x) => x.slug === b) : undefined;
  if (named) return named.id;
  if (branches.length > 1) return null;
  return (branches.find((x) => x.is_default) ?? branches[0])?.id ?? null;
}

/**
 * The remembered branch slug the choose-branch screen may auto-redirect to, or
 * null to show the cards. An explicit `?b=` in the URL (a printed QR for a
 * branch that was later deactivated) means the customer asked for a specific
 * branch — never swap in a different remembered one silently (spec §3.3).
 */
export function rememberedRedirectSlug(
  branches: PublicBranch[],
  remembered: string | null,
  search: string,
): string | null {
  if (new URLSearchParams(search).has("b")) return null;
  return remembered && branches.some((x) => x.slug === remembered) ? remembered : null;
}

/** Does this branch take this order type? (restaurant_branches.supports_*) */
export function branchSupports(branch: PublicBranch, type: OrderType): boolean {
  switch (type) {
    case "delivery": return branch.supports_delivery;
    case "pickup": return branch.supports_pickup;
    case "dine_in": return branch.supports_dine_in;
    case "car": return branch.supports_car;
  }
}

/** pathname + query with `b` set to `slug`; every other param (`table`, `qr`) kept. */
export function branchHref(pathname: string, search: string, slug: string): string {
  const q = new URLSearchParams(search);
  q.set("b", slug);
  return `${pathname}?${q.toString()}`;
}
