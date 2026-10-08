"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function BottomNav({ slug, navItems = 3, notifCenterEnabled = false, variant = "light", branchSlug = null }: { slug: string; navItems?: 3 | 5; notifCenterEnabled?: boolean; variant?: "light" | "premium"; branchSlug?: string | null }) {
  const pathname = usePathname();
  // Branch mode: Home stays on the branch being viewed (spec §3.10).
  const home = branchSlug ? `/m/${slug}?b=${encodeURIComponent(branchSlug)}` : `/m/${slug}`;
  const isPremium = variant === "premium";
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!notifCenterEnabled) return;
    const key = `menulink:notif-seen:${slug}`;
    const lastSeen = localStorage.getItem(key);
    fetch(`/m/${slug}/notifications/count${lastSeen ? `?since=${encodeURIComponent(lastSeen)}` : ""}`)
      .then((r) => r.json())
      .then((d) => { if (typeof d.count === "number") setUnread(d.count); })
      .catch(() => {});
  }, [slug, pathname, notifCenterEnabled]);

  const notifTab = { href: `/m/${slug}/notifications`, label: "الإشعارات", icon: "🔔", badge: unread, match: (p: string) => p.startsWith(`/m/${slug}/notifications`) };

  const baseTabs = [
    { href: home, label: "الرئيسية", icon: "🍽️", badge: 0, match: (p: string) => p === `/m/${slug}` },
    ...(notifCenterEnabled ? [notifTab] : []),
    { href: `/m/${slug}/orders`, label: "طلباتي", icon: "🛒", badge: 0, match: (p: string) => p.startsWith(`/m/${slug}/orders`) },
    { href: `/m/${slug}/account`, label: "الحساب", icon: "👤", badge: 0, match: (p: string) => p.startsWith(`/m/${slug}/account`) },
  ];

  const extendedTabs = [
    { href: home, label: "الرئيسية", icon: "🍽️", badge: 0, match: (p: string) => p === `/m/${slug}` },
    ...(notifCenterEnabled ? [notifTab] : []),
    { href: `/m/${slug}/orders`, label: "طلباتي", icon: "🛒", badge: 0, match: (p: string) => p.startsWith(`/m/${slug}/orders`) },
    { href: `/m/${slug}/rewards`, label: "المكافآت", icon: "🏆", badge: 0, match: (p: string) => p.startsWith(`/m/${slug}/rewards`) },
    { href: `/m/${slug}/account`, label: "الحساب", icon: "👤", badge: 0, match: (p: string) => p.startsWith(`/m/${slug}/account`) },
  ];

  const tabs = navItems === 5 ? extendedTabs : baseTabs;

  return (
    <nav
      className={
        "fixed bottom-0 inset-x-0 z-30 " +
        (isPremium ? "" : "bg-white border-t border-neutral-200 shadow-[0_-2px_8px_rgba(0,0,0,0.06)]")
      }
      style={
        isPremium
          ? {
              background: "rgba(20,19,15,0.92)",
              backdropFilter: "blur(12px)",
              WebkitBackdropFilter: "blur(12px)",
              borderTop: "1px solid var(--card-border)",
            }
          : undefined
      }
      dir="rtl"
    >
      <div className="flex items-center justify-around h-14 max-w-lg mx-auto">
        {tabs.map((tab) => {
          const active = tab.match(pathname);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={
                "relative flex flex-col items-center gap-0.5 min-w-[64px] py-1 " +
                (isPremium ? "" : active ? "text-[var(--brand)]" : "text-neutral-400")
              }
              style={isPremium ? { color: active ? "var(--accent-gold)" : "var(--text-secondary)" } : undefined}
            >
              <span className="text-lg relative">
                {tab.icon}
                {tab.badge > 0 && (
                  <span className="absolute -top-1 -right-2 w-4 h-4 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center">
                    {tab.badge > 9 ? "9+" : tab.badge}
                  </span>
                )}
              </span>
              <span
                className={`text-[10px] font-bold ${active ? "" : "font-medium"}`}
                style={{ fontFamily: "var(--font-display)" }}
              >
                {tab.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
