"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";
import { ALLERGENS } from "@/lib/allergens";
import type { CategoryWithItems } from "./page";
import AddItemModal from "./add-item-modal";
import AddCategoryModal from "./add-category-modal";
import ModifiersPanel from "./modifiers-panel";
import UnsplashPicker from "./unsplash-picker";
import { optimizeImage, fetchAndOptimize } from "./optimize-image";
import { EmptyState, btn, inputCls, labelCls } from "../_ui/kit";
import { useAsk } from "../_ui/dialog";
import { CameraIcon } from "@phosphor-icons/react/dist/ssr/Camera";
import { CaretDownIcon } from "@phosphor-icons/react/dist/ssr/CaretDown";
import { CaretUpIcon } from "@phosphor-icons/react/dist/ssr/CaretUp";
import { EyeIcon } from "@phosphor-icons/react/dist/ssr/Eye";
import { EyeSlashIcon } from "@phosphor-icons/react/dist/ssr/EyeSlash";
import { FireIcon } from "@phosphor-icons/react/dist/ssr/Fire";
import { ImageSquareIcon } from "@phosphor-icons/react/dist/ssr/ImageSquare";
import { ListPlusIcon } from "@phosphor-icons/react/dist/ssr/ListPlus";
import { MagnifyingGlassIcon } from "@phosphor-icons/react/dist/ssr/MagnifyingGlass";
import { PencilSimpleIcon } from "@phosphor-icons/react/dist/ssr/PencilSimple";
import { PlusIcon } from "@phosphor-icons/react/dist/ssr/Plus";
import { TextAlignRightIcon } from "@phosphor-icons/react/dist/ssr/TextAlignRight";
import { TrashIcon } from "@phosphor-icons/react/dist/ssr/Trash";
import { XIcon } from "@phosphor-icons/react/dist/ssr/X";

type Toast = { kind: "ok" | "err"; text: string } | null;
type Item = CategoryWithItems["items"][number];

const SAVE_FAILED = "تعذّر الحفظ. تأكد من الاتصال وحاول مرة ثانية.";

// Arabic-tolerant search: ignore tashkeel/tatweel and the common letter variants.
const norm = (s: string | null | undefined) =>
  (s ?? "")
    .toLowerCase()
    .replace(/[ً-ْـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .trim();

// Small toolbar button. Toggles pass `pressed`; the destructive one passes tone="danger".
function tool(pressed?: boolean, tone?: "danger") {
  const base = "inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-sm font-semibold transition active:translate-y-px";
  if (tone === "danger") return `${base} bg-red-50 text-red-700 hover:bg-red-100`;
  return `${base} ${pressed ? "bg-brand-ink text-white" : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"}`;
}

const iconBtn =
  "inline-flex h-8 w-8 items-center justify-center rounded-md bg-neutral-100 text-neutral-600 hover:bg-neutral-200 disabled:opacity-30 disabled:hover:bg-neutral-100";

export default function MenuEditor({
  restaurantId,
  initial,
}: {
  restaurantId: string;
  initial: CategoryWithItems[];
}) {
  const router = useRouter();
  const sb = createClient();
  const ask = useAsk();
  const [toast, setToast] = useState<Toast>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>();
  const [, startTransition] = useTransition();
  const [showAddCategory, setShowAddCategory] = useState(false);
  const [addItemFor, setAddItemFor] = useState<string | null>(null);
  const [nutritionOpen, setNutritionOpen] = useState<string | null>(null);
  const [modifiersOpen, setModifiersOpen] = useState<string | null>(null);
  const [textOpen, setTextOpen] = useState<string | null>(null);
  const [unsplashItemId, setUnsplashItemId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  // Long menus start collapsed so the owner sees every category at a glance.
  const [openCats, setOpenCats] = useState<Set<string>>(
    () => new Set(initial.length <= 2 ? initial.map((c) => c.id) : [])
  );

  function notify(kind: "ok" | "err", text: string) {
    clearTimeout(toastTimer.current);
    setToast({ kind, text });
    toastTimer.current = setTimeout(() => setToast(null), kind === "err" ? 6000 : 3000);
  }

  // Raw Supabase errors are English and technical: log them, show Arabic.
  function fail(error: unknown, text = SAVE_FAILED) {
    if (error) console.error(error);
    notify("err", text);
  }

  function refresh() {
    startTransition(() => router.refresh());
  }

  // ---- Category mutations -------------------------------------------------
  async function renameCategory(catId: string, current: string) {
    const v = await ask.form({
      title: "تعديل اسم الفئة",
      fields: [{ name: "name", label: "اسم الفئة", defaultValue: current }],
      submitLabel: "حفظ",
    });
    if (!v || v.name === current) return;
    const { error } = await sb.from("menu_categories").update({ name_ar: v.name }).eq("id", catId);
    if (error) fail(error);
    else { notify("ok", "تم حفظ الاسم"); refresh(); }
  }

  async function toggleCategoryActive(catId: string, current: boolean) {
    const { error } = await sb.from("menu_categories").update({ is_active: !current }).eq("id", catId);
    if (error) fail(error);
    else { notify("ok", current ? "الفئة مخفية عن العملاء" : "الفئة ظاهرة للعملاء"); refresh(); }
  }

  async function deleteCategory(catId: string, name: string) {
    const ok = await ask.confirm({
      title: `حذف فئة «${name}»؟`,
      body: "تنحذف معها كل أصنافها ولا يمكن التراجع. لإيقافها مؤقتاً استخدم «إخفاء».",
      confirmLabel: "احذف الفئة",
      danger: true,
    });
    if (!ok) return;
    const { error } = await sb.from("menu_categories").delete().eq("id", catId);
    if (error) fail(error, "تعذّر حذف الفئة. حاول مرة ثانية.");
    else { notify("ok", "حُذفت الفئة"); refresh(); }
  }

  async function reorderCategories(fromIdx: number, toIdx: number) {
    if (fromIdx === toIdx) return;
    const ids = initial.map((c) => c.id);
    const [moved] = ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, moved);
    const results = await Promise.all(
      ids.map((id, i) => sb.from("menu_categories").update({ sort: i + 1 }).eq("id", id))
    );
    const err = results.find((r) => r.error);
    if (err?.error) fail(err.error, "تعذّر حفظ الترتيب. حاول مرة ثانية.");
    refresh();
  }

  async function reorderItems(catItems: Item[], fromIdx: number, toIdx: number) {
    if (fromIdx === toIdx) return;
    const ids = catItems.map((it) => it.id);
    const [moved] = ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, moved);
    const results = await Promise.all(
      ids.map((id, i) => sb.from("menu_items").update({ sort: i + 1 }).eq("id", id))
    );
    const err = results.find((r) => r.error);
    if (err?.error) fail(err.error, "تعذّر حفظ الترتيب. حاول مرة ثانية.");
    refresh();
  }

  // ---- Item mutations -----------------------------------------------------
  async function renameItem(itemId: string, current: string) {
    const v = await ask.form({
      title: "تعديل اسم الصنف",
      fields: [{ name: "name", label: "اسم الصنف", defaultValue: current }],
      submitLabel: "حفظ",
    });
    if (!v || v.name === current) return;
    const { error } = await sb.from("menu_items").update({ name_ar: v.name }).eq("id", itemId);
    if (error) fail(error);
    else { notify("ok", "تم حفظ الاسم"); refresh(); }
  }

  async function toggleItemActive(itemId: string, current: boolean) {
    const { error } = await sb.from("menu_items").update({ is_active: !current }).eq("id", itemId);
    if (error) fail(error);
    else { notify("ok", current ? "الصنف مخفي عن العملاء" : "الصنف ظاهر للعملاء"); refresh(); }
  }

  async function deleteItem(itemId: string, name: string) {
    const ok = await ask.confirm({
      title: `حذف «${name}»؟`,
      body: "لا يمكن التراجع. لإيقاف الصنف مؤقتاً استخدم «إخفاء».",
      confirmLabel: "احذف الصنف",
      danger: true,
    });
    if (!ok) return;
    const { error } = await sb.from("menu_items").delete().eq("id", itemId);
    if (error) fail(error, "تعذّر حذف الصنف. حاول مرة ثانية.");
    else { notify("ok", "حُذف الصنف"); refresh(); }
  }

  async function uploadImage(itemId: string, file: File) {
    if (file.size > 10 * 1024 * 1024) {
      notify("err", "حجم الصورة أكبر من 10 ميغا");
      return;
    }
    if (!file.type.startsWith("image/")) {
      notify("err", "الملف يجب أن يكون صورة");
      return;
    }
    notify("ok", "جاري تجهيز الصورة…");
    let optimized: File;
    try {
      optimized = await optimizeImage(file);
    } catch {
      if (file.size > 1.5 * 1024 * 1024) {
        notify("err", "تعذّر ضغط الصورة. جرّب صورة أصغر من 1.5 ميغا");
        return;
      }
      optimized = file;
    }
    const ext = optimized.type === "image/webp" ? "webp" : optimized.type === "image/png" ? "png" : "jpg";
    const path = `${restaurantId}/${itemId}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error: upErr } = await sb.storage
      .from("menu-images")
      .upload(path, optimized, { upsert: true, contentType: optimized.type });
    if (upErr) return fail(upErr, "تعذّر رفع الصورة. حاول مرة ثانية.");
    const { data } = sb.storage.from("menu-images").getPublicUrl(path);
    const { error: updateErr } = await sb.from("menu_items").update({ image_url: data.publicUrl }).eq("id", itemId);
    if (updateErr) return fail(updateErr);
    notify("ok", "تم تحديث الصورة");
    refresh();
  }

  async function uploadFromUnsplash(itemId: string, url: string) {
    setUnsplashItemId(null);
    notify("ok", "جاري تحميل الصورة وتجهيزها…");
    try {
      const optimized = await fetchAndOptimize(url);
      const path = `${restaurantId}/${itemId}-${Math.random().toString(36).slice(2, 8)}.webp`;
      const { error: upErr } = await sb.storage
        .from("menu-images")
        .upload(path, optimized, { upsert: true, contentType: "image/webp" });
      if (upErr) return fail(upErr, "تعذّر رفع الصورة. حاول مرة ثانية.");
      const { data } = sb.storage.from("menu-images").getPublicUrl(path);
      const { error } = await sb.from("menu_items").update({ image_url: data.publicUrl }).eq("id", itemId);
      if (error) return fail(error);
      notify("ok", "تم تحديث الصورة");
      refresh();
    } catch (e) {
      fail(e, "تعذّر تحميل الصورة. جرّب صورة ثانية.");
    }
  }

  async function removeImage(itemId: string) {
    const ok = await ask.confirm({
      title: "إزالة صورة الصنف؟",
      body: "يظهر الصنف للعملاء بدون صورة إلى أن تضيف صورة جديدة.",
      confirmLabel: "أزل الصورة",
      danger: true,
    });
    if (!ok) return;
    const { error } = await sb.from("menu_items").update({ image_url: null }).eq("id", itemId);
    if (error) fail(error);
    else { notify("ok", "أُزيلت الصورة"); refresh(); }
  }

  // ---- Nutrition fields ---------------------------------------------------
  async function updateNutrition(itemId: string, field: string, value: unknown): Promise<boolean> {
    const { error } = await sb.from("menu_items").update({ [field]: value }).eq("id", itemId);
    if (error) fail(error);
    else notify("ok", "تم الحفظ");
    return !error;
  }

  // Description / English name: saved on blur, only when the text actually changed.
  async function saveText(itemId: string, field: "description_ar" | "description_en" | "name_en", value: string, prev: string | null) {
    const v = value.trim();
    if (v === (prev ?? "").trim()) return;
    await updateNutrition(itemId, field, v || null);
    refresh();
  }

  async function toggleAllergen(itemId: string, current: string[] | null, key: string) {
    const arr = current ?? [];
    const next = arr.includes(key) ? arr.filter((a) => a !== key) : [...arr, key];
    await updateNutrition(itemId, "allergens_json", next.length > 0 ? next : null);
    refresh();
  }

  // ---- Variant mutations --------------------------------------------------
  // Inputs here are uncontrolled, so the props can lag behind what was just
  // saved. The input remembers its last saved value in data-saved.
  async function updatePrice(variantId: string, input: HTMLInputElement, initialPrice: number) {
    const saved = Number(input.dataset.saved ?? initialPrice);
    const raw = input.value.trim();
    const price = Number(raw);
    if (raw === "" || !Number.isFinite(price) || price < 0) {
      input.value = String(saved);
      notify("err", raw === "" ? "السعر مطلوب، رجّعنا السعر السابق" : "سعر غير صحيح");
      return;
    }
    if (price === saved) return;
    const { error } = await sb.from("menu_item_variants").update({ price }).eq("id", variantId);
    if (error) return fail(error);
    input.dataset.saved = String(price);
    notify("ok", "تم حفظ السعر");
    refresh();
  }

  async function renameVariant(variantId: string, current: string) {
    const v = await ask.form({
      title: "تعديل اسم الحجم",
      fields: [{ name: "label", label: "اسم الحجم أو النوع", defaultValue: current }],
      submitLabel: "حفظ",
    });
    if (!v || v.label === current) return;
    const { error } = await sb.from("menu_item_variants").update({ variant_label_ar: v.label }).eq("id", variantId);
    if (error) fail(error);
    else { notify("ok", "تم حفظ الاسم"); refresh(); }
  }

  async function deleteVariant(variantId: string, label: string) {
    const ok = await ask.confirm({
      title: `حذف «${label}»؟`,
      body: "يختفي هذا الحجم وسعره من القائمة.",
      confirmLabel: "احذف",
      danger: true,
    });
    if (!ok) return;
    const { error } = await sb.from("menu_item_variants").delete().eq("id", variantId);
    if (error) fail(error);
    else { notify("ok", "حُذف"); refresh(); }
  }

  async function addVariant(itemId: string, existingCount: number) {
    const v = await ask.form({
      title: "إضافة حجم أو نوع",
      fields: [
        { name: "label", label: "الاسم", placeholder: "مثل: وسط، كبير، علبة" },
        { name: "price", label: "السعر بالريال", type: "number", placeholder: "0" },
      ],
      submitLabel: "أضف",
      validate: (x) => {
        const p = Number(x.price);
        return Number.isFinite(p) && p >= 0 ? null : "السعر غير صحيح";
      },
    });
    if (!v) return;
    const label = v.label;
    const key = label.toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_؀-ۿ]/g, "") || `v_${Date.now()}`;
    const { error } = await sb.from("menu_item_variants").insert({
      menu_item_id: itemId,
      variant_key: key,
      variant_label_ar: label,
      price: Number(v.price),
      sort: existingCount + 1,
    });
    if (error) fail(error);
    else { notify("ok", "أُضيف الحجم"); refresh(); }
  }

  // ---- Search + collapse ---------------------------------------------------
  const q = norm(query);
  const searching = q.length > 0;
  const matches = (it: Item) => norm(it.name_ar).includes(q) || norm(it.name_en).includes(q);
  const visible = useMemo(
    () =>
      searching
        ? initial.map((c) => ({ ...c, items: c.items.filter(matches) })).filter((c) => c.items.length > 0)
        : initial,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [initial, q]
  );
  const matchCount = visible.reduce((n, c) => n + c.items.length, 0);
  const allOpen = openCats.size === initial.length;

  function toggleCat(id: string) {
    setOpenCats((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        {initial.length > 0 && (
          <div className="relative min-w-0 flex-1 basis-64">
            <MagnifyingGlassIcon
              size={18}
              aria-hidden
              className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-neutral-400"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="ابحث عن صنف"
              placeholder="ابحث عن صنف بالاسم"
              className={`${inputCls} ps-10`}
            />
          </div>
        )}
        {initial.length > 0 && (
          <button type="button" onClick={() => setAddItemFor("*")} className={btn("primary")}>
            <PlusIcon size={18} aria-hidden />
            إضافة صنف
          </button>
        )}
        <button
          type="button"
          onClick={() => setShowAddCategory(true)}
          className={btn(initial.length > 0 ? "secondary" : "primary")}
        >
          <ListPlusIcon size={18} aria-hidden />
          إضافة فئة
        </button>
        {initial.length > 2 && !searching && (
          <button
            type="button"
            onClick={() => setOpenCats(new Set(allOpen ? [] : initial.map((c) => c.id)))}
            className={btn("ghost")}
          >
            {allOpen ? "اطوِ كل الفئات" : "افتح كل الفئات"}
          </button>
        )}
      </div>

      <p role="status" className={searching ? "text-sm text-brand-muted" : "sr-only"}>
        {searching ? `${matchCount} صنف يطابق البحث` : ""}
      </p>

      {initial.length === 0 && (
        <EmptyState
          title="ما فيه فئات بعد"
          body="ابدأ بفئة مثل «المشروبات» أو «الأطباق الرئيسية»، ثم أضف أصنافها."
          action={
            <button type="button" onClick={() => setShowAddCategory(true)} className={btn("primary")}>
              إضافة فئة
            </button>
          }
        />
      )}
      {searching && visible.length === 0 && (
        <EmptyState title="ما لقينا صنف بهذا الاسم" body="جرّب جزءاً من الاسم، أو اكتبه بالإنجليزي." />
      )}

      {visible.map((c) => {
        const ci = initial.findIndex((x) => x.id === c.id);
        const full = initial[ci];
        const isOpen = searching || openCats.has(c.id);
        return (
          <section key={c.id} className="rounded-xl border border-brand-line bg-white">
            <header className="flex flex-wrap items-center gap-2 p-3 sm:px-4">
              {!searching && (
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => reorderCategories(ci, ci - 1)}
                    disabled={ci === 0}
                    aria-label={`رفع فئة ${c.name_ar}`}
                    className={iconBtn}
                  >
                    <CaretUpIcon size={16} aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() => reorderCategories(ci, ci + 1)}
                    disabled={ci === initial.length - 1}
                    aria-label={`خفض فئة ${c.name_ar}`}
                    className={iconBtn}
                  >
                    <CaretDownIcon size={16} aria-hidden />
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={() => toggleCat(c.id)}
                disabled={searching}
                aria-expanded={isOpen}
                aria-controls={`cat-${c.id}`}
                className="flex min-h-11 min-w-0 flex-1 basis-48 items-center gap-2 rounded-md text-start"
              >
                <CaretDownIcon
                  size={18}
                  aria-hidden
                  className={`shrink-0 text-neutral-500 transition-transform ${isOpen ? "" : "rotate-90"}`}
                />
                {c.emoji && <span aria-hidden className="text-lg">{c.emoji}</span>}
                <span className={`truncate font-display font-bold ${c.is_active ? "" : "text-neutral-400 line-through"}`}>
                  {c.name_ar}
                </span>
                <span className="shrink-0 text-sm text-brand-muted tabular-nums">{full.items.length} صنف</span>
                {!c.is_active && (
                  <span className="shrink-0 rounded-full bg-neutral-100 px-2 py-0.5 text-xs font-semibold text-neutral-600">
                    مخفية
                  </span>
                )}
              </button>
              <div className="flex flex-wrap gap-1.5">
                <button type="button" onClick={() => setAddItemFor(c.id)} className={tool()}>
                  <PlusIcon size={16} aria-hidden />
                  صنف
                </button>
                <button type="button" onClick={() => renameCategory(c.id, c.name_ar)} className={tool()}>
                  <PencilSimpleIcon size={16} aria-hidden />
                  الاسم
                </button>
                <button type="button" onClick={() => toggleCategoryActive(c.id, c.is_active)} className={tool()}>
                  {c.is_active ? <EyeSlashIcon size={16} aria-hidden /> : <EyeIcon size={16} aria-hidden />}
                  {c.is_active ? "إخفاء" : "إظهار"}
                </button>
                <button
                  type="button"
                  onClick={() => deleteCategory(c.id, c.name_ar)}
                  className={tool(false, "danger")}
                  aria-label={`حذف فئة ${c.name_ar}`}
                >
                  <TrashIcon size={16} aria-hidden />
                </button>
              </div>
            </header>

            {isOpen && (
              <div id={`cat-${c.id}`} className="border-t border-brand-line px-3 sm:px-4">
                {c.items.length === 0 ? (
                  <p className="py-4 text-sm text-brand-muted">لا توجد أصناف في هذه الفئة بعد.</p>
                ) : (
                  <ul className="divide-y divide-brand-line">
                    {c.items.map((it) => {
                      const ii = full.items.findIndex((x) => x.id === it.id);
                      return (
                        itemRow(it, {
                          canReorder: !searching,
                          isFirst: ii === 0,
                          isLast: ii === full.items.length - 1,
                          onUp: () => reorderItems(full.items, ii, ii - 1),
                          onDown: () => reorderItems(full.items, ii, ii + 1),
                        })
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </section>
        );
      })}

      {/* Toast: fixed at the bottom so it is visible wherever the owner is editing. */}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4">
        {toast && (
          <p
            role={toast.kind === "err" ? "alert" : "status"}
            className={`pointer-events-auto flex max-w-md items-center gap-3 rounded-lg px-4 py-3 text-sm font-semibold text-white shadow-lg ${
              toast.kind === "ok" ? "bg-brand-ink" : "bg-red-700"
            }`}
          >
            {toast.text}
            <button type="button" onClick={() => setToast(null)} aria-label="إغلاق التنبيه" className="-me-1 rounded p-1 hover:bg-white/10">
              <XIcon size={16} aria-hidden />
            </button>
          </p>
        )}
      </div>

      {ask.ui}

      {showAddCategory && (
        <AddCategoryModal
          restaurantId={restaurantId}
          nextSort={initial.length + 1}
          onClose={() => setShowAddCategory(false)}
          onCreated={(msg) => {
            setShowAddCategory(false);
            notify("ok", msg);
            refresh();
          }}
        />
      )}

      {addItemFor && (
        <AddItemModal
          restaurantId={restaurantId}
          categories={initial.map((c) => ({ id: c.id, name_ar: c.name_ar }))}
          defaultCategoryId={addItemFor === "*" ? undefined : addItemFor}
          onClose={() => setAddItemFor(null)}
          onCreated={(msg) => {
            setAddItemFor(null);
            notify("ok", msg);
            refresh();
          }}
        />
      )}

      {unsplashItemId && (
        <UnsplashPicker
          onPick={(url) => uploadFromUnsplash(unsplashItemId, url)}
          onClose={() => setUnsplashItemId(null)}
        />
      )}
    </div>
  );

  // One menu item. A plain render function, not a component: a component
  // declared in here would be a new type on every render and remount each row,
  // losing focus and half-typed prices.
  function itemRow(
    it: Item,
    { canReorder, isFirst, isLast, onUp, onDown }:
      { canReorder: boolean; isFirst: boolean; isLast: boolean; onUp: () => void; onDown: () => void }
  ) {
    return (
      <li key={it.id} className="py-4">
        <div className="flex gap-3">
          {canReorder && (
            <div className="flex shrink-0 flex-col gap-1">
              <button type="button" onClick={onUp} disabled={isFirst} aria-label={`رفع ${it.name_ar}`} className={iconBtn}>
                <CaretUpIcon size={16} aria-hidden />
              </button>
              <button type="button" onClick={onDown} disabled={isLast} aria-label={`خفض ${it.name_ar}`} className={iconBtn}>
                <CaretDownIcon size={16} aria-hidden />
              </button>
            </div>
          )}

          {/* Photo: tap to upload, or search a stock photo */}
          <div className="shrink-0">
            <label className="relative flex h-16 w-16 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-brand-line bg-neutral-100 hover:border-brand-primary focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-primary">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) uploadImage(it.id, f);
                  e.target.value = "";
                }}
              />
              <span className="sr-only">{it.image_url ? `تغيير صورة ${it.name_ar}` : `إضافة صورة ${it.name_ar}`}</span>
              {it.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={it.image_url} alt="" className="h-full w-full object-cover" />
              ) : (
                <CameraIcon size={24} aria-hidden className="text-neutral-400" />
              )}
            </label>
            <button
              type="button"
              onClick={() => setUnsplashItemId(it.id)}
              className="mt-1 flex h-8 w-16 items-center justify-center gap-1 rounded-md text-xs font-semibold text-brand-primary hover:bg-red-50"
            >
              <MagnifyingGlassIcon size={14} aria-hidden />
              صورة
            </button>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`font-semibold [overflow-wrap:anywhere] ${it.is_active ? "" : "text-neutral-400 line-through"}`}>
                {it.name_ar}
              </span>
              {!it.is_active && (
                <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-xs font-semibold text-neutral-600">مخفي</span>
              )}
            </div>
            {it.description_ar && (
              <p className="mt-0.5 line-clamp-2 text-sm leading-relaxed text-brand-muted">{it.description_ar}</p>
            )}

            {/* Sizes and prices: price saves when the field loses focus */}
            <div className="mt-2 flex flex-wrap gap-2">
              {it.variants.map((v) => {
                const label = v.variant_label_ar || "السعر";
                return (
                  <div key={v.id} className="flex h-10 items-center gap-1.5 rounded-md border border-brand-line bg-neutral-50 ps-2.5 pe-1">
                    <button
                      type="button"
                      onClick={() => renameVariant(v.id, v.variant_label_ar || "")}
                      className="text-sm font-semibold text-neutral-700 hover:text-brand-primary"
                      aria-label={`تعديل اسم ${label}`}
                    >
                      {label}
                    </button>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      inputMode="decimal"
                      dir="ltr"
                      defaultValue={Number(v.price)}
                      aria-label={`سعر ${label} بالريال`}
                      onBlur={(e) => updatePrice(v.id, e.currentTarget, Number(v.price))}
                      className="h-8 w-20 rounded border border-neutral-300 bg-white px-2 text-base tabular-nums outline-none focus:border-brand-primary"
                    />
                    <span className="text-sm text-brand-muted">ر.س</span>
                    <button
                      type="button"
                      onClick={() => deleteVariant(v.id, label)}
                      aria-label={`حذف ${label}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded text-neutral-500 hover:bg-red-50 hover:text-red-700"
                    >
                      <XIcon size={14} aria-hidden />
                    </button>
                  </div>
                );
              })}
              <button
                type="button"
                onClick={() => addVariant(it.id, it.variants.length)}
                className="inline-flex h-10 items-center gap-1 rounded-md border border-dashed border-neutral-300 px-3 text-sm font-semibold text-neutral-700 hover:border-brand-primary hover:text-brand-primary"
              >
                <PlusIcon size={14} aria-hidden />
                حجم أو نوع
              </button>
            </div>
          </div>
        </div>

        {/* Item actions */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          <button type="button" onClick={() => renameItem(it.id, it.name_ar)} className={tool()}>
            <PencilSimpleIcon size={16} aria-hidden />
            الاسم
          </button>
          <button
            type="button"
            aria-pressed={textOpen === it.id}
            onClick={() => setTextOpen(textOpen === it.id ? null : it.id)}
            className={tool(textOpen === it.id)}
          >
            <TextAlignRightIcon size={16} aria-hidden />
            الوصف
          </button>
          <button
            type="button"
            aria-pressed={nutritionOpen === it.id}
            onClick={() => setNutritionOpen(nutritionOpen === it.id ? null : it.id)}
            className={tool(nutritionOpen === it.id)}
          >
            <FireIcon size={16} aria-hidden />
            السعرات{it.calories_kcal != null && <span className="font-normal tabular-nums">{` ${it.calories_kcal}`}</span>}
          </button>
          <button
            type="button"
            aria-pressed={modifiersOpen === it.id}
            onClick={() => setModifiersOpen(modifiersOpen === it.id ? null : it.id)}
            className={tool(modifiersOpen === it.id)}
          >
            <ListPlusIcon size={16} aria-hidden />
            الإضافات
            {it.modifiers_json && (
              <>
                <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-brand-primary" />
                <span className="sr-only">(مفعّلة)</span>
              </>
            )}
          </button>
          <button type="button" onClick={() => toggleItemActive(it.id, it.is_active)} className={tool()}>
            {it.is_active ? <EyeSlashIcon size={16} aria-hidden /> : <EyeIcon size={16} aria-hidden />}
            {it.is_active ? "إخفاء" : "إظهار"}
          </button>
          {it.image_url && (
            <button type="button" onClick={() => removeImage(it.id)} className={tool()}>
              <ImageSquareIcon size={16} aria-hidden />
              إزالة الصورة
            </button>
          )}
          <button
            type="button"
            onClick={() => deleteItem(it.id, it.name_ar)}
            className={tool(false, "danger")}
            aria-label={`حذف ${it.name_ar}`}
          >
            <TrashIcon size={16} aria-hidden />
          </button>
        </div>

        {modifiersOpen === it.id && (
          <ModifiersPanel
            itemId={it.id}
            initial={it.modifiers_json}
            onSaved={() => { notify("ok", "تم حفظ الإضافات"); refresh(); }}
            onError={(msg) => fail(msg)}
          />
        )}

        {/* Description / English name */}
        {textOpen === it.id && (
          <div className="mt-3 space-y-3 rounded-xl border border-brand-line bg-neutral-50 p-4">
            <div>
              <label htmlFor={`desc-ar-${it.id}`} className={labelCls}>الوصف بالعربية</label>
              <textarea
                id={`desc-ar-${it.id}`}
                dir="rtl"
                rows={2}
                defaultValue={it.description_ar ?? ""}
                onBlur={(e) => saveText(it.id, "description_ar", e.target.value, it.description_ar)}
                className={`${inputCls} h-auto py-2`}
                placeholder="مثال: قطعة دجاج مقلية مع خس وطماطم وصوص خاص"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor={`name-en-${it.id}`} className={labelCls}>الاسم بالإنجليزية</label>
                <input
                  id={`name-en-${it.id}`}
                  dir="ltr"
                  defaultValue={it.name_en ?? ""}
                  onBlur={(e) => saveText(it.id, "name_en", e.target.value, it.name_en)}
                  className={inputCls}
                  placeholder="e.g., Chicken Burger"
                />
              </div>
              <div>
                <label htmlFor={`desc-en-${it.id}`} className={labelCls}>الوصف بالإنجليزية</label>
                <textarea
                  id={`desc-en-${it.id}`}
                  dir="ltr"
                  rows={2}
                  defaultValue={it.description_en ?? ""}
                  onBlur={(e) => saveText(it.id, "description_en", e.target.value, it.description_en)}
                  className={`${inputCls} h-auto py-2`}
                  placeholder="e.g., Crispy fried chicken with lettuce and tomato"
                />
              </div>
            </div>
            <p className="text-sm text-brand-muted">يُحفظ تلقائياً عند الخروج من الخانة.</p>
          </div>
        )}

        {/* Nutrition (SFDA) */}
        {nutritionOpen === it.id && (
          <div className="mt-3 space-y-4 rounded-xl border border-brand-line bg-neutral-50 p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {(
                [
                  ["calories_kcal", "السعرات الحرارية", it.calories_kcal, "مثال: 350"],
                  ["sodium_mg", "الصوديوم (ملغ)", it.sodium_mg, "مثال: 1500"],
                  ["caffeine_mg", "الكافيين (ملغ)", it.caffeine_mg, "للمشروبات"],
                ] as const
              ).map(([field, label, value, ph]) => (
                <div key={field}>
                  <label htmlFor={`${field}-${it.id}`} className={labelCls}>{label}</label>
                  <input
                    id={`${field}-${it.id}`}
                    type="number"
                    min="0"
                    inputMode="numeric"
                    dir="ltr"
                    defaultValue={value ?? ""}
                    onBlur={async (e) => {
                      const input = e.currentTarget;
                      if (input.value === (input.dataset.saved ?? String(value ?? ""))) return;
                      const ok = await updateNutrition(it.id, field, input.value ? Number(input.value) : null);
                      if (ok) {
                        input.dataset.saved = input.value;
                        refresh();
                      }
                    }}
                    className={inputCls}
                    placeholder={ph}
                  />
                </div>
              ))}
            </div>

            <fieldset>
              <legend className={labelCls}>مسببات الحساسية (هيئة الغذاء والدواء)</legend>
              <div className="flex flex-wrap gap-1.5">
                {ALLERGENS.map((a) => {
                  const active = (it.allergens_json ?? []).includes(a.key);
                  return (
                    <button
                      key={a.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleAllergen(it.id, it.allergens_json, a.key)}
                      className={`inline-flex h-9 items-center rounded-full border px-3 text-sm font-semibold transition ${
                        active
                          ? "border-brand-ink bg-brand-ink text-white"
                          : "border-neutral-300 bg-white text-neutral-700 hover:border-neutral-400"
                      }`}
                    >
                      {a.label_ar}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          </div>
        )}
      </li>
    );
  }
}
