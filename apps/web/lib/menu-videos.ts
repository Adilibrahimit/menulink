// Owner-managed menu videos (add-on 'video_studio', migration 0094).
// A config replaces theme.qm's hero + reel; a slot is either the design's own static file
// ({ clip }) or an owner upload in the 'menu-videos' bucket ({ video, poster } storage paths).
import type { ThemeConfig } from "./themes";

export type VideoSlot = {
  clip?: string;   // static file stem under theme.qm.assets
  video?: string;  // "<restaurant_id>/<name>.mp4" in bucket menu-videos
  poster?: string; // "<restaurant_id>/<name>.jpg"
  item?: string;   // menu item slug → opens that dish
  section?: string; // category slug → scrolls there
  ar?: string;
  en?: string;
  hidden?: boolean;
};
export type VideoConfig = { hero: VideoSlot | null; reel: VideoSlot[] };

export const VIDEO_BUCKET = "menu-videos";

export function videoUrl(path: string): string {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${VIDEO_BUCKET}/${path}`;
}

/** The design's own videos, as a config: what the owner starts from before the first save. */
export function defaultVideoConfig(theme: ThemeConfig): VideoConfig {
  const reel = (theme.qm?.reel ?? []).map((c) => ({ clip: c.clip, item: c.item, section: c.section, ar: c.ar, en: c.en }));
  return { hero: { clip: "hero" }, reel };
}

/** A copy of `theme` whose qm hero/reel come from `cfg`. The shared theme object is never mutated. */
export function applyVideoConfig(theme: ThemeConfig, cfg: VideoConfig | null): ThemeConfig {
  if (!cfg || !theme.qm) return theme;
  const own = (s: VideoSlot) => !s.clip && !!s.video && !!s.poster; // the DB check (0094) allows only one source
  const hero = cfg.hero && own(cfg.hero) ? { heroVideo: videoUrl(cfg.hero.video!), heroPoster: videoUrl(cfg.hero.poster!) } : {};
  const reel = (cfg.reel ?? [])
    .filter((s) => !s.hidden && (s.clip || own(s)))
    .map((s) => ({
      clip: s.clip ?? s.video!.split("/").pop()!.replace(/\.mp4$/, ""),
      item: s.item || undefined,
      section: s.section || undefined,
      ar: s.ar || undefined,
      en: s.en || undefined,
      ...(own(s) ? { video: videoUrl(s.video!), poster: videoUrl(s.poster!) } : {}),
    }));
  return { ...theme, qm: { ...theme.qm, ...hero, reel } };
}
