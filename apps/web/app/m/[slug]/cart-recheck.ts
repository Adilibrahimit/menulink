// Re-check a cart against the menu that is on screen now — the branch the
// customer just switched to, or the fresh menu after a stale-order error.
// Pure (type-only imports) so `node --test` can run it without the bundler.
import type { CartLine, PublicCategory } from "./types";

export function recheckCart(
  cart: Record<string, CartLine>,
  categories: PublicCategory[],
): { cart: Record<string, CartLine>; removed: CartLine[] } {
  const items = new Map(categories.flatMap((c) => c.items).map((i) => [i.id, i]));
  const kept: Record<string, CartLine> = {};
  const removed: CartLine[] = [];
  for (const [lineId, line] of Object.entries(cart)) {
    const variant = items.get(line.itemId)?.variants.find((v) => v.key === line.variantKey);
    if (!variant) {
      removed.push(line);
      continue;
    }
    // Modifier prices are shared across branches (spec §3.4), so the stored
    // per-group deltas stay; only the variant price can differ per branch.
    const modDelta = (line.modifiers ?? []).reduce((s, m) => s + m.priceDelta, 0);
    kept[lineId] = { ...line, price: Number(variant.price) + modDelta };
  }
  return { cart: kept, removed };
}
