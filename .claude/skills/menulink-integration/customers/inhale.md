# Customer · Inhale (إنهيل)

> **Slug:** `inhale`
> **Status:** live (display-only / menu-QR), published 2026-12-10 — link not yet handed to the client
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
- **Owner login:** not created yet (the user creates it; needed for the client to edit descriptions in `/admin/menu` → «📝 الوصف»)

## 🎨 Design

- `garden-editorial` layout + `INHALE_THEME` (`lib/themes.ts`, keyed by slug) with `theme.qm` extras from `app/m/[slug]/qm-extras.tsx`:
  "inhale" skin (night green + bulb amber, Readex Pro + Jost), video hero, six-clip reel, folded "more" nutrition list, square photo frame.
- Media in the repo: `apps/web/public/menu/inhale/` (hero.mp4, hero-poster.jpg, logo-word.png, logo-mark.png, reel/*). About 8 MB per full visit, served by Vercel.
- Reel rule (owner feedback): a slide stays until its clip ends; clips show the whole preparation at close to real speed.

## 🍽️ Menu data

- 22 sections, 196 items, prices and order exactly as on the old menu. Small / Large are separate items, as in the source.
- Photos 170/196 (`menu-images/<rid>/menu/<slug>.webp`, 800×800). Shisha (25) and Pesto Pasta show the brand mark.
- Calories as printed: 25 as a number (`calories_kcal`), 74 as a range (`nutrition_json.kcal`), 97 none. Not estimated.
- Descriptions: 38 from the source, **158 ours (approximate — the chef must confirm)**. List in the local `docs/clients/inhale-2026-12-09/menu/CLAIMS.md`.
- No allergens tagged.

## 🧰 Local files (never commit — public repo)

`D:\menulink\docs\clients\inhale-2026-12-09\` — source/, menu/ (static review build + `make_menu_json.py`, `descriptions.json`), reel/, hero/, tenant/ (`build_tenant.py`, `upload_photos.py`), `REPORT-AND-PLAN.md`.

## ⏭️ Open

- Yearly price → insert the `subscriptions` row. Log the payment in ops.
- Owner login. Hand over the link. QR table card (custom domain first if printing in quantity).
- Chef to confirm the 158 descriptions; client to send original video files (current clips are 576 px TikTok sources) and a vector logo.
- Merge PR #35 — until then a deploy from `main` drops the Inhale design.
