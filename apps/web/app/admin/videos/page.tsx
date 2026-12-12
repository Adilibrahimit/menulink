import { notFound } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import { createClient } from "@/lib/supabase-server";
import { hasAddon } from "@/lib/addons";
import { getTheme } from "@/lib/themes";
import { defaultVideoConfig, type VideoConfig } from "@/lib/menu-videos";
import { PageHeader } from "../_ui/kit";
import VideoEditor, { type LinkGroup } from "./video-editor";

// Owner swaps the menu's hero video and reel clips (add-on video_studio, 0094).
// Only for designs that have them (theme.qm) and only with the add-on on.
export default async function VideosPage() {
  const me = await requireOwner();
  const sb = createClient();
  const { data: r } = await sb.from("restaurants").select("slug").eq("id", me.restaurant_id).single();
  const slug = (r as { slug: string } | null)?.slug;
  const qm = slug ? getTheme(slug).qm : undefined;
  if (!slug || !qm || !(await hasAddon(me.restaurant_id, "video_studio"))) notFound();

  const [{ data: row }, { data: cats }, { data: items }] = await Promise.all([
    sb.from("restaurant_videos").select("draft, live, previous, max_clips").eq("restaurant_id", me.restaurant_id).maybeSingle(),
    sb.from("menu_categories").select("id, slug, name_ar").eq("restaurant_id", me.restaurant_id).eq("is_active", true).order("sort"),
    sb.from("menu_items").select("category_id, slug, name_ar").eq("restaurant_id", me.restaurant_id).eq("is_active", true).order("sort"),
  ]);
  const v = row as { draft: VideoConfig | null; live: VideoConfig | null; previous: VideoConfig | null; max_clips: number } | null;

  // "Where the clip leads" picker, grouped the way the menu is: each section, then its dishes.
  const all = (items ?? []) as { category_id: string; slug: string; name_ar: string }[];
  const groups: LinkGroup[] = ((cats ?? []) as { id: string; slug: string; name_ar: string }[]).map((c) => ({
    slug: c.slug,
    name: c.name_ar,
    items: all.filter((i) => i.category_id === c.id).map((i) => ({ slug: i.slug, name: i.name_ar })),
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="فيديوهات المنيو"
        description="غيّر فيديو الواجهة ومقاطع المنيو من جوالك. التعديلات تنحفظ كمسودة، شاهدها في المعاينة، وبعدها انشرها للعملاء."
      />
      <VideoEditor
        restaurantId={me.restaurant_id}
        slug={slug}
        assets={qm.assets}
        hasHero={!!qm.heroTagline}
        initial={v?.draft ?? v?.live ?? defaultVideoConfig(getTheme(slug))}
        published={v?.live ?? defaultVideoConfig(getTheme(slug))}
        defaults={defaultVideoConfig(getTheme(slug))}
        canUndo={!!v?.previous}
        maxClips={v?.max_clips ?? 6}
        groups={groups}
      />
    </div>
  );
}
