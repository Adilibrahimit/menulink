// Run SQL files against the Supabase project in ONE transaction that rolls back.
//
//   SUPABASE_PAT=<token> node apps/web/scripts/sql-test.mjs <file.sql>... [--apply]
//
// Sends `begin; set local lock_timeout = '5s'; <files...>; rollback;` as a single
// Management API request, prints the last result set that has rows, and exits 1
// on any SQL error (a failed `assert` comes back as HTTP 400).
// --apply swaps rollback for commit: that WRITES TO PRODUCTION. Only with the
// user's explicit OK (Task A7 of the per-branch menu plan).
// Project ref = the subdomain of NEXT_PUBLIC_SUPABASE_URL in apps/web/.env.local.
import { readFileSync } from "node:fs";
import { join } from "node:path";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const files = args.filter((a) => a !== "--apply");
const pat = process.env.SUPABASE_PAT;
if (!pat || files.length === 0) {
  console.error("usage: SUPABASE_PAT=<token> node apps/web/scripts/sql-test.mjs <file.sql>... [--apply]");
  process.exit(1);
}

const env = readFileSync(join(import.meta.dirname, "..", ".env.local"), "utf8");
const url = env.match(/^NEXT_PUBLIC_SUPABASE_URL=["']?([^"'\s]+)/m)?.[1];
if (!url) {
  console.error("NEXT_PUBLIC_SUPABASE_URL not found in apps/web/.env.local");
  process.exit(1);
}
const ref = new URL(url).hostname.split(".")[0];

const body = files.map((f) => `-- >>> ${f}\n${readFileSync(f, "utf8")}`).join("\n;\n");
const query = `begin;\nset local lock_timeout = '5s';\n${body}\n;\n${apply ? "commit" : "rollback"};\n`;
if (apply) console.error(`--apply: COMMITTING ${files.join(", ")} to project ${ref}`);

const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
  method: "POST",
  headers: {
    Authorization: `Bearer ${pat}`,
    "Content-Type": "application/json",
    "User-Agent": "menulink-cli/1.0",
  },
  body: JSON.stringify({ query }),
});
const text = await res.text();
// exitCode, not process.exit(): on Windows + Node 24 exiting while the fetch socket
// is still closing aborts in libuv (exit 127 instead of 1).
if (res.ok) {
  console.log(text);
} else {
  console.error(`FAIL (HTTP ${res.status}) ${text}`);
  process.exitCode = 1;
}
