// Fails when app/admin uses colours outside the Material 3 roles
// (DESIGN.md §2 "Tenant Admin"): raw Tailwind palette classes, bg/border
// white or black, brand-* (kept for /m and /ops), or arbitrary hex classes.
// `text-white` is allowed (text on the red fill and on the scrim).
// Run from apps/web: node scripts/check-admin-palette.mjs [dir]
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const PALETTE =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const U = "(?:bg|text|border(?:-[trblxyse])?|ring|ring-offset|from|via|to|fill|stroke|outline|divide|shadow|accent|caret|decoration|placeholder)";
const RULES = [
  new RegExp(`(?<![\\w-])${U}-(?:${PALETTE})-\\d{2,3}\\b`, "g"),
  new RegExp(`(?<![\\w-])(?!text-white\\b)${U}-(?:white|black)\\b`, "g"),
  new RegExp(`(?<![\\w-])${U}-brand-[\\w-]+`, "g"),
  new RegExp(`(?<![\\w-])${U}-\\[#[0-9a-fA-F]{3,8}\\]`, "g"),
];

const files = [];
(function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.tsx?$/.test(e.name)) files.push(p);
  }
})(process.argv[2] ?? "app/admin");

let bad = 0;
for (const f of files) {
  readFileSync(f, "utf8").split("\n").forEach((line, i) => {
    for (const re of RULES) {
      for (const m of line.matchAll(re)) {
        console.log(`${f}:${i + 1}: ${m[0]}`);
        bad++;
      }
    }
  });
}
console.log(bad ? `\n${bad} non-role colour class(es) in app/admin` : `ok: ${files.length} files, roles only`);
process.exit(bad ? 1 : 0);
