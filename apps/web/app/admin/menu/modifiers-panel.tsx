"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase-browser";
import type { ModifierConfig, ModifierGroup, ModifierOption } from "@/lib/types";
import { btn } from "../_ui/kit";
import { PlusIcon } from "@phosphor-icons/react/dist/ssr/Plus";
import { TrashIcon } from "@phosphor-icons/react/dist/ssr/Trash";
import { XIcon } from "@phosphor-icons/react/dist/ssr/X";

type Props = {
  itemId: string;
  initial: ModifierConfig | null;
  onSaved: () => void;
  onError: (msg: string) => void;
};

const EMPTY_CONFIG: ModifierConfig = {
  groups: [],
  notesEnabled: true,
  notesMaxLength: 200,
  notesPlaceholder: "مثال: بدون بصل، حار قليلاً...",
};

function newGroup(): ModifierGroup {
  return {
    key: `g_${Date.now()}`,
    label: "",
    type: "multi",
    required: false,
    max: 99,
    options: [],
  };
}

function newOption(): ModifierOption {
  return { label: "", priceDelta: 0 };
}

export default function ModifiersPanel({ itemId, initial, onSaved, onError }: Props) {
  const sb = createClient();
  const [config, setConfig] = useState<ModifierConfig>(initial ?? EMPTY_CONFIG);
  const [saving, setSaving] = useState(false);

  function updateGroup(idx: number, patch: Partial<ModifierGroup>) {
    setConfig((c) => ({
      ...c,
      groups: c.groups.map((g, i) => (i === idx ? { ...g, ...patch } : g)),
    }));
  }

  function removeGroup(idx: number) {
    setConfig((c) => ({ ...c, groups: c.groups.filter((_, i) => i !== idx) }));
  }

  function addGroup() {
    setConfig((c) => ({ ...c, groups: [...c.groups, newGroup()] }));
  }

  function updateOption(gIdx: number, oIdx: number, patch: Partial<ModifierOption>) {
    setConfig((c) => ({
      ...c,
      groups: c.groups.map((g, gi) =>
        gi === gIdx
          ? { ...g, options: g.options.map((o, oi) => (oi === oIdx ? { ...o, ...patch } : o)) }
          : g,
      ),
    }));
  }

  function removeOption(gIdx: number, oIdx: number) {
    setConfig((c) => ({
      ...c,
      groups: c.groups.map((g, gi) =>
        gi === gIdx ? { ...g, options: g.options.filter((_, oi) => oi !== oIdx) } : g,
      ),
    }));
  }

  function addOption(gIdx: number) {
    setConfig((c) => ({
      ...c,
      groups: c.groups.map((g, gi) =>
        gi === gIdx ? { ...g, options: [...g.options, newOption()] } : g,
      ),
    }));
  }

  async function save() {
    setSaving(true);
    const cleaned = config.groups.length === 0 && config.notesEnabled
      ? null
      : config;
    const { error } = await sb
      .from("menu_items")
      .update({ modifiers_json: cleaned })
      .eq("id", itemId);
    setSaving(false);
    if (error) onError(error.message);
    else onSaved();
  }

  async function clear() {
    setSaving(true);
    const { error } = await sb
      .from("menu_items")
      .update({ modifiers_json: null })
      .eq("id", itemId);
    setSaving(false);
    if (error) onError(error.message);
    else {
      setConfig(EMPTY_CONFIG);
      onSaved();
    }
  }

  return (
    <div className="mt-3 space-y-3 rounded-2xl border border-outline-variant bg-surface-low p-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-bold">مجموعات الإضافات</h3>
        <button type="button" onClick={addGroup} className={btn("ghost", "sm")}>
          <PlusIcon size={16} aria-hidden />
          مجموعة جديدة
        </button>
      </div>

      {config.groups.length === 0 && (
        <p className="text-sm text-on-surface-variant">ما فيه إضافات. مثال: «نوع الخبز» أو «إضافة جبن».</p>
      )}

      {config.groups.map((g, gi) => (
        <div key={g.key} className="space-y-3 rounded-lg border border-outline-variant bg-surface-lowest p-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={g.label}
              onChange={(e) => updateGroup(gi, { label: e.target.value })}
              placeholder="اسم المجموعة (مثل: نوع الأرز)"
              aria-label="اسم المجموعة"
              className="h-10 rounded-md border border-outline-variant bg-surface-lowest px-2 text-base outline-none focus:border-primary min-w-0 flex-1 basis-40"
            />
            <select
              value={g.type}
              onChange={(e) => updateGroup(gi, { type: e.target.value as "single" | "multi" })}
              aria-label="نوع الاختيار"
              className="h-10 rounded-md border border-outline-variant bg-surface-lowest px-2 text-base outline-none focus:border-primary"
            >
              <option value="single">اختيار واحد</option>
              <option value="multi">أكثر من اختيار</option>
            </select>
            <label className="flex h-10 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={g.required}
                onChange={(e) => updateGroup(gi, { required: e.target.checked })}
                className="h-4 w-4 accent-primary"
              />
              مطلوب
            </label>
            {g.type === "multi" && (
              <label className="flex h-10 items-center gap-2 text-sm">
                الحد الأقصى
                <input
                  type="number"
                  min={1}
                  inputMode="numeric"
                  dir="ltr"
                  value={g.max}
                  onChange={(e) => updateGroup(gi, { max: Number(e.target.value) || 99 })}
                  className="h-10 rounded-md border border-outline-variant bg-surface-lowest px-2 text-base outline-none focus:border-primary w-16 text-center"
                />
              </label>
            )}
            <button
              type="button"
              onClick={() => removeGroup(gi)}
              aria-label={`حذف مجموعة ${g.label || "بدون اسم"}`}
              className={btn("danger", "sm")}
            >
              <TrashIcon size={16} aria-hidden />
            </button>
          </div>

          {/* Options list */}
          <div className="space-y-2">
            {g.options.map((o, oi) => (
              <div key={oi} className="flex items-center gap-2">
                <input
                  type="text"
                  value={o.label}
                  onChange={(e) => updateOption(gi, oi, { label: e.target.value })}
                  placeholder="اسم الخيار"
                  aria-label="اسم الخيار"
                  className="h-10 rounded-md border border-outline-variant bg-surface-lowest px-2 text-base outline-none focus:border-primary min-w-0 flex-1"
                />
                <input
                  type="number"
                  step="0.5"
                  inputMode="decimal"
                  dir="ltr"
                  value={o.priceDelta}
                  onChange={(e) => updateOption(gi, oi, { priceDelta: Number(e.target.value) || 0 })}
                  aria-label="فرق السعر بالريال"
                  className="h-10 rounded-md border border-outline-variant bg-surface-lowest px-2 text-base outline-none focus:border-primary w-20 tabular-nums"
                />
                <span className="text-sm text-on-surface-variant">ر.س</span>
                <button
                  type="button"
                  onClick={() => removeOption(gi, oi)}
                  aria-label={`حذف خيار ${o.label || "بدون اسم"}`}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-on-surface-variant hover:bg-error-container hover:text-error"
                >
                  <XIcon size={16} aria-hidden />
                </button>
              </div>
            ))}
          </div>

          <button type="button" onClick={() => addOption(gi)} className={btn("ghost", "sm")}>
            <PlusIcon size={16} aria-hidden />
            خيار
          </button>
        </div>
      ))}

      {/* Notes toggle */}
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={config.notesEnabled}
          onChange={(e) => setConfig((c) => ({ ...c, notesEnabled: e.target.checked }))}
          className="h-4 w-4 accent-primary"
        />
        السماح للعميل بكتابة ملاحظة
      </label>

      {/* Save / Clear */}
      <div className="flex flex-wrap gap-2 pt-1">
        <button type="button" onClick={save} disabled={saving} className={btn("primary", "sm")}>
          {saving ? "جاري الحفظ…" : "حفظ الإضافات"}
        </button>
        {initial && (
          <button type="button" onClick={clear} disabled={saving} className={btn("danger", "sm")}>
            مسح كل الإضافات
          </button>
        )}
      </div>
    </div>
  );
}
