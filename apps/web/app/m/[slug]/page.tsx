import { notFound } from "next/navigation";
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
import BranchPicker from "./branch-picker";
import BranchSwitcher from "./branch-switcher";
import { requestedBranchId } from "./branch-utils";
import { logMenuView } from "@/lib/track-visit";
import type { PublicBranch, PublicMenu } from "./types";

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
  // The restaurant id comes first: the tables_qr check and the branch list
  // below decide WHICH branch get_public_menu is asked for. Same
  // is_active + is_published gate as the RPC (0020 public_read_published_restaurants).
  const { data: rRow } = await sb
    .from("restaurants")
    .select("id, menu_design_key")
    .eq("slug", params.slug)
    .maybeSingle();
  if (!rRow) notFound();
  const restaurantId = rRow.id as string;

  // `?table=5` from the table-QR scan. Take the first value if an array
  // sneaks through (`?table=5&table=6` → "5"). Trim whitespace.
  const raw = searchParams.table;
  const rawTableLabel = (Array.isArray(raw) ? raw[0] : raw)?.trim() || null;

  // Best-effort visit log for EVERY tenant (ordering and menu-only — this runs
  // before the display_only_mode branch below). `?qr=1` means the visit already
  // came through /q/[code], which logged the scan itself — skip to avoid double-
  // counting. Never blocks or breaks the render. The call sits after branch
  // resolution below: a choose-branch hop is not a view — the branch render it
  // redirects to logs it.
  const rawQr = searchParams.qr;
  const cameViaQr = (Array.isArray(rawQr) ? rawQr[0] : rawQr) != null;

  // Soft-degrade: if the restaurant doesn't have the tables_qr addon enabled,
  // ignore the ?table= param. Old printed QRs keep scanning to a working
  // menu — they just no longer lock dine-in. This avoids stranding tenants
  // who deactivate the service but still have physical stickers out.
  const tableLabel = rawTableLabel && (await hasAddon(restaurantId, "tables_qr"))
    ? rawTableLabel
    : null;

  const { data: branchRows, error: branchErr } = await sb
    .from("restaurant_branches")
    .select("id, name_ar, name_en, slug, whatsapp, address_ar, lat, lng, hours_json, timezone, supports_delivery, supports_pickup, supports_dine_in, supports_car, is_default")
    .eq("restaurant_id", restaurantId)
    .eq("is_active", true)
    .order("sort_order");
  // A failed read must not look like "no branches": that would drop a
  // multi-branch tenant into the shared base menu at base prices. Throw so
  // Next renders the retryable error boundary instead.
  if (branchErr) throw new Error(`restaurant_branches read failed: ${branchErr.message}`);
  const branches = (branchRows ?? []) as PublicBranch[];

  // Branch mode (spec §3): 2+ active branches, each with its own menu, prices
  // and hours. The RPC resolves `?table=` first (a table QR locks its branch),
  // then the branch requestedBranchId picks — outside branch mode always the
  // default branch, the same one submit_order falls back to.
  const branchMode = branches.length > 1;
  const rawB = searchParams.b;
  const bParam = (Array.isArray(rawB) ? rawB[0] : rawB)?.trim() || null;
  const { data, error } = await sb.rpc("get_public_menu", {
    p_slug: params.slug,
    p_branch_id: requestedBranchId(branches, bParam),
    p_table_label: tableLabel,
  });
  if (error || !data) notFound();
  const fetched = data as PublicMenu;
  fetched.restaurant = publicRestaurant(params.slug, fetched.restaurant);
  const branch =branches.find((b) => b.id === fetched.branch?.id) ?? null;
  // The RPC keeps a branch's empty categories (its output stays comparable to
  // the shared menu); hide the ones this branch switched entirely off.
  const menu: PublicMenu = branchMode
    ? { ...fetched, categories: fetched.categories.filter((c) => c.items.length > 0) }
    : fetched;
  if (!branchMode || branch) await logMenuView(sb, params.slug, rawTableLabel, cameViaQr);

  // Loyalty preview: when the loyalty addon is on for this tenant AND
  // loyalty_settings.enabled is true, the cart drawer renders an "earn X
  // points" preview once the customer types a phone. Lookup happens here
  // (server) so the client doesn't round-trip on every render.
  const pushEnabled = await hasAddon(menu.restaurant.id, "push_marketing");
  const notifCenterEnabled = await hasAddon(menu.restaurant.id, "notification_center");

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
  // so existing tenants render identically. Read with the restaurant id at the
  // top of this function (rRow).
  const libraryEntry = getDesign(
    (rRow as { menu_design_key?: string | null }).menu_design_key,
  );
  if (libraryEntry) {
    theme = libraryEntry.theme;
    cssVars = cssVarsForTheme(libraryEntry.theme);
    profileFontsUrl = null; // fonts come from theme.fonts.googleUrl below
  }

  // Branch mode with no branch resolved (no / unknown / inactive `?b=`, no
  // table QR) → choose-branch screen, before every layout incl. display-only.
  if (branchMode && !branch) {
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
        <BranchPicker restaurant={menu.restaurant} branches={branches} />
      </div>
    );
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
        {/* One switcher for the three display-only layouts (spec §3.8). key: this
            subtree is not under the shell's key, so a browser-back to another
            branch must not keep the previous choice in the select. */}
        {branchMode && branch && (
          <BranchSwitcher
            key={branch.id}
            restaurantId={menu.restaurant.id}
            branches={branches}
            current={branch}
            tableLocked={!!menu.branch?.table_locked}
          />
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
      {/* key: a branch switch (?b=) must remount the shell — Next 14 keeps
          client state across search-param navigation otherwise (spec §3.4). */}
      <CustomerShell
        key={branch?.id}
        menu={menu}
        tableParam={tableLabel}
        theme={theme}
        notifCenterEnabled={notifCenterEnabled}
        branch={branch}
        branches={branches}
      >
        <MenuExperience
          menu={menu}
          tableLabel={tableLabel}
          loyaltyPointsPerSar={loyaltyPointsPerSar}
          redemptionValueSar={redemptionValueSar}
          theme={theme}
          pushEnabled={pushEnabled}
          vapidKey={process.env.NEXT_PUBLIC_VAPID_KEY ?? ""}
          branches={branches}
          branch={branch}
        />
        <PwaBootstrap />
      </CustomerShell>
    </div>
  );
}
