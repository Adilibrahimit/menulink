"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase-browser";
import { Modal, ModalActions } from "../_ui/dialog";
import { btn, inputCls, labelCls } from "../_ui/kit";

export default function AddCategoryModal({
  restaurantId,
  nextSort,
  onClose,
  onCreated,
}: {
  restaurantId: string;
  nextSort: number;
  onClose: () => void;
  onCreated: (msg: string) => void;
}) {
  const sb = createClient();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const [nameAr, setNameAr] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [emoji, setEmoji] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);

    if (!nameAr.trim()) return setErr("الاسم العربي مطلوب");

    setBusy(true);
    const slug =
      nameEn.trim()
        ? nameEn.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
        : `cat-${Date.now()}`;

    const { error } = await sb.from("menu_categories").insert({
      restaurant_id: restaurantId,
      slug,
      name_ar: nameAr.trim(),
      name_en: nameEn.trim() || null,
      emoji: emoji.trim() || null,
      sort: nextSort,
    });

    setBusy(false);
    if (error) {
      console.error(error);
      setErr("تعذّر إضافة الفئة. تأكد من الاتصال وحاول مرة ثانية.");
      return;
    }
    onCreated("أُضيفت الفئة");
  }

  return (
    <Modal title="إضافة فئة" onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="space-y-4 p-5">
          <div>
            <label htmlFor="add-cat-name" className={labelCls}>اسم الفئة بالعربية</label>
            <input
              id="add-cat-name"
              type="text"
              value={nameAr}
              onChange={(e) => setNameAr(e.target.value)}
              placeholder="مثال: المقبلات"
              className={inputCls}
              data-autofocus
            />
          </div>

          <button
            type="button"
            aria-expanded={showAdvanced}
            onClick={() => setShowAdvanced((v) => !v)}
            className="text-sm font-semibold text-brand-primary hover:underline"
          >
            {showAdvanced ? "إخفاء الاسم الإنجليزي والرمز" : "إضافة اسم إنجليزي ورمز"}
          </button>

          {showAdvanced && (
            <div className="space-y-4 border-t border-brand-line pt-4">
              <div>
                <label htmlFor="add-cat-en" className={labelCls}>الاسم بالإنجليزية (اختياري)</label>
                <input
                  id="add-cat-en"
                  type="text"
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  placeholder="e.g., Appetizers"
                  className={inputCls}
                  dir="ltr"
                />
              </div>
              <div>
                <label htmlFor="add-cat-emoji" className={labelCls}>رمز يظهر بجانب الفئة (اختياري)</label>
                <input
                  id="add-cat-emoji"
                  type="text"
                  value={emoji}
                  onChange={(e) => setEmoji(e.target.value)}
                  maxLength={4}
                  className={`${inputCls} w-24 text-center`}
                />
              </div>
            </div>
          )}

          {err && <p role="alert" className="text-sm font-semibold text-red-700">{err}</p>}
        </div>

        <ModalActions>
          <button type="submit" disabled={busy} className={btn("primary")}>
            {busy ? "جاري الإضافة…" : "إضافة الفئة"}
          </button>
          <button type="button" onClick={onClose} className={btn("secondary")}>
            إلغاء
          </button>
        </ModalActions>
      </form>
    </Modal>
  );
}
