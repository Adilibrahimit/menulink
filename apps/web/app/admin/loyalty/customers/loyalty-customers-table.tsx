"use client";

import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase-browser";
import { MedalIcon } from "@phosphor-icons/react/dist/ssr/Medal";
import { CrownIcon } from "@phosphor-icons/react/dist/ssr/Crown";
import { DiamondIcon } from "@phosphor-icons/react/dist/ssr/Diamond";
import { LinkSimpleIcon } from "@phosphor-icons/react/dist/ssr/LinkSimple";
import { TrophyIcon } from "@phosphor-icons/react/dist/ssr/Trophy";

type TierKey = "bronze" | "silver" | "gold" | "platinum";

type Row = {
  id: string;
  name: string | null;
  phone: string;
  loyalty_points_balance: number;
  loyalty_lifetime_points: number;
  loyalty_tier: TierKey;
  orders_count: number;
  lifetime_spend: number;
  last_seen_at: string | null;
  auth_user_id: string | null;
};

const TIER_ICON: Record<TierKey, React.ReactNode> = {
  bronze:   <MedalIcon role="img" aria-label="برونزي" />,
  silver:   <MedalIcon role="img" aria-label="فضي" />,
  gold:     <CrownIcon role="img" aria-label="ذهبي" />,
  platinum: <DiamondIcon role="img" aria-label="بلاتيني" />,
};

const TIER_STYLE: Record<TierKey, string> = {
  bronze:   "bg-secondary-container text-on-secondary-container border-outline-variant",
  silver:   "bg-surface-container text-on-surface-variant border-outline-variant",
  gold:     "bg-warn-container text-on-warn-container border-warn-line",
  platinum: "bg-accent-container text-on-accent-container border-accent-line",
};

export default function LoyaltyCustomersTable({ initial }: { initial: Row[] }) {
  const [rows, setRows] = useState<Row[]>(initial);
  const [query, setQuery] = useState("");
  const [tierFilter, setTierFilter] = useState<"all" | TierKey>("all");
  const [adjusting, setAdjusting] = useState<Row | null>(null);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qDigits = query.replace(/\D/g, "");
    return rows.filter((r) => {
      if (tierFilter !== "all" && r.loyalty_tier !== tierFilter) return false;
      if (!q) return true;
      const nameMatch = (r.name ?? "").toLowerCase().includes(q);
      const phoneMatch = qDigits.length > 0 && r.phone.includes(qDigits);
      return nameMatch || phoneMatch;
    });
  }, [rows, query, tierFilter]);

  function patchRow(id: string, p: Partial<Row>) {
    setRows((arr) => arr.map((r) => (r.id === id ? { ...r, ...p } : r)));
  }

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="bg-surface-lowest border border-outline-variant rounded-2xl p-3 flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ابحث بالاسم أو الجوال"
          className="flex-1 min-w-[200px] h-9 rounded-lg border border-outline-variant px-3 outline-none focus:border-primary text-sm"
        />
        <select
          value={tierFilter}
          onChange={(e) => setTierFilter(e.target.value as "all" | TierKey)}
          className="h-9 rounded-lg border border-outline-variant px-3 outline-none focus:border-primary text-sm bg-surface-lowest"
        >
          <option value="all">كل المستويات</option>
          <option value="platinum">بلاتيني</option>
          <option value="gold">ذهبي</option>
          <option value="silver">فضي</option>
          <option value="bronze">برونزي</option>
        </select>
        <span className="text-xs text-on-surface-variant">{visible.length} من {rows.length}</span>
      </div>

      {/* Table */}
      {visible.length === 0 ? (
        <div className="bg-surface-lowest border border-outline-variant rounded-2xl p-8 text-center text-sm text-on-surface-variant">
          لا يوجد عملاء مطابقون.
        </div>
      ) : (
        <ul className="space-y-2">
          {visible.map((r) => (
            <li key={r.id} className="bg-surface-lowest border border-outline-variant rounded-2xl p-3 flex items-center gap-3 flex-wrap">
              <div className={`w-12 h-12 rounded-2xl border flex items-center justify-center text-2xl shrink-0 ${TIER_STYLE[r.loyalty_tier]}`}>
                {TIER_ICON[r.loyalty_tier]}
              </div>
              <div className="flex-1 min-w-[180px]">
                <div className="font-semibold text-on-surface truncate">
                  {r.name ?? "—"} <span className="text-outline font-normal text-xs" dir="ltr">· {r.phone}</span>
                  {r.auth_user_id && (
                    <span className="mr-2 inline-flex items-center gap-1 text-[10px] bg-info-container text-on-info-container rounded px-1.5 py-0.5"><LinkSimpleIcon size={12} aria-hidden /> Google</span>
                  )}
                </div>
                <div className="text-xs text-on-surface-variant mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5">
                  <span>{r.orders_count} طلب</span>
                  <span>· {Number(r.lifetime_spend).toFixed(0)} ر.س إجمالي</span>
                  {r.last_seen_at && (
                    <span>· آخر زيارة {new Date(r.last_seen_at).toLocaleDateString("ar-SA", { timeZone: "Asia/Riyadh" })}</span>
                  )}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="inline-flex items-center gap-1 text-lg font-extrabold text-warn" style={{ fontFamily: "Tajawal, system-ui, sans-serif" }}>
                  <TrophyIcon size={18} aria-hidden /> {r.loyalty_points_balance}
                </div>
                <div className="text-[10px] text-on-surface-variant">إجمالي العمر: {r.loyalty_lifetime_points}</div>
              </div>
              <button
                onClick={() => setAdjusting(r)}
                className="h-9 px-3 rounded-lg bg-surface-container text-on-surface-variant text-xs font-extrabold hover:bg-surface-high shrink-0"
              >
                تعديل النقاط
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* Adjust modal */}
      {adjusting && (
        <AdjustModal
          row={adjusting}
          onClose={() => setAdjusting(null)}
          onSaved={(newBalance) => {
            patchRow(adjusting.id, { loyalty_points_balance: newBalance });
            setAdjusting(null);
          }}
        />
      )}
    </div>
  );
}

function AdjustModal({
  row,
  onClose,
  onSaved,
}: {
  row: Row;
  onClose: () => void;
  onSaved: (newBalance: number) => void;
}) {
  const [delta, setDelta] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const d = Number(delta);
    if (!Number.isFinite(d) || d === 0) { setError("اكتب رقماً صحيحاً غير صفر."); return; }
    if (!reason.trim()) { setError("اكتب سبباً قصيراً."); return; }
    setError(null);
    setBusy(true);
    const sb = createClient();
    const { data, error: err } = await sb.rpc("adjust_customer_points", {
      p_customer_id: row.id,
      p_delta: d,
      p_reason: reason.trim(),
    });
    setBusy(false);
    if (err) { setError(err.message); return; }
    const r = data as { ok: boolean; reason?: string; new_balance?: number; current_balance?: number };
    if (!r.ok) {
      if (r.reason === "would_go_negative") {
        setError(`الرصيد الحالي ${r.current_balance} لا يكفي لخصم ${Math.abs(d)}.`);
      } else if (r.reason === "delta_zero") {
        setError("اكتب رقماً غير صفر.");
      } else if (r.reason === "forbidden") {
        setError("ليس لديك صلاحية لتعديل هذا العميل.");
      } else {
        setError("فشل التعديل. أعد المحاولة.");
      }
      return;
    }
    onSaved(r.new_balance ?? row.loyalty_points_balance + d);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" dir="rtl">
      <div onClick={() => !busy && onClose()} className="absolute inset-0 bg-scrim/55 backdrop-blur-sm" />
      <div className="relative w-full sm:max-w-md bg-surface-lowest rounded-t-3xl sm:rounded-3xl shadow-xl p-6 space-y-4">
        <div>
          <h2 className="text-lg font-extrabold text-on-surface" style={{ fontFamily: "Tajawal, system-ui, sans-serif" }}>
            تعديل نقاط: {row.name ?? "—"}
          </h2>
          <p className="text-xs text-on-surface-variant mt-1" dir="ltr">{row.phone}</p>
          <p className="text-xs text-on-surface-variant mt-1">الرصيد الحالي: <b>{row.loyalty_points_balance}</b> نقطة</p>
        </div>

        <div>
          <label className="block text-xs font-semibold text-on-surface-variant mb-1">
            عدد النقاط (موجب لإضافة · سالب للخصم)
          </label>
          <input
            type="number"
            value={delta}
            onChange={(e) => setDelta(e.target.value)}
            placeholder="مثال: 50 أو -20"
            className="w-full h-11 rounded-2xl border border-outline-variant px-3 outline-none focus:border-primary text-base"
            dir="ltr"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-on-surface-variant mb-1">السبب</label>
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="مثال: طلب نقدي بقيمة ٧٣ ر.س"
            className="w-full h-11 rounded-2xl border border-outline-variant px-3 outline-none focus:border-primary text-sm"
          />
        </div>

        {error && (
          <p className="text-xs text-error bg-error-container border border-error-line rounded-lg px-3 py-2">{error}</p>
        )}

        <div className="space-y-2">
          <button
            onClick={save}
            disabled={busy}
            className="w-full h-12 rounded-3xl bg-primary-container text-white font-extrabold disabled:opacity-60 active:translate-y-px shadow-md"
            style={{ fontFamily: "Tajawal, system-ui, sans-serif" }}
          >
            {busy ? "..." : "حفظ التعديل"}
          </button>
          <button
            onClick={onClose}
            disabled={busy}
            className="w-full h-10 rounded-2xl bg-surface-container text-on-surface-variant text-sm font-bold hover:bg-surface-high"
          >
            إلغاء
          </button>
        </div>
      </div>
    </div>
  );
}
