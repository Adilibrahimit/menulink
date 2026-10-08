"use client";

import { useEffect, useState } from "react";
import { branchKey } from "../branch-utils";

type BranchPhone = { slug: string; whatsapp: string | null; is_default: boolean };

/**
 * WhatsApp chat card / complaint link for /m/[slug]/contact. Multi-branch
 * tenants get the number of the branch this device viewed last
 * (menulink:branch:<rid>, spec §3.5), else the default branch's — never the
 * tenant-level number once a branch is known. Single-branch tenants pass no
 * branches and keep restaurants.whatsapp_phone.
 */
export default function BranchWhatsApp({
  restaurantId,
  restaurantPhone,
  branches,
  kind,
}: {
  restaurantId: string;
  restaurantPhone: string;
  branches: BranchPhone[];
  kind: "chat" | "complaint";
}) {
  const fallback =
    branches.length > 0
      ? (branches.find((b) => b.is_default) ?? branches[0]).whatsapp ?? ""
      : restaurantPhone;
  const [phone, setPhone] = useState(fallback);

  useEffect(() => {
    if (branches.length === 0) return;
    try {
      const slug = localStorage.getItem(branchKey(restaurantId));
      const b = branches.find((x) => x.slug === slug);
      if (b) setPhone(b.whatsapp ?? "");
    } catch {}
  }, [restaurantId, branches]);

  const waPhone = phone.replace(/\D/g, "");
  if (!waPhone) return null;

  if (kind === "chat") {
    return <ContactCard href={`https://wa.me/${waPhone}`} icon="💬" title="واتساب" subtitle={`+${waPhone}`} />;
  }

  const complaintLink = `https://wa.me/${waPhone}?text=${encodeURIComponent("مرحبا، أرغب بتقديم شكوى بخصوص:")}`;
  return (
    <div className="pt-4 border-t border-neutral-200">
      <a
        href={complaintLink}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center gap-3 bg-white border-2 border-amber-200 rounded-2xl px-4 py-3 hover:border-amber-300 active:translate-y-px"
      >
        <span className="text-2xl shrink-0">📝</span>
        <div className="flex-1 min-w-0">
          <div className="font-bold text-sm text-neutral-900" style={{ fontFamily: "Tajawal, system-ui, sans-serif" }}>
            تقديم شكوى
          </div>
          <div className="text-[11px] text-neutral-500">سيتم التواصل معك عبر واتساب</div>
        </div>
        <span className="text-neutral-400 shrink-0">←</span>
      </a>
    </div>
  );
}

export function ContactCard({
  href,
  icon,
  title,
  subtitle,
}: {
  href: string;
  icon: string;
  title: string;
  subtitle: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-3 bg-white border border-neutral-200 rounded-2xl px-4 py-3 hover:border-neutral-300 active:translate-y-px"
    >
      <span className="text-2xl shrink-0">{icon}</span>
      <div className="flex-1 min-w-0">
        <div className="font-bold text-sm text-neutral-900" style={{ fontFamily: "Tajawal, system-ui, sans-serif" }}>
          {title}
        </div>
        <div className="text-[11px] text-neutral-500" dir="ltr">{subtitle}</div>
      </div>
      <span className="text-neutral-400 shrink-0">←</span>
    </a>
  );
}
