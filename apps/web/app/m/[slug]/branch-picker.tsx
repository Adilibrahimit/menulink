"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getOpenState } from "@/lib/hours";
import { branchHref, branchKey, rememberedRedirectSlug } from "./branch-utils";
import type { PublicBranch, PublicRestaurant } from "./types";

type ServiceKey = "supports_delivery" | "supports_pickup" | "supports_dine_in" | "supports_car";

const SERVICES: { key: ServiceKey; label: string }[] = [
  { key: "supports_delivery", label: "🚗 توصيل" },
  { key: "supports_pickup", label: "🏪 استلام" },
  { key: "supports_dine_in", label: "🪑 محلي" },
  { key: "supports_car", label: "🚙 سيارة" },
];

/**
 * Choose-branch screen (spec §3.2) for tenants with 2+ active branches. A
 * device that already chose goes straight back to that branch behind the
 * spinner — unless the URL names a `?b=` itself, then the cards show; a
 * remembered slug that is no longer active is forgotten, so the redirect can
 * never loop.
 */
export default function BranchPicker({
  restaurant,
  branches,
}: {
  restaurant: PublicRestaurant;
  branches: PublicBranch[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(true);

  useEffect(() => {
    const key = branchKey(restaurant.id);
    let slug: string | null = null;
    try {
      slug = localStorage.getItem(key);
    } catch {}
    const target = rememberedRedirectSlug(branches, slug, window.location.search);
    if (target) {
      router.replace(branchHref(window.location.pathname, window.location.search, target));
      return;
    }
    // Forget a remembered slug that is no longer an active branch; a valid one
    // stays (the URL's explicit ?b= just overrode it this time).
    try {
      if (slug && !branches.some((b) => b.slug === slug)) localStorage.removeItem(key);
    } catch {}
    setBusy(false);
  }, [restaurant.id, branches, router]);

  function choose(slug: string) {
    try {
      localStorage.setItem(branchKey(restaurant.id), slug);
    } catch {}
    setBusy(true);
    router.replace(branchHref(window.location.pathname, window.location.search, slug));
  }

  if (busy) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center" style={{ background: "var(--bg)" }}>
        <div className="w-8 h-8 border-3 border-neutral-200 border-t-neutral-500 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div
      className="min-h-[100dvh] flex flex-col items-center justify-center px-6 py-10"
      dir="rtl"
      style={{ background: "var(--bg)" }}
    >
      {restaurant.logo_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={restaurant.logo_url}
          alt={restaurant.name}
          className="w-20 h-20 rounded-2xl object-cover border-2 border-white shadow-lg mb-5"
        />
      )}

      <h1
        className="text-xl font-extrabold text-[var(--ink)] mb-1"
        style={{ fontFamily: "var(--font-display)" }}
      >
        اختر الفرع
      </h1>
      <p className="text-sm text-[var(--text-secondary)] mb-6">{restaurant.name}</p>

      <div className="w-full max-w-sm space-y-3">
        {branches.map((b) => {
          // Same rule as the menu's closed popup: a branch without hours of its
          // own inherits the restaurant's.
          const { open } = b.hours_json
            ? getOpenState(b.hours_json, b.timezone ?? restaurant.timezone)
            : getOpenState(restaurant.hours_json, restaurant.timezone);
          return (
            <button
              key={b.id}
              onClick={() => choose(b.slug)}
              className="w-full rounded-2xl border-2 border-[var(--card-border,#e5e7eb)] bg-[var(--card-bg,#fff)] px-4 py-4 text-right hover:border-[var(--brand)] active:translate-y-px transition-colors"
            >
              <div className="flex items-center gap-2">
                <span
                  className="flex-1 min-w-0 truncate font-extrabold text-[var(--ink)] text-base"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {b.name_ar}
                </span>
                <span
                  className={
                    "shrink-0 text-[10px] font-bold rounded-full px-2 py-0.5 " +
                    (open ? "bg-green-50 text-green-700" : "bg-neutral-100 text-neutral-500")
                  }
                >
                  {open ? "مفتوح الآن" : "مغلق الآن"}
                </span>
              </div>
              {b.address_ar && (
                <p className="text-xs text-[var(--text-secondary,#71717a)] mt-1 truncate">📍 {b.address_ar}</p>
              )}
              <div className="flex flex-wrap gap-1.5 mt-2">
                {SERVICES.filter((s) => b[s.key]).map((s) => (
                  <span key={s.key} className="text-[10px] font-bold rounded-full px-2 py-0.5 bg-neutral-100 text-neutral-600">
                    {s.label}
                  </span>
                ))}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
