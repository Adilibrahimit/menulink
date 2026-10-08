"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";
import type { CategoryWithItems } from "./page";
import { setBranchItemActive } from "./branch-writes";

// Cashier view: one big متوفر / نفد switch per item for their branch.
// Writes branch_item_state only; nothing else is editable.
export default function CashierList({
  branchId,
  branchName,
  initial,
  branchState,
}: {
  branchId: string;
  branchName: string;
  initial: CategoryWithItems[];
  branchState: Record<string, boolean>;
}) {
  const sb = createClient();
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [state, setState] = useState(branchState);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function toggle(itemId: string) {
    const next = !(state[itemId] ?? true);
    setBusy(itemId);
    setErr(null);
    const e = await setBranchItemActive(sb, branchId, itemId, next);
    setBusy(null);
    if (e) {
      setErr(e);
      return;
    }
    setState((s) => {
      const n = { ...s };
      if (next) delete n[itemId];
      else n[itemId] = false;
      return n;
    });
    // Drop the client Router Cache so coming back via a nav link re-fetches fresh state.
    startTransition(() => router.refresh());
  }

  // Base-hidden categories/items never reach customers, so they're not listed.
  const cats = initial
    .filter((c) => c.is_active)
    .map((c) => ({ ...c, items: c.items.filter((it) => it.is_active) }))
    .filter((c) => c.items.length > 0);

  return (
    <div className="space-y-4">
      <p className="text-sm text-neutral-600">
        {branchName} — اضغط على الزر لتبديل حالة الصنف. «نفد» يخفيه عن العملاء في هذا الفرع فقط.
      </p>
      {err && <p className="rounded-md text-sm p-3 bg-red-50 text-red-700">{err}</p>}
      {cats.map((c) => (
        <section key={c.id} className="bg-white border border-neutral-200 rounded-xl p-3 space-y-1">
          <h2 className="font-semibold">
            <span className="ml-1">{c.emoji || "🍽️"}</span>
            {c.name_ar}
          </h2>
          <ul className="divide-y divide-neutral-100">
            {c.items.map((it) => {
              const on = state[it.id] ?? true;
              return (
                <li key={it.id} className="py-2 flex items-center justify-between gap-3">
                  <span className={`font-medium ${on ? "" : "text-neutral-400"}`}>{it.name_ar}</span>
                  <button
                    onClick={() => toggle(it.id)}
                    disabled={busy === it.id}
                    className={
                      "shrink-0 w-28 h-12 rounded-xl text-base font-extrabold text-white disabled:opacity-50 " +
                      (on ? "bg-green-600" : "bg-red-600")
                    }
                  >
                    {busy === it.id ? "..." : on ? "متوفر" : "نفد"}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {cats.length === 0 && <p className="text-neutral-500 text-sm">لا توجد أصناف.</p>}
    </div>
  );
}
