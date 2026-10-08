-- 0085_per_branch_menu.sql
--
-- Per-branch menus + branch-scoped menu managers
-- (spec: docs/superpowers/specs/2026-09-26-per-branch-menu-design.md, v2).
--
-- One shared base menu per restaurant; each branch can switch any item off,
-- price shared items its own way, and add its own items and categories. Every
-- existing row stays branch_id = null (= shared), so for a tenant without branch
-- rows or overrides the customer menu is byte-identical to before.
--
-- 1. Composite FKs make "same restaurant" native: an item's category, and a
--    category's / item's branch, must belong to the row's own restaurant. The
--    old category FK only checked that the category existed - in ANY tenant, so
--    a crafted write could put an item on another tenant's public menu.
-- 2. branch_item_state / branch_variant_price hold the overrides. RLS on and
--    anon revoked: Supabase's default privileges give anon full DML on every new
--    public table; customers read overrides only through SECURITY DEFINER RPCs.
-- 3. order_items remembers menu_item_id + variant_key (POS maps by id, not name).
-- 4. Team RLS: branch_manager = full control of its own branch's rows and
--    overrides; cashier = only the on/off switch; accountant / viewer = no menu
--    access. Owner / ops policies are untouched. anon_read_branches now also
--    covers authenticated: Google-signed-in customers read 0 branches today and
--    their orders silently fall back to the default branch.
-- 5. SECURITY DEFINER triggers for what a FK cannot say: branch_id immutable; an
--    item's category is shared or of the item's branch; overrides only for the
--    branch's own or shared items; team access only to the admin's own
--    restaurant's branches (the service-role /admin/team writes bypass RLS).
-- 6. get_public_menu gains (p_branch_id, p_table_label). No branch = shared rows
--    only. Old one-arg calls resolve to the defaults; get_export_fingerprint
--    hashes the payload without the new "branch" key so it does not move.
-- 7. submit_order checks the line is orderable in the order's branch (hidden or
--    inactive-category items were orderable by a crafted request) and raises
--    item_unavailable:<item_id>. build_pos_outbox_payload matches by item id
--    first and is no longer executable by anon / authenticated (it returned any
--    order's customer name, phone and address).
--
-- Backward compatible with the deployed app. No begin/commit here: the runner
-- (apps/web/scripts/sql-test.mjs) supplies the transaction. Apply off-peak.

set local lock_timeout = '5s';

-- --- 1. same-restaurant keys -----------------------------------------------------
-- Composite FKs need a unique key on the referenced (id, restaurant_id) pair.
-- 0 live rows violate either rule (checked 2026-10-08).
alter table public.menu_categories
  add constraint menu_categories_id_restaurant_key unique (id, restaurant_id);
alter table public.restaurant_branches
  add constraint restaurant_branches_id_restaurant_key unique (id, restaurant_id);

alter table public.menu_items
  drop constraint menu_items_category_id_fkey,
  add constraint menu_items_category_same_restaurant_fkey
    foreign key (category_id, restaurant_id)
    references public.menu_categories (id, restaurant_id) on delete cascade;

-- --- 2. branch_id: null = shared, else branch-only ----------------------------------
-- MATCH SIMPLE (the default): a null branch_id skips the check.
alter table public.menu_categories
  add column branch_id uuid,
  add constraint menu_categories_branch_same_restaurant_fkey
    foreign key (branch_id, restaurant_id)
    references public.restaurant_branches (id, restaurant_id) on delete cascade;
alter table public.menu_items
  add column branch_id uuid,
  add constraint menu_items_branch_same_restaurant_fkey
    foreign key (branch_id, restaurant_id)
    references public.restaurant_branches (id, restaurant_id) on delete cascade;

-- --- 3. per-branch overrides ---------------------------------------------------------
-- A row exists only where the branch differs from the base: "back to default"
-- = delete the row. updated_at is stamped by the triggers in section 10.
create table public.branch_item_state (          -- on/off for ANY item (shared or branch-only)
  branch_id    uuid not null references public.restaurant_branches(id) on delete cascade,
  menu_item_id uuid not null references public.menu_items(id)          on delete cascade,
  is_active    boolean not null,
  updated_at   timestamptz not null default now(),
  primary key (branch_id, menu_item_id)
);
create table public.branch_variant_price (       -- price for SHARED items only
  branch_id  uuid not null references public.restaurant_branches(id) on delete cascade,
  variant_id uuid not null references public.menu_item_variants(id)  on delete cascade,
  price      numeric(10,2) not null check (price >= 0),
  updated_at timestamptz not null default now(),
  primary key (branch_id, variant_id)
);

alter table public.branch_item_state    enable row level security;
alter table public.branch_variant_price enable row level security;
-- Default privileges hand anon full DML on new public tables; customers read
-- overrides only through the SECURITY DEFINER RPCs (get_public_menu, submit_order).
revoke all on public.branch_item_state, public.branch_variant_price from anon;

-- --- 4. order lines remember what was ordered -----------------------------------------
alter table public.order_items
  add column menu_item_id uuid references public.menu_items(id) on delete set null,
  add column variant_key  text;

-- --- 5. indexes --------------------------------------------------------------------------
create index menu_items_branch_idx             on public.menu_items(branch_id)      where branch_id is not null;
create index menu_categories_branch_idx        on public.menu_categories(branch_id) where branch_id is not null;
create index branch_item_state_item_idx        on public.branch_item_state(menu_item_id);
create index branch_variant_price_variant_idx  on public.branch_variant_price(variant_id);
create index order_items_menu_item_idx         on public.order_items(menu_item_id);
