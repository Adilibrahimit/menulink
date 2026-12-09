/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Tenant media in public/menu/<slug>/ (hero film, clips, posters, logo). Vercel serves public files with
  // max-age=0, so every visit re-validated — and usually re-downloaded — 8 MB of video. Cache it for a year
  // instead. The files are immutable by rule: to change one, give it a NEW file name (never overwrite).
  async headers() {
    return [
      { source: "/menu/inhale/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    ];
  },
};

module.exports = nextConfig;
