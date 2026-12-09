# Customer · Inhale (إنهيل)

> **Slug:** `inhale`
> **Status:** live (display-only / menu-QR), published 2026-12-10 — link sent to Samer for the client's review; owner login working
> **Onboarded:** 2026-12-09 → 2026-12-10, via Samer
> **Plan:** premium, yearly — **price not agreed yet** (no `subscriptions` row; add it when the owner names the price)

---

## 📋 Business Profile

- **Type:** shisha lounge + specialty café, Olaya St, Riyadh
- **Came from:** Higher Minds QR menu (`menu.h-mindsqr.com/restaurant/inhalelounge`) — see `LRN-2026-12-09-hminds-public-extract`
- **Languages:** Arabic + English, one at a time (switch in the top bar)
- **WhatsApp / address:** none on purpose — the client asked for the menu only (`whatsapp_phone = ''`, `address_ar` null)
- **TikTok:** @inhale.cafe (source of the hero film and the six clips)

## 🔗 Live

- **Menu:** https://menulink-admin-five.vercel.app/m/inhale
- **Restaurant id:** `c536e14e-f73e-423c-b52f-b2404f4c4194` (Supabase `dhmjrrsynfvomlzhggvu`)
- **Owner login:** `inhale@menulink.app` — created by the MenuLink owner in the Supabase dashboard (his password) and linked to Inhale on 2026-12-10 (`restaurant_owners`, role owner). He signed in and edited a description from `/admin/menu`: it showed on the live menu. The client sees only: اللوحة · القائمة · رمز QR · المعلومات.

## 🎨 Design

- `garden-editorial` layout + `INHALE_THEME` (`lib/themes.ts`, keyed by slug) with `theme.qm` extras from `app/m/[slug]/qm-extras.tsx`:
  "inhale" skin (night green + bulb amber, Readex Pro + Jost), video hero, six-clip reel, folded "more" nutrition list, square photo frame.
- Media in the repo: `apps/web/public/menu/inhale/` (hero.mp4, hero-poster.jpg, logo-word.png, logo-mark.png, reel/*). Cached as **immutable for a year** (`next.config.js`): a changed file needs a NEW name — the four cut clips are already `reel-*-2.mp4`.
- Owner rules for the reel (his phone reviews): a slide stays until its clip ends; clips show the whole preparation at the source's own speed (no speed-up); **no pause/play buttons** on the reel or the hero — the film always runs (reduced motion still gets posters only).
- Open question sent to Samer: is colour/template switching a separate paid feature for this client, or does the design stay fixed?

## 🍽️ Menu data

- 22 sections, 196 items, prices and order exactly as on the old menu. Small / Large are separate items, as in the source.
- Photos 170/196 (`menu-images/<rid>/menu/<slug>.webp`, 800×800). Shisha (25) and Pesto Pasta show the brand mark.
- Calories: 99 as printed by the old menu (25 numbers in `calories_kcal`, 74 ranges in `nutrition_json.kcal`) + **72 estimated by us** (owner decision 2026-12-10, by dish type; list + rollback SQL in the local `tenant/`). The client reviews them in `/admin/menu` → «🔥 سعرات». Shisha: none. Water / sparkling water are 0 and show none.
- Descriptions: 38 from the source, **158 ours (approximate — the chef must confirm)**; editable in `/admin/menu` → «📝 الوصف».
- No allergens tagged.

## 🔳 QR

- Table card design **D "fluted bar"** chosen by the owner. Print files (local): `docs/clients/inhale-2026-12-09/qr/print/` — A6 and A5 PDF with 3 mm bleed, 300-dpi PNGs, plain QR PNG + SVG. All encode `https://menulink-admin-five.vercel.app/m/inhale` (permanent once printed — decide a custom domain first).
- The logo in the files is raster (keyed from a JPG); swap in the client's vector logo before a large print run.

## 🧰 Local files (never commit — public repo)

`D:\menulink\docs\clients\inhale-2026-12-09\` — source/, menu/ (static review build, `make_menu_json.py`, `descriptions.json`), reel/ (`build_reel.py`), hero/, tenant/ (`build_tenant.py`, `upload_photos.py`, `create_owner.py`, `calories_estimated.py`), qr/ (`build_qr_samples.py`, `build_qr_print.py`), `REPORT-AND-PLAN.md`.

## ⏭️ Open

- Yearly price → insert the `subscriptions` row, then log the payment in ops.
- Client: confirm the 158 descriptions and the 72 estimated calories; send original video files (current clips are 576 px TikTok sources) and a vector logo.
- Not yet tested on a real iPhone or a slow connection (first visit downloads about 9 MB of video).
