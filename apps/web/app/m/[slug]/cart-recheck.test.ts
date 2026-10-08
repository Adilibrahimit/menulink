// Run: node --test "apps/web/app/m/[[]slug]/cart-recheck.test.ts"   ([[] escapes the glob)
import { test } from "node:test";
import assert from "node:assert/strict";
import { recheckCart } from "./cart-recheck.ts";
import type { CartLine, PublicCategory, PublicMenuItem } from "./types";

function item(id: string, variants: Array<[string, number]>): PublicMenuItem {
  return {
    id, slug: id, name_ar: id, name_en: null, description_ar: null, image_url: null,
    sort: 0, is_chicken: false, badges: null, calories_kcal: null, sodium_mg: null,
    caffeine_mg: null, allergens: null, modifiers: null,
    variants: variants.map(([key, price], sort) => ({ key, label: key, price, sort, calories_kcal: null })),
  };
}

function menu(...items: PublicMenuItem[]): PublicCategory[] {
  return [{ id: "c1", slug: "c1", name_ar: "c1", name_en: null, emoji: null, info_ar: null, sort: 0, items }];
}

function line(lineId: string, itemId: string, variantKey: string, price: number, extra: Partial<CartLine> = {}): CartLine {
  return {
    lineId, itemId, itemSlug: itemId, itemName: itemId, variantKey, variantLabel: null,
    price, qty: 2, imageUrl: null, ...extra,
  };
}

test("unchanged line is kept as-is", () => {
  const cart = { a: line("a", "i1", "reg", 20) };
  const r = recheckCart(cart, menu(item("i1", [["reg", 20]])));
  assert.deepEqual(r.cart, cart);
  assert.deepEqual(r.removed, []);
});

test("line whose item is gone is removed", () => {
  const gone = line("b", "i2", "reg", 15);
  const r = recheckCart({ a: line("a", "i1", "reg", 20), b: gone }, menu(item("i1", [["reg", 20]])));
  assert.deepEqual(Object.keys(r.cart), ["a"]);
  assert.deepEqual(r.removed, [gone]);
});

test("line whose variant is gone is removed", () => {
  const big = line("a", "i1", "large", 30);
  const r = recheckCart({ a: big }, menu(item("i1", [["reg", 20]])));
  assert.deepEqual(r.cart, {});
  assert.deepEqual(r.removed, [big]);
});

test("price is re-applied as variant price + modifier deltas", () => {
  const withMods = line("a", "i1", "reg", 23, {
    modifiers: [
      { groupKey: "sauce", groupLabel: "صوص", selected: ["حار"], priceDelta: 2 },
      { groupKey: "extra", groupLabel: "إضافات", selected: ["جبن", "زيتون"], priceDelta: 1.5 },
    ],
  });
  const r = recheckCart({ a: withMods }, menu(item("i1", [["reg", 25]])));
  assert.equal(r.cart.a.price, 28.5);
  assert.equal(r.cart.a.qty, 2);
  assert.deepEqual(r.cart.a.modifiers, withMods.modifiers);
  assert.deepEqual(r.removed, []);
});

test("empty cart stays empty", () => {
  const r = recheckCart({}, menu(item("i1", [["reg", 20]])));
  assert.deepEqual(r, { cart: {}, removed: [] });
});
