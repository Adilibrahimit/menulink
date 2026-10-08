"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { branchHref, branchKey } from "./branch-utils";
import type { PublicBranch } from "./types";

/**
 * Header strip «فرع … ▾» for branch-mode tenants (spec §3.8). Mounting it also
 * records this branch as the device's "last branch visited"
 * (menulink:branch:<rid>) — that is what brings the bare /m/<slug> back-links
 * here — so it is mounted at a table QR too, where it renders nothing.
 */
export default function BranchSwitcher({
  restaurantId,
  branches,
  current,
  tableLocked,
}: {
  restaurantId: string;
  branches: PublicBranch[];
  current: PublicBranch;
  tableLocked: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // Show the chosen branch while its menu loads (a controlled select would snap back).
  const [chosen, setChosen] = useState(current.slug);

  useEffect(() => {
    try {
      localStorage.setItem(branchKey(restaurantId), current.slug);
    } catch {}
  }, [restaurantId, current.slug]);

  if (tableLocked) return null;

  return (
    <div className="px-4 py-2 border-b border-neutral-200/60 bg-[var(--bg)] flex items-center gap-2">
      <select
        value={chosen}
        disabled={pending}
        aria-label="اختر الفرع"
        onChange={(e) => {
          const slug = e.target.value;
          setChosen(slug);
          startTransition(() => {
            router.replace(branchHref(window.location.pathname, window.location.search, slug));
          });
        }}
        className="h-9 max-w-full px-3 rounded-full text-xs font-bold border border-[var(--card-border,#e5e7eb)] bg-[var(--card-bg,#fff)] text-[var(--ink)] disabled:opacity-60"
        style={{ fontFamily: "var(--font-display)" }}
      >
        {branches.map((b) => (
          <option key={b.id} value={b.slug}>
            {b.name_ar}
          </option>
        ))}
      </select>
      {pending && <span className="text-xs text-[var(--text-secondary,#71717a)]">جاري التحميل…</span>}
    </div>
  );
}
