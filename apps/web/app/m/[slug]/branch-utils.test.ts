// Run: node --test "apps/web/app/m/[[]slug]/branch-utils.test.ts"   ([[] escapes the glob)
import { test } from "node:test";
import assert from "node:assert/strict";
import { branchHref, branchSupports, rememberedRedirectSlug, requestedBranchId } from "./branch-utils.ts";
import type { PublicBranch } from "./types";

function br(id: string, slug: string, is_default = false): PublicBranch {
  return {
    id, slug, is_default, name_ar: `فرع ${slug}`, name_en: null, whatsapp: null, address_ar: null,
    lat: null, lng: null, hours_json: null, timezone: null,
    supports_delivery: true, supports_pickup: true, supports_dine_in: true, supports_car: true,
  };
}
const two = [br("A", "aziziah", true), br("M", "malaz")];

test("?b= naming an active branch resolves to it", () => {
  assert.equal(requestedBranchId(two, "malaz"), "M");
});

test("branch mode with no or unknown ?b= → null (choose-branch screen)", () => {
  assert.equal(requestedBranchId(two, null), null);
  assert.equal(requestedBranchId(two, "closed-branch"), null);
});

test("single-branch tenant always gets its default branch", () => {
  assert.equal(requestedBranchId([br("A", "main", true)], null), "A");
  assert.equal(requestedBranchId([br("A", "main", true)], "nope"), "A");
  assert.equal(requestedBranchId([br("X", "only")], null), "X");
});

test("tenant without branch rows → null (shared menu, as today)", () => {
  assert.equal(requestedBranchId([], null), null);
});

test("branchSupports reads the branch's supports_* flag per order type", () => {
  const noCar = { ...br("M", "malaz"), supports_car: false, supports_dine_in: false };
  assert.equal(branchSupports(noCar, "delivery"), true);
  assert.equal(branchSupports(noCar, "pickup"), true);
  assert.equal(branchSupports(noCar, "dine_in"), false);
  assert.equal(branchSupports(noCar, "car"), false);
});

test("branchHref sets b and keeps the other params", () => {
  assert.equal(branchHref("/m/rzrz", "", "malaz"), "/m/rzrz?b=malaz");
  assert.equal(branchHref("/m/rzrz", "?table=5&qr=1", "malaz"), "/m/rzrz?table=5&qr=1&b=malaz");
  assert.equal(branchHref("/m/rzrz", "?b=aziziah&table=5", "malaz"), "/m/rzrz?b=malaz&table=5");
});

test("remembered active branch + bare URL → auto-redirect to it", () => {
  assert.equal(rememberedRedirectSlug(two, "malaz", ""), "malaz");
  assert.equal(rememberedRedirectSlug(two, "malaz", "?table=5&qr=1"), "malaz");
});

test("explicit ?b= (e.g. deactivated branch's printed QR) never redirects to the remembered branch", () => {
  assert.equal(rememberedRedirectSlug(two, "malaz", "?b=closed-branch"), null);
  assert.equal(rememberedRedirectSlug(two, "malaz", "?b="), null);
  assert.equal(rememberedRedirectSlug(two, "malaz", "?qr=1&b=closed-branch"), null);
});

test("no or no-longer-active remembered branch → no redirect (cards)", () => {
  assert.equal(rememberedRedirectSlug(two, null, ""), null);
  assert.equal(rememberedRedirectSlug(two, "closed-branch", ""), null);
});
