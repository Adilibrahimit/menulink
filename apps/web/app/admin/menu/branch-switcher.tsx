"use client";

import { useRouter } from "next/navigation";

// Same control as the orders-page branch filter; navigates to ?branch=<id> ("" = base view).
export default function BranchSwitcher({
  branches,
  current,
  allowBase,
}: {
  branches: { id: string; name_ar: string }[];
  current: string | null;
  allowBase: boolean;
}) {
  const router = useRouter();
  return (
    <select
      value={current ?? ""}
      onChange={(e) => router.push(e.target.value ? `/admin/menu?branch=${e.target.value}` : "/admin/menu")}
      className="h-8 px-2 rounded-lg border border-neutral-200 text-xs outline-none focus:border-brand-primary"
    >
      {allowBase && <option value="">القائمة الأساسية (كل الفروع)</option>}
      {branches.map((b) => (
        <option key={b.id} value={b.id}>{b.name_ar}</option>
      ))}
    </select>
  );
}
