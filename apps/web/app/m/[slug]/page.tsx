import { notFound } from "next/navigation";
import { headers } from "next/headers";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase-server";
import { hasAddon } from "@/lib/addons";
import { getTheme, buildCssVars, publicRestaurant } from "@/lib/themes";
import { resolveDesignTokens } from "@/lib/design/resolver";
import type { ResolveDesignTokensInput } from "@/lib/design/resolver";
import { tokensToCssVars, googleFontsUrl } from "@/lib/design/css-vars";
import { resolveThemeLayout } from "@/lib/design/layout";
import { getDesign, cssVarsForTheme } from "@/lib/design-library";
import type { CSSProperties } from "react";
import MenuExperience from "./menu-experience";
import DisplayOnlyMenu from "./display-only-menu";
import HeritageListMenu from "./heritage-list-menu";
import WadiLoungeMenu from "./wadi-lounge-menu";
import GardenEditorialMenu from "./garden-editorial-menu";
import PwaBootstrap from "./pwa-bootstrap";
import CustomerShell from "./customer-shell";
import { logMenuView } from "@/lib/track-visit";
import { applyVideoConfig, type VideoConfig } from "@/lib/menu-videos";
import type { PublicMenu } from "./types";

// Force per-request rendering so the visit log (logMenuView, below) fires on
// every open, not once per build/ISR-revalidation. Reading cookies() already
// makes this dynamic today, but stating it removes the silent-zero failure mode.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const sb = createClient();
  const { data } = await sb.rpc("get_public_menu", { p_slug: params.slug });
  const menu = data as PublicMenu | null;
  if (!menu) return { title: "MenuLink" };
  menu.restaurant = publicRestaurant(params.slug, menu.restaurant);
  return {
    title: `${menu.restaurant.name} · قائمة الطعام`,
    description: menu.restaurant.tagline_ar ?? `اطلب من ${menu.restaurant.name} عبر واتساب`,
    themeColor: menu.restaurant.primary_color,
    manifest: `/m/${params.slug}/manifest.webmanifest`,
    appleWebApp: {
      capable: true,
      title: menu.restaurant.name,
      statusBarStyle: "black-translucent",
    },
  };
}

export default async function CustomerMenuPage({
  params,
  searchParams,
}: {
  params: { slug: string };
  searchParams: { [key: string]: string | string[] | undefined };
}) {
  const sb = createClient();
  const { data, error } = await sb.rpc("get_public_menu", { p_slug: params.slug });
  if (error || !data) notFound();
  const menu = data as PublicMenu;
  menu.restaurant = publicRestaurant(params.slug, menu.restaurant);

  // `?table=5` from the table-QR scan. Take the first value if an array
  // sneaks through (`?table=5&table=6` → "5"). Trim whitespace.
  const raw = searchParams.table;
  const rawTableLabel = (Array.isArray(raw) ? raw[0] : raw)?.trim() || null;

  // Best-effort visit log for EVERY tenant (ordering and menu-only — this runs
  // before the display_only_mode branch below). `?qr=1` means the visit already
  // came through /q/[code], which logged the scan itself — skip to avoid double-
  // counting. Never blocks or breaks the render.
  const rawQr = searchParams.qr;
  const cameViaQr = (Array.isArray(rawQr) ? rawQr[0] : rawQr) != null;
  // `?preview=videos` = the owner checking an unpublished video draft from
  // /admin/videos — not a customer visit, so don't count it.
  const rawPreview = searchParams.preview;
  const isVideoPreview = (Array.isArray(rawPreview) ? rawPreview[0] : rawPreview) === "videos";
  // `?from=home` = a prospect opening a showcase menu from our home page, not the restaurant's customer.
  // Trusted only when our own home page is the Referer, so a copied link that keeps the param still counts.
  const fromHome = searchParams.from === "home" && refererIsOwnHome();
  if (!isVideoPreview && !fromHome) await logMenuView(sb, params.slug, rawTableLabel, cameViaQr);

  // Soft-degrade: if the restaurant doesn't have the tables_qr addon enabled,
  // ignore the ?table= param. Old printed QRs keep scanning to a working
  // menu — they just no longer lock dine-in. This avoids stranding tenants
  // who deactivate the service but still have physical stickers out.
  const tableLabel = rawTableLabel && (await hasAddon(menu.restaurant.id, "tables_qr"))
    ? rawTableLabel
    : null;

  // Loyalty preview: when the loyalty addon is on for this tenant AND
  // loyalty_settings.enabled is true, the cart drawer renders an "earn X
  // points" preview once the customer types a phone. Lookup happens here
  // (server) so the client doesn't round-trip on every render.
  const pushEnabled = await hasAddon(menu.restaurant.id, "push_marketing");
  const notifCenterEnabled = await hasAddon(menu.restaurant.id, "notification_center");

  const { data: branchRows } = await sb
    .from("restaurant_branches")
    .select("id, name_ar, name_en, slug, whatsapp, address_ar, lat, lng, hours_json, timezone, supports_delivery, supports_pickup, supports_dine_in, supports_car, is_default")
    .eq("restaurant_id", menu.restaurant.id)
    .eq("is_active", true)
    .order("sort_order");
  const branches = branchRows ?? [];

  let loyaltyPointsPerSar: number | null = null;
  let redemptionValueSar = 0;
  if (await hasAddon(menu.restaurant.id, "loyalty")) {
    const { data: ls } = await sb
      .from("loyalty_settings")
      .select("enabled, points_per_sar, redemption_value_sar")
      .eq("restaurant_id", menu.restaurant.id)
      .maybeSingle();
    if (ls?.enabled) loyaltyPointsPerSar = Number(ls.points_per_sar);
    if (ls?.enabled) redemptionValueSar = Number(ls.redemption_value_sar) || 0;
  }

  let theme = getTheme(params.slug);
  const baseCssVars = buildCssVars(params.slug, {
    primary_color: menu.restaurant.primary_color,
    background_color: menu.restaurant.background_color,
  });

  // DS-3: apply a published design profile's palette + fonts (colors/fonts only;
  // layout/behavior stay from getTheme). Falls back to today's vars when none.
  const { data: design } = await sb.rpc("get_published_design", { p_slug: params.slug });
  let cssVars: CSSProperties = baseCssVars;
  let profileFontsUrl: string | null = null;
  if (design) {
    const d = design as { template_tokens?: unknown; profile_tokens?: unknown };
    const resolved = resolveDesignTokens({
      templateTokens: d.template_tokens as ResolveDesignTokensInput["templateTokens"],
      profileTokens: d.profile_tokens as ResolveDesignTokensInput["profileTokens"],
    });
    cssVars = { ...(baseCssVars as Record<string, string>), ...tokensToCssVars(resolved) } as CSSProperties;
    profileFontsUrl = googleFontsUrl(resolved);
  }

  // DS-3B-1: a published profile's menu-page-template can override theme layout flags.
  theme = resolveThemeLayout(theme, (design as { menu_layout_config?: unknown } | null)?.menu_layout_config);

  // DS-9: design library. If ops assigned a menu_design_key (0069), that
  // library design is authoritative — it overrides theme + tokens + fonts,
  // decoupling the design from the slug. NULL key → everything above stands,
  // so existing tenants render identically. Read uses the anon RLS policy
  // (0019); get_public_menu is untouched.
  const { data: rDesign } = await sb
    .from("restaurants")
    .select("menu_design_key")
    .eq("id", menu.restaurant.id)
    .maybeSingle();
  const libraryEntry = getDesign(
    (rDesign as { menu_design_key?: string | null } | null)?.menu_design_key,
  );
  if (libraryEntry) {
    theme = libraryEntry.theme;
    cssVars = cssVarsForTheme(libraryEntry.theme);
    profileFontsUrl = null; // fonts come from theme.fonts.googleUrl below
  }

  // video_studio add-on (0094): the owner's own hero + reel clips replace the
  // static ones. Preview reads the draft through RLS (only the owner or ops
  // get a row back); everyone else gets the published set. No row → static.
  if (theme.qm && (await hasAddon(menu.restaurant.id, "video_studio"))) {
    let cfg: VideoConfig | null = null;
    if (isVideoPreview) {
      const { data: row } = await sb
        .from("restaurant_videos")
        .select("draft")
        .eq("restaurant_id", menu.restaurant.id)
        .maybeSingle();
      cfg = ((row as { draft?: VideoConfig | null } | null)?.draft) ?? null;
    }
    if (!cfg) {
      const { data: live } = await sb.rpc("get_public_menu_videos", { p_restaurant_id: menu.restaurant.id });
      cfg = (live as VideoConfig | null) ?? null;
    }
    if (cfg) theme = applyVideoConfig(theme, cfg);
  }

  if (menu.restaurant.display_only_mode) {
    const MenuComponent =
      theme.menuLayout === "garden-editorial"
        ? GardenEditorialMenu
        : theme.menuLayout === "wadi-lounge"
        ? WadiLoungeMenu
        : theme.menuLayout === "heritage-list"
        ? HeritageListMenu
        : DisplayOnlyMenu;
    return (
      <div dir="rtl" style={cssVars} className="min-h-[100dvh]">
        {theme.fonts.googleUrl && (
          // eslint-disable-next-line @next/next/no-page-custom-font
          <link rel="stylesheet" href={theme.fonts.googleUrl} />
        )}
        {profileFontsUrl && (
          // eslint-disable-next-line @next/next/no-page-custom-font
          <link rel="stylesheet" href={profileFontsUrl} />
        )}
        <MenuComponent menu={menu} theme={theme} />
      </div>
    );
  }

  return (
    <div
      dir="rtl"
      style={cssVars}
      className="min-h-[100dvh]"
    >
      {theme.fonts.googleUrl && (
        // eslint-disable-next-line @next/next/no-page-custom-font
        <link rel="stylesheet" href={theme.fonts.googleUrl} />
      )}
      {profileFontsUrl && (
        // eslint-disable-next-line @next/next/no-page-custom-font
        <link rel="stylesheet" href={profileFontsUrl} />
      )}
      <CustomerShell menu={menu} tableParam={tableLabel} theme={theme} notifCenterEnabled={notifCenterEnabled}>
        <MenuExperience
          menu={menu}
          tableLabel={tableLabel}
          loyaltyPointsPerSar={loyaltyPointsPerSar}
          redemptionValueSar={redemptionValueSar}
          theme={theme}
          pushEnabled={pushEnabled}
          vapidKey={process.env.NEXT_PUBLIC_VAPID_KEY ?? ""}
          branches={branches}
        />
        <PwaBootstrap />
      </CustomerShell>
    </div>
  );
}

function refererIsOwnHome(): boolean {
  const h = headers();
  try {
    const ref = new URL(h.get("referer") ?? "");
    return ref.pathname === "/" && ref.host === h.get("host");
  } catch {
    return false;
  }
}
