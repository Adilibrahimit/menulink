import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveMenuView, parseBranchPrice } from "./menu-view.ts";

const AZ = { id: "b-az", name_ar: "العزيزية" };
const ML = { id: "b-ml", name_ar: "الملز" };
const on = { branchFeatures: true, activeBranches: [AZ, ML] };

test("owner without branch features gets today's base editor, no switcher", () => {
  assert.deepEqual(
    resolveMenuView({ role: "owner", branchIds: "all", branchFeatures: false, activeBranches: [AZ], requested: AZ.id }),
    { kind: "ok", view: { mode: "base" }, toggleOnly: false, switcher: [] },
  );
});

test("owner: no ?branch = base view, switcher lists every active branch", () => {
  assert.deepEqual(resolveMenuView({ ...on, role: "owner", branchIds: "all", requested: null }), {
    kind: "ok", view: { mode: "base" }, toggleOnly: false, switcher: [AZ, ML],
  });
});

test("owner: ?branch=<active id> opens that branch", () => {
  const r = resolveMenuView({ ...on, role: "owner", branchIds: "all", requested: ML.id });
  assert.deepEqual(r.kind === "ok" && r.view, { mode: "branch", branchId: ML.id, branchName: ML.name_ar });
});

test("owner: unknown or inactive ?branch falls back to the base view", () => {
  const r = resolveMenuView({ ...on, role: "owner", branchIds: "all", requested: "not-a-branch" });
  assert.deepEqual(r.kind === "ok" && r.view, { mode: "base" });
});

test("manager: ?branch of another branch is ignored, forced to own branch, no switcher", () => {
  assert.deepEqual(resolveMenuView({ ...on, role: "branch_manager", branchIds: [ML.id], requested: AZ.id }), {
    kind: "ok", view: { mode: "branch", branchId: ML.id, branchName: ML.name_ar }, toggleOnly: false, switcher: [],
  });
});

test("manager of two branches: default = first in sort order, ?branch switches, switcher shown", () => {
  const first = resolveMenuView({ ...on, role: "branch_manager", branchIds: [ML.id, AZ.id], requested: null });
  assert.deepEqual(first.kind === "ok" && first.view, { mode: "branch", branchId: AZ.id, branchName: AZ.name_ar });
  assert.deepEqual(first.kind === "ok" && first.switcher, [AZ, ML]);
  const second = resolveMenuView({ ...on, role: "branch_manager", branchIds: [ML.id, AZ.id], requested: ML.id });
  assert.deepEqual(second.kind === "ok" && second.view, { mode: "branch", branchId: ML.id, branchName: ML.name_ar });
});

test("team member whose only branch is inactive (not in the active list) gets no-branch", () => {
  assert.deepEqual(resolveMenuView({ ...on, role: "branch_manager", branchIds: ["b-closed"], requested: null }), { kind: "no-branch" });
  assert.deepEqual(resolveMenuView({ ...on, role: "cashier", branchIds: [], requested: null }), { kind: "no-branch" });
});

test("cashier: own branch, toggle-only", () => {
  assert.deepEqual(resolveMenuView({ ...on, role: "cashier", branchIds: [AZ.id], requested: null }), {
    kind: "ok", view: { mode: "branch", branchId: AZ.id, branchName: AZ.name_ar }, toggleOnly: true, switcher: [],
  });
});

test("team member on a tenant without branch features gets off", () => {
  assert.deepEqual(
    resolveMenuView({ role: "cashier", branchIds: [AZ.id], branchFeatures: false, activeBranches: [AZ], requested: null }),
    { kind: "off" },
  );
});

test("parseBranchPrice: empty = back to base, numbers >= 0 kept, junk rejected", () => {
  assert.equal(parseBranchPrice(""), null);
  assert.equal(parseBranchPrice("   "), null);
  assert.equal(parseBranchPrice("27.5"), 27.5);
  assert.equal(parseBranchPrice("0"), 0);
  assert.equal(parseBranchPrice("-1"), "invalid");
  assert.equal(parseBranchPrice("abc"), "invalid");
});
