-- ============================================================================
-- MenuLink · 0094_menu_videos
--
-- Owner-managed menu videos (paid add-on 'video_studio'), first for Inhale.
-- The owner replaces the hero film and the "من مطبخنا" clips from /admin/videos:
-- the phone trims + re-encodes each clip in the browser (720p, H.264, no audio),
-- uploads the small mp4 + a jpg poster to the public bucket 'menu-videos'
-- (<restaurant_id>/<name>), and saves a DRAFT. Preview reads the draft (owner only);
-- "publish" copies draft → live (live → previous, for a one-step undo).
--
-- Purely additive: new table, bucket, helpers, RPCs and one addon_catalog row.
-- get_public_menu is NOT touched; the menu reads `live` through
-- get_public_menu_videos(). Tenants with no row keep the design's static files.
--
-- Config shape (draft / live / previous):
--   { "hero": slot | null, "reel": [slot, ...] }
--   slot = { "clip": "<static file stem>" }                       -- design's own file
--        | { "video": "<rid>/<name>.mp4", "poster": "<rid>/<name>.jpg" }  -- uploaded
--   reel slots also carry "item" (menu item slug) or "section" (category slug),
--   optional "ar" / "en" captions and "hidden": true.
-- ============================================================================

create table if not exists public.restaurant_videos (
  restaurant_id uuid primary key references public.restaurants(id) on delete cascade,
  draft         jsonb,
  live          jsonb,
  previous      jsonb,
  max_clips     int not null default 6 check (max_clips between 0 and 20), -- extra clips are sold per request
  updated_at    timestamptz not null default now(),
  published_at  timestamptz
);

alter table public.restaurant_videos enable row level security;

-- Owner reads their own row (editor + preview). Writes go through the RPCs below only.
drop policy if exists restaurant_videos_owner_read on public.restaurant_videos;
create policy restaurant_videos_owner_read on public.restaurant_videos
  for select to authenticated
  using (public.owns_restaurant(restaurant_id));

drop policy if exists restaurant_videos_ops_all on public.restaurant_videos;
create policy restaurant_videos_ops_all on public.restaurant_videos
  for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

-- ---- helpers ----------------------------------------------------------------

create or replace function public._video_studio_on(p_restaurant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.subscription_addons
    where restaurant_id = p_restaurant_id
      and addon_key = 'video_studio'
      and enabled
      and (trial_ends_at is null or trial_ends_at > now())
  )
$$;

create or replace function public._menu_video_slot_ok(s jsonb, p_prefix text)
returns boolean
language sql
immutable
as $$
  select coalesce(jsonb_typeof(s) = 'object'
    and (
      -- exactly one source: the design's own file, or this tenant's upload (never both, so a valid clip
      -- can't carry an unchecked path to another tenant's file)
      ((s ->> 'clip') ~ '^[a-z0-9-]{1,60}$' and not (s ? 'video') and not (s ? 'poster'))
      or (
        not (s ? 'clip')
        and left(s ->> 'video', length(p_prefix)) = p_prefix
        and (s ->> 'video') ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]{1,80}\.mp4$'
        and left(s ->> 'poster', length(p_prefix)) = p_prefix
        and (s ->> 'poster') ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]{1,80}\.jpg$'
      )
    )
    and coalesce(length(s ->> 'ar'), 0) <= 60
    and coalesce(length(s ->> 'en'), 0) <= 60
    and coalesce(length(s ->> 'item'), 0) <= 120
    and coalesce(length(s ->> 'section'), 0) <= 120, false)  -- a missing key must fail, not return null
$$;

create or replace function public._menu_videos_check(p_restaurant_id uuid, p_cfg jsonb, p_max int)
returns void
language plpgsql
immutable
as $$
declare
  v_prefix text := p_restaurant_id::text || '/';
  v_reel jsonb := coalesce(p_cfg -> 'reel', '[]'::jsonb);
  e jsonb;
begin
  if p_cfg is null or jsonb_typeof(p_cfg) <> 'object' then
    raise exception 'menu videos: config must be an object' using errcode = '22023';
  end if;
  if jsonb_typeof(coalesce(p_cfg -> 'hero', 'null'::jsonb)) <> 'null'
     and not public._menu_video_slot_ok(p_cfg -> 'hero', v_prefix) then
    raise exception 'menu videos: bad hero' using errcode = '22023';
  end if;
  if jsonb_typeof(v_reel) <> 'array' then
    raise exception 'menu videos: reel must be an array' using errcode = '22023';
  end if;
  if jsonb_array_length(v_reel) > p_max then
    raise exception 'menu videos: at most % clips', p_max using errcode = '22023';
  end if;
  for e in select value from jsonb_array_elements(v_reel) loop
    if not public._menu_video_slot_ok(e, v_prefix) then
      raise exception 'menu videos: bad clip' using errcode = '22023';
    end if;
  end loop;
end;
$$;

create or replace function public._menu_videos_guard(p_restaurant_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.owns_restaurant(p_restaurant_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not public._video_studio_on(p_restaurant_id) then
    raise exception 'video_studio add-on is not enabled' using errcode = '42501';
  end if;
end;
$$;

-- ---- owner RPCs ----------------------------------------------------------------

create or replace function public.save_menu_videos_draft(p_restaurant_id uuid, p_draft jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_max int;
begin
  perform public._menu_videos_guard(p_restaurant_id);
  select max_clips into v_max from public.restaurant_videos where restaurant_id = p_restaurant_id;
  perform public._menu_videos_check(p_restaurant_id, p_draft, coalesce(v_max, 6));
  insert into public.restaurant_videos (restaurant_id, draft, updated_at)
  values (p_restaurant_id, p_draft, now())
  on conflict (restaurant_id) do update set draft = excluded.draft, updated_at = now();
end;
$$;

create or replace function public.publish_menu_videos(p_restaurant_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.restaurant_videos;
begin
  perform public._menu_videos_guard(p_restaurant_id);
  select * into v_row from public.restaurant_videos where restaurant_id = p_restaurant_id for update;
  if v_row.draft is null then
    raise exception 'nothing to publish' using errcode = '22023';
  end if;
  perform public._menu_videos_check(p_restaurant_id, v_row.draft, v_row.max_clips);
  update public.restaurant_videos
     set previous = live, live = draft, published_at = now(), updated_at = now()
   where restaurant_id = p_restaurant_id;
end;
$$;

-- One step back: the previous live config becomes live (and the draft) again.
create or replace function public.undo_menu_videos(p_restaurant_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev jsonb;
begin
  perform public._menu_videos_guard(p_restaurant_id);
  select previous into v_prev from public.restaurant_videos where restaurant_id = p_restaurant_id for update;
  if v_prev is null then
    raise exception 'no previous version' using errcode = '22023';
  end if;
  update public.restaurant_videos
     set live = previous, draft = previous, previous = null, published_at = now(), updated_at = now()
   where restaurant_id = p_restaurant_id;
end;
$$;

-- ---- public read (customer menu) -----------------------------------------------

create or replace function public.get_public_menu_videos(p_restaurant_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select v.live
  from public.restaurant_videos v
  join public.restaurants r on r.id = v.restaurant_id
  where v.restaurant_id = p_restaurant_id
    and r.is_active and r.is_published
    and public._video_studio_on(v.restaurant_id)
$$;

revoke all on function public._video_studio_on(uuid) from public;
revoke all on function public._menu_videos_guard(uuid) from public;
revoke all on function public.save_menu_videos_draft(uuid, jsonb) from public;
revoke all on function public.publish_menu_videos(uuid) from public;
revoke all on function public.undo_menu_videos(uuid) from public;
revoke all on function public.get_public_menu_videos(uuid) from public;
grant execute on function public.save_menu_videos_draft(uuid, jsonb) to authenticated;
grant execute on function public.publish_menu_videos(uuid) to authenticated;
grant execute on function public.undo_menu_videos(uuid) to authenticated;
grant execute on function public.get_public_menu_videos(uuid) to anon, authenticated;

-- ---- storage: public bucket, small files only -------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menu-videos', 'menu-videos', true, 12 * 1024 * 1024, array['video/mp4', 'image/jpeg'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "menu_videos_anon_read"    on storage.objects;
drop policy if exists "menu_videos_owner_insert" on storage.objects;
drop policy if exists "menu_videos_owner_delete" on storage.objects;
drop policy if exists "menu_videos_ops_all"      on storage.objects;

create policy "menu_videos_anon_read" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'menu-videos');

-- Insert + delete only (no update): every upload gets a new name, so the one-year cache stays correct.
create policy "menu_videos_owner_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'menu-videos' and public.owns_restaurant_text((storage.foldername(name))[1]));

create policy "menu_videos_owner_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'menu-videos' and public.owns_restaurant_text((storage.foldername(name))[1]));

create policy "menu_videos_ops_all" on storage.objects
  for all to authenticated
  using (bucket_id = 'menu-videos' and public.is_platform_admin())
  with check (bucket_id = 'menu-videos' and public.is_platform_admin());

-- ---- register the sellable add-on (price set by ops per tenant: price_override_sar) ----
insert into public.addon_catalog
  (key, name_ar, name_en, description_ar, description_en, category, default_price_sar, trial_days, is_default, sort_order)
values
  ('video_studio', 'فيديوهات المنيو', 'Menu videos',
   'المالك يغيّر الفيديو الرئيسي ومقاطع «من مطبخنا» بنفسه من لوحة التحكم، مع معاينة قبل النشر وتراجع بخطوة.',
   'The owner swaps the hero film and the kitchen clips from the admin, with a preview before publishing and one-step undo.',
   'growth', 0, 0, false, 60)
on conflict (key) do nothing;
