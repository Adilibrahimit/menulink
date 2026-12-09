-- ============================================================================
-- MenuLink · 0091_menu_item_nutrition
--
-- Some menus print nutrition as text the integer columns cannot hold: a calorie RANGE
-- ("200–240"), carbs / fat as ranges, "time to burn". Inhale's menu (0092) is the first.
--
-- 1) menu_items.nutrition_json (nullable jsonb), shape:
--      { "kcal": "200–240",                         -- only when calories_kcal cannot hold it
--        "facts": [["carbs","28–32","g"], ["fat","7–8","g"], ["burn","25 min"]] }
--    calories_kcal stays the number an owner edits in /admin; the customer menu shows it when set,
--    else nutrition_json.kcal.
-- 2) get_public_menu: one additive key per item, 'nutrition'. Built from the LIVE definition
--    (pg_get_functiondef, 2026-12-09); nothing else changes. Every tenant gets the key (null).
--
-- APPLIED to prod (dhmjrrsynfvomlzhggvu) 2026-12-10; every tenant's get_public_menu output was compared
-- before/after and is identical apart from the new key.
--
-- NOTE for feat/per-branch-menu: its unapplied 0085 also redefines get_public_menu — it must
-- carry the 'nutrition' key (and 0089's 'description_en') when it is applied.
-- ============================================================================

ALTER TABLE public.menu_items ADD COLUMN IF NOT EXISTS nutrition_json jsonb;

COMMENT ON COLUMN public.menu_items.nutrition_json IS
  'Printed nutrition text: {"kcal": "200–240", "facts": [[key, value, unit?], ...]}. See 0091.';

CREATE OR REPLACE FUNCTION public.get_public_menu(p_slug text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_restaurant jsonb;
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
            'description_en', mi.description_en,
            'image_url',      mi.image_url,
            'sort',           mi.sort,
            'is_chicken',     mi.is_chicken,
            'badges',         mi.badges_json,
            'calories_kcal',  mi.calories_kcal,
            'nutrition',      mi.nutrition_json,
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
                  'price',        mv.price,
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
        ) si
      )
    ) as cat
    from public.menu_categories c
    where c.restaurant_id = (v_restaurant ->> 'id')::uuid
      and c.is_active
  ) sc;

  return jsonb_build_object(
    'restaurant', v_restaurant,
    'categories', v_categories
  );
end;
$function$;
