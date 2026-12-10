"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase-browser";
import { generatePosterDataUrl, triggerDownload } from "@/lib/menu-qr-poster";
import { ArmchairIcon } from "@phosphor-icons/react/dist/ssr/Armchair";
import { CheckIcon } from "@phosphor-icons/react/dist/ssr/Check";
import { XIcon } from "@phosphor-icons/react/dist/ssr/X";
import { PencilSimpleIcon } from "@phosphor-icons/react/dist/ssr/PencilSimple";

type TableRow = {
  id: string;
  label: string;
  sort_order: number;
  created_at: string;
};

type Props = {
  restaurantId: string;
  restaurantName: string;
  slug: string;
  logoUrl: string | null;
  taglineAr: string | null;
  primaryColor: string;
  initialTables: TableRow[];
  posterStyle?: "default" | "heritage-emerald";
};

export default function TablesEditor({
  restaurantId,
  restaurantName,
  slug,
  logoUrl,
  taglineAr,
  primaryColor,
  initialTables,
  posterStyle,
}: Props) {
  const [tables, setTables] = useState<TableRow[]>(initialTables);
  const [newLabel, setNewLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState("");
  const [editError, setEditError] = useState<string | null>(null);

  async function addTable() {
    const label = newLabel.trim();
    if (!label) {
      setError("اكتب رقم أو اسم الطاولة.");
      return;
    }
    if (tables.some((t) => t.label.toLowerCase() === label.toLowerCase())) {
      setError("هذه الطاولة موجودة مسبقاً.");
      return;
    }
    setError(null);
    const sb = createClient();
    const nextSort = (tables[tables.length - 1]?.sort_order ?? 0) + 10;
    const { data, error: err } = await sb
      .from("restaurant_tables")
      .insert({ restaurant_id: restaurantId, label, sort_order: nextSort })
      .select("id, label, sort_order, created_at")
      .single();
    if (err) {
      setError(err.message);
      return;
    }
    setTables((t) => [...t, data as TableRow]);
    setNewLabel("");
  }

  async function deleteTable(id: string) {
    if (!confirm("احذف هذه الطاولة؟ لن يعمل رمز QR الخاص بها بعد الحذف.")) return;
    const sb = createClient();
    const { error: err } = await sb.from("restaurant_tables").delete().eq("id", id);
    if (err) {
      setError(err.message);
      return;
    }
    setTables((t) => t.filter((x) => x.id !== id));
  }

  async function swap(index: number, dir: -1 | 1) {
    const j = index + dir;
    if (j < 0 || j >= tables.length) return;
    const a = tables[index];
    const b = tables[j];
    // Optimistic UI swap
    const next = [...tables];
    next[index] = { ...b, sort_order: a.sort_order };
    next[j] = { ...a, sort_order: b.sort_order };
    setTables(next);
    // Persist
    const sb = createClient();
    await Promise.all([
      sb.from("restaurant_tables").update({ sort_order: b.sort_order }).eq("id", a.id),
      sb.from("restaurant_tables").update({ sort_order: a.sort_order }).eq("id", b.id),
    ]);
  }

  function startEdit(t: TableRow) {
    setEditingId(t.id);
    setEditingValue(t.label);
    setEditError(null);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditingValue("");
    setEditError(null);
  }

  async function saveEdit(t: TableRow) {
    const label = editingValue.trim();
    if (!label) {
      setEditError("اكتب رقم أو اسم الطاولة.");
      return;
    }
    // No change → just close
    if (label === t.label) {
      cancelEdit();
      return;
    }
    // Unique among the OTHER rows (case-insensitive)
    if (tables.some((x) => x.id !== t.id && x.label.toLowerCase() === label.toLowerCase())) {
      setEditError("هذه الطاولة موجودة مسبقاً.");
      return;
    }
    setEditError(null);
    const sb = createClient();
    const { error: err } = await sb
      .from("restaurant_tables")
      .update({ label })
      .eq("id", t.id);
    if (err) {
      // Most common cause: unique-constraint race. Surface it inline.
      setEditError(err.message);
      return;
    }
    setTables((arr) => arr.map((x) => (x.id === t.id ? { ...x, label } : x)));
    cancelEdit();
  }

  async function downloadPoster(t: TableRow) {
    setBusyId(t.id);
    try {
      const { dataUrl } = await generatePosterDataUrl({
        slug,
        restaurantName,
        logoUrl,
        taglineAr,
        primaryColor,
        tableLabel: t.label,
        posterStyle,
      });
      triggerDownload(dataUrl, `${slug}-table-${slugifyLabel(t.label)}-poster.png`);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      {/* Add form */}
      <div className="bg-surface-lowest border border-outline-variant rounded-2xl p-4 space-y-2">
        <label className="block text-xs font-semibold text-on-surface-variant">
          إضافة طاولة جديدة
        </label>
        <div className="flex gap-2">
          <input
            type="text"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") addTable();
            }}
            placeholder='مثال: 1 · A1 · بجانب النافذة'
            className="flex-1 h-11 rounded-2xl border border-outline-variant px-3 outline-none focus:border-primary text-sm"
          />
          <button
            onClick={addTable}
            className="h-11 px-5 rounded-2xl bg-primary-container text-white font-extrabold hover:opacity-90 active:translate-y-px"
            style={{ fontFamily: "Tajawal, system-ui, sans-serif" }}
          >
            إضافة
          </button>
        </div>
        {error && (
          <p className="text-xs text-error bg-error-container border border-error-line rounded-lg px-3 py-2">
            {error}
          </p>
        )}
      </div>

      {/* List */}
      {tables.length === 0 ? (
        <div className="bg-surface-lowest border border-outline-variant rounded-2xl p-6 text-center">
          <p className="text-sm text-on-surface-variant">لم تضف أي طاولة بعد.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {tables.map((t, i) => {
            const isEditing = editingId === t.id;
            return (
              <li
                key={t.id}
                className="bg-surface-lowest border border-outline-variant rounded-2xl p-3 flex items-center gap-3 flex-wrap"
              >
                <div className="w-12 h-12 rounded-2xl bg-warn-container border border-warn-line flex items-center justify-center text-xl shrink-0">
                  <ArmchairIcon size={24} className="text-warn" aria-hidden />
                </div>
                <div className="flex-1 min-w-[160px]">
                  {isEditing ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <span
                          className="text-sm font-extrabold text-on-surface-variant shrink-0"
                          style={{ fontFamily: "Tajawal, system-ui, sans-serif" }}
                        >
                          طاولة
                        </span>
                        <input
                          type="text"
                          autoFocus
                          value={editingValue}
                          onChange={(e) => setEditingValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") saveEdit(t);
                            else if (e.key === "Escape") cancelEdit();
                          }}
                          className="flex-1 min-w-0 h-9 rounded-lg border border-outline-variant px-2 outline-none focus:border-primary text-sm"
                        />
                        <button
                          onClick={() => saveEdit(t)}
                          className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-success text-white font-bold hover:opacity-90"
                          aria-label="حفظ"
                          title="حفظ"
                        >
                          <CheckIcon size={16} weight="bold" aria-hidden />
                        </button>
                        <button
                          onClick={cancelEdit}
                          className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-surface-container text-on-surface-variant hover:bg-surface-high"
                          aria-label="إلغاء"
                          title="إلغاء"
                        >
                          <XIcon size={16} aria-hidden />
                        </button>
                      </div>
                      {editError && (
                        <p className="text-[11px] text-error bg-error-container border border-error-line rounded px-2 py-1">
                          {editError}
                        </p>
                      )}
                    </div>
                  ) : (
                    <>
                      <button
                        onClick={() => startEdit(t)}
                        className="text-right font-extrabold text-on-surface hover:text-primary transition-colors"
                        style={{ fontFamily: "Tajawal, system-ui, sans-serif" }}
                        title="اضغط للتعديل"
                      >
                        طاولة {t.label} <PencilSimpleIcon size={14} className="inline text-outline" aria-hidden />
                      </button>
                      <div className="text-[11px] text-on-surface-variant font-mono break-all" dir="ltr">
                        /m/{slug}?table={encodeURIComponent(t.label)}
                      </div>
                    </>
                  )}
                </div>
                {!isEditing && (
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => swap(i, -1)}
                      disabled={i === 0}
                      className="w-9 h-9 rounded-lg bg-surface-container text-on-surface-variant hover:bg-surface-high disabled:opacity-40"
                      aria-label="رفع"
                      title="رفع"
                    >
                      ↑
                    </button>
                    <button
                      onClick={() => swap(i, 1)}
                      disabled={i === tables.length - 1}
                      className="w-9 h-9 rounded-lg bg-surface-container text-on-surface-variant hover:bg-surface-high disabled:opacity-40"
                      aria-label="إنزال"
                      title="إنزال"
                    >
                      ↓
                    </button>
                    <button
                      onClick={() => downloadPoster(t)}
                      disabled={busyId === t.id}
                      className="h-9 px-3 rounded-lg bg-primary-container text-white text-xs font-extrabold hover:opacity-90 disabled:opacity-60"
                      style={{ fontFamily: "Tajawal, system-ui, sans-serif" }}
                    >
                      {busyId === t.id ? "..." : "⬇ بطاقة QR"}
                    </button>
                    <button
                      onClick={() => deleteTable(t.id)}
                      className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-error-container text-error hover:bg-error-container border border-error-line"
                      aria-label="حذف"
                      title="حذف"
                    >
                      <XIcon size={16} aria-hidden />
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function slugifyLabel(label: string): string {
  return label.replace(/[^a-zA-Z0-9؀-ۿ]+/g, "-").replace(/^-+|-+$/g, "") || "table";
}
