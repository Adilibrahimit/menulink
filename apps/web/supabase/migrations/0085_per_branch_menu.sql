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
