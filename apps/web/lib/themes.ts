import type { CSSProperties } from "react";

/** A single stat shown in the heritage-list hero info bar.
 *  `value` of "__count__" resolves to the category count, "__items__" to the total item count. */
export type HeroStat = { value: string; label_ar: string };

export type ThemeConfig = {
  slug: string;
  cssVars: Record<string, string>;
  fonts: {
    display: string;
    body: string;
    googleUrl: string | null;
  };
  categoryStyle: "pills" | "tabs";
  menuCardStyle: "stitch-navy" | "default" | "premium-lounge";
  headerStyle: "dark-navy" | "brand-filled" | "velora-hero";
  bottomNavItems: 3 | 5;
  cartBarStyle: "gold-navy" | "brand-default";
  hasItemDetailSheet: boolean;
  checkoutStyle: "stepper" | "drawer";
  loginFlow: "google-first" | "default";
  posterStyle: "default" | "heritage-emerald";
  menuLayout: "card-grid" | "heritage-list" | "premium-epicurean" | "wadi-lounge" | "garden-editorial";
  // Optional heritage-list hero overrides. When unset, the component falls back to
  // the original Mazaj literals so existing tenants render identically.
  heroBrandMark?: "dallah" | "coffee-cup" | "olive-branch";
  heroTaglineEn?: string | null; // explicit null hides the Latin tagline
  // Shown to customers instead of the restaurant's name (tagline hidden) — for a menu shared by
  // two brands (Lemonada + Nai Lounge use one QR). Admin/ops keep the real name.
  publicName?: string;
  heroStats?: HeroStat[];
  // When true, the menu renders bilingual (English name_en under the Arabic name
  // on item cards + section headers). Defaults to false so existing tenants stay Arabic-only.
  bilingual?: boolean;
  // garden-editorial extras (app/m/[slug]/qm-extras.tsx). Unset = the plain layout, as Lemonada uses it.
  qm?: {
    skin: string; // colour + font skin on the layout root
    assets: string; // public folder holding hero.mp4, hero-poster.jpg, logo-word.png, logo-mark.png, reel/
    heroTagline?: string; // set → video hero instead of the text head
    heroVideo?: string; heroPoster?: string; // full URLs from the video_studio add-on (lib/menu-videos.ts); unset = <assets>/hero.*
    // kitchen clips, in order. `item` = a menu item slug (opens that dish, shows its price);
    // otherwise `section` = a category slug (scrolls there) with its own caption.
    // `video`/`poster` = full URLs of an owner upload; unset = <assets>/reel/<clip>.mp4|.webp
    reel?: Array<{ clip: string; item?: string; section?: string; ar?: string; en?: string; video?: string; poster?: string }>;
  };
};

const DEFAULT_THEME: ThemeConfig = {
  slug: "default",
  cssVars: {},
  fonts: {
    display: "Tajawal",
    body: "Cairo",
    googleUrl: null,
  },
  categoryStyle: "tabs",
  menuCardStyle: "default",
  headerStyle: "brand-filled",
  bottomNavItems: 3,
  cartBarStyle: "brand-default",
  hasItemDetailSheet: false,
  checkoutStyle: "drawer",
  loginFlow: "default",
  posterStyle: "default",
  menuLayout: "card-grid",
};

export const RZRZ_THEME: ThemeConfig = {
  slug: "rzrz-bukhari",
  cssVars: {
    "--brand": "#00143d",
    "--bg": "#faf9f6",
    "--ink": "#1a1c1a",
    "--accent-gold": "#FDC26D",
    "--header-bg": "#00143d",
    "--header-text": "#ffffff",
    "--price-color": "#B22A2A",
    "--card-bg": "#ffffff",
    "--card-border": "#e3e2e0",
    "--divider": "#e3e2e0",
    "--text-secondary": "#45464e",
    "--calorie-bg": "#fef1d1",
    "--calorie-text": "#8B5E00",
    "--cta-bg": "#FDC26D",
    "--cta-text": "#00143d",
  },
  fonts: {
    display: "Alexandria",
    body: "Alexandria",
    googleUrl: "https://fonts.googleapis.com/css2?family=Alexandria:wght@400;600;700;800&display=swap",
  },
  categoryStyle: "pills",
  menuCardStyle: "stitch-navy",
  headerStyle: "dark-navy",
  bottomNavItems: 5,
  cartBarStyle: "gold-navy",
  hasItemDetailSheet: true,
  checkoutStyle: "stepper",
  loginFlow: "google-first",
  posterStyle: "default",
  menuLayout: "card-grid",
};

export const MAZAJ_ALMOSAFER_THEME: ThemeConfig = {
  slug: "mazaj-almosafer",
  cssVars: {
    "--brand": "#0F2D26",
    "--bg": "#F4E8D4",
    "--ink": "#2A1810",
    "--accent-gold": "#C9A961",
    "--header-bg": "#0F2D26",
    "--header-text": "#F4E8D4",
    "--price-color": "#C9A961",
    "--card-bg": "#FBF5E8",
    "--card-border": "#D8C9A8",
    "--divider": "#D8C9A8",
    "--text-secondary": "#6B5847",
    "--calorie-bg": "#FBF5E8",
    "--calorie-text": "#A0813F",
    "--cta-bg": "#0F2D26",
    "--cta-text": "#C9A961",
    // Heritage-list tokens (these literals were previously hardcoded in the component).
    "--card-fallback-to": "#1A4A3F",
    "--dot-color": "201,169,97",
  },
  fonts: {
    display: "Reem Kufi",
    body: "Tajawal",
    googleUrl:
      "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;0,700;1,400&family=Dancing+Script:wght@400;500;600;700&family=Reem+Kufi:wght@400;500;600;700&family=Tajawal:wght@300;400;500;700&display=swap",
  },
  categoryStyle: "pills",
  menuCardStyle: "default",
  headerStyle: "dark-navy",
  bottomNavItems: 3,
  cartBarStyle: "brand-default",
  hasItemDetailSheet: false,
  checkoutStyle: "drawer",
  loginFlow: "default",
  posterStyle: "heritage-emerald",
  menuLayout: "heritage-list",
};

export const COFFEE_SECRET_THEME: ThemeConfig = {
  slug: "coffee-secret",
  cssVars: {
    "--brand": "#0C3B3C",
    "--bg": "#F5ECDD",
    "--ink": "#23201A",
    "--accent-gold": "#C9A24B",
    "--header-bg": "#0C3B3C",
    "--header-text": "#F5ECDD",
    "--price-color": "#0C3B3C",
    "--card-bg": "#FBF6EC",
    "--card-border": "#E2D6BE",
    "--divider": "#E2D6BE",
    "--text-secondary": "#5E5848",
    "--calorie-bg": "#FBF6EC",
    "--calorie-text": "#9A7B33",
    "--cta-bg": "#0C3B3C",
    "--cta-text": "#C9A24B",
    // Heritage-list tokens (teal-tuned).
    "--card-fallback-to": "#0A2F30",
    "--dot-color": "201,162,75",
  },
  fonts: {
    // Same stack as Mazaj minus Dancing Script (unused by the heritage layout) — no extra families loaded.
    display: "Reem Kufi",
    body: "Tajawal",
    googleUrl:
      "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;0,700;1,400&family=Reem+Kufi:wght@400;500;600;700&family=Tajawal:wght@300;400;500;700&display=swap",
  },
  categoryStyle: "pills",
  menuCardStyle: "default",
  headerStyle: "dark-navy",
  bottomNavItems: 3,
  cartBarStyle: "brand-default",
  hasItemDetailSheet: false,
  checkoutStyle: "drawer",
  loginFlow: "default",
  posterStyle: "default",
  menuLayout: "heritage-list",
  heroBrandMark: "coffee-cup",
  heroTaglineEn: "Where every cup tells a secret",
  heroStats: [
    { value: "+18", label_ar: "شيشة" },
    { value: "__count__", label_ar: "قسم" },
    { value: "__items__", label_ar: "صنف" },
  ],
  bilingual: true,
};

// Mazaj Almosafer — Al-Rawdah branch (2nd branch, separate page). Identical design to
// branch 1 (MAZAJ_ALMOSAFER_THEME), but bilingual: English shown under Arabic on items +
// section headers, and the English brand name surfaced via the hero tagline slot.
export const MAZAJ_ALMOSAFER_RAWDAH_THEME: ThemeConfig = {
  ...MAZAJ_ALMOSAFER_THEME,
  slug: "mazaj-almosafer-rawdah",
  heroTaglineEn: "Mazaj Almosafer · Al-Rawdah",
  bilingual: true,
};

// Wadi Almusafir — مقهى ولاونج (shisha lounge, Riyadh). A bespoke dark + ornate-gold
// design faithful to the client's own poster: near-black canvas, warm metallic gold,
// Arabesque-bordered cards, hexagonal price badges. Display-only + bilingual.
// Rendered by the dedicated wadi-lounge-menu.tsx layout (menuLayout flag). NOT related
// to Mazaj Almosafer despite the similar Arabic name.
export const WADI_LOUNGE_THEME: ThemeConfig = {
  slug: "wadi-almusafir",
  cssVars: {
    "--brand": "#D9B65C",
    "--bg": "#0B0805",
    "--ink": "#F3E9D6",
    "--accent-gold": "#D9B65C",
    "--header-bg": "#0B0805",
    "--header-text": "#F3E9D6",
    "--price-color": "#D9B65C",
    "--card-bg": "#15110A",
    "--card-border": "rgba(217,182,92,0.45)",
    "--divider": "rgba(217,182,92,0.30)",
    "--text-secondary": "#C9BCA3",
    "--calorie-bg": "rgba(217,182,92,0.10)",
    "--calorie-text": "#E2C674",
    "--cta-bg": "#D9B65C",
    "--cta-text": "#0B0805",
    // ornate-card tokens
    "--card-fallback-to": "#1C1408",
    "--dot-color": "217,182,92",
    "--gold-soft": "#E2C674",
    "--gold-deep": "#B8923C",
  },
  fonts: {
    display: "Reem Kufi",
    body: "Tajawal",
    googleUrl:
      "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500&family=Reem+Kufi:wght@400;500;600;700&family=Tajawal:wght@300;400;500;700&display=swap",
  },
  categoryStyle: "pills",
  menuCardStyle: "default",
  headerStyle: "dark-navy",
  bottomNavItems: 3,
  cartBarStyle: "brand-default",
  hasItemDetailSheet: false,
  checkoutStyle: "drawer",
  loginFlow: "default",
  posterStyle: "default",
  menuLayout: "wadi-lounge",
  heroBrandMark: "coffee-cup",
  heroTaglineEn: "Wadi Almusafir · Café & Lounge",
  bilingual: true,
};

// Lemonada Gardens — Lebanese kitchen & garden (Al-Sulimaniyah, Riyadh). From the client's
// own poster: deep olive green on warm white, sage leaves, classical serif wordmark.
// Heritage-list layout (display-only, bilingual) with an olive-branch hero mark.
// Accent sage #8E9C63: ~4:1 on the olive header, decorative-only on cream.
export const LEMONADA_THEME: ThemeConfig = {
  slug: "lemonada",
  cssVars: {
    "--brand": "#2F3C1C",
    "--bg": "#FAF8F2",
    "--ink": "#26301A",
    "--accent-gold": "#8E9C63",
    "--header-bg": "#2F3C1C",
    "--header-text": "#F6F3EA",
    "--price-color": "#2F3C1C",
    "--card-bg": "#FFFFFF",
    "--card-border": "#E2E5D6",
    "--divider": "#DCE0CC",
    "--text-secondary": "#5E6650",
    "--calorie-bg": "#FAF8F2",
    "--calorie-text": "#5F6E3A",
    "--cta-bg": "#2F3C1C",
    "--cta-text": "#F6F3EA",
    "--card-fallback-to": "#222C14",
    "--dot-color": "142,156,99",
  },
  fonts: {
    display: "Amiri",
    body: "Tajawal",
    googleUrl:
      "https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500&family=Tajawal:wght@300;400;500;700&display=swap",
  },
  categoryStyle: "pills",
  menuCardStyle: "default",
  headerStyle: "dark-navy",
  bottomNavItems: 3,
  cartBarStyle: "brand-default",
  hasItemDetailSheet: false,
  checkoutStyle: "drawer",
  loginFlow: "default",
  posterStyle: "default",
  menuLayout: "garden-editorial", // qr-menu port (Bona Beta / Mr Punjab look) — garden-editorial-menu.tsx
  heroBrandMark: "olive-branch",
  heroTaglineEn: "Menu", // one menu for Lemonada + Nai Lounge → no brand on the customer page
  publicName: "المنيو",
  heroStats: [
    { value: "__count__", label_ar: "قسم" },
    { value: "__items__", label_ar: "صنف" },
  ],
  bilingual: true,
};

// Inhale — shisha lounge + specialty café, Olaya St, Riyadh. Night-green room (the wordmark's green hue)
// with a bulb-amber accent; the layout's own tokens come from the "inhale" skin in qm-extras.tsx.
// Clips are the lounge's own TikTok videos. A clip names a dish only when it is exactly that dish.
// /menu/inhale/* is cached as immutable for a year: a changed clip needs a NEW file name (hence "-2").
export const INHALE_THEME: ThemeConfig = {
  slug: "inhale",
  cssVars: {
    "--brand": "#D3B465",
    "--bg": "#040D07",
    "--ink": "#F3EFE2",
    "--accent-gold": "#D3B465",
    "--header-bg": "#040D07",
    "--header-text": "#F3EFE2",
    "--price-color": "#E3C98A",
    "--card-bg": "#0C1811",
    "--card-border": "#1D2B22",
    "--divider": "#1D2B22",
    "--text-secondary": "#B9B6A6",
    "--calorie-bg": "#0C1811",
    "--calorie-text": "#D3B465",
    "--cta-bg": "#D3B465",
    "--cta-text": "#0B1A10",
  },
  fonts: {
    display: "Readex Pro",
    body: "Readex Pro",
    googleUrl: "https://fonts.googleapis.com/css2?family=Jost:wght@400;500&family=Readex+Pro:wght@400;500;700&display=swap",
  },
  categoryStyle: "pills",
  menuCardStyle: "default",
  headerStyle: "dark-navy",
  bottomNavItems: 3,
  cartBarStyle: "brand-default",
  hasItemDetailSheet: false,
  checkoutStyle: "drawer",
  loginFlow: "default",
  posterStyle: "default",
  menuLayout: "garden-editorial",
  heroTaglineEn: "Inhale",
  bilingual: true,
  qm: {
    skin: "inhale",
    assets: "/menu/inhale",
    heroTagline: "Where Coffee Meets Calm",
    reel: [
      { clip: "reel-rose-matcha-2", item: "rose-matcha" },
      { clip: "reel-oven-2", section: "manakeesh", ar: "من الفرن", en: "From the oven" },
      { clip: "reel-mojito", section: "mojito", ar: "موهيتو", en: "Mojito" },
      { clip: "reel-crepe", section: "crepes", ar: "كريب", en: "Crepe" },
      { clip: "reel-v60-2", section: "iced-coffee", ar: "V60", en: "V60" },
      { clip: "reel-sunset-fizz-2", item: "sunset-fiz" },
    ],
  },
};

const THEMES: Record<string, ThemeConfig> = {
  "rzrz-bukhari": RZRZ_THEME,
  "mazaj-almosafer": MAZAJ_ALMOSAFER_THEME,
  "mazaj-almosafer-rawdah": MAZAJ_ALMOSAFER_RAWDAH_THEME,
  "coffee-secret": COFFEE_SECRET_THEME,
  "wadi-almusafir": WADI_LOUNGE_THEME,
  lemonada: LEMONADA_THEME,
  inhale: INHALE_THEME,
  "inhale-demo": INHALE_THEME, // TEST copy of Inhale for the video_studio demo recording, not a client
};

export function getTheme(slug: string): ThemeConfig {
  return THEMES[slug] ?? DEFAULT_THEME;
}

export function publicRestaurant<R extends { name: string; tagline_ar: string | null }>(slug: string, r: R): R {
  const name = getTheme(slug).publicName;
  return name ? { ...r, name, tagline_ar: null } : r;
}

export function isDefault(theme: ThemeConfig): boolean {
  return theme.slug === "default";
}

export function buildCssVars(
  slug: string,
  db: { primary_color: string; background_color: string },
): CSSProperties {
  const theme = getTheme(slug);
  const base = isDefault(theme)
    ? {
        "--brand": db.primary_color || "#ac0015",
        "--bg": db.background_color || "#fff8f6",
        "--ink": "#29170f",
        "--accent-gold": "#fdc415",
        "--header-bg": db.primary_color || "#ac0015",
        "--header-text": "#ffffff",
        "--price-color": db.primary_color || "#ac0015",
        "--card-bg": "#ffffff",
        "--card-border": "rgba(0,0,0,0.05)",
        "--divider": "#e5e7eb",
        "--text-secondary": "#71717a",
        "--calorie-bg": "#fffbeb",
        "--calorie-text": "#92400e",
        "--cta-bg": db.primary_color || "#ac0015",
        "--cta-text": "#ffffff",
      }
    : theme.cssVars;

  return {
    ...base,
    "--font-display": `${theme.fonts.display}, system-ui, sans-serif`,
    "--font-body": `${theme.fonts.body}, system-ui, sans-serif`,
  } as CSSProperties;
}
