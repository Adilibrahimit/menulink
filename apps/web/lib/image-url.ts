// Serve menu photos at the size they're actually displayed.
//
// Why: stored originals average ~150 KB and the worst are 2.4 MB PNGs, but a
// menu card renders at ~170 CSS px on a phone. Downloading + decoding 60-260
// full-size images is what made scrolling heavy. Supabase Storage's render
// endpoint resizes on the fly AND content-negotiates WebP, which measured 12 KB
// vs 27 KB for the same card image (-56%), and far more on the oversized PNGs.
//
// Transformation is enabled on this project (verified 2026-07-25: the render
// endpoint returns 200 + image/webp when the browser sends an Accept for it).
//
// NOTE: the render endpoint still answers `Cache-Control: no-cache`, so the
// service worker (public/sw.js) is what actually stops the scroll-back flicker.
// Both halves are needed — this one cuts bytes, the SW keeps them.

/** Widths keyed by where the image appears. Values are CSS px * ~2 for DPR. */
export const IMG = {
  cartThumb: 160,
  listRow: 240,
  card: 400,
  detail: 800,
  hero: 1200,
} as const;

const OBJECT_PATH = "/storage/v1/object/public/";
const RENDER_PATH = "/storage/v1/render/image/public/";

/**
 * Rewrite a Supabase Storage public URL to the transforming endpoint at `width`.
 *
 * Anything that isn't a Supabase Storage object URL is returned untouched —
 * local `/menu/koko/*.jpeg` paths, data URIs, and third-party URLs all pass
 * through, so this is safe to wrap around any image_url.
 *
 * Existing `?v=N` cache-busters (see learnings LRN-2026-06-05) are preserved.
 */
export function sizedImage(url: string | null | undefined, width: number): string | null {
  if (!url) return null;
  if (!url.includes(OBJECT_PATH)) return url;

  const [base, query] = url.split("?", 2);
  const params = new URLSearchParams(query || "");
  params.set("width", String(width));
  params.set("quality", "70");
  // `resize=contain` + width only == proportional scale. Without it the render
  // endpoint defaults to `cover` and KEEPS the original height (800x800 at
  // width=400 came back 400x800 — sides cropped, card looked zoomed in;
  // measured 2026-11-14). No `height`: the call sites all use CSS
  // object-cover, so the browser does the cropping.
  params.set("resize", "contain");

  return base.replace(OBJECT_PATH, RENDER_PATH) + "?" + params.toString();
}

/**
 * `onError` for any <img> whose src came from sizedImage.
 *
 * Image transformation is a paid Supabase feature and a separate service from
 * plain object serving. Without this, a plan change or a transform outage would
 * show a broken image on every card of every tenant at once, even though the
 * original file is fine — so fall back to the untransformed object URL, which is
 * always there. Costs more bytes; beats an empty menu.
 *
 * Self-disarming: the fallback URL no longer contains the render path, so if it
 * fails too the handler stops rather than looping.
 */
export function fallbackToOriginal(e: { currentTarget: HTMLImageElement }): void {
  const img = e.currentTarget;
  if (!img.src.includes(RENDER_PATH)) return;
  img.src = img.src.replace(RENDER_PATH, OBJECT_PATH).split("?")[0];
}
