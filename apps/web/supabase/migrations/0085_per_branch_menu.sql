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

-- --- 6. who may touch which branch's menu ----------------------------------------------
-- 'owner' (restaurant_owners) | 'branch_manager' | 'cashier' | null. Reads live
-- tables on every call, so deactivating or re-assigning a team member is
-- immediate (a stale JWT can show a button, never make a write succeed).
-- accountant / viewer / 'owner'-role admin rows get null = no menu access.
create function public.branch_menu_role(p_branch_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $fn$
  select case
    when exists (select 1
                   from restaurant_branches b
                   join restaurant_owners ro on ro.restaurant_id = b.restaurant_id
                  where b.id = p_branch_id and ro.user_id = auth.uid()) then 'owner'
    else (select ra.role
            from restaurant_admin_branch_access ba
            join restaurant_admins   ra on ra.id = ba.admin_id
            join restaurant_branches b  on b.id  = ba.branch_id
           where ba.branch_id = p_branch_id
             and ra.user_id = auth.uid()
             and ra.is_active
             and ra.restaurant_id = b.restaurant_id              -- cross-tenant lock
             and ra.role in ('branch_manager', 'cashier')
           limit 1)
  end
$fn$;

-- Storage policies see the branch id as path text: garbage => null, never an error.
create function public.branch_menu_role_text(p text)
returns text
language plpgsql
stable
security definer
set search_path = public
as $fn$
declare
  v uuid;
begin
  begin
    v := p::uuid;
  exception when others then
    return null;
  end;
  return public.branch_menu_role(v);
end;
$fn$;

-- The restaurant's managers and cashiers may read its SHARED menu rows.
create function public.menu_team_can_read(p_restaurant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $fn$
  select exists (
    select 1 from restaurant_admins
     where user_id = auth.uid()
       and restaurant_id = p_restaurant_id
       and is_active
       and role in ('branch_manager', 'cashier')
  )
$fn$;

-- --- 7. team policies (the owner_all / ops_all policies are untouched) ----------------
-- Shared rows: readable by the restaurant's managers + cashiers. Branch rows:
-- readable by anyone with a role on that branch, writable by its manager.
-- FOR ALL covers upserts and "back to default" deletes.
create policy rls_menu_categories_team_read on public.menu_categories
  for select to authenticated
  using ((branch_id is null and public.menu_team_can_read(restaurant_id))
      or (branch_id is not null and public.branch_menu_role(branch_id) is not null));
create policy rls_menu_categories_branch_manager_all on public.menu_categories
  for all to authenticated
  using      (branch_id is not null and public.branch_menu_role(branch_id) = 'branch_manager')
  with check (branch_id is not null and public.branch_menu_role(branch_id) = 'branch_manager');

create policy rls_menu_items_team_read on public.menu_items
  for select to authenticated
  using ((branch_id is null and public.menu_team_can_read(restaurant_id))
      or (branch_id is not null and public.branch_menu_role(branch_id) is not null));
create policy rls_menu_items_branch_manager_all on public.menu_items
  for all to authenticated
  using      (branch_id is not null and public.branch_menu_role(branch_id) = 'branch_manager')
  with check (branch_id is not null and public.branch_menu_role(branch_id) = 'branch_manager');

create policy rls_menu_variants_team_read on public.menu_item_variants
  for select to authenticated
  using (exists (select 1 from public.menu_items mi
                  where mi.id = menu_item_variants.menu_item_id
                    and ((mi.branch_id is null and public.menu_team_can_read(mi.restaurant_id))
                      or (mi.branch_id is not null and public.branch_menu_role(mi.branch_id) is not null))));
create policy rls_menu_variants_branch_manager_all on public.menu_item_variants
  for all to authenticated
  using      (exists (select 1 from public.menu_items mi
                       where mi.id = menu_item_variants.menu_item_id
                         and mi.branch_id is not null
                         and public.branch_menu_role(mi.branch_id) = 'branch_manager'))
  with check (exists (select 1 from public.menu_items mi
                       where mi.id = menu_item_variants.menu_item_id
                         and mi.branch_id is not null
                         and public.branch_menu_role(mi.branch_id) = 'branch_manager'));

-- Overrides: on/off = owner, manager, cashier; price = owner, manager. Plus ops.
create policy rls_branch_item_state_read on public.branch_item_state
  for select to authenticated
  using (public.branch_menu_role(branch_id) is not null);
create policy rls_branch_item_state_write on public.branch_item_state
  for all to authenticated
  using      (public.branch_menu_role(branch_id) in ('owner', 'branch_manager', 'cashier'))
  with check (public.branch_menu_role(branch_id) in ('owner', 'branch_manager', 'cashier'));
create policy rls_branch_item_state_ops_all on public.branch_item_state
  for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

create policy rls_branch_variant_price_read on public.branch_variant_price
  for select to authenticated
  using (public.branch_menu_role(branch_id) is not null);
create policy rls_branch_variant_price_write on public.branch_variant_price
  for all to authenticated
  using      (public.branch_menu_role(branch_id) in ('owner', 'branch_manager'))
  with check (public.branch_menu_role(branch_id) in ('owner', 'branch_manager'));
create policy rls_branch_variant_price_ops_all on public.branch_variant_price
  for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

-- --- 8. active branches readable by signed-in users too --------------------------------
-- anon already reads these columns; Google-signed-in customers and team members
-- are `authenticated` and read 0 rows today.
drop policy if exists "anon_read_branches" on public.restaurant_branches;
create policy "anon_read_branches" on public.restaurant_branches
  for select to anon, authenticated
  using (is_active = true);

-- --- 9. manager photo uploads: menu-images/<restaurant_id>/branches/<branch_id>/… ------
-- The owner's existing policies keep the whole <restaurant_id>/ folder. Text
-- comparisons only: a garbage path must evaluate to false, never raise.
-- (storage.objects belongs to supabase_storage_admin; postgres may still manage
-- its policies because supautils.policy_grants lists storage.objects.)
create policy menu_images_branch_manager_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'menu-images'
    and (storage.foldername(name))[2] = 'branches'
    and public.branch_menu_role_text((storage.foldername(name))[3]) = 'branch_manager'
    and exists (select 1 from public.restaurant_branches b
                 where b.id::text = (storage.foldername(name))[3]
                   and b.restaurant_id::text = (storage.foldername(name))[1])
  );
create policy menu_images_branch_manager_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'menu-images'
    and (storage.foldername(name))[2] = 'branches'
    and public.branch_menu_role_text((storage.foldername(name))[3]) = 'branch_manager'
    and exists (select 1 from public.restaurant_branches b
                 where b.id::text = (storage.foldername(name))[3]
                   and b.restaurant_id::text = (storage.foldername(name))[1])
  )
  with check (
    bucket_id = 'menu-images'
    and (storage.foldername(name))[2] = 'branches'
    and public.branch_menu_role_text((storage.foldername(name))[3]) = 'branch_manager'
    and exists (select 1 from public.restaurant_branches b
                 where b.id::text = (storage.foldername(name))[3]
                   and b.restaurant_id::text = (storage.foldername(name))[1])
  );
create policy menu_images_branch_manager_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'menu-images'
    and (storage.foldername(name))[2] = 'branches'
    and public.branch_menu_role_text((storage.foldername(name))[3]) = 'branch_manager'
    and exists (select 1 from public.restaurant_branches b
                 where b.id::text = (storage.foldername(name))[3]
                   and b.restaurant_id::text = (storage.foldername(name))[1])
  );

-- --- 10. integrity triggers --------------------------------------------------------------
-- SECURITY DEFINER: they must see every row whatever the caller's RLS. Each looks
-- the rows up and tests FOUND (a missing row is never read as "null = shared").
-- Same-restaurant for items / categories is the composite FKs of section 1.

-- A row never moves between the shared menu and a branch (or between branches):
-- every policy above is decided by branch_id.
create function public.menu_branch_id_immutable()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if new.branch_id is distinct from old.branch_id then
    raise exception 'branch_id_immutable';
  end if;
  return new;
end;
$fn$;
create trigger menu_categories_branch_id_immutable
  before update of branch_id on public.menu_categories
  for each row execute function public.menu_branch_id_immutable();
create trigger menu_items_branch_id_immutable
  before update of branch_id on public.menu_items
  for each row execute function public.menu_branch_id_immutable();

-- An item's category is shared or of the item's own branch: a shared item lives
-- only in a shared category (so a manager deleting its branch category can never
-- cascade into shared items); a branch item in a shared or its own category.
create function public.menu_items_check_category_branch()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_cat_branch uuid;
begin
  select c.branch_id into v_cat_branch
    from menu_categories c
   where c.id = new.category_id;
  if not found then
    raise exception 'invalid_category';
  end if;
  if v_cat_branch is not null and v_cat_branch is distinct from new.branch_id then
    raise exception 'category_branch_mismatch';
  end if;
  return new;
end;
$fn$;
create trigger menu_items_category_branch_check
  before insert or update of category_id on public.menu_items
  for each row execute function public.menu_items_check_category_branch();

-- A switch state is for an item of the branch's restaurant that is shared or of
-- that same branch.
create function public.branch_item_state_check()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_ok boolean;
begin
  select mi.restaurant_id = b.restaurant_id and (mi.branch_id is null or mi.branch_id = b.id)
    into v_ok
    from menu_items mi
   cross join restaurant_branches b
   where mi.id = new.menu_item_id
     and b.id = new.branch_id;
  if not found or not v_ok then
    raise exception 'invalid_branch_item';
  end if;
  new.updated_at := now();
  return new;
end;
$fn$;
create trigger branch_item_state_check
  before insert or update on public.branch_item_state
  for each row execute function public.branch_item_state_check();

-- A branch price is for a SHARED item of the branch's restaurant (a branch's own
-- item simply has its own variant price).
create function public.branch_variant_price_check()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_ok boolean;
begin
  select mi.restaurant_id = b.restaurant_id and mi.branch_id is null
    into v_ok
    from menu_item_variants v
    join menu_items mi on mi.id = v.menu_item_id
   cross join restaurant_branches b
   where v.id = new.variant_id
     and b.id = new.branch_id;
  if not found or not v_ok then
    raise exception 'invalid_branch_price';
  end if;
  new.updated_at := now();
  return new;
end;
$fn$;
create trigger branch_variant_price_check
  before insert or update on public.branch_variant_price
  for each row execute function public.branch_variant_price_check();

-- Team access only to branches of the admin's own restaurant. /admin/team writes
-- these rows with the service-role client (RLS bypassed): this is the real guard.
create function public.branch_access_same_restaurant()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_ok boolean;
begin
  select ra.restaurant_id = b.restaurant_id
    into v_ok
    from restaurant_admins ra
   cross join restaurant_branches b
   where ra.id = new.admin_id
     and b.id = new.branch_id;
  if not found or not v_ok then
    raise exception 'invalid_branch_access';
  end if;
  return new;
end;
$fn$;
create trigger restaurant_admin_branch_access_same_restaurant
  before insert or update on public.restaurant_admin_branch_access
  for each row execute function public.branch_access_same_restaurant();

-- --- 11. get_public_menu(p_slug, p_branch_id, p_table_label) ---------------------------
-- Built from the live one-arg body (restaurant block verbatim). Created BEFORE the
-- old one is dropped; get_export_fingerprint is redefined only AFTER the drop
-- (with both overloads present a one-arg call is ambiguous).
create function public.get_public_menu(
  p_slug        text,
  p_branch_id   uuid default null,
  p_table_label text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $function$
declare
  v_restaurant jsonb;
  v_rid        uuid;
  v_branch     jsonb;
  v_branch_id  uuid;
  v_categories jsonb;
begin
  select to_jsonb(r) - 'owner_user_id'
    into v_restaurant
  from (
    select
      r.id, r.slug, r.name, r.whatsapp_phone, r.currency, r.timezone,
      r.address_ar, r.city, r.lat, r.lng,
      r.contact_email, r.instagram_handle, r.tiktok_handle,
      r.hours_json, r.logo_url, r.cover_image_url, r.tagline_ar,
      r.primary_color, r.background_color,
      r.display_only_mode, r.google_review_url
    from public.restaurants r
    where r.slug = p_slug
      and r.is_active
      and r.is_published
  ) r;

  if v_restaurant is null then
    return null;
  end if;
  v_rid := (v_restaurant ->> 'id')::uuid;

  -- Branch resolution. A table QR wins and locks the branch (a table with no
  -- branch belongs to the default one); otherwise p_branch_id if it is an
  -- active branch of THIS restaurant; otherwise none (null path below).
  if p_table_label is not null then
    select jsonb_build_object('id', b.id, 'slug', b.slug, 'table_locked', true)
      into v_branch
      from public.restaurant_tables t
      join public.restaurant_branches b
        on b.id = coalesce(t.branch_id, public.get_default_branch_id(v_rid))
     where t.restaurant_id = v_rid
       and t.label = p_table_label
       and t.is_active
       and b.restaurant_id = v_rid
       and b.is_active;
  end if;
  if v_branch is null and p_branch_id is not null then
    select jsonb_build_object('id', b.id, 'slug', b.slug, 'table_locked', false)
      into v_branch
      from public.restaurant_branches b
     where b.id = p_branch_id
       and b.restaurant_id = v_rid
       and b.is_active;
  end if;
  v_branch_id := (v_branch ->> 'id')::uuid;

  -- v_branch_id null  => shared rows only, base prices, no overrides (every
  --                      "= v_branch_id" below is null, i.e. false).
  -- v_branch_id set   => the branch's effective menu: shared + its own rows,
  --                      minus items switched off there, at its prices.
  -- Empty categories are NOT hidden here (the page does it in branch mode).
  select coalesce(jsonb_agg(cat order by (cat ->> 'sort')::int), '[]'::jsonb)
    into v_categories
  from (
    select jsonb_build_object(
      'id',         c.id,
      'slug',       c.slug,
      'name_ar',    c.name_ar,
      'name_en',    c.name_en,
      'emoji',      c.emoji,
      'info_ar',    c.info_ar,
      'sort',       c.sort,
      'items', (
        select coalesce(jsonb_agg(it order by (it ->> 'sort')::int), '[]'::jsonb)
        from (
          select jsonb_build_object(
            'id',             mi.id,
            'slug',           mi.slug,
            'name_ar',        mi.name_ar,
            'name_en',        mi.name_en,
            'description_ar', mi.description_ar,
            'description_en', mi.description_en,   -- 0089 (live); keep when replacing the RPC
            'image_url',      mi.image_url,
            'sort',           mi.sort,
            'is_chicken',     mi.is_chicken,
            'badges',         mi.badges_json,
            'calories_kcal',  mi.calories_kcal,
            'sodium_mg',      mi.sodium_mg,
            'caffeine_mg',    mi.caffeine_mg,
            'allergens',      mi.allergens_json,
            'modifiers',      mi.modifiers_json,
            'variants', (
              select coalesce(jsonb_agg(v order by (v ->> 'sort')::int), '[]'::jsonb)
              from (
                select jsonb_build_object(
                  'key',          mv.variant_key,
                  'label',        mv.variant_label_ar,
                  -- a branch price applies to SHARED items only: a variant re-parented
                  -- onto a branch-only item keeps a stale price row that must be ignored
                  'price',        coalesce(
                                    (select bvp.price
                                       from public.branch_variant_price bvp
                                      where bvp.branch_id = v_branch_id
                                        and bvp.variant_id = mv.id
                                        and mi.branch_id is null),
                                    mv.price),
                  'sort',         mv.sort,
                  'calories_kcal', mv.calories_kcal
                ) as v
                from public.menu_item_variants mv
                where mv.menu_item_id = mi.id and mv.is_active
              ) sv
            )
          ) as it
          from public.menu_items mi
          where mi.category_id = c.id and mi.is_active
            and mi.restaurant_id = v_rid
            and (mi.branch_id is null or mi.branch_id = v_branch_id)
            and not exists (
              select 1 from public.branch_item_state s
               where s.branch_id = v_branch_id
                 and s.menu_item_id = mi.id
                 and not s.is_active
            )
        ) si
      )
    ) as cat
    from public.menu_categories c
    where c.restaurant_id = v_rid
      and c.is_active
      and (c.branch_id is null or c.branch_id = v_branch_id)
  ) sc;

  return jsonb_build_object(
    'restaurant', v_restaurant,
    'categories', v_categories,
    'branch',     v_branch
  );
end;
$function$;

drop function public.get_public_menu(text);
revoke all on function public.get_public_menu(text, uuid, text) from public;
grant execute on function public.get_public_menu(text, uuid, text) to anon, authenticated, service_role;

-- The fingerprint hashes the whole payload: drop the new "branch" key (always
-- null on this path) so every tenant's export fingerprint stays what it was.
-- Same body as 0067 otherwise; CREATE OR REPLACE keeps its grants.
create or replace function public.get_export_fingerprint(p_slug text)
returns text
language sql
stable
security definer
set search_path = public
as $function$
  select md5(
    coalesce((public.get_public_menu(p_slug) - 'branch')::text, '') ||
    coalesce(public.get_active_promotions(p_slug)::text, '') ||
    coalesce(public.get_published_design(p_slug)::text, '')
  );
$function$;

-- --- 12. submit_order: the line must be orderable in the order's branch --------------
CREATE OR REPLACE FUNCTION public.submit_order(p_order jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_restaurant_id uuid := (p_order ->> 'restaurant_id')::uuid;
  v_phone         text := p_order ->> 'phone';
  v_customer_id   uuid;
  v_order_id      uuid;
  v_branch_id     uuid;
  v_nums          jsonb;
  v_items         jsonb := coalesce(p_order -> 'items', '[]'::jsonb);
  v_item          jsonb;
  v_real_price    numeric;
  v_claimed_price numeric;
  v_max_delta     numeric := 30;
  v_redeem_points int := coalesce((p_order ->> 'redeem_points')::int, 0);
  v_discount      numeric := 0;
  v_subtotal      numeric;
  v_delivery_fee  numeric;
  v_total         numeric;
  v_rv_sar        numeric;
  v_balance       int;
  v_auth_customer uuid;
  v_auth_uid      uuid;
  v_client_ref    text := nullif(p_order ->> 'client_ref', '');
  v_existing      jsonb;
BEGIN
  IF v_restaurant_id IS NULL THEN RAISE EXCEPTION 'restaurant_id is required'; END IF;
  IF v_phone IS NULL OR length(trim(v_phone)) = 0 THEN RAISE EXCEPTION 'phone is required'; END IF;
  IF jsonb_array_length(v_items) = 0 THEN RAISE EXCEPTION 'items must be a non-empty array'; END IF;

  IF NOT EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = v_restaurant_id AND r.is_active) THEN
    RAISE EXCEPTION 'restaurant % is not active', v_restaurant_id;
  END IF;

  -- Idempotent retry: the customer's device sends a stable client_ref per
  -- checkout attempt-set. A retry after an ambiguous failure (RPC committed but
  -- the response was lost — common on mobile) must return the FIRST order, not
  -- insert a second one and deduct points twice.
  -- The advisory lock serializes concurrent submits of the same ref so the
  -- lookup below is authoritative; the unique index is the backstop.
  -- Placed before next_order_number(): that advances a gapless invoice sequence
  -- ZATCA-adjacent bookkeeping relies on, so a retry must not reach it.
  IF v_client_ref IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(v_restaurant_id::text || ':' || v_client_ref, 0));
    SELECT public.order_submit_result(o) INTO v_existing
      FROM public.orders o
     WHERE o.restaurant_id = v_restaurant_id AND o.client_ref = v_client_ref;
    IF v_existing IS NOT NULL THEN RETURN v_existing; END IF;
  END IF;

  v_branch_id := coalesce(
    (p_order ->> 'branch_id')::uuid,
    public.get_default_branch_id(v_restaurant_id)
  );
  v_nums := public.next_order_number(v_branch_id);

  -- Price validation. item_id + variant_key are REQUIRED: they are what makes
  -- the menu-price floor check below reachable.
  FOR v_item IN SELECT * FROM jsonb_array_elements(v_items) LOOP
    IF v_item ->> 'item_id' IS NULL OR v_item ->> 'variant_key' IS NULL THEN
      RAISE EXCEPTION 'item_id and variant_key are required for every item';
    END IF;
    -- 0085: the item must be orderable in THIS branch — exactly what
    -- get_public_menu(slug, branch) shows: active variant, item and category;
    -- shared or this branch's own; not switched off here. The floor is the
    -- branch price when one is set — for SHARED items only, exactly as
    -- get_public_menu serves it (a variant re-parented onto a branch-only item
    -- keeps a stale price row that must be ignored). Anything else is
    -- item_unavailable (the old 'invalid item/variant' error is gone;
    -- checkout-core keys on this).
    SELECT coalesce(bvp.price, miv.price) INTO v_real_price
      FROM public.menu_item_variants miv
      JOIN public.menu_items      mi ON mi.id = miv.menu_item_id
      JOIN public.menu_categories c  ON c.id  = mi.category_id
      LEFT JOIN public.branch_item_state    bis ON bis.menu_item_id = mi.id  AND bis.branch_id = v_branch_id
      LEFT JOIN public.branch_variant_price bvp ON bvp.variant_id   = miv.id AND bvp.branch_id = v_branch_id AND mi.branch_id IS NULL
     WHERE mi.id = (v_item ->> 'item_id')::uuid
       AND mi.restaurant_id = v_restaurant_id
       AND miv.variant_key = v_item ->> 'variant_key'
       AND miv.is_active AND mi.is_active AND c.is_active AND coalesce(bis.is_active, true)
       AND (mi.branch_id IS NULL OR mi.branch_id = v_branch_id)
       AND (c.branch_id  IS NULL OR c.branch_id  = v_branch_id);

    IF v_real_price IS NULL THEN
      RAISE EXCEPTION 'item_unavailable:%', v_item ->> 'item_id';
    END IF;
    v_claimed_price := coalesce((v_item ->> 'unit_price')::numeric, 0);
    IF v_claimed_price < v_real_price THEN
      RAISE EXCEPTION 'unit_price % below menu price % for item %',
        v_claimed_price, v_real_price, v_item ->> 'item_name';
    END IF;
    IF (v_claimed_price - v_real_price) > v_max_delta THEN
      RAISE EXCEPTION 'modifier delta % exceeds maximum % for item %',
        v_claimed_price - v_real_price, v_max_delta, v_item ->> 'item_name';
    END IF;
  END LOOP;

  -- Upsert customer
  INSERT INTO public.customers (
    restaurant_id, phone, name, default_address, default_lat, default_lng
  ) VALUES (
    v_restaurant_id, v_phone,
    nullif(p_order ->> 'name', ''),
    nullif(p_order ->> 'address', ''),
    nullif(p_order ->> 'lat', '')::numeric,
    nullif(p_order ->> 'lng', '')::numeric
  )
  ON CONFLICT (restaurant_id, phone) DO UPDATE SET
    name            = coalesce(excluded.name, public.customers.name),
    default_address = coalesce(excluded.default_address, public.customers.default_address),
    default_lat     = coalesce(excluded.default_lat, public.customers.default_lat),
    default_lng     = coalesce(excluded.default_lng, public.customers.default_lng),
    last_seen_at    = now(),
    updated_at      = now()
  RETURNING id INTO v_customer_id;

  -- Compute base totals
  -- Server-computed from the items just validated above. The client used to
  -- supply this verbatim, so items worth 12 could carry "subtotal": 35 and sail
  -- past the branch delivery minimum (0081). Identical to the cart's own
  -- sum(qty * price) for an honest client.
  SELECT coalesce(sum(coalesce((i ->> 'unit_price')::numeric, 0)
                    * coalesce((i ->> 'qty')::int, 1)), 0)
    INTO v_subtotal
    FROM jsonb_array_elements(v_items) AS i;
  v_delivery_fee := coalesce((p_order ->> 'delivery_fee')::numeric, 0);

  -- Loyalty redemption (points-as-currency)
  IF v_redeem_points > 0 THEN
    v_auth_uid := auth.uid();
    IF v_auth_uid IS NULL THEN
      RAISE EXCEPTION 'must be signed in to redeem points';
    END IF;

    SELECT c.id, c.loyalty_points_balance
      INTO v_auth_customer, v_balance
      FROM public.customers c
     WHERE c.auth_user_id = v_auth_uid
       AND c.restaurant_id = v_restaurant_id
     FOR UPDATE;

    IF v_auth_customer IS NULL THEN
      RAISE EXCEPTION 'no linked customer account for redemption';
    END IF;
    IF v_balance < v_redeem_points THEN
      RAISE EXCEPTION 'insufficient points: have %, need %', v_balance, v_redeem_points;
    END IF;

    SELECT ls.redemption_value_sar INTO v_rv_sar
      FROM public.loyalty_settings ls
     WHERE ls.restaurant_id = v_restaurant_id AND ls.enabled;

    IF v_rv_sar IS NULL OR v_rv_sar <= 0 THEN
      RAISE EXCEPTION 'loyalty redemption not configured';
    END IF;

    v_discount := v_redeem_points * v_rv_sar;
    IF v_discount > (v_subtotal + v_delivery_fee) THEN
      v_discount := v_subtotal + v_delivery_fee;
    END IF;
  END IF;

  v_total := v_subtotal + v_delivery_fee - v_discount;
  IF v_total < 0 THEN v_total := 0; END IF;

  BEGIN
  INSERT INTO public.orders (
    restaurant_id, customer_id, branch_id, order_type, channel,
    subtotal, delivery_fee, discount_amount, loyalty_points_redeemed, total,
    address, lat, lng, notes,
    car_plate, car_color, table_label, session_id,
    business_date, invoice_sequence, daily_order_number, order_number_cycle,
    client_ref
  ) VALUES (
    v_restaurant_id, v_customer_id, v_branch_id,
    p_order ->> 'order_type',
    coalesce(nullif(p_order ->> 'channel', ''), 'whatsapp'),
    v_subtotal, v_delivery_fee, v_discount, v_redeem_points, v_total,
    nullif(p_order ->> 'address', ''),
    nullif(p_order ->> 'lat', '')::numeric,
    nullif(p_order ->> 'lng', '')::numeric,
    nullif(p_order ->> 'notes', ''),
    nullif(p_order ->> 'car_plate', ''),
    nullif(p_order ->> 'car_color', ''),
    nullif(p_order ->> 'table_label', ''),
    nullif(p_order ->> 'session_id', '')::uuid,
    (v_nums ->> 'business_date')::date,
    (v_nums ->> 'invoice_sequence')::bigint,
    (v_nums ->> 'daily_order_number')::int,
    (v_nums ->> 'order_number_cycle')::int,
    v_client_ref
  )
  RETURNING id INTO v_order_id;
  EXCEPTION WHEN unique_violation THEN
    -- Concurrent submit with the same client_ref committed first. Nothing has
    -- been deducted yet (the redemption UPDATE runs below), so just hand back
    -- the winning order.
    SELECT public.order_submit_result(o) INTO v_existing
      FROM public.orders o
     WHERE o.restaurant_id = v_restaurant_id AND o.client_ref = v_client_ref;
    IF v_existing IS NOT NULL THEN RETURN v_existing; END IF;
    RAISE;
  END;

  -- Deduction + ledger, now that the order row is committed-safe.
  IF v_redeem_points > 0 THEN
    UPDATE public.customers
       SET loyalty_points_balance = loyalty_points_balance - v_redeem_points,
           updated_at = now()
     WHERE id = v_auth_customer;

    INSERT INTO public.loyalty_transactions
      (restaurant_id, customer_id, order_id, kind, points, reason)
    VALUES
      (v_restaurant_id, v_auth_customer, v_order_id, 'redeem', -v_redeem_points,
       'خصم فوري: ' || v_discount || ' ر.س');
  END IF;

  -- 0085: menu_item_id + variant_key ride along (POS id-first match; later per-branch POS work)
  INSERT INTO public.order_items (order_id, item_name, variant, qty, unit_price, line_total,
                                  menu_item_id, variant_key)
  SELECT
    v_order_id,
    i ->> 'item_name',
    nullif(i ->> 'variant', ''),
    coalesce((i ->> 'qty')::int, 1),
    coalesce((i ->> 'unit_price')::numeric, 0),
    coalesce((i ->> 'unit_price')::numeric, 0) * coalesce((i ->> 'qty')::int, 1),
    (i ->> 'item_id')::uuid,
    i ->> 'variant_key'
  FROM jsonb_array_elements(v_items) AS i;

  RETURN jsonb_build_object(
    'customer_id',             v_customer_id,
    'order_id',                v_order_id,
    'branch_id',               v_branch_id,
    'business_date',           v_nums ->> 'business_date',
    'daily_order_number',      v_nums ->> 'daily_order_number',
    'invoice_sequence',        v_nums ->> 'invoice_sequence',
    'discount_amount',         v_discount,
    'loyalty_points_redeemed', v_redeem_points
  );
END;
$function$;

-- --- 13. POS payload: match by item id first; only the enqueue trigger may call it -----
-- order_items.variant_key is stored but NOT read here: matching on it would map
-- most live RzRz lines differently (a production POS behaviour change).
CREATE OR REPLACE FUNCTION public.build_pos_outbox_payload(p_order_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object(
    'order', jsonb_build_object(
      'id',              o.id,
      'restaurant_id',   o.restaurant_id,
      'order_type',      o.order_type,
      'channel',         o.channel,
      'status',          o.status,
      'subtotal',        o.subtotal,
      'delivery_fee',    o.delivery_fee,
      'total',           o.total,
      'address',         o.address,
      'lat',             o.lat,
      'lng',             o.lng,
      'notes',           o.notes,
      'car_plate',       o.car_plate,
      'car_color',       o.car_color,
      'car_arrived_at',  o.car_arrived_at,
      'table_label',     o.table_label,
      'created_at',      o.created_at
    ),
    'customer', (
      select jsonb_build_object('id', c.id, 'name', c.name, 'phone', c.phone)
      from public.customers c where c.id = o.customer_id
    ),
    'items', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'item_name',   oi.item_name,
            'variant',     oi.variant,
            'qty',         oi.qty,
            'unit_price',  oi.unit_price,
            'line_total',  oi.line_total,
            -- 0085: match by the ordered item's id first; the variant
            -- predicate is exactly today's. Old lines (no menu_item_id) keep
            -- today's Arabic-name join unchanged.
            'pos_item_id', coalesce(
              (select pim.pos_item_id
                 from public.pos_item_map pim
                where pim.restaurant_id = o.restaurant_id
                  and pim.menu_item_id = oi.menu_item_id
                  and (oi.variant is null or pim.pos_variant_key = oi.variant)
                order by pim.pos_variant_key
                limit 1),
              case when oi.menu_item_id is null then
                (select pim.pos_item_id
                   from public.pos_item_map pim
                   join public.menu_items mi on mi.id = pim.menu_item_id
                  where pim.restaurant_id = o.restaurant_id
                    and mi.name_ar = oi.item_name
                    and (oi.variant is null or pim.pos_variant_key = oi.variant)
                  limit 1)
              end
            )
          )
          order by oi.id
        )
        from public.order_items oi
        where oi.order_id = o.id
      ),
      '[]'::jsonb
    ),
    'pos', case
      when s.restaurant_id is null then null
      else jsonb_build_object(
        'invoice_type',       coalesce(
                                nullif(s.invoice_type_map ->> o.order_type, '')::int,
                                s.invoice_type
                              ),
        'online_customer_id', s.online_customer_id,
        'counter_id',         s.counter_id,
        'section_id',         0
      )
    end
  )
  from public.orders o
  left join public.pos_settings s on s.restaurant_id = o.restaurant_id
  where o.id = p_order_id;
$function$;

-- It returns any order's customer name / phone / address; only the SECURITY
-- DEFINER enqueue trigger (enqueue_pos_outbox, runs as postgres) calls it.
revoke execute on function public.build_pos_outbox_payload(uuid) from public, anon, authenticated;
