"use client";

import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase-browser";
import UnsplashPicker from "./unsplash-picker";
import { Modal, ModalActions } from "../_ui/dialog";
import { btn, inputCls, labelCls } from "../_ui/kit";
import { CameraIcon } from "@phosphor-icons/react/dist/ssr/Camera";
import { MagnifyingGlassIcon } from "@phosphor-icons/react/dist/ssr/MagnifyingGlass";
import { UploadSimpleIcon } from "@phosphor-icons/react/dist/ssr/UploadSimple";
import { optimizeImage, fetchAndOptimize } from "./optimize-image";

type Cat = { id: string; name_ar: string };

export default function AddItemModal({
  restaurantId,
  categories,
  defaultCategoryId,
  onClose,
  onCreated,
}: {
  restaurantId: string;
  categories: Cat[];
  defaultCategoryId?: string;
  onClose: () => void;
  onCreated: (msg: string) => void;
}) {
  const sb = createClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const [categoryId, setCategoryId] = useState(defaultCategoryId ?? categories[0]?.id ?? "");
  const [nameAr, setNameAr] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [descriptionAr, setDescriptionAr] = useState("");
  const [price, setPrice] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [showUnsplash, setShowUnsplash] = useState(false);
  const [optimizing, setOptimizing] = useState(false);

  async function pickImage(f: File | null) {
    if (!f) {
      setImageFile(null);
      setImagePreview(null);
      return;
    }
    if (f.size > 10 * 1024 * 1024) {
      setErr("حجم الصورة أكبر من 10 ميغا");
      return;
    }
    if (!f.type.startsWith("image/")) {
      setErr("الملف يجب أن يكون صورة");
      return;
    }
    setErr(null);
    setOptimizing(true);
    try {
      const optimized = await optimizeImage(f);
      setImageFile(optimized);
      setImagePreview(URL.createObjectURL(optimized));
    } catch {
      if (f.size > 1.5 * 1024 * 1024) {
        setErr("تعذّر ضغط الصورة. جرّب صورة أصغر من 1.5 ميغا");
      } else {
        setImageFile(f);
        setImagePreview(URL.createObjectURL(f));
      }
    }
    setOptimizing(false);
  }

  async function pickFromUnsplash(url: string) {
    setShowUnsplash(false);
    setErr(null);
    setOptimizing(true);
    try {
      const optimized = await fetchAndOptimize(url);
      setImageFile(optimized);
      setImagePreview(URL.createObjectURL(optimized));
    } catch {
      setErr("فشل تحميل الصورة من الإنترنت");
    }
    setOptimizing(false);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);

    if (!categoryId) return setErr("اختر فئة");
    if (!nameAr.trim()) return setErr("الاسم العربي مطلوب");
    const priceNum = Number(price);
    if (!String(price).trim()) return setErr("السعر مطلوب");
    if (!Number.isFinite(priceNum) || priceNum < 0) return setErr("السعر غير صحيح");

    setBusy(true);

    const slug = `item-${Date.now()}`;
    const { data: it, error: e1 } = await sb
      .from("menu_items")
      .insert({
        restaurant_id: restaurantId,
        category_id: categoryId,
        slug,
        name_ar: nameAr.trim(),
        name_en: nameEn.trim() || null,
        description_ar: descriptionAr.trim() || null,
        sort: 999,
      })
      .select("id")
      .single();

    if (e1 || !it) {
      setBusy(false);
      if (e1) console.error(e1);
      setErr("تعذّر إنشاء الصنف. تأكد من الاتصال وحاول مرة ثانية.");
      return;
    }

    const { error: e2 } = await sb.from("menu_item_variants").insert({
      menu_item_id: it.id,
      variant_key: "single",
      variant_label_ar: "",
      price: priceNum,
      sort: 1,
    });

    if (e2) {
      setBusy(false);
      console.error(e2);
      setErr("أُنشئ الصنف لكن تعذّر حفظ السعر. أضف السعر من القائمة.");
      return;
    }

    if (imageFile) {
      const ext = (imageFile.name.split(".").pop() || "jpg").toLowerCase();
      const path = `${restaurantId}/${it.id}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error: upErr } = await sb.storage
        .from("menu-images")
        .upload(path, imageFile, { upsert: true, contentType: imageFile.type });
      if (upErr) {
        setBusy(false);
        console.error(upErr);
        setErr("أُنشئ الصنف لكن تعذّر رفع الصورة. أضفها من القائمة.");
        return;
      }
      const { data: pub } = sb.storage.from("menu-images").getPublicUrl(path);
      await sb.from("menu_items").update({ image_url: pub.publicUrl }).eq("id", it.id);
    }

    setBusy(false);
    onCreated("أُضيف الصنف");
  }

  return (
    <Modal title="إضافة صنف" onClose={onClose} width="32rem">
      <form onSubmit={submit} noValidate>
        <div className="space-y-4 p-5">
          <div>
            <label htmlFor="add-item-cat" className={labelCls}>الفئة</label>
            <select
              id="add-item-cat"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className={inputCls}
            >
              {categories.length === 0 && <option value="">لا توجد فئات</option>}
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name_ar}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="add-item-name" className={labelCls}>الاسم بالعربية</label>
            <input
              id="add-item-name"
              type="text"
              value={nameAr}
              onChange={(e) => setNameAr(e.target.value)}
              placeholder="مثال: برجر دجاج"
              className={inputCls}
              data-autofocus
            />
          </div>

          <div>
            <label htmlFor="add-item-price" className={labelCls}>السعر (ر.س)</label>
            <input
              id="add-item-price"
              type="number"
              step="0.5"
              min={0}
              inputMode="decimal"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="25"
              className={`${inputCls} tabular-nums`}
              dir="ltr"
            />
          </div>

          <div>
            <span className={labelCls}>صورة الصنف</span>
            <div className="flex items-center gap-3">
              {imagePreview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={imagePreview} alt="" className="h-16 w-16 rounded-lg border border-outline-variant object-cover" />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-lg border border-dashed border-outline-variant bg-surface-low text-outline">
                  <CameraIcon size={24} aria-hidden />
                </div>
              )}
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => pickImage(e.target.files?.[0] ?? null)}
              />
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={optimizing}
                  className={btn("ghost", "sm")}
                >
                  <UploadSimpleIcon size={16} aria-hidden />
                  من الجهاز
                </button>
                <button
                  type="button"
                  onClick={() => setShowUnsplash(true)}
                  disabled={optimizing}
                  className={btn("ghost", "sm")}
                >
                  <MagnifyingGlassIcon size={16} aria-hidden />
                  ابحث عن صورة
                </button>
                {imageFile && (
                  <button type="button" onClick={() => pickImage(null)} className={btn("danger", "sm")}>
                    إزالة
                  </button>
                )}
              </div>
            </div>
            <p role="status" className="mt-1.5 text-sm text-on-surface-variant">
              {optimizing ? "جاري تجهيز الصورة…" : "نضغط الصورة تلقائياً لتفتح بسرعة عند العميل."}
            </p>
          </div>

          <button
            type="button"
            aria-expanded={showAdvanced}
            onClick={() => setShowAdvanced((v) => !v)}
            className="text-sm font-semibold text-primary hover:underline"
          >
            {showAdvanced ? "إخفاء الاسم الإنجليزي والوصف" : "إضافة اسم إنجليزي ووصف"}
          </button>

          {showAdvanced && (
            <div className="space-y-4 border-t border-outline-variant pt-4">
              <div>
                <label htmlFor="add-item-en" className={labelCls}>الاسم بالإنجليزية (اختياري)</label>
                <input
                  id="add-item-en"
                  type="text"
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  placeholder="e.g., Chicken Burger"
                  className={inputCls}
                  dir="ltr"
                />
              </div>
              <div>
                <label htmlFor="add-item-desc" className={labelCls}>الوصف (اختياري)</label>
                <textarea
                  id="add-item-desc"
                  value={descriptionAr}
                  onChange={(e) => setDescriptionAr(e.target.value)}
                  rows={2}
                  placeholder="مثال: قطعة دجاج مقلية مع خس وطماطم وصوص خاص"
                  className={`${inputCls} h-auto py-2`}
                />
              </div>
            </div>
          )}

          {err && <p role="alert" className="text-sm font-semibold text-error">{err}</p>}
        </div>

        <ModalActions>
          <button type="submit" disabled={busy || categories.length === 0} className={btn("primary")}>
            {busy ? "جاري الإضافة…" : "إضافة الصنف"}
          </button>
          <button type="button" onClick={onClose} className={btn("secondary")}>
            إلغاء
          </button>
        </ModalActions>
      </form>

      {showUnsplash && <UnsplashPicker onPick={pickFromUnsplash} onClose={() => setShowUnsplash(false)} />}
    </Modal>
  );
}
